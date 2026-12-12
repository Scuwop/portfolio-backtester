import { describe, expect, test } from "vitest"
import { buildFrontier, maxSharpeWeights, minVarianceWeights, portfolioStats, targetReturnWeights } from "./frontier"
import { mulberry32 } from "./stats"

const cov = [
  [0.04, 0],
  [0, 0.01],
]
const mean = [0.1, 0.04]

function expectSimplex(weights: number[]) {
  expect(weights.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 8)
  for (const weight of weights) expect(weight).toBeGreaterThanOrEqual(-1e-8)
}

describe("long-only mean variance", () => {
  test("minimum variance matches the analytical two-asset mix", () => {
    const weights = minVarianceWeights(cov, 7)
    expectSimplex(weights)
    expect(weights[0]).toBeCloseTo(0.2, 3)
    expect(weights[1]).toBeCloseTo(0.8, 3)
    const stats = portfolioStats(weights, mean, cov, 0.02)
    expect(stats.annualVolatility).toBeCloseTo(Math.sqrt(0.008), 3)
  })

  test("maximum Sharpe matches the analytical tangency portfolio", () => {
    const weights = maxSharpeWeights(mean, cov, 0.02, 11)
    expectSimplex(weights)
    expect(weights[0]).toBeCloseTo(0.5, 3)
    expect(weights[1]).toBeCloseTo(0.5, 3)
    const stats = portfolioStats(weights, mean, cov, 0.02)
    expect(stats.sharpe).toBeCloseTo(0.05 / Math.sqrt(0.0125), 3)
  })

  test("a dominated asset is not shorted; the long-only mix drops it", () => {
    const weights = maxSharpeWeights([0.12, 0.01], cov, 0.05, 3)
    expectSimplex(weights)
    expect(weights[0]).toBeGreaterThan(0.98)
    expect(weights[1]).toBeLessThan(0.02)
  })

  test("a return target between two assets is the matching mix", () => {
    const weights = targetReturnWeights(mean, cov, 0.07, 5)
    expectSimplex(weights)
    expect(weights[0]).toBeCloseTo(0.5, 2)
    const stats = portfolioStats(weights, mean, cov, 0)
    expect(stats.annualReturn).toBeCloseTo(0.07, 3)
    expect(stats.annualVolatility).toBeCloseTo(Math.sqrt(0.0125), 3)
  })
})

describe("frontier cloud", () => {
  test("optimized points dominate random long-only portfolios", () => {
    const dailyA = [0.001, -0.002, 0.003, 0.0005, -0.001, 0.002, 0.0015, -0.0005]
    const dailyB = [0.0002, 0.0001, -0.0003, 0.0004, 0.0002, -0.0001, 0.0003, 0.0001]
    const frontier = buildFrontier({
      dailyReturns: [dailyA, dailyB],
      weights: [0.6, 0.4],
      riskFreeAnnual: 0.02,
      seed: 99,
      samples: 200,
    })
    expectSimplex(frontier.maxSharpe.weights)
    expectSimplex(frontier.minVariance.weights)
    expectSimplex(frontier.current.weights)
    let worstVol = Number.POSITIVE_INFINITY
    let bestSharpe = Number.NEGATIVE_INFINITY
    for (const sample of frontier.samples) {
      if (sample.annualVolatility < worstVol) worstVol = sample.annualVolatility
      if (sample.sharpe > bestSharpe) bestSharpe = sample.sharpe
    }
    expect(frontier.minVariance.annualVolatility).toBeLessThanOrEqual(worstVol + 1e-6)
    expect(frontier.maxSharpe.sharpe).toBeGreaterThanOrEqual(bestSharpe - 1e-6)
    expect(frontier.curve.length).toBeGreaterThan(2)
    const rng = mulberry32(99)
    const again = mulberry32(99)
    expect(rng()).toBe(again())
  })
})
