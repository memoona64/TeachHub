const LIMIT = 20;
const WINDOW_MS = 60 * 60 * 1000;
const userWindows = new Map();
let requestsSinceCleanup = 0;

function cleanExpiredWindows(now) {
  for (const [userId, window] of userWindows) {
    if (window.resetAt <= now) userWindows.delete(userId);
  }
}

function formatWaitTime(milliseconds) {
  const minutes = Math.max(1, Math.ceil(milliseconds / 60000));
  return `${minutes} minute${minutes === 1 ? '' : 's'}`;
}

module.exports = function aiRateLimit(req, res, next) {
  const userId = req.user?.id;
  if (!userId) return next();

  const now = Date.now();
  let userWindow = userWindows.get(userId);
  if (!userWindow || userWindow.resetAt <= now) {
    userWindow = { count: 0, resetAt: now + WINDOW_MS };
    userWindows.set(userId, userWindow);
  }

  if (userWindow.count >= LIMIT) {
    const retryAfterSeconds = Math.max(1, Math.ceil((userWindow.resetAt - now) / 1000));
    res.set('Retry-After', String(retryAfterSeconds));
    return res.status(429).json({
      error: `You have reached the limit of ${LIMIT} AI requests per hour. Please try again in ${formatWaitTime(userWindow.resetAt - now)}.`,
    });
  }

  userWindow.count += 1;
  requestsSinceCleanup += 1;
  if (requestsSinceCleanup >= 256) {
    cleanExpiredWindows(now);
    requestsSinceCleanup = 0;
  }

  return next();
};
