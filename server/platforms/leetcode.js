import { PLATFORM_CONFIG } from '../config.js';
import { enqueuePlatformRequest, fetchWithTimeout, PlatformError } from '../rateLimiter.js';

const cfg = PLATFORM_CONFIG.leetcode;
const GRAPHQL_URL = 'https://leetcode.com/graphql';

const PROFILE_QUERY = `
query userComparisonProfile($username: String!, $limit: Int!) {
  matchedUser(username: $username) {
    username
    profile {
      realName
      userAvatar
      countryName
      school
      ranking
      reputation
      starRating
    }
    submitStatsGlobal {
      acSubmissionNum {
        difficulty
        count
        submissions
      }
    }
    submitStats {
      totalSubmissionNum {
        difficulty
        count
        submissions
      }
    }
    tagProblemCounts {
      advanced {
        tagName
        tagSlug
        problemsSolved
      }
      intermediate {
        tagName
        tagSlug
        problemsSolved
      }
      fundamental {
        tagName
        tagSlug
        problemsSolved
      }
    }
    languageProblemCount {
      languageName
      problemsSolved
    }
    badges {
      id
      displayName
      icon
      creationDate
    }
  }
  userContestRanking(username: $username) {
    attendedContestsCount
    rating
    globalRanking
    totalParticipants
    topPercentage
    badge {
      name
    }
  }
  userContestRankingHistory(username: $username) {
    attended
    trendDirection
    problemsSolved
    totalProblems
    finishTimeInSeconds
    rating
    ranking
    contest {
      title
      startTime
    }
  }
  recentSubmissionList(username: $username, limit: $limit) {
    id
    title
    titleSlug
    timestamp
    statusDisplay
    lang
  }
}
`;

const CALENDAR_QUERY = `
query userProfileCalendar($username: String!, $year: Int) {
  matchedUser(username: $username) {
    userCalendar(year: $year) {
      activeYears
      streak
      totalActiveDays
      submissionCalendar
    }
  }
}
`;

function slugifyContestTitle(title) {
  if (!title) return '';
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function normalizeVerdict(statusDisplay) {
  if (!statusDisplay) return 'UNKNOWN';
  const s = statusDisplay.toLowerCase();
  if (s === 'accepted') return 'AC';
  if (s.includes('wrong answer')) return 'WA';
  if (s.includes('time limit')) return 'TLE';
  if (s.includes('memory limit')) return 'MLE';
  if (s.includes('runtime error')) return 'RE';
  if (s.includes('compile error')) return 'CE';
  return statusDisplay;
}

function leetcodeTier(rating, badgeName) {
  if (badgeName) return badgeName;
  if (typeof rating !== 'number') return 'Unrated';
  if (rating >= 2200) return 'Guardian';
  if (rating >= 1850) return 'Knight';
  return 'Rated';
}

async function lcGraphql(query, variables) {
  return enqueuePlatformRequest('leetcode', cfg.minSpacingMs, async () => {
    const res = await fetchWithTimeout(
      GRAPHQL_URL,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Referer: 'https://leetcode.com/',
          'User-Agent': 'Mozilla/5.0 (compatible; CompetitiveProgrammingComparison/1.0)',
        },
        body: JSON.stringify({ query, variables }),
      },
      cfg.timeoutMs
    );

    if (res.status === 429) {
      throw new PlatformError('LeetCode rate limit hit. Please retry shortly.', 'RATE_LIMITED', 429, true);
    }
    if (res.status === 403) {
      throw new PlatformError('LeetCode blocked the automated request (HTTP 403).', 'BLOCKED', 403, false);
    }
    if (!res.ok) {
      throw new PlatformError(`LeetCode HTTP ${res.status}`, 'HTTP_ERROR', res.status, res.status >= 500);
    }

    const json = await res.json();
    if (json.errors?.length && !json.data) {
      throw new PlatformError(json.errors[0].message || 'LeetCode GraphQL error', 'API_ERROR', 502, false);
    }
    return json.data || {};
  });
}

