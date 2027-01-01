import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeContestConsistency,
  classifyTopicStrengths,
  computeSummaryScore,
  buildCompetitorReport,
  buildContestIndex,
  buildSubmissionIndex,
} from '../server/analytics.js';
import { parseCodechefHtml, extractEmbeddedJsonArray } from '../server/platforms/codechef.js';

test('computeContestConsistency calculates deltas, trend, and steady label accurately', () => {
  const contests = [
    { delta: 20, rank: 100 },
    { delta: 15, rank: 80 },
    { delta: -10, rank: 150 },
    { delta: 30, rank: 60 },
    { delta: 10, rank: 90 },
  ];
  const res = computeContestConsistency(contests);
  assert.equal(res.ratedCount, 5);
  assert.equal(res.positiveDeltas, 4);
  assert.equal(res.negativeDeltas, 1);
  assert.equal(res.bestRank, 60);
  assert.equal(res.worstRank, 150);
  assert.equal(res.recentTrend, 65);
  assert.equal(res.consistencyLabel, 'Very Steady');
});

test('computeContestConsistency handles empty or unrated history', () => {
  const res = computeContestConsistency([]);
  assert.equal(res.consistencyLabel, 'Insufficient data');
  assert.equal(res.avgDelta, null);
});

test('classifyTopicStrengths distinguishes Codeforces (with attempts) vs LeetCode (solved only)', () => {
  const cf = classifyTopicStrengths({
    topicsIncludeAttempts: true,
    topics: [
      { tag: 'dp', solved: 8, attempted: 10, unsolved: 2, solveRate: 80 },
      { tag: 'greedy', solved: 10, attempted: 10, unsolved: 0, solveRate: 100 },
      { tag: 'graphs', solved: 2, attempted: 5, unsolved: 3, solveRate: 40 },
    ],
  });
  assert.equal(cf.strong[0].tag, 'greedy');
  assert.equal(cf.weak[0].tag, 'graphs');

  const lc = classifyTopicStrengths({
    topicsIncludeAttempts: false,
    topics: [
      { tag: 'Array', solved: 120, attempted: null },
      { tag: 'Trie', solved: 3, attempted: null },
    ],
  });
  assert.equal(lc.strong[0].tag, 'Array');
  assert.equal(lc.weak[0].tag, 'Trie');
  assert.match(lc.note, /only exposes solved counts/i);
});

test('computeSummaryScore re-normalizes weights when some metrics are missing', () => {
  const score = computeSummaryScore({
    codeforces: {
      data: { rating: 1750, problems: { solved: 300 }, contestsAttended: 30 },
    },
    leetcode: {
      data: { rating: 1600, problems: { solved: null }, contestsAttended: null },
    },
    codechef: { data: null },
  });
  assert.equal(score.platformsIncluded, 2);
  assert.equal(score.breakdown.codeforces.score, 50);
  assert.equal(score.breakdown.leetcode.score, 50);
  assert.equal(score.breakdown.leetcode.weightReNormalized, true);
  assert.equal(score.breakdown.codechef, null);
  assert.equal(score.overall, 50);
});

test('buildCompetitorReport highlights edges and incomplete data explicitly', () => {
  const me = {
    id: 'me',
    name: 'Me',
    isMe: true,
    platforms: {
      codeforces: {
        status: 'ok',
        data: {
          rating: 1600,
          maxRating: 1650,
          problems: { solved: 200 },
          contestsAttended: 20,
          topicsAvailable: true,
          topics: [{ tag: 'dp', solved: 20 }, { tag: 'greedy', solved: 40 }],
          contests: [{ delta: 20, rank: 1000 }],
        },
      },
      leetcode: { status: 'unconfigured', data: null },
      codechef: { status: 'unconfigured', data: null },
    },
  };
  const rival = {
    id: 'r1',
    name: 'Rival',
    isMe: false,
    platforms: {
      codeforces: {
        status: 'ok',
        data: {
          rating: 1900,
          maxRating: 1950,
          problems: { solved: 180 },
          contestsAttended: 35,
          topicsAvailable: true,
          topics: [{ tag: 'dp', solved: 50 }, { tag: 'greedy', solved: 25 }],
          contests: [{ delta: 40, rank: 400 }],
        },
      },
      leetcode: { status: 'unconfigured', data: null },
      codechef: { status: 'unconfigured', data: null },
    },
  };
  const report = buildCompetitorReport(me, rival);
  assert.ok(report.themAhead.some((x) => x.includes('Codeforces rating: 300 pts')));
  assert.ok(report.meAhead.some((x) => x.includes('Codeforces solved (sampled): 20 problems')));
  assert.ok(report.incompleteData.some((x) => x.startsWith('LeetCode:')));
  assert.ok(report.incompleteData.some((x) => x.startsWith('CodeChef:')));
});

