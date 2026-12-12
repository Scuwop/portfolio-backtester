import { BacktestError } from "../errors"
import { MIN_TRADING_DAYS } from "../math/constants"
import { buildFrontier } from "../math/frontier"
import { summarize, type AnnualReturn } from "../math/metrics"
import { alignBars, simulateEquity, type Bar, type Rebalance } from "../math/simulate"
import { correlationMatrix, hashSeed, simpleReturns } from "../math/stats"
import type { BacktestSuccess, Metrics } from "../types"
import { weightsToPercents } from "../weights"

export type PricedAsset = {
  ticker: string
  name: string | null
  bars: Bar[]
}

function metricsOf(summary: ReturnType<typeof summarize>): Metrics {
  return {
    cagr: summary.cagr,
    volatility: summary.volatility,
    sharpe: summary.sharpe,
    sortino: summary.sortino,
    maxDrawdown: summary.maxDrawdown,
    peakDate: summary.peakDate,
    troughDate: summary.troughDate,
    endingValue: summary.endingValue,
    totalReturn: summary.totalReturn,
    tradingDays: summary.tradingDays,
  }
}

function span(bars: Bar[]): { first: string; last: string } | null {
  if (bars.length === 0) return null
  let first = bars[0].date
  let last = bars[0].date
  for (let i = 1; i < bars.length; i++) {
    const date = bars[i].date
    if (date < first) first = date
    if (date > last) last = date
  }
  return { first, last }
}

function shiftDays(iso: string, days: number): string {
  const time = Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000
  return new Date(time).toISOString().slice(0, 10)
}

function zipAnnual(portfolio: AnnualReturn[], benchmark: AnnualReturn[]): BacktestSuccess["annual"] {
  const right = new Map(benchmark.map((row) => [row.year, row]))
  return portfolio.map((row) => {
    const other = right.get(row.year)
    return {
      year: row.year,
      portfolio: row.return,
      benchmark: other ? other.return : Number.NaN,
      partial: row.partial || (other ? other.partial : true),
    }
  })
}

export function runBacktest(input: {
  holdings: PricedAsset[]
  weights: number[]
  benchmark: PricedAsset
  initial: number
  rebalance: Rebalance
  riskFreeAnnual: number
  riskFreeSource: BacktestSuccess["riskFreeSource"]
  riskFreeDetail: string
  requestedStart: string
  requestedEnd: string
  rescaled: boolean
}): BacktestSuccess {
  const warnings: string[] = []
  if (input.rescaled) {
    warnings.push("Weights did not sum to 100% and were rescaled so the portfolio is fully invested.")
  }

  const assets = [...input.holdings]
  const benchmarkIsHolding = input.holdings.some((asset) => asset.ticker === input.benchmark.ticker)
  const priced = benchmarkIsHolding ? assets : [...assets, input.benchmark]

  for (const asset of priced) {
    const range = span(asset.bars)
    if (!range) {
      throw new BacktestError(`No price history for ${asset.ticker}. Check the ticker.`)
    }
    if (range.first > shiftDays(input.requestedStart, 7)) {
      warnings.push(`${asset.ticker} history starts ${range.first}, after the requested ${input.requestedStart}.`)
    }
    if (range.last < shiftDays(input.requestedEnd, -7)) {
      warnings.push(`${asset.ticker} history ends ${range.last}, before the requested ${input.requestedEnd}.`)
    }
  }

  const aligned = alignBars(priced.map((asset) => asset.bars))
  if (aligned.dates.length < MIN_TRADING_DAYS + 1) {
    throw new BacktestError(
      `Not enough overlapping trading days (${Math.max(0, aligned.dates.length - 1)}) between these tickers and the benchmark. Widen the dates or drop a newer fund.`,
    )
  }

  const holdingPrices = aligned.prices.map((row) => row.slice(0, input.holdings.length))
  const benchmarkPrices = aligned.prices.map((row) => {
    if (benchmarkIsHolding) {
      const index = input.holdings.findIndex((asset) => asset.ticker === input.benchmark.ticker)
      return [row[index]]
    }
    return [row[row.length - 1]]
  })

  const portfolioEquity = simulateEquity({
    dates: aligned.dates,
    prices: holdingPrices,
    weights: input.weights,
    initial: input.initial,
    rebalance: input.rebalance,
  })
  const benchmarkEquity = simulateEquity({
    dates: aligned.dates,
    prices: benchmarkPrices,
    weights: [1],
    initial: input.initial,
    rebalance: "none",
  })

  const portfolioSummary = summarize(portfolioEquity, input.riskFreeAnnual)
  const benchmarkSummary = summarize(benchmarkEquity, input.riskFreeAnnual)

  const returnColumns: number[][] = []
  const correlationTickers: string[] = input.holdings.map((asset) => asset.ticker)
  for (let i = 0; i < input.holdings.length; i++) {
    const column = holdingPrices.map((row) => row[i])
    returnColumns.push(simpleReturns(column))
  }
  if (!benchmarkIsHolding) {
    correlationTickers.push(input.benchmark.ticker)
    returnColumns.push(simpleReturns(benchmarkPrices.map((row) => row[0])))
  }

  let frontier: BacktestSuccess["frontier"] = null
  try {
    const holdingReturns = returnColumns.slice(0, input.holdings.length)
    frontier = buildFrontier({
      dailyReturns: holdingReturns,
      weights: input.weights,
      riskFreeAnnual: input.riskFreeAnnual,
      seed: hashSeed([
        ...input.holdings.map((asset) => asset.ticker),
        aligned.dates[0],
        aligned.dates[aligned.dates.length - 1],
        input.weights.map((weight) => weight.toFixed(6)).join(","),
      ]),
    })
  } catch {
    warnings.push("The efficient frontier could not be computed for this mix.")
  }

  const percents = weightsToPercents(input.weights)

  return {
    ok: true,
    holdings: input.holdings.map((asset, index) => ({
      ticker: asset.ticker,
      weight: input.weights[index],
      weightPercent: percents[index],
      name: asset.name,
    })),
    benchmarkTicker: input.benchmark.ticker,
    benchmarkName: input.benchmark.name,
    start: aligned.dates[0],
    end: aligned.dates[aligned.dates.length - 1],
    requestedStart: input.requestedStart,
    requestedEnd: input.requestedEnd,
    initial: input.initial,
    rebalance: input.rebalance,
    tradingDays: portfolioSummary.tradingDays,
    riskFreeAnnual: input.riskFreeAnnual,
    riskFreeSource: input.riskFreeSource,
    riskFreeDetail: input.riskFreeDetail,
    warnings,
    portfolio: {
      metrics: metricsOf(portfolioSummary),
      equity: portfolioEquity,
      drawdown: portfolioSummary.drawdown,
    },
    benchmark: {
      metrics: metricsOf(benchmarkSummary),
      equity: benchmarkEquity,
      drawdown: benchmarkSummary.drawdown,
    },
    annual: zipAnnual(portfolioSummary.annual, benchmarkSummary.annual),
    correlation: {
      tickers: correlationTickers,
      matrix: correlationMatrix(returnColumns),
    },
    frontier,
  }
}
