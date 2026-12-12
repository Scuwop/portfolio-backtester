import { sum } from "./math/stats"

/** Round weights to percents that still add up to 100. */
export function weightsToPercents(weights: number[], decimals = 2): number[] {
  if (weights.length === 0) return []
  const factor = 10 ** decimals
  const raw = weights.map((weight) => Math.round(weight * 100 * factor) / factor)
  const drift = Math.round((100 - sum(raw)) * factor) / factor
  let index = 0
  for (let i = 1; i < raw.length; i++) {
    if (raw[i] > raw[index]) index = i
  }
  raw[index] = Math.round((raw[index] + drift) * factor) / factor
  return raw
}

export function formatWeightPercent(value: number): string {
  const rounded = Math.round(value * 100) / 100
  return String(rounded)
}

/** Drop weights that round to 0% and put the rest back on 100. */
export function weightsForForm(
  tickers: string[],
  weights: number[],
): { ticker: string; weightPercent: number }[] {
  const percents = weightsToPercents(weights)
  const kept = tickers
    .map((ticker, index) => ({ ticker, weightPercent: percents[index] ?? 0 }))
    .filter((row) => row.weightPercent > 0)
  if (kept.length === 0) return []
  const total = kept.reduce((sum, row) => sum + row.weightPercent, 0)
  const scaled = kept.map((row) => ({
    ticker: row.ticker,
    weightPercent: Math.round((row.weightPercent / total) * 10000) / 100,
  }))
  const drift = Math.round((100 - scaled.reduce((sum, row) => sum + row.weightPercent, 0)) * 100) / 100
  if (drift !== 0 && scaled.length > 0) {
    let index = 0
    for (let i = 1; i < scaled.length; i++) {
      if (scaled[i].weightPercent > scaled[index].weightPercent) index = i
    }
    scaled[index] = {
      ticker: scaled[index].ticker,
      weightPercent: Math.round((scaled[index].weightPercent + drift) * 100) / 100,
    }
  }
  return scaled
}
