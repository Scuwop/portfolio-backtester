type Entry = { expires: number; value: unknown }

const cache = new Map<string, Entry>()
const MAX_ENTRIES = 200

export function clearMarketCache(): void {
  cache.clear()
}

export function getCached<T>(key: string): T | null {
  const hit = cache.get(key)
  if (!hit) return null
  if (hit.expires <= Date.now()) {
    cache.delete(key)
    return null
  }
  return hit.value as T
}

export function setCached(key: string, value: unknown, ttlMs: number): void {
  cache.set(key, { expires: Date.now() + ttlMs, value })
  if (cache.size <= MAX_ENTRIES) return
  const oldest = cache.keys().next().value
  if (oldest) cache.delete(oldest)
}
