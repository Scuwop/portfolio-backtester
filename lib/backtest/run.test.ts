import { describe, expect, test } from "vitest"
import { csvFilename, toCsv } from "../csv"
import { narrative } from "../narrative"
import { parseQueryString, serializeQuery } from "../url"
import { weightsForForm, weightsToPercents } from "../weights"
import { parseBacktestRequest } from "./request"
import { runBacktest } from "./run"
import type { Bar } from "../math/simulate"

function series(startIso: string, prices: number[]): Bar[] {
  const start = Date.parse(`${startIso}T00:00:00Z`)
  return prices.map((adjClose, index) => ({
    date: new Date(start + index * 86_400_000).toISOString().slice(0, 10),
    adjClose,
  }))
}

describe("parseBacktestRequest", () => {
  const base = {
    start: "2020-01-01",
    end: "2021-01-01",
    initial: 10000,
    rebalance: "yearly",
    benchmark: "SPY",
  }

  test("treats 60 and 40 as percents that already sum to 100", () => {
    const parsed = parseBacktestRequest({
      ...base,
      holdings: [
        { ticker: "vti", weight: 60 },
        { ticker: "bnd", weight: 40 },
      ],
    })
    expect(parsed.rescaled).toBe(false)
    expect(parsed.holdings[0]).toEqual({ ticker: "VTI", weight: 0.6 })
  })

  test("rescales weights that do not sum to one", () => {
    const parsed = parseBacktestRequest({
      ...base,
      holdings: [
        { ticker: "VTI", weight: 60 },
        { ticker: "BND", weight: 30 },
      ],
    })
    expect(parsed.rescaled).toBe(true)
    expect(parsed.holdings[0].weight).toBeCloseTo(2 / 3, 8)
    expect(parsed.holdings[1].weight).toBeCloseTo(1 / 3, 8)
  })

  test("rejects a bad ticker, a duplicate, and a reversed window", () => {
    expect(() => parseBacktestRequest({ ...base, holdings: [{ ticker: "nope!", weight: 1 }] })).toThrow(/ticker/i)
    expect(() =>
      parseBacktestRequest({
        ...base,
        holdings: [
          { ticker: "VTI", weight: 0.5 },
          { ticker: "VTI", weight: 0.5 },
        ],
      }),
    ).toThrow(/duplicated/i)
    expect(() =>
      parseBacktestRequest({
        ...base,
        start: "2021-01-01",
        end: "2020-01-01",
        holdings: [{ ticker: "VTI", weight: 1 }],
      }),
    ).toThrow(/before/i)
  })
})

describe("runBacktest", () => {
  test("grows a single asset with its price and keeps the benchmark flat", () => {
    const prices = Array.from({ length: 40 }, (_, index) => 100 + index)
    const flat = Array.from({ length: 40 }, () => 50)
    const result = runBacktest({
      holdings: [{ ticker: "AAA", name: "Alpha", bars: series("2020-01-02", prices) }],
      weights: [1],
      benchmark: { ticker: "SPY", name: "S&P", bars: series("2020-01-02", flat) },
      initial: 10_000,
      rebalance: "none",
      riskFreeAnnual: 0.02,
      riskFreeSource: "default",
      riskFreeDetail: "fallback",
      requestedStart: "2020-01-02",
      requestedEnd: "2020-02-10",
      rescaled: false,
    })
    expect(result.portfolio.metrics.endingValue).toBeCloseTo(10_000 * (139 / 100), 6)
    expect(result.benchmark.metrics.endingValue).toBeCloseTo(10_000, 6)
    expect(result.tradingDays).toBe(39)
    expect(result.frontier).not.toBeNull()
    expect(result.correlation.tickers).toEqual(["AAA", "SPY"])
    expect(result.portfolio.metrics.cagr).toBeGreaterThan(0)
  })

  test("refuses a window with too little overlap", () => {
    expect(() =>
      runBacktest({
        holdings: [{ ticker: "AAA", name: null, bars: series("2020-01-02", [1, 2, 3]) }],
        weights: [1],
        benchmark: { ticker: "SPY", name: null, bars: series("2020-01-02", [1, 2, 3]) },
        initial: 100,
        rebalance: "none",
        riskFreeAnnual: 0,
        riskFreeSource: "default",
        riskFreeDetail: "",
        requestedStart: "2020-01-02",
        requestedEnd: "2020-01-04",
        rescaled: false,
      }),
    ).toThrow(/overlapping/i)
  })
})

describe("sharing, weights, and csv", () => {
  test("a portfolio query round-trips through the URL", () => {
    const query = {
      holdings: [
        { ticker: "VTI", weightPercent: 60 },
        { ticker: "BND", weightPercent: 40 },
      ],
      start: "2016-01-01",
      end: "2026-12-11",
      initial: 10000,
      rebalance: "yearly" as const,
      benchmark: "SPY",
    }
    expect(parseQueryString(serializeQuery(query))).toEqual(query)
    expect(parseQueryString("h=nope&from=2016-01-01")).toBeNull()
  })

  test("rounded percents still add to 100", () => {
    expect(weightsToPercents([1 / 3, 1 / 3, 1 / 3]).reduce((a, b) => a + b, 0)).toBeCloseTo(100, 8)
  })

  test("a zero frontier weight is dropped instead of sent as 0%", () => {
    expect(weightsForForm(["VTI", "BND"], [1, 0])).toEqual([{ ticker: "VTI", weightPercent: 100 }])
  })

  test("csv and the plain-language summary name the benchmark", () => {
    const prices = Array.from({ length: 40 }, (_, index) => 100 + index)
    const flat = Array.from({ length: 40 }, () => 50)
    const result = runBacktest({
      holdings: [{ ticker: "AAA", name: "Alpha", bars: series("2020-01-02", prices) }],
      weights: [1],
      benchmark: { ticker: "SPY", name: null, bars: series("2020-01-02", flat) },
      initial: 10_000,
      rebalance: "monthly",
      riskFreeAnnual: 0.01,
      riskFreeSource: "fred:DGS3MO",
      riskFreeDetail: "Average of 2 DGS3MO prints",
      requestedStart: "2020-01-02",
      requestedEnd: "2020-02-10",
      rescaled: false,
    })
    const csv = toCsv(result)
    expect(csv).toContain("portfolio_backtest")
    expect(csv).toContain("AAA")
    expect(csv).toContain(result.start)
    expect(csvFilename(result)).toBe(`backtest-aaa-${result.start.slice(0, 4)}-${result.end.slice(0, 4)}.csv`)
    expect(narrative(result)).toContain("SPY")
  })
})
