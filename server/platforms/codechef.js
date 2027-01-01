import * as cheerio from 'cheerio';
import { PLATFORM_CONFIG } from '../config.js';
import { enqueuePlatformRequest, fetchWithTimeout, PlatformError } from '../rateLimiter.js';

const cfg = PLATFORM_CONFIG.codechef;

function codechefStarsFromRating(rating) {
  if (typeof rating !== 'number') return null;
  if (rating >= 2500) return '7★';
  if (rating >= 2200) return '6★';
  if (rating >= 2000) return '5★';
  if (rating >= 1800) return '4★';
  if (rating >= 1600) return '3★';
  if (rating >= 1400) return '2★';
  return '1★';
}

function codechefDivisionFromRating(rating) {
  if (typeof rating !== 'number') return 'Unrated';
  if (rating >= 2000) return 'Div 1';
  if (rating >= 1600) return 'Div 2';
  if (rating >= 1400) return 'Div 3';
  return 'Div 4';
}

/**
 * Safely extracts a JSON array assigned to a JS variable inside embedded <script> tags
 * using balanced-bracket scanning (never uses eval).
 */
export function extractEmbeddedJsonArray(html, varNames) {
  for (const varName of varNames) {
    const pattern = new RegExp(`(?:var|let|const)?\\s*${varName}\\s*=\\s*\\[`);
    const match = pattern.exec(html);
    if (!match) continue;
    const startIdx = html.indexOf('[', match.index);
    if (startIdx === -1) continue;

    let depth = 0;
    let inString = false;
    let quoteChar = '';
    let escaped = false;
    for (let i = startIdx; i < html.length; i += 1) {
      const ch = html[i];
      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (ch === '\\') {
          escaped = true;
        } else if (ch === quoteChar) {
          inString = false;
        }
        continue;
      }
      if (ch === '"' || ch === "'") {
        inString = true;
        quoteChar = ch;
      } else if (ch === '[') {
        depth += 1;
      } else if (ch === ']') {
        depth -= 1;
        if (depth === 0) {
          const raw = html.slice(startIdx, i + 1);
          try {
            return JSON.parse(raw);
          } catch {
            // Try next variable name if malformed
            break;
          }
        }
      }
    }
  }
  return null;
}

function parseIntSafe(text) {
  if (!text) return null;
  const cleaned = String(text).replace(/[^0-9-]/g, '');
  if (!cleaned) return null;
  const num = Number.parseInt(cleaned, 10);
  return Number.isFinite(num) ? num : null;
}

/**
 * Exported for unit testing with HTML fixtures.
 */