test('extractEmbeddedJsonArray and parseCodechefHtml extract public fields cleanly', () => {
  const sampleHtml = `
    <html>
      <head><title>Sample User | CodeChef</title></head>
      <body>
        <div class="user-details-container">
          <header><h1 class="h2-style">Sample Coder</h1></header>
        </div>
        <span class="user-country-name">India</span>
        <div class="rating-header">
          <div class="rating-number">1842</div>
          <span class="rating-star">★★★★</span>
          <small>(Highest Rating 1910)</small>
        </div>
        <div class="rating-ranks">
          <ul>
            <li><a href="#"><strong>12345</strong></a> Global Rank</li>
            <li><a href="#"><strong>987</strong></a> Country Rank</li>
          </ul>
        </div>
        <section class="rating-data-section problems-solved">
          <h3>Total Problems Solved: 312</h3>
        </section>
        <script>
          var all_rating = [{"code":"START100","name":"Starters 100","rating":"1790","rank":"2100","end_date":"2026-08-01 22:00:00"},{"code":"START101","name":"Starters 101","rating":"1842","rank":"1400","end_date":"2026-08-08 22:00:00"}];
          var userDailySubmissionsStats = [{"date":"2026-08-08","value":5}];
        </script>
      </body>
    </html>
  `;
  const arr = extractEmbeddedJsonArray(sampleHtml, ['all_rating']);
  assert.equal(arr.length, 2);

  const parsed = parseCodechefHtml(sampleHtml, 'sample_coder', '2026-08-09T00:00:00.000Z');
  assert.equal(parsed.rating, 1842);
  assert.equal(parsed.maxRating, 1910);
  assert.equal(parsed.tier, '4★');
  assert.equal(parsed.division, 'Div 2');
  assert.equal(parsed.ranks.globalRank, 12345);
  assert.equal(parsed.ranks.countryRank, 987);
  assert.equal(parsed.problems.solved, 312);
  assert.equal(parsed.contests.length, 2);
  assert.equal(parsed.contests[1].delta, 52);
  assert.equal(parsed.topicsAvailable, false);
  assert.equal(parsed.problems.difficulty, null);
  assert.equal(parsed.activityCalendar['2026-08-08'], 5);
});

test('buildContestIndex and buildSubmissionIndex aggregate shared contests cleanly', () => {
  const participants = [
    {
      id: 'me',
      name: 'Me',
      isMe: true,
      platforms: {
        codeforces: {
          data: {
            handle: 'me_cf',
            contests: [{ contestId: '2000', name: 'CF Round 2000', date: '2026-09-01T14:35:00Z', rank: 500, delta: 25, newRating: 1625, oldRating: 1600, url: 'https://codeforces.com/contest/2000' }],
            recentSubmissions: [{ id: '1', platform: 'codeforces', problemName: 'A', verdict: 'AC', timestamp: '2026-09-01T14:40:00Z' }],
          },
        },
      },
    },
    {
      id: 'c1',
      name: 'Alex',
      isMe: false,
      platforms: {
        codeforces: {
          data: {
            handle: 'alex_cf',
            contests: [{ contestId: '2000', name: 'CF Round 2000', date: '2026-09-01T14:35:00Z', rank: 200, delta: 60, newRating: 1860, oldRating: 1800, url: 'https://codeforces.com/contest/2000' }],
            recentSubmissions: [{ id: '2', platform: 'codeforces', problemName: 'B', verdict: 'WA', timestamp: '2026-09-01T14:50:00Z' }],
          },
        },
      },
    },
  ];
  const contests = buildContestIndex(participants);
  assert.equal(contests.length, 1);
  assert.equal(contests[0].sharedCount, 2);
  const subs = buildSubmissionIndex(participants);
  assert.equal(subs.length, 2);
  assert.equal(subs[0].participantName, 'Alex');
});
