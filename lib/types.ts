import type { Rebalance } from "./math/simulate"
import type { FrontierPoint, FrontierSample } from "./math/frontier"

export type Metrics = {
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

export type CurvePoint = { date: string; value: number }
export type DrawdownPoint = { date: string; drawdown: number }

export type AnnualRow = {
  year: number
  portfolio: number
  benchmark: number
  partial: boolean
}

export type BacktestSuccess = {
  ok: true
  holdings: { ticker: string; weight: number; weightPercent: number; name: string | null }[]
  benchmarkTicker: string
  benchmarkName: string | null
  start: string
  end: string
  requestedStart: string
  requestedEnd: string
  initial: number
  rebalance: Rebalance
  tradingDays: number
  riskFreeAnnual: number
  riskFreeSource: "fred:DGS3MO" | "default"
  riskFreeDetail: string
  warnings: string[]
  portfolio: {
    metrics: Metrics
    equity: CurvePoint[]
    drawdown: DrawdownPoint[]
  }
  benchmark: {
    metrics: Metrics
    equity: CurvePoint[]
    drawdown: DrawdownPoint[]
  }
  annual: AnnualRow[]
  correlation: { tickers: string[]; matrix: number[][] }
  frontier: {
    samples: FrontierSample[]
    curve: { annualReturn: number; annualVolatility: number }[]
    maxSharpe: FrontierPoint
    minVariance: FrontierPoint
    current: FrontierPoint
  } | null
}

export type BacktestFailure = { ok: false; error: string }

export type BacktestResponse = BacktestSuccess | BacktestFailure
