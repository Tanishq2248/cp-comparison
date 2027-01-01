import { PLATFORM_CONFIG } from '../config.js';
import { enqueuePlatformRequest, fetchWithTimeout, PlatformError } from '../rateLimiter.js';

const cfg = PLATFORM_CONFIG.codeforces;
const API_BASE = 'https://codeforces.com/api';

function cfDivisionFromRating(rating) {
  if (typeof rating !== 'number') return 'Unrated';
  if (rating >= 1900) return 'Div. 1';
  if (rating >= 1400) return 'Div. 2';
  if (rating >= 1200) return 'Div. 3';
  return 'Div. 4';
}

function cfTitleFromRating(rating) {
  if (typeof rating !== 'number') return 'Unrated';
  if (rating >= 3000) return 'Legendary Grandmaster';
  if (rating >= 2600) return 'International Grandmaster';
  if (rating >= 2400) return 'Grandmaster';
  if (rating >= 2300) return 'International Master';
  if (rating >= 2100) return 'Master';
  if (rating >= 1900) return 'Candidate Master';
  if (rating >= 1600) return 'Expert';
  if (rating >= 1400) return 'Specialist';
  if (rating >= 1200) return 'Pupil';
  return 'Newbie';
}

function titleCaseRank(rank) {
  if (!rank || typeof rank !== 'string') return null;
  return rank
    .split(' ')
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
    .join(' ');
}

function buildSubmissionUrl(contestId, submissionId) {
  if (!submissionId) return null;
  if (contestId && contestId < 100000) {
    return `https://codeforces.com/contest/${contestId}/submission/${submissionId}`;
  }
  if (contestId) {
    return `https://codeforces.com/gym/${contestId}/submission/${submissionId}`;
  }
  return null;
}

function buildProblemUrl(contestId, index) {
  if (!contestId || !index) return null;
  if (contestId < 100000) {
    return `https://codeforces.com/contest/${contestId}/problem/${encodeURIComponent(index)}`;
  }
  return `https://codeforces.com/problemset/gymProblem/${contestId}/${encodeURIComponent(index)}`;
}

function computeStreaks(calendar) {
  const dates = Object.keys(calendar)
    .filter((d) => calendar[d] > 0)
    .sort();
  if (dates.length === 0) {
    return { currentStreak: 0, maxStreak: 0, activeDays: 0 };
  }
  let maxStreak = 1;
  let run = 1;
  for (let i = 1; i < dates.length; i += 1) {
    const prev = Date.parse(`${dates[i - 1]}T00:00:00Z`);
    const curr = Date.parse(`${dates[i]}T00:00:00Z`);
    const diffDays = Math.round((curr - prev) / 86400000);
    if (diffDays === 1) {
      run += 1;
      if (run > maxStreak) maxStreak = run;
    } else if (diffDays > 1) {
      run = 1;
    }
  }
  const todayUtc = new Date().toISOString().slice(0, 10);
  const yesterdayUtc = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  let currentStreak = 0;
  const lastDate = dates[dates.length - 1];
  if (lastDate === todayUtc || lastDate === yesterdayUtc) {
    currentStreak = 1;
    for (let i = dates.length - 2; i >= 0; i -= 1) {
      const prev = Date.parse(`${dates[i]}T00:00:00Z`);
      const curr = Date.parse(`${dates[i + 1]}T00:00:00Z`);
      if (Math.round((curr - prev) / 86400000) === 1) {
        currentStreak += 1;
      } else {
        break;
      }
    }
  }
  return { currentStreak, maxStreak, activeDays: dates.length };
}

function verdictLabel(verdict) {
  if (!verdict) return 'PENDING';
  const map = {
    OK: 'AC',
    WRONG_ANSWER: 'WA',
    TIME_LIMIT_EXCEEDED: 'TLE',
    MEMORY_LIMIT_EXCEEDED: 'MLE',
    RUNTIME_ERROR: 'RE',
    COMPILATION_ERROR: 'CE',
    CHALLENGED: 'HACKED',
    SKIPPED: 'SKIPPED',
    PARTIAL: 'PARTIAL',
    TESTING: 'TESTING',
    IDLENESS_LIMIT_EXCEEDED: 'ILE',
  };
  return map[verdict] || verdict;
}

