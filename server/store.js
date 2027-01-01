import fs from 'node:fs/promises';
import path from 'node:path';
import { DATA_DIR, PROFILES_PATH, CACHE_PATH, DEFAULT_PROFILES } from './config.js';

let memoryCache = null;

async function ensureDir() {
  await fs.mkdir(DATA_DIR, { recursive: true });
}

async function atomicWriteJson(filePath, data) {
  await ensureDir();
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  await fs.rename(tmpPath, filePath);
}

async function readJsonSafe(filePath, fallback) {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function sanitizeHandle(value) {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, 80);
}

export function sanitizeProfile(input, { isMe = false, fallbackId } = {}) {
  const id = isMe
    ? 'me'
    : typeof input?.id === 'string' && input.id.trim()
      ? input.id.trim().replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 60)
      : fallbackId || `comp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const name = (typeof input?.name === 'string' && input.name.trim())
    ? input.name.trim().slice(0, 60)
    : (isMe ? 'Me' : 'Competitor');
  return {
    id,
    name,
    isMe,
    handles: {
      leetcode: sanitizeHandle(input?.handles?.leetcode ?? ''),
      codechef: sanitizeHandle(input?.handles?.codechef ?? ''),
      codeforces: sanitizeHandle(input?.handles?.codeforces ?? ''),
    },
  };
}

export async function getProfiles() {
  const data = await readJsonSafe(PROFILES_PATH, null);
  if (!data || !data.me) {
    return structuredClone(DEFAULT_PROFILES);
  }
  return {
    isSample: Boolean(data.isSample),
    updatedAt: data.updatedAt || null,
    me: sanitizeProfile(data.me, { isMe: true }),
    competitors: Array.isArray(data.competitors)
      ? data.competitors.map((c) => sanitizeProfile(c, { isMe: false }))
      : [],
  };
}

export async function saveProfiles(next) {
  const payload = {
    isSample: Boolean(next.isSample),
    updatedAt: new Date().toISOString(),
    me: sanitizeProfile(next.me, { isMe: true }),
    competitors: Array.isArray(next.competitors)
      ? next.competitors.map((c) => sanitizeProfile(c, { isMe: false }))
      : [],
  };
  await atomicWriteJson(PROFILES_PATH, payload);
  return payload;
}

export function getAllParticipants(profiles) {
  return [profiles.me, ...(profiles.competitors || [])];
}

async function loadCache() {
  if (memoryCache) return memoryCache;
  memoryCache = await readJsonSafe(CACHE_PATH, { profiles: {}, standings: {} });
  if (!memoryCache || typeof memoryCache !== 'object') {
    memoryCache = { profiles: {}, standings: {} };
  }
  if (!memoryCache.profiles) memoryCache.profiles = {};
  if (!memoryCache.standings) memoryCache.standings = {};
  return memoryCache;
}

export async function getCachedProfile(platform, handle) {
  if (!handle) return null;
  const cache = await loadCache();
  const key = `${platform}:${handle.toLowerCase()}`;
  return cache.profiles[key] || null;
}

export async function setCachedProfile(platform, handle, entry) {
  if (!handle) return;
  const cache = await loadCache();
  const key = `${platform}:${handle.toLowerCase()}`;
  cache.profiles[key] = entry;
  await atomicWriteJson(CACHE_PATH, cache);
}

export async function getCachedStandings(contestId, handles) {
  const cache = await loadCache();
  const key = `cf:${contestId}:${[...handles].map((h) => h.toLowerCase()).sort().join(';')}`;
  return cache.standings[key] || null;
}

export async function setCachedStandings(contestId, handles, entry) {
  const cache = await loadCache();
  const key = `cf:${contestId}:${[...handles].map((h) => h.toLowerCase()).sort().join(';')}`;
  cache.standings[key] = entry;
  await atomicWriteJson(CACHE_PATH, cache);
}

export function isCacheFresh(entry, ttlMs) {
  if (!entry || !entry.fetchedAt) return false;
  const age = Date.now() - new Date(entry.fetchedAt).getTime();
  return age >= 0 && age < ttlMs;
}
