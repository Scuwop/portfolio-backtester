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

export async function loadRiskFree(start: string, end: string): Promise<RiskFree> {
  try {
    let points = getCached<FredPoint[]>("fred:DGS3MO")
    if (!points) {
      const response = await fetch(FRED_URL, {
        headers: { Accept: "text/csv" },
        cache: "no-store",
        signal: AbortSignal.timeout(12_000),
      })
      if (!response.ok) return FALLBACK
      points = parseFredCsv(await response.text())
      if (points.length === 0) return FALLBACK
      setCached("fred:DGS3MO", points, FRED_TTL_MS)
    }
    const rate = riskFreeFromObservations(points, start, end)
    if (!rate) return FALLBACK
    return { annual: rate.annual, source: "fred:DGS3MO", detail: rate.detail }
  } catch {
    return FALLBACK
  }
}