export async function fetchLeetcodeProfile(rawHandle) {
  const handle = rawHandle.trim();
  const fetchedAt = new Date().toISOString();

  const data = await lcGraphql(PROFILE_QUERY, { username: handle, limit: 20 });
  const user = data?.matchedUser;
  if (!user) {
    throw new PlatformError(`LeetCode user "${handle}" not found`, 'NOT_FOUND', 404, false);
  }

  // Calendar query (separate so failure does not break core profile)
  let calendarObj = null;
  let calendarWarning = null;
  try {
    const calData = await lcGraphql(CALENDAR_QUERY, { username: user.username, year: null });
    calendarObj = calData?.matchedUser?.userCalendar || null;
  } catch (err) {
    calendarWarning = `Calendar unavailable: ${err.message}`;
  }

  const acList = user.submitStatsGlobal?.acSubmissionNum || [];
  const totalList = user.submitStats?.totalSubmissionNum || [];
  const getCount = (arr, diff) => arr.find((x) => x.difficulty === diff)?.count ?? null;
  const getSubs = (arr, diff) => arr.find((x) => x.difficulty === diff)?.submissions ?? null;

  const solvedAll = getCount(acList, 'All');
  const solvedEasy = getCount(acList, 'Easy');
  const solvedMedium = getCount(acList, 'Medium');
  const solvedHard = getCount(acList, 'Hard');
  const acSubmissions = getSubs(acList, 'All');
  const totalSubmissions = getSubs(totalList, 'All');
  const acceptanceRate = (typeof acSubmissions === 'number' && typeof totalSubmissions === 'number' && totalSubmissions > 0)
    ? Number(((acSubmissions / totalSubmissions) * 100).toFixed(1))
    : null;

  // Topics (LeetCode exposes solved count per tag, NOT attempted count)
  const tagMap = new Map();
  const tpc = user.tagProblemCounts || {};
  for (const level of ['fundamental', 'intermediate', 'advanced']) {
    for (const item of (tpc[level] || [])) {
      const existing = tagMap.get(item.tagName) || {
        tag: item.tagName,
        slug: item.tagSlug,
        level,
        solved: 0,
        attempted: null,
        unsolved: null,
        solveRate: null,
        acceptanceRate: null,
      };
      existing.solved += item.problemsSolved || 0;
      tagMap.set(item.tagName, existing);
    }
  }
  const topics = Array.from(tagMap.values()).sort((a, b) => b.solved - a.solved);

  const languages = (user.languageProblemCount || [])
    .map((l) => ({ name: l.languageName, count: l.problemsSolved, accepted: l.problemsSolved }))
    .sort((a, b) => b.count - a.count);

  const contestRanking = data?.userContestRanking || null;
  const rawHistory = (data?.userContestRankingHistory || []).filter((h) => h.attended);

  let prevRating = null;
  const contests = rawHistory.map((h) => {
    const title = h.contest?.title || 'LeetCode Contest';
    const slug = slugifyContestTitle(title);
    const currentRating = typeof h.rating === 'number' ? Math.round(h.rating) : null;
    const delta = (prevRating !== null && currentRating !== null) ? currentRating - prevRating : null;
    const oldRating = prevRating;
    if (currentRating !== null) prevRating = currentRating;
    return {
      platform: 'leetcode',
      contestId: slug || title,
      numericContestId: null,
      name: title,
      date: h.contest?.startTime ? new Date(h.contest.startTime * 1000).toISOString() : null,
      rank: typeof h.ranking === 'number' && h.ranking > 0 ? h.ranking : null,
      score: typeof h.problemsSolved === 'number' ? h.problemsSolved : null,
      oldRating,
      newRating: currentRating,
      delta,
      problemsSolved: typeof h.problemsSolved === 'number' ? h.problemsSolved : null,
      totalProblems: typeof h.totalProblems === 'number' ? h.totalProblems : null,
      finishTimeSeconds: typeof h.finishTimeInSeconds === 'number' && h.finishTimeInSeconds > 0 ? h.finishTimeInSeconds : null,
      trendDirection: h.trendDirection || null,
      url: slug ? `https://leetcode.com/contest/${slug}/` : 'https://leetcode.com/contest/',
      standingsUrl: slug ? `https://leetcode.com/contest/${slug}/ranking/` : null,
    };
  });

  const ratingsOnly = contests.map((c) => c.newRating).filter((r) => typeof r === 'number');
  const currentRating = typeof contestRanking?.rating === 'number' ? Math.round(contestRanking.rating) : null;
  const maxRating = ratingsOnly.length > 0 ? Math.max(...ratingsOnly, currentRating ?? -Infinity) : currentRating;
  const ranksOnly = contests.map((c) => c.rank).filter((r) => typeof r === 'number' && r > 0);
  const bestContestRank = ranksOnly.length > 0 ? Math.min(...ranksOnly) : null;

  // Submissions (up to 20 most recent from public API)
  const rawSubs = data?.recentSubmissionList || [];
  const verdictMap = new Map();
  const recentSubmissions = rawSubs.map((s) => {
    const verdict = normalizeVerdict(s.statusDisplay);
    verdictMap.set(verdict, (verdictMap.get(verdict) || 0) + 1);
    const hasId = Boolean(s.id);
    const submissionUrl = hasId && s.titleSlug
      ? `https://leetcode.com/problems/${s.titleSlug}/submissions/${s.id}/`
      : null;
    return {
      id: hasId ? String(s.id) : `${s.titleSlug}-${s.timestamp}`,
      platform: 'leetcode',
      contestId: null,
      problemId: s.titleSlug || '—',
      problemIndex: null,
      problemName: s.title || s.titleSlug || 'Unknown Problem',
      problemRating: null,
      tags: [],
      verdict,
      rawVerdict: s.statusDisplay || null,
      language: s.lang || 'Unknown',
      timestamp: s.timestamp ? new Date(Number(s.timestamp) * 1000).toISOString() : null,
      participantType: null,
      timeConsumedMs: null,
      memoryConsumedBytes: null,
      passedTestCount: null,
      submissionUrl,
      problemUrl: s.titleSlug ? `https://leetcode.com/problems/${s.titleSlug}/` : null,
      codeAvailablePublicly: false, // LeetCode hides other users' submission source code
    };
  });

  const verdicts = Array.from(verdictMap.entries())
    .map(([verdict, count]) => ({ verdict, count }))
    .sort((a, b) => b.count - a.count);

  // Activity calendar
  const activityCalendar = {};
  if (calendarObj?.submissionCalendar) {
    try {
      const parsed = JSON.parse(calendarObj.submissionCalendar);
      for (const [tsSec, count] of Object.entries(parsed)) {
        const dateKey = new Date(Number(tsSec) * 1000).toISOString().slice(0, 10);
        activityCalendar[dateKey] = (activityCalendar[dateKey] || 0) + Number(count || 0);
      }
    } catch {
      // Ignore malformed calendar JSON
    }
  }

  const milestones = [];
  if (contestRanking?.badge?.name) {
    milestones.push({
      type: 'badge',
      label: `Contest Badge: ${contestRanking.badge.name}`,
      date: null,
      detail: `Top ${contestRanking.topPercentage ?? '—'}%`,
    });
  }
  if (maxRating !== null) {
    const peakContest = contests.find((c) => c.newRating === maxRating);
    milestones.push({
      type: 'peak_rating',
      label: `Peak Contest Rating ${maxRating}`,
      date: peakContest?.date || null,
      detail: peakContest?.name || 'From LeetCode contest history',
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
  for (const b of (user.badges || []).slice(0, 4)) {
    milestones.push({
      type: 'achievement',
      label: b.displayName,
      date: b.creationDate ? new Date(b.creationDate).toISOString() : null,
      detail: 'LeetCode public badge',
    });
  }

  const warnings = [];
  if (calendarWarning) warnings.push(calendarWarning);
  warnings.push('LeetCode public GraphQL caps recent submissions at 20 and does not expose source code or per-problem contest solve times.');

  return {
    platform: 'leetcode',
    handle: user.username,
    displayName: user.profile?.realName || user.username,
    avatar: user.profile?.userAvatar || null,
    country: user.profile?.countryName || null,
    organization: user.profile?.school || null,
    profileUrl: cfg.profileUrlTemplate.replace('{handle}', encodeURIComponent(user.username)),
    source: cfg.sourceName,
    sourceUrl: cfg.sourceUrl,
    fetchedAt,
    rating: currentRating,
    maxRating: maxRating !== null && Number.isFinite(maxRating) ? maxRating : null,
    rankTitle: leetcodeTier(currentRating, contestRanking?.badge?.name),
    maxRankTitle: leetcodeTier(maxRating, contestRanking?.badge?.name),
    division: contestRanking?.badge?.name || (currentRating ? `Top ${contestRanking.topPercentage ?? '—'}%` : 'Unrated'),
    tier: leetcodeTier(currentRating, contestRanking?.badge?.name),
    ranks: {
      globalRank: typeof user.profile?.ranking === 'number' && user.profile.ranking < 5000000
        ? user.profile.ranking
        : null,
      globalRankLabel: 'Global Problem-Solving Rank',
      contestGlobalRank: contestRanking?.globalRanking ?? null,
      contestGlobalRankLabel: 'Global Contest Rank',
      totalContestParticipants: contestRanking?.totalParticipants ?? null,
      countryRank: null,
      countryRankLabel: 'Country Rank (unavailable)',
      bestContestRank,
      bestContestRankLabel: 'Best Contest Rank',
      topPercentage: typeof contestRanking?.topPercentage === 'number' ? contestRanking.topPercentage : null,
    },
    problems: {
      solved: solvedAll,
      attempted: null, // Unique attempted count not exposed publicly
      totalSubmissionsSampled: totalSubmissions,
      acceptedSubmissionsSampled: acSubmissions,
      acceptanceRate,
      difficulty: {
        easy: solvedEasy,
        medium: solvedMedium,
        hard: solvedHard,
        unrated: null,
        labels: { easy: 'Easy', medium: 'Medium', hard: 'Hard', unrated: 'N/A' },
      },
      ratingBuckets: {},
      sampleNote: 'Official cumulative solved counts; unique unsolved attempted count not exposed publicly.',
    },
    topics,
    topicsAvailable: topics.length > 0,
    topicsIncludeAttempts: false, // LeetCode only provides solved count per tag
    languages,
    verdicts,
    contestsAttended: contestRanking?.attendedContestsCount ?? contests.length,
    contests,
    recentSubmissions,
    activityCalendar,
    streaks: {
      currentStreak: null, // LeetCode returns max/active streak field; we expose it cleanly as reported streak
      reportedStreak: typeof calendarObj?.streak === 'number' ? calendarObj.streak : null,
      maxStreak: typeof calendarObj?.streak === 'number' ? calendarObj.streak : null,
      activeDays: typeof calendarObj?.totalActiveDays === 'number' ? calendarObj.totalActiveDays : null,
      note: 'Reported by LeetCode userCalendar (max streak for current rolling window)',
    },
    milestones,
    unavailableMetrics: [
      'Country rank',
      'Unique attempted problem count (only total submission count is exposed)',
      'Attempted counts per topic/tag (only solved counts per tag)',
      'Submissions beyond the latest 20',
      'Per-problem contest solve times & public submission source code',
    ],
    warnings,
  };
}
