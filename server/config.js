import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const ROOT_DIR = path.resolve(__dirname, '..');
export const DATA_DIR = path.join(ROOT_DIR, 'data');
export const PROFILES_PATH = path.join(DATA_DIR, 'profiles.json');
export const CACHE_PATH = path.join(DATA_DIR, 'cache.json');
export const DIST_DIR = path.join(ROOT_DIR, 'dist');

export const PORT = Number(process.env.PORT || 3001);

export const PLATFORMS = ['codeforces', 'leetcode', 'codechef'];

export const PLATFORM_CONFIG = {
  codeforces: {
    id: 'codeforces',
    name: 'Codeforces',
    shortName: 'CF',
    color: '#3B82F6',
    sourceName: 'Codeforces Official Public API',
    sourceUrl: 'https://codeforces.com/apiHelp',
    profileUrlTemplate: 'https://codeforces.com/profile/{handle}',
    cacheTtlMs: 15 * 60 * 1000, // 15 minutes
    standingsTtlMs: 60 * 60 * 1000, // 1 hour
    minSpacingMs: 2100, // respects CF 1 req / 2 sec rule strictly
    maxSubmissionsForAnalytics: 1000,
    maxSubmissionsForHistory: 250,
    timeoutMs: 15000,
  },
  leetcode: {
    id: 'leetcode',
    name: 'LeetCode',
    shortName: 'LC',
    color: '#EAB308',
    sourceName: 'LeetCode Public GraphQL Endpoint',
    sourceUrl: 'https://leetcode.com/graphql',
    profileUrlTemplate: 'https://leetcode.com/u/{handle}/',
    cacheTtlMs: 20 * 60 * 1000, // 20 minutes
    minSpacingMs: 900,
    timeoutMs: 15000,
  },
  codechef: {
    id: 'codechef',
    name: 'CodeChef',
    shortName: 'CC',
    color: '#D97757',
    sourceName: 'CodeChef Public Profile Page',
    sourceUrl: 'https://www.codechef.com/users/{handle}',
    profileUrlTemplate: 'https://www.codechef.com/users/{handle}',
    cacheTtlMs: 30 * 60 * 1000, // 30 minutes
    minSpacingMs: 1500,
    timeoutMs: 15000,
  },
};

