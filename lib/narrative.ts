import { formatPct } from "./format"
import type { BacktestSuccess } from "./types"

function points(a: number, b: number): number {
  return (a - b) * 100
}

export function narrative(result: BacktestSuccess): string {
  const portfolio = result.portfolio.metrics
  const bench = result.benchmark.metrics
  const ticker = result.benchmarkTicker
  const cagrGap = points(portfolio.cagr, bench.cagr)

  let growth: string
  if (Math.abs(cagrGap) < 0.15) {
    growth = `Over this window the portfolio's CAGR was about the same as ${ticker}.`
  } else if (cagrGap > 0) {
    growth = `Over this window the portfolio's CAGR was ${cagrGap.toFixed(1)} percentage points higher than ${ticker}.`
  } else {
    growth = `Over this window the portfolio's CAGR was ${Math.abs(cagrGap).toFixed(1)} percentage points lower than ${ticker}.`
  }

  const vol =
    portfolio.volatility < bench.volatility
      ? `lower (${formatPct(portfolio.volatility)} versus ${formatPct(bench.volatility)})`
      : portfolio.volatility > bench.volatility
        ? `higher (${formatPct(portfolio.volatility)} versus ${formatPct(bench.volatility)})`
        : `the same (${formatPct(portfolio.volatility)})`

  const drawdown =
    portfolio.maxDrawdown > bench.maxDrawdown
      ? `smaller (${formatPct(portfolio.maxDrawdown)} versus ${formatPct(bench.maxDrawdown)})`
      : portfolio.maxDrawdown < bench.maxDrawdown
        ? `deeper (${formatPct(portfolio.maxDrawdown)} versus ${formatPct(bench.maxDrawdown)})`
        : `the same (${formatPct(portfolio.maxDrawdown)})`

  return `${growth} Volatility was ${vol}, and the deepest drawdown was ${drawdown}.`
}