async function cfRequest(endpoint, customTimeoutMs = cfg.timeoutMs) {
  const url = `${API_BASE}/${endpoint}`;
  return enqueuePlatformRequest('codeforces', cfg.minSpacingMs, async () => {
    const res = await fetchWithTimeout(
      url,
      {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'CompetitiveProgrammingComparison/1.0',
        },
      },
      customTimeoutMs
    );

    if (res.status === 429 || res.status === 503) {
      throw new PlatformError('Codeforces rate limit or service busy. Please retry shortly.', 'RATE_LIMITED', res.status, true);
    }

    let json = null;
    try {
      json = await res.json();
    } catch {
      throw new PlatformError(`Codeforces returned non-JSON response (HTTP ${res.status})`, 'HTTP_ERROR', res.status, res.status >= 500);
    }

    if (json?.status !== 'OK') {
      const comment = json?.comment || `HTTP ${res.status}`;
      if (/not found/i.test(comment)) {
        throw new PlatformError(`Codeforces handle not found: ${comment}`, 'NOT_FOUND', 404, false);
      }
      if (/call limit/i.test(comment)) {
        throw new PlatformError('Codeforces API call limit exceeded. Retrying later.', 'RATE_LIMITED', 429, true);
      }
      throw new PlatformError(comment, 'API_ERROR', res.status, res.status >= 500);
    }
    return json.result;
  });
}