export function parseCodechefHtml(html, handle, fetchedAt = new Date().toISOString()) {
  const $ = cheerio.load(html);

  const pageText = $('body').text() || '';
  if (/just a moment/i.test($('title').text()) || /cf-challenge|turnstile|captcha/i.test(html)) {
    throw new PlatformError(
      'CodeChef returned a bot-protection challenge page. Automated access is blocked; please check the profile directly on CodeChef.',
      'BLOCKED',
      403,
      false
    );
  }

  // Check for "user does not exist" redirects / pages
  const notFound = $('.content-area').text().includes('not exist') ||
    /Oops! .*could not find/i.test(pageText) ||
    $('title').text().toLowerCase().includes('404');
  if (notFound) {
    throw new PlatformError(`CodeChef user "${handle}" not found`, 'NOT_FOUND', 404, false);
  }

  const profileUrl = cfg.profileUrlTemplate.replace('{handle}', encodeURIComponent(handle));
  const ratingText = $('.rating-number').first().text().trim();
  const rating = parseIntSafe(ratingText);

  const highestMatch = $('.rating-header small').text().match(/highest rating\s*([0-9,]+)/i);
  const maxRating = highestMatch ? parseIntSafe(highestMatch[1]) : rating;

  const starText = $('.rating-star').first().text().trim() || $('.rating').first().text().trim();
  const starsCount = starText ? (starText.match(/★/g) || []).length : 0;
  const stars = starsCount > 0 ? `${starsCount}★` : codechefStarsFromRating(rating);

  const divMatch = $('.rating-header .rating-star').parent().text().match(/Div\s*([1-4])/i) ||
    pageText.match(/\(Div\s*([1-4])\)/i);
  const division = divMatch ? `Div ${divMatch[1]}` : codechefDivisionFromRating(rating);

  const rankNodes = $('.rating-ranks ul li a strong');
  const globalRankRaw = rankNodes.length >= 1 ? $(rankNodes[0]).text().trim() : '';
  const countryRankRaw = rankNodes.length >= 2 ? $(rankNodes[1]).text().trim() : '';
  const globalRank = parseIntSafe(globalRankRaw);
  const countryRank = parseIntSafe(countryRankRaw);
  const globalRankStatus = globalRank === null && /inactive/i.test(globalRankRaw) ? 'Inactive' : null;
  const countryRankStatus = countryRank === null && /inactive/i.test(countryRankRaw) ? 'Inactive' : null;

  const displayName = $('.h2-style').first().text().trim() || handle;
  const country = $('.user-country-name').first().text().trim() || null;
  const avatar = $('.user-details-container header img').attr('src') || null;
  let organization = null;
  $('.side-nav li').each((_, el) => {
    const label = $(el).find('label').text().trim().toLowerCase();
    if (label.includes('institution') || label.includes('organisation') || label.includes('organization')) {
      organization = $(el).find('span').text().trim() || null;
    }
  });

  // Total problems solved
  let problemsSolved = null;
  $('h3').each((_, el) => {
    const txt = $(el).text();
    const m = txt.match(/Total Problems Solved:\s*([0-9,]+)/i);
    if (m) problemsSolved = parseIntSafe(m[1]);
  });
  if (problemsSolved === null) {
    const fallbackMatch = pageText.match(/Total Problems Solved:\s*([0-9,]+)/i);
    if (fallbackMatch) problemsSolved = parseIntSafe(fallbackMatch[1]);
  }

  // Embedded rating history array
  const rawRatings = extractEmbeddedJsonArray(html, ['all_rating']);
  let prevRating = null;
  const contests = Array.isArray(rawRatings)
    ? rawRatings.map((c) => {
        const newRating = parseIntSafe(c.rating);
        const oldRating = prevRating;
        const delta = (oldRating !== null && newRating !== null) ? newRating - oldRating : null;
        if (newRating !== null) prevRating = newRating;
        const code = c.code || null;
        const dateStr = c.end_date
          ? new Date(c.end_date.replace(' ', 'T') + (c.end_date.includes('Z') ? '' : 'Z')).toISOString()
          : (c.getyear && c.getmonth && c.getday
            ? new Date(Date.UTC(Number(c.getyear), Number(c.getmonth) - 1, Number(c.getday))).toISOString()
            : null);
        return {
          platform: 'codechef',
          contestId: code || c.name || 'cc-contest',
          numericContestId: null,
          name: c.name || code || 'CodeChef Contest',
          code,
          date: dateStr && dateStr !== 'Invalid Date' ? dateStr : null,
          rank: parseIntSafe(c.rank),
          score: null,
          oldRating,
          newRating,
          delta,
          problemsSolved: null,
          totalProblems: null,
          finishTimeSeconds: null,
          url: code ? `https://www.codechef.com/${encodeURIComponent(code)}` : 'https://www.codechef.com/contests',
          standingsUrl: code ? `https://www.codechef.com/rankings/${encodeURIComponent(code)}` : null,
        };
      })
    : [];

  // Embedded activity heatmap array (when present)
  const rawHeatmap = extractEmbeddedJsonArray(html, ['userDailySubmissionsStats', 'heatMapData']);
  const activityCalendar = {};
  if (Array.isArray(rawHeatmap)) {
    for (const item of rawHeatmap) {
      const dateKey = item.date || null;
      const val = Number(item.value ?? item.count ?? 0);
      if (dateKey && Number.isFinite(val) && val > 0) {
        activityCalendar[dateKey] = val;
      }
    }
  }

  const ranksOnly = contests.map((c) => c.rank).filter((r) => typeof r === 'number' && r > 0);
  const bestContestRank = ranksOnly.length > 0 ? Math.min(...ranksOnly) : null;

  // Compute streaks from heatmap if available
  const activeDates = Object.keys(activityCalendar).sort();
  let maxStreak = null;
  let currentStreak = null;
  if (activeDates.length > 0) {
    maxStreak = 1;
    let run = 1;
    for (let i = 1; i < activeDates.length; i += 1) {
      const diff = Math.round((Date.parse(`${activeDates[i]}T00:00:00Z`) - Date.parse(`${activeDates[i - 1]}T00:00:00Z`)) / 86400000);
      if (diff === 1) {
        run += 1;
        if (run > maxStreak) maxStreak = run;
      } else if (diff > 1) {
        run = 1;
      }
    }
    const today = new Date().toISOString().slice(0, 10);
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    const last = activeDates[activeDates.length - 1];
    currentStreak = 0;
    if (last === today || last === yesterday) {
      currentStreak = 1;
      for (let i = activeDates.length - 2; i >= 0; i -= 1) {
        const diff = Math.round((Date.parse(`${activeDates[i + 1]}T00:00:00Z`) - Date.parse(`${activeDates[i]}T00:00:00Z`)) / 86400000);
        if (diff === 1) currentStreak += 1;
        else break;
      }
    }
  }

  const warnings = [];
  if (rating === null && problemsSolved === null && contests.length === 0) {
    throw new PlatformError(
      'CodeChef profile HTML loaded, but expected public rating fields could not be parsed (page layout may have changed or requires JavaScript).',
      'PARSE_ERROR',
      502,
      false
    );
  }
  if (contests.length === 0) {
    warnings.push('Contest rating history was not embedded in the returned HTML.');
  }
  warnings.push('CodeChef has no official public JSON API; difficulty breakdown, topic tags, and submission history are unavailable publicly.');

  const milestones = [];
  if (maxRating !== null) {
    const peakContest = contests.find((c) => c.newRating === maxRating);
    milestones.push({
      type: 'peak_rating',
      label: `Peak Rating ${maxRating} (${codechefStarsFromRating(maxRating) || '—'})`,
      date: peakContest?.date || null,
      detail: peakContest?.name || 'From CodeChef profile',
    });
  }
  if (bestContestRank !== null) {
    const bestContest = contests.find((c) => c.rank === bestContestRank);
    milestones.push({
      type: 'best_rank',
      label: `Best Contest Rank #${bestContestRank}`,
      date: bestContest?.date || null,
      detail: bestContest?.name || null,
    });
  }

  return {
    platform: 'codechef',
    handle,
    displayName,
    avatar: avatar && avatar.startsWith('http') ? avatar : null,
    country,
    organization,
    profileUrl,
    source: cfg.sourceName,
    sourceUrl: profileUrl,
    fetchedAt,
    rating,
    maxRating,
    rankTitle: stars ? `${stars} (${division})` : division,
    maxRankTitle: codechefStarsFromRating(maxRating),
    division,
    tier: stars,
    ranks: {
      globalRank,
      globalRankStatus,
      globalRankLabel: 'Global Rank',
      countryRank,
      countryRankStatus,
      countryRankLabel: 'Country Rank',
      bestContestRank,
      bestContestRankLabel: 'Best Contest Rank',
      topPercentage: null,
    },
    problems: {
      solved: problemsSolved,
      attempted: null,
      totalSubmissionsSampled: null,
      acceptedSubmissionsSampled: null,
      acceptanceRate: null,
      difficulty: null,
      ratingBuckets: {},
      sampleNote: 'CodeChef only exposes total problems solved on public profile pages.',
    },
    topics: [],
    topicsAvailable: false,
    topicsIncludeAttempts: false,
    languages: [],
    verdicts: [],
    contestsAttended: contests.length > 0 ? contests.length : null,
    contests,
    recentSubmissions: [],
    activityCalendar,
    streaks: {
      currentStreak,
      maxStreak,
      activeDays: activeDates.length > 0 ? activeDates.length : null,
      note: activeDates.length > 0
        ? 'Parsed from embedded CodeChef heatmap data'
        : 'Activity heatmap not exposed in static HTML response',
    },
    milestones,
    unavailableMetrics: [
      'Problems solved by difficulty',
      'Problems attempted & acceptance rate',
      'Topic / tag breakdown',
      'Recent submissions, verdicts, languages & public code links',
      'Per-problem contest solve breakdown',
    ],
    warnings,
  };
}

export async function fetchCodechefProfile(rawHandle) {
  const handle = rawHandle.trim();
  const url = cfg.profileUrlTemplate.replace('{handle}', encodeURIComponent(handle));
  const fetchedAt = new Date().toISOString();

  return enqueuePlatformRequest('codechef', cfg.minSpacingMs, async () => {
    const res = await fetchWithTimeout(
      url,
      {
        headers: {
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
          'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        },
        redirect: 'follow',
      },
      cfg.timeoutMs
    );

    if (res.status === 404) {
      throw new PlatformError(`CodeChef user "${handle}" not found`, 'NOT_FOUND', 404, false);
    }
    if (res.status === 429) {
      throw new PlatformError('CodeChef rate limited the request (HTTP 429).', 'RATE_LIMITED', 429, true);
    }
    if (res.status === 403) {
      throw new PlatformError('CodeChef blocked automated access (HTTP 403). Platform data is kept separate so other portals continue working.', 'BLOCKED', 403, false);
    }
    if (!res.ok) {
      throw new PlatformError(`CodeChef returned HTTP ${res.status}`, 'HTTP_ERROR', res.status, res.status >= 500);
    }

    const html = await res.text();
    return parseCodechefHtml(html, handle, fetchedAt);
  });
}
