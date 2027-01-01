const MAX_COMPETITORS = 10;

export const EMPTY_PROFILES = {
  isSample: false,
  updatedAt: null,
  me: {
    id: 'me',
    name: 'Me',
    isMe: true,
    handles: { leetcode: '', codechef: '', codeforces: '' },
  },
  competitors: [],
};

const STORAGE_KEY = 'cp-comparison-profiles-v1';

function sanitizeHandle(val) {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, 80);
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

export function normalizeProfiles(raw) {
  if (!raw || typeof raw !== 'object') return structuredClone(EMPTY_PROFILES);
  return {
    isSample: Boolean(raw.isSample),
    updatedAt: raw.updatedAt || new Date().toISOString(),
    me: sanitizeProfile(raw.me, { isMe: true }),
    competitors: Array.isArray(raw.competitors)
      ? raw.competitors.slice(0, MAX_COMPETITORS).map((c) => sanitizeProfile(c, { isMe: false }))
      : [],
  };
}

export function encodeSharePayload(profiles) {
  const compact = {
    s: profiles.isSample ? 1 : 0,
    m: {
      n: profiles.me?.name || 'Me',
      l: profiles.me?.handles?.leetcode || '',
      c: profiles.me?.handles?.codechef || '',
      f: profiles.me?.handles?.codeforces || '',
    },
    c: (profiles.competitors || []).slice(0, MAX_COMPETITORS).map((comp) => ({
      n: comp.name || 'Competitor',
      l: comp.handles?.leetcode || '',
      c: comp.handles?.codechef || '',
      f: comp.handles?.codeforces || '',
    })),
  };
  const bytes = new TextEncoder().encode(JSON.stringify(compact));
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeSharePayload(encoded) {
  if (!encoded || typeof encoded !== 'string') return null;
  try {
    const padded = encoded.replace(/-/g, '+').replace(/_/g, '/');
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    const json = JSON.parse(new TextDecoder().decode(bytes));
    if (!json || typeof json !== 'object' || !json.m) return null;
    return normalizeProfiles({
      isSample: Boolean(json.s),
      updatedAt: new Date().toISOString(),
      me: {
        id: 'me',
        name: json.m.n || 'Me',
        isMe: true,
        handles: {
          leetcode: json.m.l || '',
          codechef: json.m.c || '',
          codeforces: json.m.f || '',
        },
      },
      competitors: Array.isArray(json.c)
        ? json.c.map((comp, idx) => ({
            id: `shared-${idx + 1}`,
            name: comp.n || `Competitor ${idx + 1}`,
            isMe: false,
            handles: {
              leetcode: comp.l || '',
              codechef: comp.c || '',
              codeforces: comp.f || '',
            },
          }))
        : [],
    });
  } catch {
    return null;
  }
}

export function loadLocalProfiles() {
  try {
    const params = new URLSearchParams(window.location.search);
    const shared = params.get('share');
    if (shared) {
      const decoded = decodeSharePayload(shared);
      if (decoded) {
        saveLocalProfiles(decoded);
        return { profiles: decoded, fromShareUrl: true };
      }
    }
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { profiles: structuredClone(EMPTY_PROFILES), fromShareUrl: false };
    return { profiles: normalizeProfiles(JSON.parse(raw)), fromShareUrl: false };
  } catch {
    return { profiles: structuredClone(EMPTY_PROFILES), fromShareUrl: false };
  }
}

export function saveLocalProfiles(profiles) {
  const normalized = normalizeProfiles({
    ...profiles,
    updatedAt: new Date().toISOString(),
  });
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
  return normalized;
}
