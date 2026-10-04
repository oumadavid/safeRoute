/**
 * Process-local TTL cache. One API process serves these reads; a second
 * process keeps its own copy, which is safe because every entry expires
 * and writes delete the keys they affect.
 */
class MemoryCache {
  constructor(max = 500) {
    this.max = max;
    this.store = new Map();
    this.inflight = new Map();
  }

  get(key) {
    const hit = this.store.get(key);
    if (!hit) return undefined;
    if (Date.now() >= hit.expires) {
      this.store.delete(key);
      return undefined;
    }
    this.store.delete(key);
    this.store.set(key, hit);
    return hit.value;
  }

  set(key, value, ttlMs) {
    if (this.store.has(key)) this.store.delete(key);
    while (this.store.size >= this.max) {
      const oldest = this.store.keys().next().value;
      this.store.delete(oldest);
    }
    this.store.set(key, { value, expires: Date.now() + ttlMs });
  }

  del(key) {
    this.store.delete(key);
  }

  delPrefix(prefix) {
    for (const key of [...this.store.keys()]) {
      if (String(key).startsWith(prefix)) this.store.delete(key);
    }
  }

  /**
   * Return a cached value, or run producer once even if several callers
   * miss at the same time. Failures are not stored.
   */
  async wrap(key, ttlMs, producer) {
    const hit = this.get(key);
    if (hit !== undefined) return hit;

    const pending = this.inflight.get(key);
    if (pending) return pending;

    const next = Promise.resolve()
      .then(producer)
      .then((value) => {
        this.set(key, value, ttlMs);
        return value;
      })
      .finally(() => {
        this.inflight.delete(key);
      });

    this.inflight.set(key, next);
    return next;
  }
}

module.exports = new MemoryCache();
