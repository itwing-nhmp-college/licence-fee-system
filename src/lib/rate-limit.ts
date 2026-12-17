interface AttemptBucket {
  count: number;
  firstAttemptAt: number;
  blockedUntil: number | null;
}

const WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_ATTEMPTS = 8;
const LOCK_DURATION_MS = 15 * 60 * 1000;

const globalRateStore = globalThis as unknown as {
  __loginRateBuckets?: Map<string, AttemptBucket>;
};

function getBuckets(): Map<string, AttemptBucket> {
  if (!globalRateStore.__loginRateBuckets) {
    globalRateStore.__loginRateBuckets = new Map<string, AttemptBucket>();
  }
  return globalRateStore.__loginRateBuckets;
}

export function checkLoginRateLimit(key: string): {
  allowed: boolean;
  retryAfterSeconds: number;
  remaining: number;
} {
  const buckets = getBuckets();
  const now = Date.now();
  const bucket = buckets.get(key);

  if (!bucket) {
    return { allowed: true, retryAfterSeconds: 0, remaining: MAX_ATTEMPTS };
  }

  if (bucket.blockedUntil && bucket.blockedUntil > now) {
    return {
      allowed: false,
      retryAfterSeconds: Math.ceil((bucket.blockedUntil - now) / 1000),
      remaining: 0,
    };
  }

  if (now - bucket.firstAttemptAt > WINDOW_MS) {
    buckets.delete(key);
    return { allowed: true, retryAfterSeconds: 0, remaining: MAX_ATTEMPTS };
  }

  const remaining = Math.max(0, MAX_ATTEMPTS - bucket.count);
  return {
    allowed: remaining > 0,
    retryAfterSeconds: remaining > 0 ? 0 : Math.ceil((bucket.firstAttemptAt + WINDOW_MS - now) / 1000),
    remaining,
  };
}

export function recordFailedLoginAttempt(key: string): {
  locked: boolean;
  retryAfterSeconds: number;
} {
  const buckets = getBuckets();
  const now = Date.now();
  let bucket = buckets.get(key);

  if (!bucket || now - bucket.firstAttemptAt > WINDOW_MS) {
    bucket = { count: 1, firstAttemptAt: now, blockedUntil: null };
    buckets.set(key, bucket);
    return { locked: false, retryAfterSeconds: 0 };
  }

  bucket.count += 1;
  if (bucket.count >= MAX_ATTEMPTS) {
    bucket.blockedUntil = now + LOCK_DURATION_MS;
    buckets.set(key, bucket);
    return { locked: true, retryAfterSeconds: Math.ceil(LOCK_DURATION_MS / 1000) };
  }

  buckets.set(key, bucket);
  return { locked: false, retryAfterSeconds: 0 };
}

export function clearLoginRateLimit(key: string): void {
  getBuckets().delete(key);
}
