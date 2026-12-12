import { describe, expect, test } from "vitest"
import { annualReturns, cagr, drawdownSeries, sharpeRatio, sortinoRatio, summarize, yearFraction } from "./metrics"
import { annualizedVolatility } from "./metrics"
import { correlationMatrix, covarianceMatrix, pearson } from "./stats"

describe("cagr and year fraction", () => {
  test("doubling in one year-fraction is 100%", () => {
    expect(cagr(100, 200, 1)).toBeCloseTo(1, 12)
  })

  test("121 from 100 over one year is 21%", () => {
    expect(cagr(100, 121, 1)).toBeCloseTo(0.21, 12)
  })

  test("a non-positive ending value is a total loss", () => {
    expect(cagr(100, 0, 2)).toBe(-1)
  })

  test("2021 is 365 days", () => {
    expect(yearFraction("2021-01-01", "2022-01-01")).toBeCloseTo(365 / 365.25, 12)
  })
})

describe("volatility, Sharpe, and Sortino", () => {
  const returns = [0.01, 0.02, -0.01, 0]

  test("annualized volatility uses the sample standard deviation", () => {
    // mean 0.005; squared deviations sum to 0.0005; divisor 3
    const std = Math.sqrt(0.0005 / 3)
    expect(annualizedVolatility(returns)).toBeCloseTo(std * Math.sqrt(252), 10)
  })

  test("Sharpe subtracts a daily slice of the annual risk-free rate", () => {
    // rf daily = 0.252 / 252 = 0.001
    // excess 0.009, 0.019, -0.011, -0.001; mean 0.004
    // squared deviations 0.0005; sample std = sqrt(0.0005 / 3)
    const sharpe = sharpeRatio(returns, 0.252)
    const expected = (0.004 / Math.sqrt(0.0005 / 3)) * Math.sqrt(252)
    expect(sharpe).toBeCloseTo(expected, 8)
  })

  test("Sortino uses every day in the downside second moment", () => {
    // negative excess squares: 0.011^2 + 0.001^2 = 0.000122
    const downside = Math.sqrt(0.000122 / 4)
    const expected = (0.004 / downside) * Math.sqrt(252)
    expect(sortinoRatio(returns, 0.252)).toBeCloseTo(expected, 8)
  })

  test("a flat positive excess with no volatility is an infinite Sharpe", () => {
    expect(sharpeRatio([0.01, 0.01, 0.01], 0)).toBe(Number.POSITIVE_INFINITY)
  })

  test("no down days makes Sortino infinite when the mean excess is positive", () => {
    expect(sortinoRatio([0.02, 0.01, 0.015], 0)).toBe(Number.POSITIVE_INFINITY)
  })
})

describe("drawdown", () => {
  test("finds the deepest peak-to-trough and the dates", () => {
    const result = drawdownSeries([
      { date: "2020-01-01", value: 100 },
      { date: "2020-02-01", value: 150 },
      { date: "2020-03-01", value: 90 },
      { date: "2020-04-01", value: 120 },
    ])
    expect(result.maxDrawdown).toBeCloseTo(90 / 150 - 1, 12)
    expect(result.peakDate).toBe("2020-02-01")
    expect(result.troughDate).toBe("2020-03-01")
    expect(result.series[3].drawdown).toBeCloseTo(120 / 150 - 1, 12)
    expect(result.series[1].drawdown).toBe(0)
  })
})

describe("annual returns", () => {
  test("flags a mid-year start and chains off the prior year-end", () => {
    const rows = annualReturns([
      { date: "2020-06-01", value: 100 },
      { date: "2020-12-31", value: 110 },
      { date: "2021-01-04", value: 112 },
      { date: "2021-12-31", value: 121 },
    ])
    expect(rows).toHaveLength(2)
    expect(rows[0]).toMatchObject({ year: 2020, partial: true })
    expect(rows[0].return).toBeCloseTo(0.1, 12)
    expect(rows[1]).toMatchObject({ year: 2021, partial: false })
    expect(rows[1].return).toBeCloseTo(121 / 110 - 1, 12)
  })
})

describe("correlation", () => {
  test("identical series correlate at 1 and reversed series at -1", () => {
    const up = [1, 2, 3, 4]
    const down = [4, 3, 2, 1]
    expect(pearson(up, up)).toBeCloseTo(1, 12)
    expect(pearson(up, down)).toBeCloseTo(-1, 12)
    expect(pearson([1, 1, 1, 1], up)).toBeNaN()
    const matrix = correlationMatrix([up, down])
    expect(matrix[0][1]).toBeCloseTo(-1, 12)
    expect(matrix[1][1]).toBe(1)
  })

  test("sample covariance of a perfectly scaled pair", () => {
    const cov = covarianceMatrix([
      [0.01, 0.02, 0.03],
      [0.02, 0.04, 0.06],
    ])
    expect(cov[0][0]).toBeCloseTo(0.0001, 12)
    expect(cov[0][1]).toBeCloseTo(0.0002, 12)
  })
})

describe("summarize", () => {
  test("ties the equity curve to CAGR, total return, and drawdown", () => {
    const result = summarize(
      [
        { date: "2021-01-01", value: 100 },
        { date: "2022-01-01", value: 80 },
        { date: "2023-01-01", value: 121 },
      ],
      0,
    )
    const years = yearFraction("2021-01-01", "2023-01-01")
    expect(result.cagr).toBeCloseTo(cagr(100, 121, years), 12)
    expect(result.totalReturn).toBeCloseTo(0.21, 12)
    expect(result.maxDrawdown).toBeCloseTo(80 / 100 - 1, 12)
    expect(result.tradingDays).toBe(2)
    expect(result.endingValue).toBe(121)
  })
})