export async function fetchCodeforcesProfile(rawHandle) {
  const handle = rawHandle.trim();
  const fetchedAt = new Date().toISOString();

  const users = await cfRequest(`user.info?handles=${encodeURIComponent(handle)}`);
  const user = users?.[0];
  if (!user) {
    throw new PlatformError(`Codeforces user "${handle}" not found`, 'NOT_FOUND', 404, false);
  }

  let ratingHistory = [];
  let ratingError = null;
  try {
    ratingHistory = await cfRequest(`user.rating?handle=${encodeURIComponent(user.handle)}`);
  } catch (err) {
    ratingError = err.message;
  }

  let rawSubmissions = [];
  let submissionsError = null;
  try {
    rawSubmissions = await cfRequest(
      `user.status?handle=${encodeURIComponent(user.handle)}&from=1&count=${cfg.maxSubmissionsForAnalytics}`
    );
  } catch (err) {
    submissionsError = err.message;
  }

  // Track unique problems, tags, difficulty, languages, verdicts, activity calendar
  const solvedProblemKeys = new Set();
  const attemptedProblemKeys = new Set();
  const difficultySolved = { easy: 0, medium: 0, hard: 0, unrated: 0 };
  const ratingBuckets = {};
  const topicMap = new Map();
  const topicProblemAttempted = new Map();
  const topicProblemSolved = new Map();
  const languageMap = new Map();
  const verdictMap = new Map();
  const activityCalendar = {};
  const contestSolvedFromSubs = new Map();
  let acceptedSubs = 0;

  for (const sub of rawSubmissions) {
    const p = sub.problem || {};
    const pKey = `${p.contestId || 'x'}-${p.index || p.name}`;
    const isAC = sub.verdict === 'OK';
    if (isAC) acceptedSubs += 1;

    const vLabel = verdictLabel(sub.verdict);
    verdictMap.set(vLabel, (verdictMap.get(vLabel) || 0) + 1);

    const lang = sub.programmingLanguage || 'Unknown';
    const langEntry = languageMap.get(lang) || { name: lang, count: 0, accepted: 0 };
    langEntry.count += 1;
    if (isAC) langEntry.accepted += 1;
    languageMap.set(lang, langEntry);

    if (sub.creationTimeSeconds) {
      const dateKey = new Date(sub.creationTimeSeconds * 1000).toISOString().slice(0, 10);
      activityCalendar[dateKey] = (activityCalendar[dateKey] || 0) + 1;
    }

    if (sub.author?.participantType === 'CONTESTANT' && sub.contestId && isAC) {
      const cSet = contestSolvedFromSubs.get(sub.contestId) || new Set();
      cSet.add(p.index || p.name);
      contestSolvedFromSubs.set(sub.contestId, cSet);
    }

    const firstAttemptForProblem = !attemptedProblemKeys.has(pKey);
    attemptedProblemKeys.add(pKey);

    const firstSolveForProblem = isAC && !solvedProblemKeys.has(pKey);
    if (firstSolveForProblem) {
      solvedProblemKeys.add(pKey);
      if (typeof p.rating === 'number') {
        if (p.rating < 1200) difficultySolved.easy += 1;
        else if (p.rating < 1900) difficultySolved.medium += 1;
        else difficultySolved.hard += 1;
        const bucket = `${p.rating}`;
        ratingBuckets[bucket] = (ratingBuckets[bucket] || 0) + 1;
      } else {
        difficultySolved.unrated += 1;
      }
    }

    const tags = Array.isArray(p.tags) ? p.tags : [];
    for (const tag of tags) {
      if (!topicMap.has(tag)) {
        topicMap.set(tag, { tag, solved: 0, attempted: 0, submissions: 0, acceptedSubmissions: 0 });
        topicProblemAttempted.set(tag, new Set());
        topicProblemSolved.set(tag, new Set());
      }
      const t = topicMap.get(tag);
      t.submissions += 1;
      if (isAC) t.acceptedSubmissions += 1;
      if (firstAttemptForProblem || !topicProblemAttempted.get(tag).has(pKey)) {
        topicProblemAttempted.get(tag).add(pKey);
        t.attempted = topicProblemAttempted.get(tag).size;
      }
      if (isAC && !topicProblemSolved.get(tag).has(pKey)) {
        topicProblemSolved.get(tag).add(pKey);
        t.solved = topicProblemSolved.get(tag).size;
      }
    }
  }

  const topics = Array.from(topicMap.values())
    .map((t) => ({
      ...t,
      unsolved: Math.max(0, t.attempted - t.solved),
      solveRate: t.attempted > 0 ? Number(((t.solved / t.attempted) * 100).toFixed(1)) : null,
      acceptanceRate: t.submissions > 0 ? Number(((t.acceptedSubmissions / t.submissions) * 100).toFixed(1)) : null,
    }))
    .sort((a, b) => b.solved - a.solved);

  const languages = Array.from(languageMap.values()).sort((a, b) => b.count - a.count);
  const verdicts = Array.from(verdictMap.entries())
    .map(([verdict, count]) => ({ verdict, count }))
    .sort((a, b) => b.count - a.count);

  const contests = (ratingHistory || []).map((c) => {
    const delta = typeof c.newRating === 'number' && typeof c.oldRating === 'number'
      ? c.newRating - c.oldRating
      : null;
    const solvedSet = contestSolvedFromSubs.get(c.contestId);
    return {
      platform: 'codeforces',
      contestId: String(c.contestId),
      numericContestId: c.contestId,
      name: c.contestName,
      date: c.ratingUpdateTimeSeconds ? new Date(c.ratingUpdateTimeSeconds * 1000).toISOString() : null,
      rank: c.rank ?? null,
      score: null,
      oldRating: c.oldRating ?? null,
      newRating: c.newRating ?? null,
      delta,
      problemsSolved: solvedSet ? solvedSet.size : null,
      totalProblems: null,
      finishTimeSeconds: null,
      url: `https://codeforces.com/contest/${c.contestId}`,
      standingsUrl: `https://codeforces.com/contest/${c.contestId}/standings`,
    };
  });

  const bestContestRank = contests.length > 0
    ? Math.min(...contests.map((c) => c.rank).filter((r) => typeof r === 'number'))
    : null;

  // Build concise milestones strictly from public rating history
  const milestones = [];
  if (typeof user.maxRating === 'number') {
    const peakContest = contests.find((c) => c.newRating === user.maxRating);
    milestones.push({
      type: 'peak_rating',
      label: `Peak Rating ${user.maxRating} (${titleCaseRank(user.maxRank) || cfTitleFromRating(user.maxRating)})`,
      date: peakContest?.date || null,
      detail: peakContest ? peakContest.name : 'From Codeforces profile',
    });
  }
  if (bestContestRank !== null && Number.isFinite(bestContestRank)) {
    const bestContest = contests.find((c) => c.rank === bestContestRank);
    milestones.push({
      type: 'best_rank',
      label: `Best Contest Rank #${bestContestRank}`,
      date: bestContest?.date || null,
      detail: bestContest?.name || null,
    });
  }
  // Rank promotions in history
  let prevTitle = null;
  const promotions = [];
  for (const c of contests) {
    const title = cfTitleFromRating(c.newRating);
    if (prevTitle && title !== prevTitle && c.delta > 0) {
      const rankOrder = [
        'Newbie', 'Pupil', 'Specialist', 'Expert', 'Candidate Master',
        'Master', 'International Master', 'Grandmaster',
        'International Grandmaster', 'Legendary Grandmaster',
      ];
      if (rankOrder.indexOf(title) > rankOrder.indexOf(prevTitle)) {
        promotions.push({
          type: 'promotion',
          label: `Reached ${title}`,
          date: c.date,
          detail: `${c.name} (${c.newRating})`,
        });
      }
    }
    prevTitle = title;
  }
  milestones.push(...promotions.slice(-4).reverse());

  const recentSubmissions = rawSubmissions.slice(0, cfg.maxSubmissionsForHistory).map((sub) => {
    const p = sub.problem || {};
    return {
      id: String(sub.id),
      platform: 'codeforces',
      contestId: sub.contestId ? String(sub.contestId) : null,
      problemId: p.index ? `${p.contestId || ''}${p.index}` : (p.name || '—'),
      problemIndex: p.index || null,
      problemName: p.name || 'Unknown Problem',
      problemRating: typeof p.rating === 'number' ? p.rating : null,
      tags: Array.isArray(p.tags) ? p.tags : [],
      verdict: verdictLabel(sub.verdict),
      rawVerdict: sub.verdict || null,
      language: sub.programmingLanguage || 'Unknown',
      timestamp: sub.creationTimeSeconds ? new Date(sub.creationTimeSeconds * 1000).toISOString() : null,
      participantType: sub.author?.participantType || null,
      timeConsumedMs: typeof sub.timeConsumedMillis === 'number' ? sub.timeConsumedMillis : null,
      memoryConsumedBytes: typeof sub.memoryConsumedBytes === 'number' ? sub.memoryConsumedBytes : null,
      passedTestCount: typeof sub.passedTestCount === 'number' ? sub.passedTestCount : null,
      submissionUrl: buildSubmissionUrl(sub.contestId, sub.id),
      problemUrl: buildProblemUrl(p.contestId, p.index),
      codeAvailablePublicly: true,
    };
  });

  const streaks = computeStreaks(activityCalendar);
  const partialWarnings = [];
  if (ratingError) partialWarnings.push(`Rating history unavailable: ${ratingError}`);
  if (submissionsError) partialWarnings.push(`Submissions unavailable: ${submissionsError}`);
  if (rawSubmissions.length === cfg.maxSubmissionsForAnalytics) {
    partialWarnings.push(`Problem/topic/streak metrics cover the latest ${cfg.maxSubmissionsForAnalytics} public submissions.`);
  }

  return {
    platform: 'codeforces',
    handle: user.handle,
    displayName: [user.firstName, user.lastName].filter(Boolean).join(' ') || user.handle,
    avatar: user.titlePhoto && !user.titlePhoto.includes('no-title') ? user.titlePhoto : null,
    country: user.country || null,
    organization: user.organization || null,
    profileUrl: cfg.profileUrlTemplate.replace('{handle}', encodeURIComponent(user.handle)),
    source: cfg.sourceName,
    sourceUrl: cfg.sourceUrl,
    fetchedAt,
    rating: typeof user.rating === 'number' ? user.rating : null,
    maxRating: typeof user.maxRating === 'number' ? user.maxRating : null,
    rankTitle: titleCaseRank(user.rank) || cfTitleFromRating(user.rating),
    maxRankTitle: titleCaseRank(user.maxRank) || cfTitleFromRating(user.maxRating),
    division: cfDivisionFromRating(user.rating),
    tier: titleCaseRank(user.rank) || cfTitleFromRating(user.rating),
    ranks: {
      globalRank: null, // Not exposed directly by user.info
      globalRankLabel: 'Global Rank (not in API)',
      countryRank: null,
      countryRankLabel: 'Country Rank (not in API)',
      bestContestRank: Number.isFinite(bestContestRank) ? bestContestRank : null,
      bestContestRankLabel: 'Best Contest Rank',
      topPercentage: null,
      contribution: typeof user.contribution === 'number' ? user.contribution : null,
    },
    problems: {
      solved: rawSubmissions.length > 0 ? solvedProblemKeys.size : null,
      attempted: rawSubmissions.length > 0 ? attemptedProblemKeys.size : null,
      totalSubmissionsSampled: rawSubmissions.length,
      acceptedSubmissionsSampled: acceptedSubs,
      acceptanceRate: rawSubmissions.length > 0 ? Number(((acceptedSubs / rawSubmissions.length) * 100).toFixed(1)) : null,
      difficulty: rawSubmissions.length > 0
        ? {
            easy: difficultySolved.easy,
            medium: difficultySolved.medium,
            hard: difficultySolved.hard,
            unrated: difficultySolved.unrated,
            labels: { easy: '<1200', medium: '1200–1899', hard: '≥1900', unrated: 'Unrated' },
          }
        : null,
      ratingBuckets,
      sampleNote: rawSubmissions.length === cfg.maxSubmissionsForAnalytics
        ? `Based on latest ${cfg.maxSubmissionsForAnalytics} submissions`
        : 'Based on all returned public submissions',
    },
    topics,
    topicsAvailable: topics.length > 0,
    topicsIncludeAttempts: true,
    languages,
    verdicts,
    contestsAttended: contests.length,
    contests,
    recentSubmissions,
    activityCalendar,
    streaks: {
      currentStreak: rawSubmissions.length > 0 ? streaks.currentStreak : null,
      maxStreak: rawSubmissions.length > 0 ? streaks.maxStreak : null,
      activeDays: rawSubmissions.length > 0 ? streaks.activeDays : null,
      note: `Computed from latest ${rawSubmissions.length} public submissions`,
    },
    milestones,
    unavailableMetrics: [
      'Global overall rank (not returned by Codeforces user.info)',
      'Country overall rank (not returned by Codeforces user.info)',
      ...(rawSubmissions.length === cfg.maxSubmissionsForAnalytics
        ? [`Lifetime solved count beyond the latest ${cfg.maxSubmissionsForAnalytics} submissions`]
        : []),
    ],
    warnings: partialWarnings,
  };
}

