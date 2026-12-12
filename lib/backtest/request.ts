import { BacktestError } from "../errors"
import { MAX_HOLDINGS, MAX_WINDOW_YEARS } from "../math/constants"
import { isRebalance, type Rebalance } from "../math/simulate"
import { yearFraction } from "../math/metrics"
import { sum } from "../math/stats"
import { normalizeTicker } from "../tickers"

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

export type HoldingInput = { ticker: string; weight: number }

export type BacktestRequest = {
  holdings: HoldingInput[]
  start: string
  end: string
  initial: number
  rebalance: Rebalance
  benchmark: string
  rescaled: boolean
}

function validDate(value: string): boolean {
  if (!DATE_RE.test(value)) return false
  const time = Date.parse(`${value}T00:00:00Z`)
  if (!Number.isFinite(time)) return false
  return new Date(time).toISOString().slice(0, 10) === value
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null
  return value as Record<string, unknown>
}

export function parseBacktestRequest(body: unknown): BacktestRequest {
  const record = asRecord(body)
  if (!record) throw new BacktestError("Send a JSON object with holdings, dates, and a benchmark.")

  const rawHoldings = record.holdings
  if (!Array.isArray(rawHoldings) || rawHoldings.length === 0) {
    throw new BacktestError("Add at least one ticker.")
  }
  if (rawHoldings.length > MAX_HOLDINGS) {
    throw new BacktestError(`Use at most ${MAX_HOLDINGS} holdings.`)
  }

  const parsed: { ticker: string; weight: number }[] = []
  const seen = new Set<string>()
  for (const item of rawHoldings) {
    const row = asRecord(item)
    if (!row) throw new BacktestError("Each holding needs a ticker and a weight.")
    const ticker = normalizeTicker(row.ticker)
    if (!ticker) {
      throw new BacktestError("Use tickers like VTI, BRK-B, or SPY. Letters, digits, and a single dot or hyphen.")
    }
    if (seen.has(ticker)) throw new BacktestError(`${ticker} is duplicated. Combine the weights into one row.`)
    seen.add(ticker)
    const weight = typeof row.weight === "number" ? row.weight : Number(row.weight)
    if (!Number.isFinite(weight) || weight <= 0) {
      throw new BacktestError("Weights have to be greater than zero. Remove a ticker instead of giving it 0.")
    }
    parsed.push({ ticker, weight })
  }

  let weights = parsed.map((holding) => holding.weight)
  if (weights.some((weight) => weight > 1)) {
    weights = weights.map((weight) => weight / 100)
  }
  const weightSum = sum(weights)
  if (!(weightSum > 0)) throw new BacktestError("Weights have to be greater than zero.")
  const rescaled = Math.abs(weightSum - 1) > 0.01
  const holdings = parsed.map((holding, index) => ({
    ticker: holding.ticker,
    weight: weights[index] / weightSum,
  }))

  const start = typeof record.start === "string" ? record.start : ""
  const end = typeof record.end === "string" ? record.end : ""
  if (!validDate(start) || !validDate(end)) throw new BacktestError("Use start and end dates as YYYY-MM-DD.")
  if (start >= end) throw new BacktestError("The start date has to be before the end date.")
  if (start < "1990-01-01") throw new BacktestError("Pick a start date on or after 1990-01-01.")
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date())
  if (end > today) throw new BacktestError("The end date cannot be in the future.")
  const span = yearFraction(start, end)
  if (!(span * 365.25 >= 30)) throw new BacktestError("Pick a window of at least 30 days.")
  if (span > MAX_WINDOW_YEARS) throw new BacktestError(`Pick a window of ${MAX_WINDOW_YEARS} years or less.`)

  const initial = typeof record.initial === "number" ? record.initial : Number(record.initial)
  if (!Number.isFinite(initial) || initial < 1 || initial > 1_000_000_000) {
    throw new BacktestError("Starting amount has to be between 1 and 1,000,000,000.")
  }

  const rebalanceRaw = typeof record.rebalance === "string" ? record.rebalance : ""
  if (!isRebalance(rebalanceRaw)) {
    throw new BacktestError("Choose a rebalance frequency of none, monthly, quarterly, or yearly.")
  }

  const benchmark = normalizeTicker(record.benchmark)
  if (!benchmark) throw new BacktestError("The benchmark ticker is not valid. SPY is the default.")

  return {
    holdings,
    start,
    end,
    initial,
    rebalance: rebalanceRaw,
    benchmark,
    rescaled,
  }
}
