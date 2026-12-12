import { PRESETS } from "./presets"
import { isRebalance, type Rebalance } from "./math/simulate"
import { formatWeightPercent } from "./weights"

export type PortfolioQuery = {
  holdings: { ticker: string; weightPercent: number }[]
  start: string
  end: string
  initial: number
  rebalance: Rebalance
  benchmark: string
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const HOLDING_RE = /^([A-Za-z^][A-Za-z0-9.\-]{0,12}):(\d+(?:\.\d+)?)$/

export function nyDateISO(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date)
}

export function defaultQuery(now = new Date()): PortfolioQuery {
  const end = nyDateISO(now)
  const year = Number(end.slice(0, 4)) - 10
  return {
    holdings: PRESETS[0].holdings.map((holding) => ({ ...holding })),
    start: `${year}-01-01`,
    end,
    initial: 10_000,
    rebalance: "yearly",
    benchmark: "SPY",
  }
}

export function serializeQuery(query: PortfolioQuery): string {
  const params = new URLSearchParams()
  params.set("h", query.holdings.map((holding) => `${holding.ticker}:${formatWeightPercent(holding.weightPercent)}`).join(","))
  params.set("from", query.start)
  params.set("to", query.end)
  params.set("cash", String(query.initial))
  params.set("reb", query.rebalance)
  params.set("bench", query.benchmark)
  return params.toString()
}

function validDate(value: string): boolean {
  if (!DATE_RE.test(value)) return false
  const time = Date.parse(`${value}T00:00:00Z`)
  if (!Number.isFinite(time)) return false
  return new Date(time).toISOString().slice(0, 10) === value
}

export function parseQueryString(search: string): PortfolioQuery | null {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search)
  const rawHoldings = params.get("h")
  if (!rawHoldings) return null
  const holdings: PortfolioQuery["holdings"] = []
  for (const part of rawHoldings.split(",")) {
    const match = HOLDING_RE.exec(part.trim())
    if (!match) return null
    const weightPercent = Number(match[2])
    if (!(weightPercent > 0)) return null
    holdings.push({ ticker: match[1].toUpperCase(), weightPercent })
  }
  if (holdings.length === 0 || holdings.length > 8) return null

  const start = params.get("from") ?? ""
  const end = params.get("to") ?? ""
  if (!validDate(start) || !validDate(end) || start >= end) return null

  const initial = Number(params.get("cash"))
  if (!Number.isFinite(initial) || initial < 1 || initial > 1_000_000_000) return null

  const rebalanceRaw = params.get("reb") ?? ""
  if (!isRebalance(rebalanceRaw)) return null

  const benchmark = (params.get("bench") ?? "").trim().toUpperCase()
  if (!/^[A-Z^][A-Z0-9.\-]{0,12}$/.test(benchmark)) return null

  return { holdings, start, end, initial, rebalance: rebalanceRaw, benchmark }
}

export function queryFromSearchParams(
  raw: Record<string, string | string[] | undefined>,
): PortfolioQuery | null {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === "string") params.set(key, value)
    else if (Array.isArray(value) && value[0]) params.set(key, value[0])
  }
  if ([...params.keys()].length === 0) return null
  return parseQueryString(params.toString())
}