/**
 * Fetches side-by-side Codeforces contest standings for a given contest and list of handles.
 */
export async function fetchCodeforcesContestStandings(contestId, handles = []) {
  const numericId = Number(contestId);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    throw new PlatformError('Invalid Codeforces contest ID', 'INVALID_INPUT', 400, false);
  }
  const cleanHandles = [...new Set(handles.map((h) => h.trim()).filter(Boolean))];
  if (cleanHandles.length === 0) {
    throw new PlatformError('At least one Codeforces handle is required', 'INVALID_INPUT', 400, false);
  }
  const handleSet = new Set(cleanHandles.map((h) => h.toLowerCase()));

  // Codeforces restricts non-admin contest.standings requests to ONLY contestId=<id>
  // with no extra query parameters; we filter for our participants server-side.
  const result = await cfRequest(`contest.standings?contestId=${numericId}`, 30000);
  const contest = result.contest || {};
  const problems = (result.problems || []).map((p) => ({
    index: p.index,
    name: p.name,
    rating: typeof p.rating === 'number' ? p.rating : null,
    points: typeof p.points === 'number' ? p.points : null,
    tags: Array.isArray(p.tags) ? p.tags : [],
    url: buildProblemUrl(contest.id, p.index),
  }));

  const rows = (result.rows || [])
    .filter((row) => {
      const member = row.party?.members?.[0]?.handle || '';
      return handleSet.has(member.toLowerCase());
    })
    .map((row) => {
    const member = row.party?.members?.[0]?.handle || '';
    const problemResults = {};
    (row.problemResults || []).forEach((pr, idx) => {
      const prob = problems[idx];
      if (!prob) return;
      problemResults[prob.index] = {
        points: pr.points ?? 0,
        solved: (pr.points ?? 0) > 0,
        rejectedAttemptCount: pr.rejectedAttemptCount ?? 0,
        bestSubmissionTimeSeconds: typeof pr.bestSubmissionTimeSeconds === 'number' ? pr.bestSubmissionTimeSeconds : null,
        type: pr.type || 'FINAL',
      };
    });
    return {
      handle: member,
      participantType: row.party?.participantType || 'CONTESTANT',
      rank: row.rank ?? null,
      points: row.points ?? null,
      penalty: row.penalty ?? null,
      successfulHackCount: row.successfulHackCount ?? 0,
      unsuccessfulHackCount: row.unsuccessfulHackCount ?? 0,
      problemResults,
    };
  });

  return {
    platform: 'codeforces',
    contestId: String(contest.id || numericId),
    name: contest.name || `Contest ${numericId}`,
    type: contest.type || null,
    phase: contest.phase || null,
    startTime: contest.startTimeSeconds ? new Date(contest.startTimeSeconds * 1000).toISOString() : null,
    durationSeconds: contest.durationSeconds ?? null,
    url: `https://codeforces.com/contest/${numericId}`,
    standingsUrl: `https://codeforces.com/contest/${numericId}/standings`,
    problems,
    rows,
    source: cfg.sourceName,
    fetchedAt: new Date().toISOString(),
  };
}
