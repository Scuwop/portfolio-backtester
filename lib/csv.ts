import type { BacktestSuccess } from "./types"

function cell(value: string | number): string {
  const text = String(value)
  if (/[",\n]/.test(text)) return `"${text.replaceAll('"', '""')}"`
  return text
}

function row(values: (string | number)[]): string {
  return values.map(cell).join(",")
}

function metric(value: number): string {
  return Number.isFinite(value) ? value.toFixed(6) : ""
}

export function toCsv(result: BacktestSuccess): string {
  const lines: string[] = [
    row(["portfolio_backtest"]),
    row(["metric", "portfolio", "benchmark"]),
    row(["cagr", metric(result.portfolio.metrics.cagr), metric(result.benchmark.metrics.cagr)]),
    row(["volatility", metric(result.portfolio.metrics.volatility), metric(result.benchmark.metrics.volatility)]),
    row(["sharpe", metric(result.portfolio.metrics.sharpe), metric(result.benchmark.metrics.sharpe)]),
    row(["sortino", metric(result.portfolio.metrics.sortino), metric(result.benchmark.metrics.sortino)]),
    row(["max_drawdown", metric(result.portfolio.metrics.maxDrawdown), metric(result.benchmark.metrics.maxDrawdown)]),
    row(["total_return", metric(result.portfolio.metrics.totalReturn), metric(result.benchmark.metrics.totalReturn)]),
    row(["final_value", result.portfolio.metrics.endingValue.toFixed(2), result.benchmark.metrics.endingValue.toFixed(2)]),
    row(["start", result.start]),
    row(["end", result.end]),
    row(["initial", result.initial]),
    row(["rebalance", result.rebalance]),
    row(["benchmark", result.benchmarkTicker]),
    row(["risk_free_annual", metric(result.riskFreeAnnual)]),
    row(["risk_free_source", result.riskFreeSource]),
    row(["risk_free_detail", result.riskFreeDetail]),
    "",
    row(["holdings"]),
    row(["ticker", "name", "weight"]),
  ]

  for (const holding of result.holdings) {
    lines.push(row([holding.ticker, holding.name ?? "", holding.weight.toFixed(6)]))
  }

  lines.push("", row(["daily"]), row(["date", "portfolio_value", "benchmark_value", "portfolio_drawdown", "benchmark_drawdown"]))
  for (let i = 0; i < result.portfolio.equity.length; i++) {
    const portfolio = result.portfolio.equity[i]
    const benchmark = result.benchmark.equity[i]
    const portfolioDd = result.portfolio.drawdown[i]
    const benchmarkDd = result.benchmark.drawdown[i]
    lines.push(
      row([
        portfolio.date,
        portfolio.value.toFixed(4),
        benchmark?.value.toFixed(4) ?? "",
        portfolioDd?.drawdown.toFixed(6) ?? "",
        benchmarkDd?.drawdown.toFixed(6) ?? "",
      ]),
    )
  }

  lines.push("", row(["annual"]), row(["year", "portfolio_return", "benchmark_return", "partial"]))
  for (const year of result.annual) {
    lines.push(row([year.year, metric(year.portfolio), metric(year.benchmark), year.partial ? "yes" : "no"]))
  }

  lines.push("", row(["correlation", ...result.correlation.tickers]))
  result.correlation.matrix.forEach((matrixRow, index) => {
    lines.push(row([result.correlation.tickers[index], ...matrixRow.map((value) => metric(value))]))
  })

  lines.push("")
  return lines.join("\n")
}

export function csvFilename(result: BacktestSuccess): string {
  const tickers = result.holdings.map((holding) => holding.ticker.toLowerCase()).join("-")
  return `backtest-${tickers}-${result.start.slice(0, 4)}-${result.end.slice(0, 4)}.csv`
}
