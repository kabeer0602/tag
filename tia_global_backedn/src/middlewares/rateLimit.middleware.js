const ApiError = require('../utils/apiError');

/**
 * In-Memory Sliding Window Rate Limiter Middleware
 * @param {Object} options
 * @param {number} options.windowMs - Time window in milliseconds (default: 60000 = 1 min)
 * @param {number} options.max - Max requests per IP within the window (default: 30)
 * @param {string} options.message - Error message when limit is exceeded
 */
const rateLimit = (options = {}) => {
  const windowMs = options.windowMs || 60 * 1000;
  const max = options.max || 30;
  const message = options.message || 'Too many requests, please try again later.';
  const hits = new Map();

  // Periodic cleanup of stale IP records every 5 minutes
  setInterval(() => {
    const now = Date.now();
    for (const [ip, record] of hits.entries()) {
      if (now - record.startTime > windowMs) {
        hits.delete(ip);
      }
    }
  }, 5 * 60 * 1000).unref();

  return (req, res, next) => {
    // Determine client IP
    const clientIp =
      req.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
      req.socket?.remoteAddress ||
      '127.0.0.1';

    const now = Date.now();
    const record = hits.get(clientIp);

    if (!record) {
      hits.set(clientIp, { count: 1, startTime: now });
      return next();
    }

    if (now - record.startTime < windowMs) {
      record.count += 1;
      if (record.count > max) {
        return next(new ApiError(429, message));
      }
      return next();
    }

    // Reset window
    record.count = 1;
    record.startTime = now;
    return next();
  };
};

module.exports = {
  rateLimit,
  authRateLimiter: rateLimit({
    windowMs: 60 * 1000,
    max: 20, // 20 attempts per minute per IP
    message: 'Too many authentication attempts. Please wait a minute and try again.',
  }),
};
