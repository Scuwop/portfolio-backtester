import { describe, expect, test } from "vitest"
import { alignBars, simulateEquity } from "./simulate"

const dates = ["2020-01-31", "2020-02-03", "2020-02-04", "2020-03-02", "2020-03-03"]
const prices = [
  [10, 10],
  [10, 10],
  [20, 10],
  [20, 10],
  [20, 20],
]

describe("alignBars", () => {
  test("keeps only dates present in every series", () => {
    const aligned = alignBars([
      [
        { date: "2020-01-02", adjClose: 1 },
        { date: "2020-01-03", adjClose: 2 },
      ],
      [
        { date: "2020-01-03", adjClose: 5 },
        { date: "2020-01-04", adjClose: 6 },
        { date: "2020-01-02", adjClose: 0 },
      ],
    ])
    expect(aligned.dates).toEqual(["2020-01-03"])
    expect(aligned.prices).toEqual([[2, 5]])
  })
})

describe("simulateEquity", () => {
  test("buy and hold drifts, monthly rebalance resets the mix", () => {
    const shared = { dates, prices, weights: [0.5, 0.5], initial: 100 }
    const held = simulateEquity({ ...shared, rebalance: "none" })
    const monthly = simulateEquity({ ...shared, rebalance: "monthly" })
    const quarterly = simulateEquity({ ...shared, rebalance: "quarterly" })
    const yearly = simulateEquity({ ...shared, rebalance: "yearly" })

    expect(held[0].value).toBe(100)
    expect(held.at(-1)!.value).toBeCloseTo(200, 8)
    expect(monthly.at(-1)!.value).toBeCloseTo(225, 8)
    expect(quarterly.at(-1)!.value).toBeCloseTo(200, 8)
    expect(yearly.at(-1)!.value).toBeCloseTo(200, 8)
    expect(monthly[3].value).toBeCloseTo(150, 8)
  })

  test("a single asset tracks its price, scaled to the starting amount", () => {
    const equity = simulateEquity({
      dates: ["2020-01-02", "2020-01-03", "2020-06-01"],
      prices: [[50], [100], [75]],
      weights: [1],
      initial: 1000,
      rebalance: "none",
    })
    expect(equity.map((point) => point.value)).toEqual([1000, 2000, 1500])
  })
})
