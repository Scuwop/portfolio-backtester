export function mean(values: number[]): number {
  if (values.length === 0) return Number.NaN
  let sum = 0
  for (let i = 0; i < values.length; i++) sum += values[i]
  return sum / values.length
}

/** Sample standard deviation (divisor N − 1). */
export function sampleStd(values: number[]): number {
  const n = values.length
  if (n < 2) return 0
  const m = mean(values)
  let sum = 0
  for (let i = 0; i < n; i++) {
    const d = values[i] - m
    sum += d * d
  }
  return Math.sqrt(sum / (n - 1))
}

export function dot(a: number[], b: number[]): number {
  let sum = 0
  const n = a.length
  for (let i = 0; i < n; i++) sum += a[i] * b[i]
  return sum
}

export function matVec(matrix: number[][], vector: number[]): number[] {
  const n = vector.length
  const out = new Array<number>(n)
  for (let i = 0; i < n; i++) {
    let sum = 0
    const row = matrix[i]
    for (let j = 0; j < n; j++) sum += row[j] * vector[j]
    out[i] = sum
  }
  return out
}

/** Quadratic form w′ Σ w. */
export function quadForm(weights: number[], cov: number[][]): number {
  const n = weights.length
  let sum = 0
  for (let i = 0; i < n; i++) {
    let row = 0
    const covRow = cov[i]
    for (let j = 0; j < n; j++) row += covRow[j] * weights[j]
    sum += weights[i] * row
  }
  return sum
}

/**
 * Pearson correlation. Returns NaN when either series has no variance.
 * Divisor cancels, so this matches the sample correlation.
 */
export function pearson(a: number[], b: number[]): number {
  const n = a.length
  if (n === 0 || b.length !== n) return Number.NaN
  const ma = mean(a)
  const mb = mean(b)
  let num = 0
  let da = 0
  let db = 0
  for (let i = 0; i < n; i++) {
    const xa = a[i] - ma
    const xb = b[i] - mb
    num += xa * xb
    da += xa * xa
    db += xb * xb
  }
  if (da === 0 || db === 0) return Number.NaN
  return num / Math.sqrt(da * db)
}

/** Sample covariance of equal-length series. `series[asset][t]`. */
export function covarianceMatrix(series: number[][]): number[][] {
  const n = series.length
  if (n === 0) return []
  const t = series[0].length
  const means = series.map((column) => mean(column))
  const cov = Array.from({ length: n }, () => new Array<number>(n).fill(0))
  const denom = Math.max(1, t - 1)
  for (let i = 0; i < n; i++) {
    for (let j = i; j < n; j++) {
      let sum = 0
      const left = series[i]
      const right = series[j]
      const mi = means[i]
      const mj = means[j]
      for (let k = 0; k < t; k++) sum += (left[k] - mi) * (right[k] - mj)
      const value = sum / denom
      cov[i][j] = value
      cov[j][i] = value
    }
  }
  return cov
}

export function correlationMatrix(series: number[][]): number[][] {
  const n = series.length
  const matrix = Array.from({ length: n }, () => new Array<number>(n).fill(0))
  for (let i = 0; i < n; i++) {
    matrix[i][i] = 1
    for (let j = i + 1; j < n; j++) {
      const value = pearson(series[i], series[j])
      matrix[i][j] = value
      matrix[j][i] = value
    }
  }
  return matrix
}

export function simpleReturns(prices: number[]): number[] {
  const out: number[] = []
  for (let i = 1; i < prices.length; i++) {
    out.push(prices[i] / prices[i - 1] - 1)
  }
  return out
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function hashSeed(parts: string[]): number {
  let h = 2166136261
  const text = parts.join("|")
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

export function sum(values: number[]): number {
  let total = 0
  for (let i = 0; i < values.length; i++) total += values[i]
  return total
}
