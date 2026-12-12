import { afterEach, describe, expect, test, vi } from "vitest"
import { BacktestError } from "../errors"
import { clearMarketCache } from "./cache"
import { parseFredCsv, riskFreeFromObservations } from "./fred"
import { loadTicker, parseYahooChart } from "./yahoo"

afterEach(() => {
  clearMarketCache()
  vi.unstubAllGlobals()
})

function chart(symbol: string) {
  const stamp = (iso: string) => Date.parse(`${iso}T16:00:00Z`) / 1000
  return {
    chart: {
      result: [
        {
          meta: { symbol, longName: `${symbol} Fund` },
          timestamp: [stamp("2024-01-02"), stamp("2024-01-03"), stamp("2024-01-04")],
          indicators: {
            quote: [{ close: [10, 11, 12] }],
            adjclose: [{ adjclose: [9, null, 13] }],
          },
        },
      ],
      error: null,
    },
  }
}

describe("Yahoo chart parsing", () => {
  test("prefers adjusted close and falls back when it is missing", () => {
    const parsed = parseYahooChart(chart("AAA"), "AAA")
    expect(parsed.name).toBe("AAA Fund")
    expect(parsed.bars.map((bar) => bar.adjClose)).toEqual([9, 11, 13])
    expect(parsed.bars[0].date).toBe("2024-01-02")
  })

  test("names a missing ticker", () => {
    expect(() =>
      parseYahooChart({ chart: { result: null, error: { code: "Not Found", description: "No data found" } } }, "ZZZ"),
    ).toThrow(BacktestError)
  })
})

describe("Yahoo fetch fallback", () => {
  test("uses the second host when the first is rate limited", async () => {
    const calls: string[] = []
    vi.stubGlobal("fetch", async (url: string) => {
      calls.push(String(url))
      if (String(url).includes("query1")) return new Response("busy", { status: 429 })
      return new Response(JSON.stringify(chart("SPY")), { status: 200 })
    })
    const loaded = await loadTicker("SPY", "2024-01-02", "2024-01-04")
    expect(loaded.bars).toHaveLength(3)
    expect(calls[0]).toContain("query1.finance.yahoo.com")
    expect(calls[1]).toContain("query2.finance.yahoo.com")
  })

  test("tries hyphenated class shares when the dotted ticker is unknown", async () => {
    vi.stubGlobal("fetch", async (url: string) => {
      if (String(url).includes("BRK.B")) {
        return new Response(
          JSON.stringify({ chart: { result: null, error: { code: "Not Found", description: "No data found" } } }),
          { status: 200 },
        )
      }
      return new Response(JSON.stringify(chart("BRK-B")), { status: 200 })
    })
    const loaded = await loadTicker("BRK.B", "2024-01-02", "2024-01-04")
    expect(loaded.ticker).toBe("BRK-B")
    expect(loaded.requested).toBe("BRK.B")
  })
})

describe("FRED DGS3MO", () => {
  test("skips missing prints and averages the window", () => {
    const points = parseFredCsv("observation_date,DGS3MO\n2024-01-02,5.00\n2024-01-03,.\n2024-01-04,5.50\n2024-06-01,4.00\n")
    expect(points).toHaveLength(3)
    const rate = riskFreeFromObservations(points, "2024-01-01", "2024-01-31")
    expect(rate?.annual).toBeCloseTo(0.0525, 8)
    expect(rate?.detail).toContain("2 DGS3MO")
  })

  test("uses the last print before an empty window", () => {
    const points = parseFredCsv("observation_date,DGS3MO\n2020-01-02,1.50\n")
    const rate = riskFreeFromObservations(points, "2024-01-01", "2024-02-01")
    expect(rate?.annual).toBeCloseTo(0.015, 8)
  })
})
