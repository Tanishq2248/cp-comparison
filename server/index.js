import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import {
  PORT,
  DIST_DIR,
  PLATFORMS,
  PLATFORM_CONFIG,
  DATA_AVAILABILITY_MATRIX,
  SAMPLE_PROFILES,
  DEFAULT_PROFILES,
} from './config.js';
import {
  getProfiles,
  saveProfiles,
  sanitizeProfile,
  getAllParticipants,
  getCachedProfile,
  setCachedProfile,
  getCachedStandings,
  setCachedStandings,
  isCacheFresh,
} from './store.js';
import { fetchCodeforcesProfile, fetchCodeforcesContestStandings } from './platforms/codeforces.js';
import { fetchLeetcodeProfile } from './platforms/leetcode.js';
import { fetchCodechefProfile } from './platforms/codechef.js';
import {
  computeContestConsistency,
  classifyTopicStrengths,
  computeSummaryScore,
  buildCompetitorReport,
  buildContestIndex,
  buildSubmissionIndex,
  SUMMARY_SCORE_BENCHMARKS,
} from './analytics.js';

const app = express();
app.set('trust proxy', 1);
app.use(cors());
app.use(express.json({ limit: '1mb' }));

const MAX_COMPETITORS_PER_REQUEST = 10;

// Lightweight in-memory per-IP rate limiter to protect public deployments
const ipBuckets = new Map();
function createIpRateLimiter({ windowMs = 60_000, max = 60, refreshMax = 12 } = {}) {
  return (req, res, next) => {
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    const now = Date.now();
    let bucket = ipBuckets.get(ip);
    if (!bucket || now - bucket.start > windowMs) {
      bucket = { start: now, count: 0, refreshCount: 0 };
      ipBuckets.set(ip, bucket);
    }
    bucket.count += 1;
    const isRefresh = req.query.refresh === 'true' || req.body?.refresh === true;
    if (isRefresh) bucket.refreshCount += 1;

    if (bucket.count > max) {
      return res.status(429).json({ error: 'Too many requests. Please wait a minute and try again.', code: 'RATE_LIMITED' });
    }
    if (isRefresh && bucket.refreshCount > refreshMax) {
      return res.status(429).json({ error: 'Too many live refresh requests. Cached data is still available.', code: 'RATE_LIMITED' });
    }
    // Periodically prune stale buckets
    if (ipBuckets.size > 2000) {
      for (const [k, v] of ipBuckets.entries()) {
        if (now - v.start > windowMs * 2) ipBuckets.delete(k);
      }
    }
    next();
  };
}
app.use('/api', createIpRateLimiter());

const PLATFORM_FETCHERS = {
  codeforces: fetchCodeforcesProfile,
  leetcode: fetchLeetcodeProfile,
  codechef: fetchCodechefProfile,
};

/**
 * Fetches one participant's data for one platform using cache + stale fallback.
 * Guarantees isolated failures — one platform never throws for the others.
 */
