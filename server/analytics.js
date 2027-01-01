/**
 * Pure analytics functions for competitive programming comparison.
 * Never invents missing stats — every insight is derived strictly from
 * fetched public data and explicitly calls out incomplete coverage.
 */

export function computeContestConsistency(contests = []) {
  const valid = contests.filter((c) => typeof c.delta === 'number');
  if (valid.length === 0) {
    return {
      ratedCount: contests.length,
      positiveDeltas: null,
      negativeDeltas: null,
      avgDelta: null,
      stdDevDelta: null,
      avgRank: null,
      bestRank: null,
      worstRank: null,
      recentTrend: null,
      consistencyLabel: 'Insufficient data',
    };
  }

  const deltas = valid.map((c) => c.delta);
  const mean = deltas.reduce((s, d) => s + d, 0) / deltas.length;
  const variance = deltas.reduce((s, d) => s + (d - mean) ** 2, 0) / deltas.length;
  const stdDev = Math.sqrt(variance);
  const positiveDeltas = deltas.filter((d) => d > 0).length;
  const negativeDeltas = deltas.filter((d) => d < 0).length;

  const ranks = contests.map((c) => c.rank).filter((r) => typeof r === 'number' && r > 0);
  const avgRank = ranks.length > 0 ? Math.round(ranks.reduce((s, r) => s + r, 0) / ranks.length) : null;
  const bestRank = ranks.length > 0 ? Math.min(...ranks) : null;
  const worstRank = ranks.length > 0 ? Math.max(...ranks) : null;

  const recent5 = valid.slice(-5);
  const recentTrend = recent5.length > 0
    ? Math.round(recent5.reduce((s, c) => s + c.delta, 0))
    : null;

  let consistencyLabel = 'Moderate';
  if (stdDev < 45) consistencyLabel = 'Very Steady';
  else if (stdDev < 80) consistencyLabel = 'Consistent';
  else if (stdDev > 130) consistencyLabel = 'Volatile';

  return {
    ratedCount: contests.length,
    positiveDeltas,
    negativeDeltas,
    avgDelta: Number(mean.toFixed(1)),
    stdDevDelta: Number(stdDev.toFixed(1)),
    avgRank,
    bestRank,
    worstRank,
    recentTrend,
    consistencyLabel,
  };
}

export function classifyTopicStrengths(platformData) {
  if (!platformData?.topics?.length) {
    return { strong: [], weak: [], note: 'Topic/tag data is not publicly available for this platform.' };
  }

  const topics = platformData.topics;
  if (platformData.topicsIncludeAttempts) {
    // Codeforces: has solved, attempted, solveRate
    const qualified = topics.filter((t) => t.attempted >= 3);
    const strong = [...qualified]
      .sort((a, b) => (b.solveRate - a.solveRate) || (b.solved - a.solved))
      .slice(0, 6);
    const weak = [...qualified]
      .filter((t) => t.unsolved > 0 || t.solveRate < 85)
      .sort((a, b) => (a.solveRate - b.solveRate) || (b.unsolved - a.unsolved))
      .slice(0, 6);
    return {
      strong,
      weak,
      note: 'Ranked by solve rate (solved ÷ attempted) among tags with ≥ 3 attempted problems.',
    };
  }

  // LeetCode: only solved counts per tag (no attempt count)
  const strong = [...topics].sort((a, b) => b.solved - a.solved).slice(0, 6);
  const weak = [...topics]
    .filter((t) => t.solved > 0)
    .sort((a, b) => a.solved - b.solved)
    .slice(0, 6);
  return {
    strong,
    weak,
    note: 'LeetCode only exposes solved counts per tag (not attempts), so strong/weak lists reflect highest vs lowest solved coverage.',
  };
}

/**
 * Optional transparent Summary Score (0–100 scale per available platform).
 * Formula:
 *   Normalized Rating (55%): clamp(rating / maxBench * 100, 0, 100)
 *     - CF bench: 3500, LC bench: 3200, CC bench: 3000
 *   Solved Volume (25%): clamp(solved / solvedBench * 100, 0, 100)
 *     - CF bench: 600 (sampled), LC bench: 1500, CC bench: 1000
 *   Contest Participation (20%): clamp(contests / 60 * 100, 0, 100)
 * When a metric is missing on a portal, weights are re-normalized over available components.
 * Overall score is the mean of available platform scores — portal ranks remain separate.
 */
export const SUMMARY_SCORE_BENCHMARKS = {
  codeforces: { rating: 3500, solved: 600, contests: 60 },
  leetcode: { rating: 3200, solved: 1500, contests: 60 },
  codechef: { rating: 3000, solved: 1000, contests: 60 },
};

