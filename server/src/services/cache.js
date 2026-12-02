const crypto = require('crypto');

const DEFAULT_TTL_MS = 1000 * 60 * 60 * 24; // 24 hours
const MAX_ENTRIES = 200;

const store = new Map();

function makeKey(namespace, input) {
  const serialized = typeof input === 'string' ? input : JSON.stringify(input);
  const hash = crypto.createHash('sha256').update(serialized).digest('hex');
  return `${namespace}:${hash}`;
}

function get(key) {
  const entry = store.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    store.delete(key);
    return null;
  }
  return entry.value;
}

function set(key, value, ttlMs = DEFAULT_TTL_MS) {
  if (store.size >= MAX_ENTRIES) {
    const oldestKey = store.keys().next().value;
    if (oldestKey !== undefined) {
      store.delete(oldestKey);
    }
  }
  store.set(key, {
    value,
    expiresAt: Date.now() + ttlMs,
  });
}

function clear() {
  store.clear();
}

module.exports = { makeKey, get, set, clear };
