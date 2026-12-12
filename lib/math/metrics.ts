import { DAYS_PER_YEAR, TRADING_DAYS } from "./constants"
import { mean, sampleStd } from "./stats"

const MS_PER_DAY = 86_400_000

export type EquityPoint = { date: string; value: number }

export type DrawdownPoint = { date: string; drawdown: number }

export type DrawdownResult = {
  series: DrawdownPoint[]
  /** Most negative peak-to-trough decline. Zero when the curve never falls. */
  maxDrawdown: number
  peakDate: string | null
  troughDate: string | null
}

export type AnnualReturn = {
  year: number
  /** Simple return from the prior year-end (or the first point, for the opening year). */
  return: number
  /** True when the year is not covered from early January through late December. */
  partial: boolean
}

export type Performance = {
  cagr: number
  volatility: number
  sharpe: number
  sortino: number
  maxDrawdown: number
  peakDate: string | null
  troughDate: string | null
  endingValue: number
  totalReturn: number
  tradingDays: number
}

export function yearFraction(start: string, end: string): number {
  const a = Date.parse(`${start}T00:00:00Z`)
  const b = Date.parse(`${end}T00:00:00Z`)
  if (!Number.isFinite(a) || !Number.isFinite(b)) return Number.NaN
  return (b - a) / MS_PER_DAY / DAYS_PER_YEAR
}

/** Compound annual growth rate. `years` is a calendar year-fraction. */
export function cagr(startValue: number, endValue: number, years: number): number {
  if (!(startValue > 0) || !(years > 0)) return Number.NaN
  if (endValue <= 0) return -1
  return (endValue / startValue) ** (1 / years) - 1
}

export function equityReturns(equity: { value: number }[]): number[] {
  const out: number[] = []
  for (let i = 1; i < equity.length; i++) {
    const prev = equity[i - 1].value
    out.push(prev > 0 ? equity[i].value / prev - 1 : Number.NaN)
  }
  return out
}

/**
 * Annualized volatility of daily simple returns.
 * Sample standard deviation times √252.
 */
export function annualizedVolatility(dailyReturns: number[]): number {
  if (dailyReturns.length < 2) return Number.NaN
  return sampleStd(dailyReturns) * Math.sqrt(TRADING_DAYS)
}

/**
 * Sharpe ratio of daily simple returns.
 * Excess is r − r_f/252. The ratio is mean(excess) / sampleStd(excess) × √252.
 * Zero volatility becomes ±Infinity when the mean excess is not zero.
 */
export function sharpeRatio(dailyReturns: number[], riskFreeAnnual: number): number {
  if (dailyReturns.length < 2) return Number.NaN
  const rfDaily = riskFreeAnnual / TRADING_DAYS
  const excess = new Array<number>(dailyReturns.length)
  for (let i = 0; i < dailyReturns.length; i++) excess[i] = dailyReturns[i] - rfDaily
  return ratioAnnualized(excess, sampleStd(excess))
}

/**
 * Sortino ratio. Downside deviation is the square root of the average squared
 * negative excess return, using every day in the denominator (N, not N − 1).
 * The minimum acceptable return is the same daily risk-free rate as the Sharpe ratio.
 */
export function sortinoRatio(dailyReturns: number[], riskFreeAnnual: number): number {
  if (dailyReturns.length < 2) return Number.NaN
  const rfDaily = riskFreeAnnual / TRADING_DAYS
  const excess = new Array<number>(dailyReturns.length)
  let downside = 0
  for (let i = 0; i < dailyReturns.length; i++) {
    const e = dailyReturns[i] - rfDaily
    excess[i] = e
    if (e < 0) downside += e * e
  }
  const deviation = Math.sqrt(downside / excess.length)
  return ratioAnnualized(excess, deviation)
}

function ratioAnnualized(excess: number[], deviation: number): number {
  const m = mean(excess)
  if (deviation === 0) {
    if (m > 0) return Number.POSITIVE_INFINITY
    if (m < 0) return Number.NEGATIVE_INFINITY
    return 0
  }
  return (m / deviation) * Math.sqrt(TRADING_DAYS)
}

export function drawdownSeries(equity: EquityPoint[]): DrawdownResult {
  let peak = Number.NEGATIVE_INFINITY
  let peakDate: string | null = null
  let maxDrawdown = 0
  let troughDate: string | null = null
  let maxPeakDate: string | null = null
  const series: DrawdownPoint[] = new Array(equity.length)

  for (let i = 0; i < equity.length; i++) {
    const point = equity[i]
    if (point.value >= peak) {
      peak = point.value
      peakDate = point.date
    }
    const drawdown = peak > 0 ? point.value / peak - 1 : 0
    if (drawdown < maxDrawdown) {
      maxDrawdown = drawdown
      troughDate = point.date
      maxPeakDate = peakDate
    }
    series[i] = { date: point.date, drawdown }
  }

  return {
    series,
    maxDrawdown,
    peakDate: maxPeakDate,
    troughDate,
  }
}

/**
 * Calendar-year simple returns.
 * A year is partial when its first sample is after January 10 or its last
 * sample is before December 20. That treats a window opening on the first
 * January session as a full year, and flags mid-year starts and ends.
 */
export function annualReturns(equity: EquityPoint[]): AnnualReturn[] {
  if (equity.length === 0) return []
  const byYear = new Map<number, EquityPoint[]>()
  for (let i = 0; i < equity.length; i++) {
    const point = equity[i]
    const year = Number(point.date.slice(0, 4))
    const bucket = byYear.get(year)
    if (bucket) bucket.push(point)
    else byYear.set(year, [point])
  }

  const years = [...byYear.keys()].sort((a, b) => a - b)
  const out: AnnualReturn[] = []
  for (let i = 0; i < years.length; i++) {
    const year = years[i]
    const points = byYear.get(year)
    if (!points || points.length === 0) continue
    const end = points[points.length - 1]
    const base = i === 0 ? points[0].value : byYear.get(years[i - 1])!.at(-1)!.value
    const startMd = points[0].date.slice(5)
    const endMd = end.date.slice(5)
    out.push({
      year,
      return: base > 0 ? end.value / base - 1 : Number.NaN,
      partial: startMd > "01-10" || endMd < "12-20",
    })
  }
  return out
}

export function summarize(equity: EquityPoint[], riskFreeAnnual: number): Performance & {
  drawdown: DrawdownPoint[]
  annual: AnnualReturn[]
} {
  const returns = equityReturns(equity)
  const years = equity.length >= 2 ? yearFraction(equity[0].date, equity[equity.length - 1].date) : Number.NaN
  const startValue = equity[0]?.value ?? Number.NaN
  const endingValue = equity[equity.length - 1]?.value ?? Number.NaN
  const drawdown = drawdownSeries(equity)
  return {
    cagr: cagr(startValue, endingValue, years),
    volatility: annualizedVolatility(returns),
    sharpe: sharpeRatio(returns, riskFreeAnnual),
    sortino: sortinoRatio(returns, riskFreeAnnual),
    maxDrawdown: drawdown.maxDrawdown,
    peakDate: drawdown.peakDate,
    troughDate: drawdown.troughDate,
    endingValue,
    totalReturn: startValue > 0 ? endingValue / startValue - 1 : Number.NaN,
    tradingDays: returns.length,
    drawdown: drawdown.series,
    annual: annualReturns(equity),
  }
}