export function computeSummaryScore(platformResults) {
  const breakdown = {};
  const scores = [];

  for (const platform of ['codeforces', 'leetcode', 'codechef']) {
    const res = platformResults?.[platform];
    const data = res?.data;
    if (!data) {
      breakdown[platform] = null;
      continue;
    }
    const bench = SUMMARY_SCORE_BENCHMARKS[platform];
    const parts = [];
    if (typeof data.rating === 'number') {
      parts.push({ key: 'rating', weight: 0.55, value: Math.min(100, (data.rating / bench.rating) * 100) });
    }
    if (typeof data.problems?.solved === 'number') {
      parts.push({ key: 'solved', weight: 0.25, value: Math.min(100, (data.problems.solved / bench.solved) * 100) });
    }
    if (typeof data.contestsAttended === 'number') {
      parts.push({ key: 'contests', weight: 0.20, value: Math.min(100, (data.contestsAttended / bench.contests) * 100) });
    }
    if (parts.length === 0) {
      breakdown[platform] = null;
      continue;
    }
    const totalWeight = parts.reduce((s, p) => s + p.weight, 0);
    const platformScore = parts.reduce((s, p) => s + (p.value * p.weight) / totalWeight, 0);
    const rounded = Number(platformScore.toFixed(1));
    breakdown[platform] = {
      score: rounded,
      componentsUsed: parts.map((p) => p.key),
      weightReNormalized: totalWeight < 0.999,
    };
    scores.push(rounded);
  }

  return {
    overall: scores.length > 0 ? Number((scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1)) : null,
    platformsIncluded: scores.length,
    breakdown,
  };
}

/**
 * Generates a concise, factual competitor comparison report strictly from displayed data.
 */
export function buildCompetitorReport(meParticipant, competitorParticipant) {
  const themAhead = [];
  const meAhead = [];
  const incompleteData = [];
  const platformComparisons = [];

  for (const platform of ['codeforces', 'leetcode', 'codechef']) {
    const label = platform === 'codeforces' ? 'Codeforces' : platform === 'leetcode' ? 'LeetCode' : 'CodeChef';
    const meRes = meParticipant?.platforms?.[platform];
    const thRes = competitorParticipant?.platforms?.[platform];
    const meData = meRes?.data;
    const thData = thRes?.data;

    if (!meData || !thData) {
      const missing = [];
      if (!meData) missing.push(`${meParticipant?.name || 'Me'} (${meRes?.status || 'unconfigured'})`);
      if (!thData) missing.push(`${competitorParticipant?.name || 'Competitor'} (${thRes?.status || 'unconfigured'})`);
      incompleteData.push(`${label}: comparison unavailable because data is missing for ${missing.join(' and ')}.`);
      continue;
    }

    const meCons = computeContestConsistency(meData.contests);
    const thCons = computeContestConsistency(thData.contests);

    const pComp = {
      platform,
      label,
      ratingDiff: (typeof thData.rating === 'number' && typeof meData.rating === 'number')
        ? thData.rating - meData.rating
        : null,
      maxRatingDiff: (typeof thData.maxRating === 'number' && typeof meData.maxRating === 'number')
        ? thData.maxRating - meData.maxRating
        : null,
      solvedDiff: (typeof thData.problems?.solved === 'number' && typeof meData.problems?.solved === 'number')
        ? thData.problems.solved - meData.problems.solved
        : null,
      contestsDiff: (typeof thData.contestsAttended === 'number' && typeof meData.contestsAttended === 'number')
        ? thData.contestsAttended - meData.contestsAttended
        : null,
      meConsistency: meCons,
      theirConsistency: thCons,
      topicEdges: { me: [], them: [] },
    };

    if (pComp.ratingDiff !== null && pComp.ratingDiff !== 0) {
      const msg = `${label} rating: ${Math.abs(pComp.ratingDiff)} pts (${thData.rating} vs ${meData.rating})`;
      if (pComp.ratingDiff > 0) themAhead.push(msg);
      else meAhead.push(msg);
    }

    if (pComp.solvedDiff !== null && pComp.solvedDiff !== 0) {
      const note = platform === 'codeforces' ? ' (sampled)' : '';
      const msg = `${label} solved${note}: ${Math.abs(pComp.solvedDiff)} problems (${thData.problems.solved} vs ${meData.problems.solved})`;
      if (pComp.solvedDiff > 0) themAhead.push(msg);
      else meAhead.push(msg);
    }

    if (pComp.contestsDiff !== null && pComp.contestsDiff !== 0) {
      const msg = `${label} contests attended: ${Math.abs(pComp.contestsDiff)} (${thData.contestsAttended} vs ${meData.contestsAttended})`;
      if (pComp.contestsDiff > 0) themAhead.push(msg);
      else meAhead.push(msg);
    }

    if (meCons.recentTrend !== null && thCons.recentTrend !== null && meCons.recentTrend !== thCons.recentTrend) {
      const diff = thCons.recentTrend - meCons.recentTrend;
      const msg = `${label} recent 5-contest delta: ${thCons.recentTrend >= 0 ? '+' : ''}${thCons.recentTrend} vs ${meCons.recentTrend >= 0 ? '+' : ''}${meCons.recentTrend}`;
      if (diff > 0) themAhead.push(msg);
      else meAhead.push(msg);
    }

    if (meCons.stdDevDelta !== null && thCons.stdDevDelta !== null && Math.abs(meCons.stdDevDelta - thCons.stdDevDelta) >= 10) {
      const msg = `${label} rating consistency (lower Δ std-dev): ${thCons.stdDevDelta} vs ${meCons.stdDevDelta}`;
      if (thCons.stdDevDelta < meCons.stdDevDelta) themAhead.push(msg);
      else meAhead.push(msg);
    }

    // Topic comparison on platforms with topic data
    if (meData.topics?.length && thData.topics?.length) {
      const meTopicMap = new Map(meData.topics.map((t) => [t.tag, t]));
      const thTopicMap = new Map(thData.topics.map((t) => [t.tag, t]));
      const commonTags = [...meTopicMap.keys()].filter((tag) => thTopicMap.has(tag));
      const deltas = commonTags.map((tag) => ({
        tag,
        diff: (thTopicMap.get(tag).solved || 0) - (meTopicMap.get(tag).solved || 0),
        theirs: thTopicMap.get(tag).solved || 0,
        mine: meTopicMap.get(tag).solved || 0,
      }));
      pComp.topicEdges.them = deltas
        .filter((d) => d.diff > 0)
        .sort((a, b) => b.diff - a.diff)
        .slice(0, 4);
      pComp.topicEdges.me = deltas
        .filter((d) => d.diff < 0)
        .sort((a, b) => a.diff - b.diff)
        .slice(0, 4);
    } else if (!meData.topicsAvailable || !thData.topicsAvailable) {
      incompleteData.push(`${label}: topic comparison unavailable on this platform.`);
    }

    platformComparisons.push(pComp);
  }

  return {
    competitorId: competitorParticipant?.id,
    competitorName: competitorParticipant?.name,
    themAhead,
    meAhead,
    incompleteData,
    platformComparisons,
  };
}

