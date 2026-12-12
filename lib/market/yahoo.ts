import { BacktestError } from "../errors"
import type { Bar } from "../math/simulate"
import { getCached, setCached } from "./cache"

const YAHOO_HOSTS = ["https://query1.finance.yahoo.com", "https://query2.finance.yahoo.com"]
const CACHE_TTL_MS = 6 * 60 * 60 * 1000

const YAHOO_HEADERS = {
  Accept: "application/json",
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
}

export type YahooSeries = { bars: Bar[]; name: string | null }

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null
  return value as Record<string, unknown>
}

function nyDateFromUnix(seconds: number): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(seconds * 1000))
}

export function parseYahooChart(payload: unknown, symbol: string): YahooSeries {
  const root = asRecord(payload)
  const chart = asRecord(root?.chart)
  if (!chart) throw new BacktestError(`Yahoo returned an unreadable response for ${symbol}.`, 502)

  const error = asRecord(chart.error)
  if (error) {
    const code = typeof error.code === "string" ? error.code : ""
    const description = typeof error.description === "string" ? error.description : code || "Unknown Yahoo error"
    const notFound = /not found/i.test(code) || /no data/i.test(description)
    throw new BacktestError(
      notFound
        ? `No price history for ${symbol}. Check the ticker. Yahoo uses BRK-B, not BRK.B.`
        : `Yahoo Finance could not load ${symbol}: ${description}`,
      notFound ? 400 : 502,
    )
  }

  const results = Array.isArray(chart.result) ? chart.result : []
  const result = asRecord(results[0])
  const timestamps = result?.timestamp
  if (!result || !Array.isArray(timestamps) || timestamps.length === 0) {
    throw new BacktestError(`No price history for ${symbol}. Check the ticker.`, 400)
  }

  const indicators = asRecord(result.indicators)
  const adjList = Array.isArray(indicators?.adjclose) ? indicators.adjclose : []
  const quoteList = Array.isArray(indicators?.quote) ? indicators.quote : []
  const adj = asRecord(adjList[0])?.adjclose
  const close = asRecord(quoteList[0])?.close
  const adjValues = Array.isArray(adj) ? adj : []
  const closeValues = Array.isArray(close) ? close : []

  const byDate = new Map<string, number>()
  for (let i = 0; i < timestamps.length; i++) {
    const stamp = timestamps[i]
    if (typeof stamp !== "number") continue
    const adjusted = adjValues[i]
    const raw = closeValues[i]
    const price = typeof adjusted === "number" && Number.isFinite(adjusted) && adjusted > 0 ? adjusted : raw
    if (typeof price !== "number" || !Number.isFinite(price) || price <= 0) continue
    byDate.set(nyDateFromUnix(stamp), price)
  }

  const bars = [...byDate.entries()]
    .sort((a, b) => (a[0] < b[0] ? -1 : 1))
    .map(([date, adjClose]) => ({ date, adjClose }))

  if (bars.length === 0) throw new BacktestError(`No price history for ${symbol}. Check the ticker.`, 400)

  const meta = asRecord(result.meta)
  const longName = typeof meta?.longName === "string" ? meta.longName : null
  const shortName = typeof meta?.shortName === "string" ? meta.shortName : null

  return { bars, name: longName || shortName }
}

function periodBounds(start: string, end: string): { period1: number; period2: number } {
  const period1 = Math.floor(Date.parse(`${start}T00:00:00Z`) / 1000) - 7 * 86_400
  const period2 = Math.floor(Date.parse(`${end}T00:00:00Z`) / 1000) + 2 * 86_400
  return { period1, period2 }
}

async function fetchUncached(symbol: string, period1: number, period2: number, cacheKey: string): Promise<YahooSeries> {
  let last: Error | null = null
  for (const host of YAHOO_HOSTS) {
    const url = `${host}/v8/finance/chart/${encodeURIComponent(symbol)}?period1=${period1}&period2=${period2}&interval=1d&includeAdjustedClose=true&events=div%7Csplit`
    try {
      const response = await fetch(url, {
        headers: YAHOO_HEADERS,
        cache: "no-store",
        signal: AbortSignal.timeout(12_000),
      })
      if (response.status === 429 || response.status >= 500) {
        last = new BacktestError(`Yahoo Finance returned ${response.status} for ${symbol}.`, 502)
        continue
      }
      const json: unknown = await response.json().catch(() => null)
      const parsed = parseYahooChart(json, symbol)
      setCached(cacheKey, parsed, CACHE_TTL_MS)
      return parsed
    } catch (error) {
      if (error instanceof BacktestError && error.status === 400) throw error
      last = error instanceof Error ? error : new Error("Yahoo request failed")
    }
  }
  if (last instanceof BacktestError) throw last
  throw new BacktestError(`Yahoo Finance did not respond for ${symbol}. Try again in a minute.`, 502)
}

export async function fetchYahooChart(symbol: string, start: string, end: string): Promise<YahooSeries> {
  const { period1, period2 } = periodBounds(start, end)
  const cacheKey = `yahoo:${symbol}:${period1}:${period2}`
  const cached = getCached<YahooSeries>(cacheKey)
  const parsed = cached ?? (await fetchUncached(symbol, period1, period2, cacheKey))
  const bars = parsed.bars.filter((bar) => bar.date >= start && bar.date <= end)
  if (bars.length === 0) {
    throw new BacktestError(`No prices for ${symbol} between ${start} and ${end}.`, 400)
  }
  return { bars, name: parsed.name }
}

function alternateTicker(symbol: string): string | null {
  if (symbol.includes(".")) return symbol.replaceAll(".", "-")
  if (symbol.includes("-")) return symbol.replaceAll("-", ".")
  return null
}

export type LoadedTicker = {
  ticker: string
  requested: string
  name: string | null
  bars: { date: string; adjClose: number }[]
}

export async function loadTicker(symbol: string, start: string, end: string): Promise<LoadedTicker> {
  try {
    const chart = await fetchYahooChart(symbol, start, end)
    return { ticker: symbol, requested: symbol, name: chart.name, bars: chart.bars }
  } catch (error) {
    const alt = alternateTicker(symbol)
    if (!alt || !(error instanceof BacktestError) || error.status !== 400) throw error
    try {
      const chart = await fetchYahooChart(alt, start, end)
      return { ticker: alt, requested: symbol, name: chart.name, bars: chart.bars }
    } catch {
      throw error
    }
  }
}

async function mapPool<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length)
  let cursor = 0
  async function worker() {
    while (cursor < items.length) {
      const index = cursor
      cursor += 1
      results[index] = await fn(items[index])
    }
  }
  const workers = Math.min(limit, items.length)
  await Promise.all(Array.from({ length: workers }, () => worker()))
  return results
}

export async function loadPrices(tickers: string[], start: string, end: string): Promise<Map<string, LoadedTicker>> {
  const unique: string[] = []
  const seen = new Set<string>()
  for (const ticker of tickers) {
    if (seen.has(ticker)) continue
    seen.add(ticker)
    unique.push(ticker)
  }
  const loaded = await mapPool(unique, 3, (ticker) => loadTicker(ticker, start, end))
  return new Map(loaded.map((asset) => [asset.requested, asset]))
}
