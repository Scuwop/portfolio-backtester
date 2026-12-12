"use client"

import { useEffect, useRef, useState, type FormEvent } from "react"
import { Results } from "@/components/results"
import { csvFilename, toCsv } from "@/lib/csv"
import { normalizeTicker } from "@/lib/tickers"
import { PRESETS, SUGGESTED_TICKERS } from "@/lib/presets"
import type { BacktestResponse, BacktestSuccess } from "@/lib/types"
import type { PortfolioQuery } from "@/lib/url"
import { serializeQuery } from "@/lib/url"
import type { Rebalance } from "@/lib/math/simulate"
import { REBALANCE_FREQUENCIES } from "@/lib/math/simulate"
import { formatWeightPercent, weightsForForm } from "@/lib/weights"

type Row = { id: string; ticker: string; weight: string }

const REBALANCE_LABEL: Record<Rebalance, string> = {
  none: "No rebalance",
  monthly: "Monthly",
  quarterly: "Quarterly",
  yearly: "Yearly",
}

function toRows(holdings: PortfolioQuery["holdings"]): Row[] {
  return holdings.map((holding, index) => ({
    id: `${holding.ticker}-${index}`,
    ticker: holding.ticker,
    weight: formatWeightPercent(holding.weightPercent),
  }))
}

function validate(input: {
  rows: Row[]
  start: string
  end: string
  cash: string
  benchmark: string
}): string | null {
  if (input.rows.length === 0) return "Add at least one ticker."
  if (input.rows.length > 8) return "Use at most 8 holdings."
  const seen = new Set<string>()
  for (const row of input.rows) {
    const ticker = normalizeTicker(row.ticker)
    if (!ticker) return "Use tickers like VTI, BRK-B, or SPY."
    if (seen.has(ticker)) return `${ticker} is duplicated. Combine the weights into one row.`
    seen.add(ticker)
    const weight = Number(row.weight)
    if (!Number.isFinite(weight) || weight <= 0) return "Weights have to be greater than zero."
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.start) || !/^\d{4}-\d{2}-\d{2}$/.test(input.end)) {
    return "Use start and end dates as YYYY-MM-DD."
  }
  if (input.start >= input.end) return "The start date has to be before the end date."
  const cash = Number(input.cash)
  if (!Number.isFinite(cash) || cash < 1 || cash > 1_000_000_000) {
    return "Starting amount has to be between 1 and 1,000,000,000."
  }
  if (!normalizeTicker(input.benchmark)) return "The benchmark ticker is not valid. SPY is the default."
  return null
}

function snapshot(rows: Row[], start: string, end: string, cash: string, rebalance: Rebalance, benchmark: string): PortfolioQuery {
  return {
    holdings: rows.map((row) => ({
      ticker: row.ticker.trim().toUpperCase(),
      weightPercent: Number(row.weight),
    })),
    start,
    end,
    initial: Number(cash),
    rebalance,
    benchmark: benchmark.trim().toUpperCase(),
  }
}