/**
 * Aggregates contests across all participants grouped by platform + contestId
 * so the Contest Comparison page can display side-by-side results immediately.
 */
export function buildContestIndex(participants) {
  const contestMap = new Map();

  for (const p of participants) {
    for (const platform of ['codeforces', 'leetcode', 'codechef']) {
      const pData = p.platforms?.[platform]?.data;
      if (!pData?.contests?.length) continue;

      for (const c of pData.contests) {
        const key = `${platform}:${c.contestId}`;
        if (!contestMap.has(key)) {
          contestMap.set(key, {
            key,
            platform,
            contestId: c.contestId,
            numericContestId: c.numericContestId || null,
            name: c.name,
            date: c.date,
            url: c.url,
            standingsUrl: c.standingsUrl || null,
            participants: {},
            sharedCount: 0,
          });
        }
        const entry = contestMap.get(key);
        if (!entry.date && c.date) entry.date = c.date;
        entry.participants[p.id] = {
          participantId: p.id,
          participantName: p.name,
          isMe: p.isMe,
          handle: pData.handle,
          rank: c.rank,
          score: c.score,
          oldRating: c.oldRating,
          newRating: c.newRating,
          delta: c.delta,
          problemsSolved: c.problemsSolved,
          totalProblems: c.totalProblems,
          finishTimeSeconds: c.finishTimeSeconds,
        };
      }
    }
  }

  const list = Array.from(contestMap.values()).map((c) => {
    c.sharedCount = Object.keys(c.participants).length;
    return c;
  });

  // Sort: newest first
  list.sort((a, b) => {
    const ta = a.date ? Date.parse(a.date) : 0;
    const tb = b.date ? Date.parse(b.date) : 0;
    return tb - ta;
  });

  return list;
}

/**
 * Aggregates recent submissions across all participants & platforms.
 * Never copies or stores source code — links strictly to public pages.
 */
export function buildSubmissionIndex(participants) {
  const all = [];
  for (const p of participants) {
    for (const platform of ['codeforces', 'leetcode', 'codechef']) {
      const pData = p.platforms?.[platform]?.data;
      if (!pData?.recentSubmissions?.length) continue;
      for (const s of pData.recentSubmissions) {
        all.push({
          ...s,
          participantId: p.id,
          participantName: p.name,
          isMe: p.isMe,
          handle: pData.handle,
        });
      }
    }
  }
  all.sort((a, b) => {
    const ta = a.timestamp ? Date.parse(a.timestamp) : 0;
    const tb = b.timestamp ? Date.parse(b.timestamp) : 0;
    return tb - ta;
  });
  return all;
}
