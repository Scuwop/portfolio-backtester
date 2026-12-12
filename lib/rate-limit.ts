const buckets = new Map<string, { count: number; reset: number }>()

export function allowRequest(key: string, limit = 30, windowMs = 60_000): boolean {
  const now = Date.now()
  const bucket = buckets.get(key)
  if (!bucket || bucket.reset <= now) {
    buckets.set(key, { count: 1, reset: now + windowMs })
    if (buckets.size > 5_000) {
      for (const [id, row] of buckets) {
        if (row.reset <= now) buckets.delete(id)
      }
    }
    return true
  }
  bucket.count += 1
  return bucket.count <= limit
}
