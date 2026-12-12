import { BacktestError } from "../errors"
import { loadPrices, type LoadedTicker } from "../market/yahoo"
import { loadRiskFree } from "../market/fred"
import type { BacktestSuccess } from "../types"
import type { BacktestRequest } from "./request"
import { runBacktest, type PricedAsset } from "./run"

function toAsset(loaded: LoadedTicker): PricedAsset {
  return { ticker: loaded.ticker, name: loaded.name, bars: loaded.bars }
}

export async function executeBacktest(
  request: BacktestRequest,
  deps?: {
    loadPrices?: typeof loadPrices
    loadRiskFree?: typeof loadRiskFree
  },
): Promise<BacktestSuccess> {
  const load = deps?.loadPrices ?? loadPrices
  const loadRate = deps?.loadRiskFree ?? loadRiskFree
  const symbols = [request.benchmark, ...request.holdings.map((holding) => holding.ticker)]
  const [book, riskFree] = await Promise.all([load(symbols, request.start, request.end), loadRate(request.start, request.end)])

  const aliasWarnings: string[] = []
  const holdings: PricedAsset[] = []
  const seen = new Set<string>()
  for (const holding of request.holdings) {
    const loaded = book.get(holding.ticker)
    if (!loaded) throw new BacktestError(`No price history for ${holding.ticker}. Check the ticker.`)
    if (loaded.ticker !== holding.ticker) aliasWarnings.push(`Interpreted ${holding.ticker} as ${loaded.ticker}.`)
    if (seen.has(loaded.ticker)) {
      throw new BacktestError(`${loaded.ticker} is duplicated after resolving the ticker.`)
    }
    seen.add(loaded.ticker)
    holdings.push(toAsset(loaded))
  }

  const benchmark = book.get(request.benchmark)
  if (!benchmark) throw new BacktestError(`No price history for ${request.benchmark}. Check the benchmark ticker.`)
  if (benchmark.ticker !== request.benchmark) {
    aliasWarnings.push(`Interpreted benchmark ${request.benchmark} as ${benchmark.ticker}.`)
  }

  const result = runBacktest({
    holdings,
    weights: request.holdings.map((holding) => holding.weight),
    benchmark: toAsset(benchmark),
    initial: request.initial,
    rebalance: request.rebalance,
    riskFreeAnnual: riskFree.annual,
    riskFreeSource: riskFree.source,
    riskFreeDetail: riskFree.detail,
    requestedStart: request.start,
    requestedEnd: request.end,
    rescaled: request.rescaled,
  })

  if (aliasWarnings.length > 0 || riskFree.source === "default") {
    result.warnings = [
      ...aliasWarnings,
      ...(riskFree.source === "default" ? [riskFree.detail] : []),
      ...result.warnings,
    ]
  }
  return result
}