async function resolveParticipantPlatform(platform, rawHandle, { forceRefresh = false } = {}) {
  const handle = (rawHandle || '').trim();
  const cfg = PLATFORM_CONFIG[platform];
  if (!handle) {
    return {
      platform,
      handle: '',
      status: 'unconfigured',
      source: cfg.sourceName,
      sourceUrl: cfg.sourceUrl,
      fetchedAt: null,
      stale: false,
      fromCache: false,
      error: null,
      data: null,
    };
  }

  const cached = await getCachedProfile(platform, handle);
  const fresh = isCacheFresh(cached, cfg.cacheTtlMs);

  if (!forceRefresh && cached?.data && fresh) {
    return {
      platform,
      handle,
      status: 'ok',
      source: cfg.sourceName,
      sourceUrl: cached.data.sourceUrl || cfg.sourceUrl,
      fetchedAt: cached.fetchedAt,
      stale: false,
      fromCache: true,
      error: null,
      data: cached.data,
    };
  }

  // Attempt live fetch
  try {
    const data = await PLATFORM_FETCHERS[platform](handle);
    const entry = {
      fetchedAt: data.fetchedAt,
      data,
      error: null,
    };
    await setCachedProfile(platform, handle, entry);
    return {
      platform,
      handle,
      status: 'ok',
      source: cfg.sourceName,
      sourceUrl: data.sourceUrl || cfg.sourceUrl,
      fetchedAt: data.fetchedAt,
      stale: false,
      fromCache: false,
      error: null,
      data,
    };
  } catch (err) {
    const errorPayload = {
      message: err?.message || `Failed to fetch ${cfg.name} data`,
      code: err?.code || 'FETCH_ERROR',
      httpStatus: err?.status || null,
      retryable: Boolean(err?.retryable),
      occurredAt: new Date().toISOString(),
    };

    // Keep cached snapshot if available (marked stale clearly!)
    if (cached?.data) {
      return {
        platform,
        handle,
        status: 'stale',
        source: cfg.sourceName,
        sourceUrl: cached.data.sourceUrl || cfg.sourceUrl,
        fetchedAt: cached.fetchedAt,
        stale: true,
        fromCache: true,
        error: errorPayload,
        data: cached.data,
      };
    }

    return {
      platform,
      handle,
      status: errorPayload.code === 'NOT_FOUND'
        ? 'not_found'
        : errorPayload.code === 'RATE_LIMITED'
          ? 'rate_limited'
          : errorPayload.code === 'BLOCKED'
            ? 'blocked'
            : 'error',
      source: cfg.sourceName,
      sourceUrl: cfg.profileUrlTemplate.replace('{handle}', encodeURIComponent(handle)),
      fetchedAt: null,
      stale: false,
      fromCache: false,
      error: errorPayload,
      data: null,
    };
  }
}

