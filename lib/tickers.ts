const TICKER_RE = /^[A-Z][A-Z0-9]{0,9}(?:[.-][A-Z0-9]{1,4})?$|^\^[A-Z0-9]{1,10}$/

export function normalizeTicker(raw: unknown): string | null {
  if (typeof raw !== "string") return null
  const ticker = raw.trim().toUpperCase()
  if (!TICKER_RE.test(ticker)) return null
  return ticker
}
