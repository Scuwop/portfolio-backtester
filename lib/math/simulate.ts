export type Bar = { date: string; adjClose: number }

export type Rebalance = "none" | "monthly" | "quarterly" | "yearly"

export const REBALANCE_FREQUENCIES: readonly Rebalance[] = ["none", "monthly", "quarterly", "yearly"]

export function isRebalance(value: string): value is Rebalance {
  return value === "none" || value === "monthly" || value === "quarterly" || value === "yearly"
}

/**
 * Inner-join bars on calendar dates. `prices[t][asset]` lines up with `dates[t]`.
 * Non-positive prices are dropped before the join.
 */
export function alignBars(columns: Bar[][]): { dates: string[]; prices: number[][] } {
  if (columns.length === 0) return { dates: [], prices: [] }
  const maps = columns.map((bars) => {
    const byDate = new Map<string, number>()
    for (let i = 0; i < bars.length; i++) {
      const bar = bars[i]
      if (Number.isFinite(bar.adjClose) && bar.adjClose > 0) byDate.set(bar.date, bar.adjClose)
    }
    return byDate
  })

  let dates = [...maps[0].keys()]
  for (let i = 1; i < maps.length; i++) {
    const map = maps[i]
    dates = dates.filter((date) => map.has(date))
  }
  dates.sort()

  const prices = dates.map((date) => maps.map((byDate) => byDate.get(date)!))
  return { dates, prices }
}

function periodKey(date: string, frequency: Rebalance): string {
  if (frequency === "none") return "all"
  const year = date.slice(0, 4)
  if (frequency === "yearly") return year
  if (frequency === "monthly") return date.slice(0, 7)
  const month = Number(date.slice(5, 7))
  return `${year}-Q${Math.floor((month - 1) / 3) + 1}`
}

/**
 * Fully invested simulation. Shares are set on the first close, then reset to
 * the target weights on the first session of each later rebalance period,
 * at that session's close. No cash residual, costs, or taxes. Fractional shares.
 */
export function simulateEquity(input: {
  dates: string[]
  prices: number[][]
  weights: number[]
  initial: number
  rebalance: Rebalance
}): { date: string; value: number }[] {
  const { dates, prices, weights, initial, rebalance } = input
  const sessions = dates.length
  if (sessions === 0) return []
  const assets = weights.length
  const shares = new Array<number>(assets)
  for (let i = 0; i < assets; i++) shares[i] = (initial * weights[i]) / prices[0][i]

  const equity = new Array<{ date: string; value: number }>(sessions)
  equity[0] = { date: dates[0], value: initial }
  let currentKey = periodKey(dates[0], rebalance)

  for (let t = 1; t < sessions; t++) {
    const key = periodKey(dates[t], rebalance)
    if (rebalance !== "none" && key !== currentKey) {
      let value = 0
      const row = prices[t]
      for (let i = 0; i < assets; i++) value += shares[i] * row[i]
      for (let i = 0; i < assets; i++) shares[i] = (value * weights[i]) / row[i]
      currentKey = key
    }
    let value = 0
    const row = prices[t]
    for (let i = 0; i < assets; i++) value += shares[i] * row[i]
    equity[t] = { date: dates[t], value }
  }
  return equity
}