async function buildComparisonPayload({ forceRefresh = false, refreshPlatform = null, onlyCached = false, customProfiles = null } = {}) {
  const profiles = customProfiles
    ? {
        isSample: Boolean(customProfiles.isSample),
        updatedAt: customProfiles.updatedAt || new Date().toISOString(),
        me: sanitizeProfile(customProfiles.me, { isMe: true }),
        competitors: Array.isArray(customProfiles.competitors)
          ? customProfiles.competitors.slice(0, MAX_COMPETITORS_PER_REQUEST).map((c) => sanitizeProfile(c, { isMe: false }))
          : [],
      }
    : await getProfiles();
  const participantsRaw = getAllParticipants(profiles);

  // Fetch all 3 platforms in parallel, while each platform's internal queue
  // respects its own rate limit strictly.
  const participants = await Promise.all(
    participantsRaw.map(async (p) => {
      const platformEntries = await Promise.all(
        PLATFORMS.map(async (platform) => {
          const handle = p.handles?.[platform] || '';
          if (onlyCached) {
            const cfg = PLATFORM_CONFIG[platform];
            if (!handle.trim()) {
              return [platform, {
                platform, handle: '', status: 'unconfigured',
                source: cfg.sourceName, sourceUrl: cfg.sourceUrl,
                fetchedAt: null, stale: false, fromCache: false, error: null, data: null,
              }];
            }
            const cached = await getCachedProfile(platform, handle);
            if (cached?.data) {
              const fresh = isCacheFresh(cached, cfg.cacheTtlMs);
              return [platform, {
                platform, handle, status: fresh ? 'ok' : 'stale',
                source: cfg.sourceName, sourceUrl: cached.data.sourceUrl || cfg.sourceUrl,
                fetchedAt: cached.fetchedAt, stale: !fresh, fromCache: true, error: null, data: cached.data,
              }];
            }
            return [platform, {
              platform, handle, status: 'pending',
              source: cfg.sourceName, sourceUrl: cfg.profileUrlTemplate.replace('{handle}', encodeURIComponent(handle)),
              fetchedAt: null, stale: false, fromCache: false, error: null, data: null,
            }];
          }

          const shouldForce = forceRefresh && (!refreshPlatform || refreshPlatform === 'all' || refreshPlatform === platform);
          const result = await resolveParticipantPlatform(platform, handle, { forceRefresh: shouldForce });
          return [platform, result];
        })
      );

      const platforms = Object.fromEntries(platformEntries);
      const analysis = {};
      for (const platform of PLATFORMS) {
        const d = platforms[platform]?.data;
        analysis[platform] = d
          ? {
              consistency: computeContestConsistency(d.contests),
              topics: classifyTopicStrengths(d),
            }
          : null;
      }

      return {
        id: p.id,
        name: p.name,
        isMe: Boolean(p.isMe),
        handles: p.handles,
        platforms,
        analysis,
        summaryScore: computeSummaryScore(platforms),
      };
    })
  );

  const me = participants.find((p) => p.isMe) || participants[0];
  const competitors = participants.filter((p) => !p.isMe);
  const competitorReports = competitors.map((c) => buildCompetitorReport(me, c));
  const contests = buildContestIndex(participants);
  const submissions = buildSubmissionIndex(participants);

  // Per-platform roll-up status for header pills
  const platformStatus = {};
  for (const platform of PLATFORMS) {
    const cfg = PLATFORM_CONFIG[platform];
    const states = participants.map((p) => p.platforms[platform]);
    const configured = states.filter((s) => s.status !== 'unconfigured');
    const fetchedTimes = configured.map((s) => s.fetchedAt).filter(Boolean).sort();
    const errors = configured.filter((s) => s.error).map((s) => ({
      handle: s.handle,
      code: s.error.code,
      message: s.error.message,
    }));
    const okCount = configured.filter((s) => s.status === 'ok').length;
    const staleCount = configured.filter((s) => s.status === 'stale').length;

    let overall = 'unconfigured';
    if (configured.length > 0) {
      if (okCount === configured.length) overall = 'ok';
      else if (okCount > 0 || staleCount > 0) overall = 'partial';
      else if (configured.some((s) => s.status === 'rate_limited')) overall = 'rate_limited';
      else if (configured.some((s) => s.status === 'blocked')) overall = 'blocked';
      else if (configured.some((s) => s.status === 'pending')) overall = 'pending';
      else overall = 'error';
    }

    platformStatus[platform] = {
      platform,
      name: cfg.name,
      source: cfg.sourceName,
      sourceUrl: cfg.sourceUrl,
      overall,
      configuredCount: configured.length,
      okCount,
      staleCount,
      errorCount: errors.length,
      lastFetchedAt: fetchedTimes[fetchedTimes.length - 1] || null,
      cacheTtlMinutes: Math.round(cfg.cacheTtlMs / 60000),
      errors,
    };
  }

  return {
    generatedAt: new Date().toISOString(),
    isSample: profiles.isSample,
    profilesUpdatedAt: profiles.updatedAt,
    participants,
    competitorReports,
    contests,
    submissions,
    platformStatus,
    summaryScoreFormula: {
      description: 'Weighted 0–100 normalized score across available platforms. Portal ratings and ranks remain strictly separate and are never treated as equivalent.',
      weights: { rating: 55, solved: 25, contests: 20 },
      benchmarks: SUMMARY_SCORE_BENCHMARKS,
    },
  };
}

// --- Routes ---

app.get('/api/health', (req, res) => {
  res.json({ ok: true, time: new Date().toISOString() });
});

app.get('/api/meta', (req, res) => {
  res.json({
    platforms: PLATFORM_CONFIG,
    dataAvailability: DATA_AVAILABILITY_MATRIX,
    summaryScoreBenchmarks: SUMMARY_SCORE_BENCHMARKS,
    maxCompetitors: MAX_COMPETITORS_PER_REQUEST,
  });
});

app.get('/api/sample-profiles', (req, res) => {
  res.json(SAMPLE_PROFILES);
});

app.get('/api/profiles', async (req, res) => {
  const profiles = await getProfiles();
  res.json(profiles);
});

