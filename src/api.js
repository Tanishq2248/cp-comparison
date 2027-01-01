async function request(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  let body = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  if (!res.ok) {
    const err = new Error(body?.error || `Request failed (HTTP ${res.status})`);
    err.status = res.status;
    err.code = body?.code || null;
    throw err;
  }
  return body;
}

export const api = {
  getMeta: () => request('/api/meta'),
  getSampleProfiles: () => request('/api/sample-profiles'),
  getComparisonForProfiles: (profiles, { refresh = false, platform = 'all' } = {}) =>
    request('/api/comparison', {
      method: 'POST',
      body: JSON.stringify({
        isSample: Boolean(profiles?.isSample),
        me: profiles?.me,
        competitors: profiles?.competitors || [],
        refresh,
        platform,
      }),
    }),
  getCodeforcesStandingsForParticipants: (contestId, participants = [], { refresh = false } = {}) =>
    request(`/api/contests/codeforces/${encodeURIComponent(contestId)}/standings`, {
      method: 'POST',
      body: JSON.stringify({
        participants: participants.map((p) => ({
          id: p.id,
          name: p.name,
          isMe: Boolean(p.isMe),
          handle: p.handles?.codeforces || p.handle || '',
        })),
        refresh,
      }),
    }),
};
