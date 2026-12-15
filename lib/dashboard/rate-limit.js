// Server-only in-memory rate limiting (Node runtime — API routes only).
//
// Best-effort per server instance: on Vercel each warm instance keeps its
// own counters, so this slows abuse down a lot without any extra service
// or cost, but it is not a hard global limit. That trade-off is deliberate
// for now (no new paid service); the login/verification limits below make
// password guessing and register-walking impractical from one address.

const buckets = new Map();
const MAX_BUCKETS = 10000;

// Returns true when the call is allowed, false when the limit is hit.
// `key` identifies the caller+action, e.g. `login:1.2.3.4:email`.
export function rateLimit(key, limit, windowMs) {
  const now = Date.now();
  let bucket = buckets.get(key);
  if (!bucket || now - bucket.start >= windowMs) {
    bucket = { start: now, count: 0 };
    buckets.set(key, bucket);
  }
  bucket.count += 1;
  if (buckets.size > MAX_BUCKETS) {
    // Drop expired buckets so memory stays bounded.
    for (const [k, v] of buckets) {
      if (now - v.start >= windowMs) buckets.delete(k);
    }
  }
  return bucket.count <= limit;
}

// Client IP from Vercel/proxy headers. Falls back to a shared bucket name
// so requests without the header are still limited together.
export function clientIp(req) {
  const forwarded = req.headers.get('x-forwarded-for') || '';
  const first = forwarded.split(',')[0].trim();
  return first || req.headers.get('x-real-ip') || 'unknown';
}