export function Backtester({ initial }: { initial: PortfolioQuery }) {
  const [rows, setRows] = useState<Row[]>(() => toRows(initial.holdings))
  const [start, setStart] = useState(initial.start)
  const [end, setEnd] = useState(initial.end)
  const [cash, setCash] = useState(String(initial.initial))
  const [rebalance, setRebalance] = useState<Rebalance>(initial.rebalance)
  const [benchmark, setBenchmark] = useState(initial.benchmark)
  const [runId, setRunId] = useState(1)
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading")
  const [result, setResult] = useState<BacktestSuccess | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState<"idle" | "done" | "failed">("idle")
  const [dirty, setDirty] = useState(false)
  const requestRef = useRef<PortfolioQuery>(initial)
  const dirtyRef = useRef(false)
  const idRef = useRef(0)
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    let cancelled = false
    const query = requestRef.current

    void (async () => {
      try {
        const response = await fetch("/api/backtest", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            holdings: query.holdings.map((holding) => ({
              ticker: holding.ticker,
              weight: holding.weightPercent / 100,
            })),
            start: query.start,
            end: query.end,
            initial: query.initial,
            rebalance: query.rebalance,
            benchmark: query.benchmark,
          }),
        })
        const body = (await response.json()) as BacktestResponse
        if (cancelled || controller.signal.aborted) return
        if (!body.ok) {
          setStatus("error")
          setError(body.error || "The backtest could not be run.")
          return
        }
        setResult(body)
        setStatus("ready")
        const next: PortfolioQuery = {
          holdings: body.holdings.map((holding) => ({
            ticker: holding.ticker,
            weightPercent: holding.weightPercent,
          })),
          start: body.start,
          end: body.end,
          initial: body.initial,
          rebalance: body.rebalance,
          benchmark: body.benchmarkTicker,
        }
        if (!dirtyRef.current) {
          setRows(toRows(next.holdings))
          setStart(next.start)
          setEnd(next.end)
          setBenchmark(next.benchmark)
          setCash(String(next.initial))
          requestRef.current = next
        }
        window.history.replaceState(null, "", `/?${serializeQuery(next)}`)
      } catch (caught) {
        if (cancelled || controller.signal.aborted) return
        if (caught instanceof Error && caught.name === "AbortError") return
        setStatus("error")
        setError("The backtest request failed. Check your connection and try again.")
      }
    })()

    return () => {
      cancelled = true
      controller.abort()
    }
  }, [runId])

  useEffect(() => {
    return () => {
      if (copyTimer.current) clearTimeout(copyTimer.current)
    }
  }, [])

  function markDirty() {
    dirtyRef.current = true
    setDirty(true)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const message = validate({ rows, start, end, cash, benchmark })
    if (message) {
      setError(message)
      setStatus(result ? "ready" : "error")
      return
    }
    dirtyRef.current = false
    setDirty(false)
    setError(null)
    setStatus("loading")
    requestRef.current = snapshot(rows, start, end, cash, rebalance, benchmark)
    setRunId((value) => value + 1)
  }

  function applyPreset(holdings: PortfolioQuery["holdings"]) {
    const nextRows = toRows(holdings)
    setRows(nextRows)
    dirtyRef.current = false
    setDirty(false)
    setError(null)
    setStatus("loading")
    requestRef.current = snapshot(nextRows, start, end, cash, rebalance, benchmark)
    setRunId((value) => value + 1)
  }

  function applyWeights(weights: number[]) {
    if (!result) return
    const applied = weightsForForm(
      result.holdings.map((holding) => holding.ticker),
      weights,
    )
    if (applied.length === 0) return
    const nextRows = applied.map((holding, index) => ({
      id: `${holding.ticker}-fit-${index}`,
      ticker: holding.ticker,
      weight: formatWeightPercent(holding.weightPercent),
    }))
    setRows(nextRows)
    dirtyRef.current = false
    setDirty(false)
    setStatus("loading")
    requestRef.current = snapshot(nextRows, start, end, cash, rebalance, benchmark)
    setRunId((value) => value + 1)
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setCopied("done")
    } catch {
      setCopied("failed")
    }
    if (copyTimer.current) clearTimeout(copyTimer.current)
    copyTimer.current = setTimeout(() => setCopied("idle"), 2000)
  }

  function downloadCsv() {
    if (!result) return
    const blob = new Blob([toCsv(result)], { type: "text/csv;charset=utf-8" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = csvFilename(result)
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  }

  const weightSum = rows.reduce((total, row) => {
    const value = Number(row.weight)
    return total + (Number.isFinite(value) ? value : 0)
  }, 0)
  const sumText =
    rows.some((row) => !(Number(row.weight) > 0))
      ? "Enter a positive weight for each ticker."
      : Math.abs(weightSum - 100) < 0.05
        ? "Weights sum to 100%."
        : `Weights sum to ${weightSum.toFixed(1)}%. They will be rescaled to 100% when you run.`

  const activePreset = PRESETS.find((preset) => {
    if (preset.holdings.length !== rows.length) return false
    return preset.holdings.every(
      (holding, index) =>
        rows[index].ticker.trim().toUpperCase() === holding.ticker &&
        Math.abs(Number(rows[index].weight) - holding.weightPercent) < 0.051,
    )
  })

  return (
    <div className="stack">
      <p className="sr-only" aria-live="polite">
        {status === "loading" ? "Running backtest." : status === "error" ? error : "Backtest ready."}
      </p>
      <form className="desk-card form-grid" onSubmit={submit}>
        <fieldset className="presets">
          <legend>Presets</legend>
          {PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className="chip"
              aria-pressed={activePreset?.id === preset.id}
              onClick={() => applyPreset(preset.holdings.map((holding) => ({ ...holding })))}
            >
              {preset.name}
              <small>{preset.blurb}</small>
            </button>
          ))}
        </fieldset>

        <fieldset>
          <legend className="field-legend">Holdings</legend>
          <ul className="holdings">
            {rows.map((row, index) => (
              <li key={row.id} className="holding">
                <div>
                  <label htmlFor={`ticker-${row.id}`}>Ticker {index + 1}</label>
                  <input
                    id={`ticker-${row.id}`}
                    name={`ticker-${index}`}
                    list="tickers"
                    value={row.ticker}
                    autoCapitalize="characters"
                    autoCorrect="off"
                    spellCheck={false}
                    onChange={(event) => {
                      const value = event.target.value
                      markDirty()
                      setRows((current) => current.map((item) => (item.id === row.id ? { ...item, ticker: value } : item)))
                    }}
                  />
                </div>
                <div>
                  <label htmlFor={`weight-${row.id}`}>Weight %</label>
                  <input
                    id={`weight-${row.id}`}
                    name={`weight-${index}`}
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="any"
                    value={row.weight}
                    onChange={(event) => {
                      const value = event.target.value
                      markDirty()
                      setRows((current) => current.map((item) => (item.id === row.id ? { ...item, weight: value } : item)))
                    }}
                  />
                </div>
                <button
                  type="button"
                  className="btn"
                  disabled={rows.length === 1}
                  aria-label={`Remove ${row.ticker || `row ${index + 1}`}`}
                  onClick={() => {
                    markDirty()
                    setRows((current) => current.filter((item) => item.id !== row.id))
                  }}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
          <p id="weight-sum" className="weight-note">
            {sumText}
          </p>
          <datalist id="tickers">
            {SUGGESTED_TICKERS.map((ticker) => (
              <option key={ticker} value={ticker} />
            ))}
          </datalist>
          {rows.length < 8 ? (
            <button
              type="button"
              className="btn"
              onClick={() => {
                idRef.current += 1
                const id = `new-${idRef.current}`
                markDirty()
                setRows((current) => [...current, { id, ticker: "", weight: "10" }])
              }}
            >
              Add ticker
            </button>
          ) : null}
        </fieldset>

        <div className="control-grid">
          <div className="field">
            <label htmlFor="start">Start</label>
            <input
              id="start"
              name="start"
              type="date"
              value={start}
              min="1990-01-01"
              max={end}
              onChange={(event) => {
                markDirty()
                setStart(event.target.value)
              }}
            />
          </div>
          <div className="field">
            <label htmlFor="end">End</label>
            <input
              id="end"
              name="end"
              type="date"
              value={end}
              min={start}
              onChange={(event) => {
                markDirty()
                setEnd(event.target.value)
              }}
            />
          </div>
          <div className="field">
            <label htmlFor="cash">Starting amount</label>
            <input
              id="cash"
              name="cash"
              type="number"
              inputMode="decimal"
              min="1"
              step="any"
              value={cash}
              onChange={(event) => {
                markDirty()
                setCash(event.target.value)
              }}
            />
          </div>
          <div className="field">
            <label htmlFor="rebalance">Rebalance</label>
            <select
              id="rebalance"
              name="rebalance"
              value={rebalance}
              onChange={(event) => {
                markDirty()
                setRebalance(event.target.value as Rebalance)
              }}
            >
              {REBALANCE_FREQUENCIES.map((frequency) => (
                <option key={frequency} value={frequency}>
                  {REBALANCE_LABEL[frequency]}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="benchmark">Benchmark</label>
            <input
              id="benchmark"
              name="benchmark"
              list="tickers"
              value={benchmark}
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              onChange={(event) => {
                markDirty()
                setBenchmark(event.target.value)
              }}
            />
          </div>
          <div className="actions">
            <button type="submit" className="btn primary" disabled={status === "loading"}>
              {status === "loading" ? "Running…" : "Run backtest"}
            </button>
            <button type="button" className="btn" onClick={() => void copyLink()} disabled={!result}>
              {copied === "done" ? "Link copied" : copied === "failed" ? "Copy the address bar" : "Copy link"}
            </button>
            <button type="button" className="btn" onClick={downloadCsv} disabled={!result}>
              Export CSV
            </button>
          </div>
        </div>
        {dirty && result ? <p className="dirty-note">The form has edits that are not in the result below yet.</p> : null}
      </form>

      {error ? (
        <div className="desk-card alert" role="alert">
          {error}
        </div>
      ) : null}

      {status === "loading" && !result ? (
        <section className="desk-card" aria-busy="true">
          <p>Fetching adjusted closes and the 3-month Treasury yield…</p>
          <div className="skeleton" />
          <div className="skeleton short" />
        </section>
      ) : null}

      {result ? <Results result={result} busy={status === "loading"} onApply={applyWeights} /> : null}
      <noscript>
        <p className="desk-card">Turn on JavaScript to fetch prices and draw the charts. The methodology page still works without it.</p>
      </noscript>
    </div>
  )
}
