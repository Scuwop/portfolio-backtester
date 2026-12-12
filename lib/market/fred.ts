import { DEFAULT_RISK_FREE } from "../math/constants"
import { getCached, setCached } from "./cache"

const FRED_URL = "https://fred.stlouisfed.org/graph/fredgraph.csv?id=DGS3MO"
const FRED_TTL_MS = 12 * 60 * 60 * 1000

export type FredPoint = { date: string; value: number }

export type RiskFree = {
  annual: number
  source: "fred:DGS3MO" | "default"
  detail: string
}

export function parseFredCsv(csv: string): FredPoint[] {
  const lines = csv.trim().split(/\r?\n/)
  const points: FredPoint[] = []
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i]
    if (!line) continue
    const comma = line.indexOf(",")
    if (comma < 0) continue
    const date = line.slice(0, comma).trim()
    const raw = line.slice(comma + 1).trim()
    if (!date || raw === "." || raw === "") continue
    const value = Number(raw)
    if (Number.isFinite(value)) points.push({ date, value })
  }
  return points
}

export function riskFreeFromObservations(
  points: FredPoint[],
  start: string,
  end: string,
): { annual: number; detail: string } | null {
  let sum = 0
  let count = 0
  let first = ""
  let last = ""
  let latestBefore: FredPoint | null = null
  for (let i = 0; i < points.length; i++) {
    const point = points[i]
    if (point.date >= start && point.date <= end) {
      sum += point.value
      count += 1
      if (!first) first = point.date
      last = point.date
    } else if (point.date <= end && (!latestBefore || point.date > latestBefore.date)) {
      latestBefore = point
    }
  }
  if (count > 0) {
    return {
      annual: sum / count / 100,
      detail: `Average of ${count} DGS3MO prints from ${first} to ${last}, inside this window.`,
    }
  }
  if (latestBefore) {
    return {
      annual: latestBefore.value / 100,
      detail: `No DGS3MO prints inside the window. Used the last print on ${latestBefore.date}.`,
    }
  }
  return null
}

const FALLBACK: RiskFree = {
  annual: DEFAULT_RISK_FREE,
  source: "default",
  detail: "FRED was unavailable. Using a 4% stand-in for the 3-month Treasury yield.",
}

// FRED sometimes refuses requests from cloud hosts. Yahoo's ^IRX is the same
// 13-week Treasury bill yield, in percent, so it stands in when FRED fails.
async function loadYahooIrx(): Promise<FredPoint[] | null> {
  const period1 = Math.floor(Date.now() / 1000) - 40 * 365 * 86_400
  const period2 = Math.floor(Date.now() / 1000) + 86_400
  for (const host of ["https://query1.finance.yahoo.com", "https://query2.finance.yahoo.com"]) {
    try {
      const response = await fetch(
        host + "/v8/finance/chart/%5EIRX?period1=" + period1 + "&period2=" + period2 + "&interval=1d",
        {
          headers: {
            Accept: "application/json",
            "User-Agent":
              "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
          },
          cache: "no-store",
          signal: AbortSignal.timeout(12_000),
        },
      )
      if (!response.ok) continue
      const json = (await response.json()) as {
        chart?: { result?: { timestamp?: number[]; indicators?: { quote?: { close?: (number | null)[] }[] } }[] }
      }
      const result = json.chart?.result?.[0]
      const stamps = result?.timestamp ?? []
      const closes = result?.indicators?.quote?.[0]?.close ?? []
      const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" })
      const points: FredPoint[] = []
      for (let i = 0; i < stamps.length; i++) {
        const v = closes[i]
        if (typeof v === "number" && Number.isFinite(v)) points.push({ date: fmt.format(new Date(stamps[i] * 1000)), value: v })
      }
      if (points.length > 0) return points
    } catch {
      // try the next host
    }
  }
  return null
}

export async function loadRiskFree(start: string, end: string): Promise<RiskFree> {
  try {
    let points = getCached<FredPoint[]>("fred:DGS3MO")
    if (!points) {
      const response = await fetch(FRED_URL, {
        headers: {
          Accept: "text/csv,*/*",
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        },
        cache: "no-store",
        signal: AbortSignal.timeout(12_000),
      })
      if (response.ok) points = parseFredCsv(await response.text())
      if (!points || points.length === 0) {
        const alt = await loadYahooIrx()
        if (alt) points = alt
      }
      if (!points || points.length === 0) return FALLBACK
      setCached("fred:DGS3MO", points, FRED_TTL_MS)
    }
    const rate = riskFreeFromObservations(points, start, end)
    if (!rate) return FALLBACK
    return { annual: rate.annual, source: "fred:DGS3MO", detail: rate.detail }
  } catch {
    try {
      const alt = await loadYahooIrx()
      const rate = alt ? riskFreeFromObservations(alt, start, end) : null
      if (alt && rate) {
        setCached("fred:DGS3MO", alt, FRED_TTL_MS)
        return { annual: rate.annual, source: "fred:DGS3MO", detail: rate.detail }
      }
    } catch {
      // fall through to the labeled fallback
    }
    return FALLBACK
  }
}