app.put('/api/profiles/me', async (req, res) => {
  const current = await getProfiles();
  const nextMe = sanitizeProfile(req.body, { isMe: true });
  const saved = await saveProfiles({
    ...current,
    isSample: false,
    me: nextMe,
  });
  res.json(saved);
});

app.post('/api/profiles/competitors', async (req, res) => {
  const current = await getProfiles();
  const newComp = sanitizeProfile(req.body, { isMe: false });
  const saved = await saveProfiles({
    ...current,
    isSample: false,
    competitors: [...current.competitors, newComp],
  });
  res.json(saved);
});

app.put('/api/profiles/competitors/:id', async (req, res) => {
  const { id } = req.params;
  const current = await getProfiles();
  const idx = current.competitors.findIndex((c) => c.id === id);
  if (idx === -1) {
    return res.status(404).json({ error: 'Competitor not found' });
  }
  const updated = sanitizeProfile({ ...req.body, id }, { isMe: false });
  const nextCompetitors = [...current.competitors];
  nextCompetitors[idx] = updated;
  const saved = await saveProfiles({
    ...current,
    isSample: false,
    competitors: nextCompetitors,
  });
  res.json(saved);
});

app.delete('/api/profiles/competitors/:id', async (req, res) => {
  const { id } = req.params;
  const current = await getProfiles();
  const saved = await saveProfiles({
    ...current,
    competitors: current.competitors.filter((c) => c.id !== id),
  });
  res.json(saved);
});

app.post('/api/profiles/load-sample', async (req, res) => {
  const saved = await saveProfiles(SAMPLE_PROFILES);
  res.json(saved);
});

app.post('/api/profiles/clear', async (req, res) => {
  const saved = await saveProfiles(DEFAULT_PROFILES);
  res.json(saved);
});

app.get('/api/comparison', async (req, res) => {
  try {
    const forceRefresh = req.query.refresh === 'true' || req.query.refresh === '1';
    const onlyCached = req.query.cachedOnly === 'true' || req.query.cachedOnly === '1';
    const refreshPlatform = typeof req.query.platform === 'string' ? req.query.platform : null;
    const payload = await buildComparisonPayload({ forceRefresh, refreshPlatform, onlyCached });
    res.json(payload);
  } catch (err) {
    res.status(500).json({ error: err?.message || 'Internal server error' });
  }
});

/**
 * Multi-user stateless comparison endpoint: each visitor passes their own
 * browser-stored handles so public users never overwrite each other's data.
 * Public platform responses are still safely cached server-side by handle.
 */
app.post('/api/comparison', async (req, res) => {
  try {
    const forceRefresh = Boolean(req.body?.refresh);
    const refreshPlatform = typeof req.body?.platform === 'string' ? req.body.platform : null;
    const customProfiles = {
      isSample: Boolean(req.body?.isSample),
      me: req.body?.me || DEFAULT_PROFILES.me,
      competitors: Array.isArray(req.body?.competitors) ? req.body.competitors : [],
    };
    const payload = await buildComparisonPayload({ forceRefresh, refreshPlatform, customProfiles });
    res.json(payload);
  } catch (err) {
    res.status(500).json({ error: err?.message || 'Internal server error' });
  }
});