export const DATA_AVAILABILITY_MATRIX = [
  {
    metric: 'Current rating, title / tier & division',
    codeforces: { status: 'supported', note: 'From user.info (division mapped from official CF rating thresholds)' },
    leetcode: { status: 'supported', note: 'Contest rating & Knight/Guardian badge from userContestRanking' },
    codechef: { status: 'supported', note: 'Rating, stars (1★–7★), and official division from public profile' },
  },
  {
    metric: 'Maximum rating & peak rank',
    codeforces: { status: 'supported', note: 'maxRating and maxRank from user.info; best contest rank from user.rating' },
    leetcode: { status: 'partial', note: 'Peak contest rating & best rank derived from attended contest history' },
    codechef: { status: 'partial', note: 'Highest rating parsed from profile; best contest rank from rating history' },
  },
  {
    metric: 'Global & country rank',
    codeforces: { status: 'unavailable', note: 'Not returned directly by user.info; contest-specific rank is shown instead' },
    leetcode: { status: 'partial', note: 'Global problem-solving & contest ranks available; country rank unavailable' },
    codechef: { status: 'supported', note: 'Global rank and country rank parsed from profile page' },
  },
  {
    metric: 'Problems solved by difficulty',
    codeforces: { status: 'supported', note: 'Grouped from problem.rating in up to 1,000 recent public submissions' },
    leetcode: { status: 'supported', note: 'Exact Easy / Medium / Hard / Total counts via submitStatsGlobal' },
    codechef: { status: 'unavailable', note: 'Only total problems solved is exposed on public profile HTML' },
  },
  {
    metric: 'Problems attempted & acceptance rate',
    codeforces: { status: 'supported', note: 'Exact unique attempted problems & verdict rate from fetched submissions' },
    leetcode: { status: 'partial', note: 'Submission-level AC rate available; unique unsolved attempted count unavailable' },
    codechef: { status: 'unavailable', note: 'No public unauthenticated API exposes attempt counts or verdicts' },
  },
  {
    metric: 'Topic / tag breakdown',
    codeforces: { status: 'supported', note: 'Solved & attempted counts per tag from fetched submissions' },
    leetcode: { status: 'partial', note: 'Solved counts per tag (fundamental/intermediate/advanced); no attempted counts' },
    codechef: { status: 'unavailable', note: 'Not exposed on public profile HTML' },
  },
  {
    metric: 'Contest rating history & deltas',
    codeforces: { status: 'supported', note: 'Complete history from user.rating' },
    leetcode: { status: 'supported', note: 'Attended contests from userContestRankingHistory' },
    codechef: { status: 'supported', note: 'Parsed from embedded rating history script on public profile' },
  },
  {
    metric: 'Contest problem-by-problem results & solve time',
    codeforces: { status: 'supported', note: 'On-demand via official contest.standings API for shared contests' },
    leetcode: { status: 'partial', note: 'Solved/total count and finish time available; per-problem solve times unavailable' },
    codechef: { status: 'unavailable', note: 'No public unauthenticated endpoint exposes per-problem contest results' },
  },
  {
    metric: 'Recent submissions, verdicts & languages',
    codeforces: { status: 'supported', note: 'Up to 1,000 recent submissions from user.status (250 listed in history)' },
    leetcode: { status: 'partial', note: 'Up to 20 most recent submissions from recentSubmissionList' },
    codechef: { status: 'unavailable', note: 'Full submission table is not exposed without authenticated access' },
  },
  {
    metric: 'Public submission / code page links',
    codeforces: { status: 'supported', note: 'Direct public link to codeforces.com submission page (code not copied)' },
    leetcode: { status: 'partial', note: 'Links to problem submission URL (LeetCode keeps code private to owner)' },
    codechef: { status: 'unavailable', note: 'No public submission IDs exposed on profile page' },
  },
  {
    metric: 'Activity heatmap & streaks',
    codeforces: { status: 'supported', note: 'Computed from timestamps of up to 1,000 recent public submissions' },
    leetcode: { status: 'supported', note: 'Official userCalendar streak, totalActiveDays, and submissionCalendar' },
    codechef: { status: 'partial', note: 'Parsed when heatMapData / userDailySubmissionsStats is present in HTML' },
  },
];

export const DEFAULT_PROFILES = {
  isSample: false,
  updatedAt: null,
  me: {
    id: 'me',
    name: 'Me',
    isMe: true,
    handles: {
      leetcode: '',
      codechef: '',
      codeforces: '',
    },
  },
  competitors: [],
};

/**
 * Optional well-known public profiles so users can test live multi-platform
 * fetching immediately before typing their own handles.
 * Never contains fabricated metrics — everything is fetched live from public APIs.
 */
export const SAMPLE_PROFILES = {
  isSample: true,
  me: {
    id: 'me',
    name: 'Me (Sample: neal_wu)',
    isMe: true,
    handles: {
      leetcode: 'neal_wu',
      codechef: 'gennady.korotkevich',
      codeforces: 'tourist',
    },
  },
  competitors: [
    {
      id: 'sample-benq',
      name: 'Benq (Sample)',
      isMe: false,
      handles: {
        leetcode: 'lee215',
        codechef: 'uwi',
        codeforces: 'Benq',
      },
    },
    {
      id: 'sample-jiangly',
      name: 'jiangly (Sample)',
      isMe: false,
      handles: {
        leetcode: 'uwi',
        codechef: 'ksun48',
        codeforces: 'jiangly',
      },
    },
  ],
};
