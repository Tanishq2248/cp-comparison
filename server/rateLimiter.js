const queues = new Map();
const lastRun = new Map();

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Serializes requests per platform with minimum spacing so we respect
 * public rate limits (e.g., Codeforces 1 req / 2 seconds).
 */
export function enqueuePlatformRequest(platform, minSpacingMs, taskFn) {
  const prev = queues.get(platform) || Promise.resolve();
  const next = prev
    .catch(() => {})
    .then(async () => {
      const prevTime = lastRun.get(platform) || 0;
      const waitMs = Math.max(0, minSpacingMs - (Date.now() - prevTime));
      if (waitMs > 0) {
        await sleep(waitMs);
      }
      try {
        return await taskFn();
      } finally {
        lastRun.set(platform, Date.now());
      }
    });
  queues.set(platform, next);
  return next;
}

export class PlatformError extends Error {
  constructor(message, code = 'FETCH_ERROR', status = null, retryable = false) {
    super(message);
    this.name = 'PlatformError';
    this.code = code;
    this.status = status;
    this.retryable = retryable;
  }
}

export async function fetchWithTimeout(url, options = {}, timeoutMs = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new PlatformError(`Request timed out after ${Math.round(timeoutMs / 1000)}s`, 'TIMEOUT', null, true);
    }
    throw new PlatformError(err?.message || 'Network request failed', 'NETWORK_ERROR', null, true);
  } finally {
    clearTimeout(timer);
  }
}