async function handleContestStandings(contestId, cfParticipants, forceRefresh, res) {
  if (cfParticipants.length === 0) {
    return res.status(400).json({ error: 'No Codeforces handles configured.' });
  }

  const handles = cfParticipants.map((p) => p.handle);
  const cached = await getCachedStandings(contestId, handles);
  const fresh = isCacheFresh(cached, PLATFORM_CONFIG.codeforces.standingsTtlMs);

  let standingsData = null;
  let fromCache = false;
  let stale = false;
  let warning = null;

  if (!forceRefresh && cached?.data && fresh) {
    standingsData = cached.data;
    fromCache = true;
  } else {
    try {
      standingsData = await fetchCodeforcesContestStandings(contestId, handles);
      await setCachedStandings(contestId, handles, {
        fetchedAt: standingsData.fetchedAt,
        data: standingsData,
      });
    } catch (err) {
      if (cached?.data) {
        standingsData = cached.data;
        fromCache = true;
        stale = true;
        warning = `Live refresh failed (${err.message}); showing cached standings.`;
      } else {
        return res.status(err.status || 502).json({
          error: err.message,
          code: err.code || 'FETCH_ERROR',
        });
      }
    }
  }

  // Enrich with public submission links matched from each participant's cached submissions
  const submissionLinks = {};
  for (const p of cfParticipants) {
    const pCache = await getCachedProfile('codeforces', p.handle);
    const subs = pCache?.data?.recentSubmissions || [];
    for (const s of subs) {
      if (s.contestId !== String(contestId) || !s.problemIndex) continue;
      const mapKey = `${p.handle.toLowerCase()}::${s.problemIndex}`;
      const existing = submissionLinks[mapKey];
      if (!existing || (s.verdict === 'AC' && existing.verdict !== 'AC')) {
        submissionLinks[mapKey] = {
          verdict: s.verdict,
          language: s.language,
          submissionUrl: s.submissionUrl,
          timestamp: s.timestamp,
        };
      }
    }
  }

  const enrichedRows = standingsData.rows.map((row) => {
    const matched = cfParticipants.find((p) => p.handle.toLowerCase() === row.handle.toLowerCase());
    const problemResults = {};
    for (const [index, pr] of Object.entries(row.problemResults || {})) {
      const subLink = submissionLinks[`${row.handle.toLowerCase()}::${index}`] || null;
      problemResults[index] = {
        ...pr,
        submissionUrl: subLink?.submissionUrl || null,
        submissionVerdict: subLink?.verdict || null,
        submissionLanguage: subLink?.language || null,
      };
    }
    return {
      ...row,
      participantId: matched?.id || null,
      participantName: matched?.name || row.handle,
      isMe: Boolean(matched?.isMe),
      problemResults,
    };
  });

  return res.json({
    ...standingsData,
    rows: enrichedRows,
    fromCache,
    stale,
    warning,
  });
}

app.get('/api/contests/codeforces/:contestId/standings', async (req, res) => {
  try {
    const { contestId } = req.params;
    const forceRefresh = req.query.refresh === 'true' || req.query.refresh === '1';
    const profiles = await getProfiles();
    const participants = getAllParticipants(profiles);
    const cfParticipants = participants
      .map((p) => ({ id: p.id, name: p.name, isMe: p.isMe, handle: p.handles?.codeforces?.trim() }))
      .filter((p) => Boolean(p.handle));
    return await handleContestStandings(contestId, cfParticipants, forceRefresh, res);
  } catch (err) {
    res.status(500).json({ error: err?.message || 'Failed to load contest standings' });
  }
});

app.post('/api/contests/codeforces/:contestId/standings', async (req, res) => {
  try {
    const { contestId } = req.params;
    const forceRefresh = Boolean(req.body?.refresh);
    const list = Array.isArray(req.body?.participants) ? req.body.participants.slice(0, MAX_COMPETITORS_PER_REQUEST + 1) : [];
    const cfParticipants = list
      .map((p) => ({
        id: typeof p?.id === 'string' ? p.id.slice(0, 60) : null,
        name: typeof p?.name === 'string' ? p.name.trim().slice(0, 60) : '',
        isMe: Boolean(p?.isMe),
        handle: typeof p?.handle === 'string' ? p.handle.trim().slice(0, 80) : '',
      }))
      .filter((p) => Boolean(p.handle));
    return await handleContestStandings(contestId, cfParticipants, forceRefresh, res);
  } catch (err) {
    res.status(500).json({ error: err?.message || 'Failed to load contest standings' });
  }
});

// Serve production frontend if built
if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.use((req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`Competitive Programming Comparison API running at http://localhost:${PORT}`);
});
