"use client"

import { useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react"
import { formatCompactMoney, formatDate, formatMoney, formatPct, formatRatio } from "@/lib/format"
import type { FrontierPoint, FrontierSample } from "@/lib/math/frontier"
import type { AnnualRow, CurvePoint, DrawdownPoint } from "@/lib/types"
import { formatWeightPercent, weightsToPercents } from "@/lib/weights"
import { useElementSize } from "./use-element-size"

type Size = { w: number; h: number }

function extremes(values: number[]): { min: number; max: number } {
  let min = Number.POSITIVE_INFINITY
  let max = Number.NEGATIVE_INFINITY
  for (let i = 0; i < values.length; i++) {
    const value = values[i]
    if (!Number.isFinite(value)) continue
    if (value < min) min = value
    if (value > max) max = value
  }
  if (!Number.isFinite(min) || !Number.isFinite(max)) return { min: 0, max: 1 }
  if (min === max) return { min: min - 1, max: max + 1 }
  return { min, max }
}

function niceTicks(min: number, max: number, count = 4): number[] {
  if (!(max > min)) return [min]
  const rough = (max - min) / count
  const mag = 10 ** Math.floor(Math.log10(rough))
  const residual = rough / mag
  const step = residual >= 7.5 ? 10 * mag : residual >= 3.5 ? 5 * mag : residual >= 1.5 ? 2 * mag : mag
  const start = Math.ceil(min / step) * step
  const ticks: number[] = []
  for (let value = start; value <= max + step * 0.001 && ticks.length < 6; value += step) {
    ticks.push(Number(value.toFixed(8)))
  }
  return ticks.length > 0 ? ticks : [min, max]
}

function pathOf(xs: number[], ys: number[]): string {
  let d = ""
  for (let i = 0; i < xs.length; i++) {
    d += `${i === 0 ? "M" : "L"}${xs[i].toFixed(1)} ${ys[i].toFixed(1)}`
  }
  return d
}

function ChartBox({
  className,
  children,
}: {
  className?: string
  children: (size: Size) => ReactNode
}) {
  const [ref, size] = useElementSize<HTMLDivElement>()
  return (
    <div className={className ? `chart-frame ${className}` : "chart-frame"} ref={ref}>
      {size.w > 0 && size.h > 0 ? children(size) : null}
    </div>
  )
}

function pads(size: Size) {
  return {
    l: size.w < 420 ? 46 : 56,
    r: 12,
    t: 12,
    b: 28,
  }
}

export function EquityChart({
  portfolio,
  benchmark,
  benchmarkTicker,
}: {
  portfolio: CurvePoint[]
  benchmark: CurvePoint[]
  benchmarkTicker: string
}) {
  const [hover, setHover] = useState<number | null>(null)
  const n = Math.min(portfolio.length, benchmark.length)
  const lastPortfolio = portfolio[n - 1]?.value
  const lastBenchmark = benchmark[n - 1]?.value
  let low = Number.POSITIVE_INFINITY
  for (let i = 0; i < n; i++) {
    if (portfolio[i].value < low) low = portfolio[i].value
    if (benchmark[i].value < low) low = benchmark[i].value
  }
  const label = `Growth of the portfolio and ${benchmarkTicker}. Portfolio ends at ${formatMoney(lastPortfolio ?? Number.NaN)}. ${benchmarkTicker} ends at ${formatMoney(lastBenchmark ?? Number.NaN)}.`
  if (n < 2) return <p className="meta-line">Not enough points to chart.</p>

  return (
    <figure>
      <figcaption className="sr-only">{label}</figcaption>
      <ul className="legend">
        <li>
          <span className="swatch" aria-hidden="true" /> Portfolio
        </li>
        <li>
          <span className="swatch bench" aria-hidden="true" /> {benchmarkTicker}, buy and hold
        </li>
      </ul>
      <ChartBox>
        {(size) => {
          const pad = pads(size)
          const plotW = Math.max(1, size.w - pad.l - pad.r)
          const plotH = Math.max(1, size.h - pad.t - pad.b)
          const values: number[] = []
          for (let i = 0; i < n; i++) {
            values.push(portfolio[i].value, benchmark[i].value)
          }
          const raw = extremes(values)
          const span = raw.max - raw.min
          const min = raw.min - span * 0.06
          const max = raw.max + span * 0.08
          const xAt = (index: number) => pad.l + (n === 1 ? plotW / 2 : (index / (n - 1)) * plotW)
          const yAt = (value: number) => pad.t + ((max - value) / (max - min || 1)) * plotH
          const xs: number[] = []
          const yp: number[] = []
          const yb: number[] = []
          for (let i = 0; i < n; i++) {
            xs.push(xAt(i))
            yp.push(yAt(portfolio[i].value))
            yb.push(yAt(benchmark[i].value))
          }
          const ticks = niceTicks(min, max)
          const base = pad.t + plotH
          const area = `${pathOf(xs, yp)} L${xs[n - 1].toFixed(1)} ${base.toFixed(1)} L${xs[0].toFixed(1)} ${base.toFixed(1)} Z`
          const py = yp[n - 1]
          const by = yb[n - 1]
          const overlap = Math.abs(py - by) < 16
          const active = hover

          function onMove(event: PointerEvent<SVGSVGElement>) {
            const rect = event.currentTarget.getBoundingClientRect()
            const scale = size.w / rect.width
            const px = (event.clientX - rect.left) * scale
            const t = Math.min(1, Math.max(0, (px - pad.l) / plotW))
            setHover(Math.round(t * (n - 1)))
          }

          function onKey(event: KeyboardEvent<SVGSVGElement>) {
            if (event.key !== "ArrowLeft" && event.key !== "ArrowRight" && event.key !== "Home" && event.key !== "End") return
            event.preventDefault()
            setHover((current) => {
              const index = current ?? 0
              if (event.key === "Home") return 0
              if (event.key === "End") return n - 1
              const next = event.key === "ArrowRight" ? index + 1 : index - 1
              return Math.min(n - 1, Math.max(0, next))
            })
          }

          return (
            <>
              <svg
                viewBox={`0 0 ${size.w} ${size.h}`}
                role="img"
                aria-label={label}
                tabIndex={0}
                onPointerMove={onMove}
                onPointerLeave={() => setHover(null)}
                onKeyDown={onKey}
              >
                {ticks.map((tick) => (
                  <g key={tick}>
                    <line x1={pad.l} x2={pad.l + plotW} y1={yAt(tick)} y2={yAt(tick)} stroke="var(--grid)" strokeWidth="1" />
                    <text x={pad.l - 6} y={yAt(tick) + 4} textAnchor="end" fill="var(--muted)" fontSize="11">
                      {formatCompactMoney(tick)}
                    </text>
                  </g>
                ))}
                <path d={area} fill="var(--accent)" opacity="0.14" />
                <path d={pathOf(xs, yb)} fill="none" stroke="var(--bench)" strokeWidth="1.75" strokeDasharray="5 4" />
                <path d={pathOf(xs, yp)} fill="none" stroke="var(--accent)" strokeWidth="2.25" />
                <circle cx={xs[n - 1].toFixed(1)} cy={py.toFixed(1)} r="3.5" fill="var(--accent)" />
                <circle cx={xs[n - 1].toFixed(1)} cy={by.toFixed(1)} r="3.5" fill="var(--bench)" />
                <text x={xs[n - 1] - 8} y={py + (overlap ? -10 : 4)} textAnchor="end" fill="var(--accent)" fontSize="11">
                  {formatCompactMoney(portfolio[n - 1].value)}
                </text>
                <text x={xs[n - 1] - 8} y={by + (overlap ? 14 : 4)} textAnchor="end" fill="var(--bench)" fontSize="11">
                  {formatCompactMoney(benchmark[n - 1].value)}
                </text>
                <text x={pad.l} y={size.h - 8} fill="var(--muted)" fontSize="11">
                  {formatDate(portfolio[0].date)}
                </text>
                <text x={pad.l + plotW} y={size.h - 8} textAnchor="end" fill="var(--muted)" fontSize="11">
                  {formatDate(portfolio[n - 1].date)}
                </text>
                {active !== null ? (
                  <line x1={xs[active]} x2={xs[active]} y1={pad.t} y2={base} stroke="var(--muted)" strokeWidth="1" />
                ) : null}
              </svg>
              {active !== null ? (
                <div className={xs[active] / size.w > 0.62 ? "tip flip" : "tip"} style={{ left: `${(xs[active] / size.w) * 100}%` }}>
                  <strong>{formatDate(portfolio[active].date)}</strong>
                  Portfolio {formatMoney(portfolio[active].value)}
                  <br />
                  {benchmarkTicker} {formatMoney(benchmark[active].value)}
                </div>
              ) : null}
            </>
          )
        }}
      </ChartBox>
      {low > 0 ? <p className="axis-note">Vertical axis does not start at zero. Arrow keys move the readout.</p> : null}
      <YearTable portfolio={portfolio} benchmark={benchmark} benchmarkTicker={benchmarkTicker} />
    </figure>
  )
}

function YearTable({
  portfolio,
  benchmark,
  benchmarkTicker,
}: {
  portfolio: CurvePoint[]
  benchmark: CurvePoint[]
  benchmarkTicker: string
}) {
  const rows = new Map<number, { portfolio: number; benchmark: number }>()
  const n = Math.min(portfolio.length, benchmark.length)
  for (let i = 0; i < n; i++) {
    rows.set(Number(portfolio[i].date.slice(0, 4)), {
      portfolio: portfolio[i].value,
      benchmark: benchmark[i].value,
    })
  }
  return (
    <details className="data-details">
      <summary>Year-end values</summary>
      <div className="table-scroll">
        <table>
          <caption>Last value in each calendar year of this window.</caption>
          <thead>
            <tr>
              <th scope="col">Year</th>
              <th scope="col">Portfolio</th>
              <th scope="col">{benchmarkTicker}</th>
            </tr>
          </thead>
          <tbody>
            {[...rows.entries()].map(([year, value]) => (
              <tr key={year}>
                <th scope="row">{year}</th>
                <td>{formatMoney(value.portfolio)}</td>
                <td>{formatMoney(value.benchmark)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  )
}

export function UnderwaterChart({
  portfolio,
  benchmark,
  benchmarkTicker,
}: {
  portfolio: DrawdownPoint[]
  benchmark: DrawdownPoint[]
  benchmarkTicker: string
}) {
  const [hover, setHover] = useState<number | null>(null)
  const n = Math.min(portfolio.length, benchmark.length)
  const deepest = extremes(portfolio.slice(0, n).map((point) => point.drawdown)).min
  const label = `Underwater chart. The portfolio's deepest drawdown in this window is ${formatPct(deepest)}.`
  if (n < 2) return <p className="meta-line">Not enough points to chart.</p>

  return (
    <figure>
      <figcaption className="sr-only">{label}</figcaption>
      <ul className="legend">
        <li>
          <span className="swatch down" aria-hidden="true" /> Portfolio
        </li>
        <li>
          <span className="swatch bench" aria-hidden="true" /> {benchmarkTicker}
        </li>
      </ul>
      <ChartBox className="compact">
        {(size) => {
          const pad = pads(size)
          const plotW = Math.max(1, size.w - pad.l - pad.r)
          const plotH = Math.max(1, size.h - pad.t - pad.b)
          const values: number[] = [0]
          for (let i = 0; i < n; i++) values.push(portfolio[i].drawdown, benchmark[i].drawdown)
          const raw = extremes(values)
          const min = raw.min * 1.08
          const max = 0
          const xAt = (index: number) => pad.l + (n === 1 ? plotW / 2 : (index / (n - 1)) * plotW)
          const yAt = (value: number) => pad.t + ((max - value) / (max - min || 1)) * plotH
          const xs: number[] = []
          const yp: number[] = []
          const yb: number[] = []
          for (let i = 0; i < n; i++) {
            xs.push(xAt(i))
            yp.push(yAt(portfolio[i].drawdown))
            yb.push(yAt(benchmark[i].drawdown))
          }
          const ticks = niceTicks(min, 0)
          const zero = yAt(0)
          const area = `${pathOf(xs, yp)} L${xs[n - 1].toFixed(1)} ${zero.toFixed(1)} L${xs[0].toFixed(1)} ${zero.toFixed(1)} Z`

          function onMove(event: PointerEvent<SVGSVGElement>) {
            const rect = event.currentTarget.getBoundingClientRect()
            const scale = size.w / rect.width
            const px = (event.clientX - rect.left) * scale
            const t = Math.min(1, Math.max(0, (px - pad.l) / plotW))
            setHover(Math.round(t * (n - 1)))
          }

          return (
            <>
              <svg viewBox={`0 0 ${size.w} ${size.h}`} role="img" aria-label={label} onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
                {ticks.map((tick) => (
                  <g key={tick}>
                    <line x1={pad.l} x2={pad.l + plotW} y1={yAt(tick)} y2={yAt(tick)} stroke="var(--grid)" strokeWidth="1" />
                    <text x={pad.l - 6} y={yAt(tick) + 4} textAnchor="end" fill="var(--muted)" fontSize="11">
                      {formatPct(tick, 0)}
                    </text>
                  </g>
                ))}
                <path d={area} fill="var(--down)" opacity="0.22" />
                <path d={pathOf(xs, yb)} fill="none" stroke="var(--bench)" strokeWidth="1.75" strokeDasharray="5 4" />
                <path d={pathOf(xs, yp)} fill="none" stroke="var(--down)" strokeWidth="2" />
                {hover !== null ? <line x1={xs[hover]} x2={xs[hover]} y1={pad.t} y2={pad.t + plotH} stroke="var(--muted)" /> : null}
              </svg>
              {hover !== null ? (
                <div className={xs[hover] / size.w > 0.62 ? "tip flip" : "tip"} style={{ left: `${(xs[hover] / size.w) * 100}%` }}>
                  <strong>{formatDate(portfolio[hover].date)}</strong>
                  Portfolio {formatPct(portfolio[hover].drawdown)}
                  <br />
                  {benchmarkTicker} {formatPct(benchmark[hover].drawdown)}
                </div>
              ) : null}
            </>
          )
        }}
      </ChartBox>
    </figure>
  )
}

export function AnnualChart({ annual, benchmarkTicker }: { annual: AnnualRow[]; benchmarkTicker: string }) {
  const label = "Calendar-year returns for the portfolio and the benchmark. Faded bars are partial years."
  return (
    <figure>
      <figcaption className="sr-only">{label}</figcaption>
      <ul className="legend">
        <li>
          <span className="swatch" aria-hidden="true" /> Portfolio
        </li>
        <li>
          <span className="swatch bench" aria-hidden="true" /> {benchmarkTicker}
        </li>
      </ul>
      <ChartBox className="compact">
        {(size) => {
          const pad = { ...pads(size), b: 32 }
          const plotW = Math.max(1, size.w - pad.l - pad.r)
          const plotH = Math.max(1, size.h - pad.t - pad.b)
          const values: number[] = [0]
          for (const row of annual) values.push(row.portfolio, row.benchmark)
          const raw = extremes(values)
          const span = raw.max - raw.min || 1
          const min = raw.min - span * 0.08
          const max = raw.max + span * 0.12
          const yAt = (value: number) => pad.t + ((max - value) / (max - min)) * plotH
          const ticks = niceTicks(min, max)
          const slot = plotW / Math.max(1, annual.length)
          const barW = Math.min(14, slot * 0.28)

          return (
            <svg viewBox={`0 0 ${size.w} ${size.h}`} role="img" aria-label={label}>
              {ticks.map((tick) => (
                <g key={tick}>
                  <line x1={pad.l} x2={pad.l + plotW} y1={yAt(tick)} y2={yAt(tick)} stroke="var(--grid)" />
                  <text x={pad.l - 6} y={yAt(tick) + 4} textAnchor="end" fill="var(--muted)" fontSize="11">
                    {formatPct(tick, 0)}
                  </text>
                </g>
              ))}
              {annual.map((row, index) => {
                const cx = pad.l + slot * index + slot / 2
                const bars = [
                  { value: row.portfolio, x: cx - barW - 1.5, color: "var(--accent)" },
                  { value: row.benchmark, x: cx + 1.5, color: "var(--bench)" },
                ]
                return (
                  <g key={row.year} opacity={row.partial ? 0.45 : 1}>
                    {bars.map((bar) => {
                      const y = yAt(bar.value)
                      const zero = yAt(0)
                      const top = Math.min(y, zero)
                      return <rect key={bar.color} x={bar.x} y={top} width={barW} height={Math.max(1, Math.abs(zero - y))} fill={bar.color} rx="2" />
                    })}
                    <text x={cx} y={size.h - 8} textAnchor="middle" fill="var(--muted)" fontSize="11">
                      {annual.length > 8 ? `'${String(row.year).slice(2)}` : row.year}
                    </text>
                  </g>
                )
              })}
            </svg>
          )
        }}
      </ChartBox>
      <p className="partial-note">Faded bars are partial years. The return runs from the prior year-end, or from the first day for the opening year.</p>
      <details className="data-details">
        <summary>Annual return table</summary>
        <div className="table-scroll">
          <table>
            <caption>Simple returns by calendar year.</caption>
            <thead>
              <tr>
                <th scope="col">Year</th>
                <th scope="col">Portfolio</th>
                <th scope="col">{benchmarkTicker}</th>
                <th scope="col">Partial</th>
              </tr>
            </thead>
            <tbody>
              {annual.map((row) => (
                <tr key={row.year}>
                  <th scope="row">{row.year}</th>
                  <td>{formatPct(row.portfolio, 1, true)}</td>
                  <td>{formatPct(row.benchmark, 1, true)}</td>
                  <td>{row.partial ? "Yes" : "No"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  )
}

export function CorrelationTable({ tickers, matrix }: { tickers: string[]; matrix: number[][] }) {
  return (
    <div className="table-scroll">
      <table className="corr">
        <caption>Pearson correlation of daily simple returns. The benchmark is included when it is not already a holding.</caption>
        <thead>
          <tr>
            <th scope="col">
              <span className="sr-only">Ticker</span>
            </th>
            {tickers.map((ticker) => (
              <th key={ticker} scope="col">
                {ticker}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {tickers.map((ticker, row) => (
            <tr key={ticker}>
              <th scope="row">{ticker}</th>
              {matrix[row].map((value, column) => {
                const amount = Number.isFinite(value) ? Math.min(1, Math.abs(value)) : 0
                return (
                  <td
                    key={tickers[column]}
                    style={{
                      ["--c" as string]: String(amount),
                      ["--heat" as string]: value < 0 ? "var(--down)" : "var(--accent)",
                      background: "color-mix(in oklab, var(--heat) calc(var(--c) * 42%), var(--bg-raised))",
                    }}
                  >
                    {Number.isFinite(value) ? value.toFixed(2) : "—"}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function mixLabel(weights: number[], tickers: string[]): string {
  const percents = weightsToPercents(weights)
  return percents.map((percent, index) => `${formatWeightPercent(percent)}% ${tickers[index]}`).join(" · ")
}

export function FrontierChart({
  tickers,
  samples,
  curve,
  maxSharpe,
  minVariance,
  current,
  riskFree,
  busy,
  onApply,
}: {
  tickers: string[]
  samples: FrontierSample[]
  curve: { annualReturn: number; annualVolatility: number }[]
  maxSharpe: FrontierPoint
  minVariance: FrontierPoint
  current: FrontierPoint
  riskFree: number
  busy: boolean
  onApply: (weights: number[]) => void
}) {
  const label = `Long-only efficient frontier. Minimum variance volatility is ${formatPct(minVariance.annualVolatility)}. Maximum in-sample Sharpe is ${formatRatio(maxSharpe.sharpe)}.`

  return (
    <figure>
      <figcaption className="sr-only">{label}</figcaption>
      <ul className="legend">
        <li>
          <span className="swatch" style={{ background: "var(--muted)", opacity: 0.7 }} aria-hidden="true" /> Random
        </li>
        <li>Frontier</li>
        <li>Min variance</li>
        <li>Max Sharpe</li>
        <li>Your mix</li>
      </ul>
      <ChartBox>
        {(size) => {
          const pad = { ...pads(size), r: 16, t: 16 }
          const plotW = Math.max(1, size.w - pad.l - pad.r)
          const plotH = Math.max(1, size.h - pad.t - pad.b)
          const vols = [0, maxSharpe.annualVolatility, minVariance.annualVolatility, current.annualVolatility]
          const rets = [riskFree, maxSharpe.annualReturn, minVariance.annualReturn, current.annualReturn]
          for (let i = 0; i < samples.length; i++) {
            vols.push(samples[i].annualVolatility)
            rets.push(samples[i].annualReturn)
          }
          for (let i = 0; i < curve.length; i++) {
            vols.push(curve[i].annualVolatility)
            rets.push(curve[i].annualReturn)
          }
          const xRaw = extremes(vols)
          const yRaw = extremes(rets)
          const xMax = xRaw.max * 1.08
          const ySpan = yRaw.max - yRaw.min || 0.01
          const yMin = yRaw.min - ySpan * 0.1
          const yMax = yRaw.max + ySpan * 0.12
          const xAt = (value: number) => pad.l + (value / (xMax || 1)) * plotW
          const yAt = (value: number) => pad.t + ((yMax - value) / (yMax - yMin || 1)) * plotH
          const xTicks = niceTicks(0, xMax)
          const yTicks = niceTicks(yMin, yMax)
          const curveXs = curve.map((point) => xAt(point.annualVolatility))
          const curveYs = curve.map((point) => yAt(point.annualReturn))

          return (
            <svg viewBox={`0 0 ${size.w} ${size.h}`} role="img" aria-label={label}>
              {xTicks.map((tick) => (
                <g key={`x-${tick}`}>
                  <line x1={xAt(tick)} x2={xAt(tick)} y1={pad.t} y2={pad.t + plotH} stroke="var(--grid)" />
                  <text x={xAt(tick)} y={size.h - 8} textAnchor="middle" fill="var(--muted)" fontSize="11">
                    {formatPct(tick, 0)}
                  </text>
                </g>
              ))}
              {yTicks.map((tick) => (
                <text key={`y-${tick}`} x={pad.l - 6} y={yAt(tick) + 4} textAnchor="end" fill="var(--muted)" fontSize="11">
                  {formatPct(tick, 0)}
                </text>
              ))}
              {samples.map((sample, index) => (
                <circle key={index} cx={xAt(sample.annualVolatility)} cy={yAt(sample.annualReturn)} r="2.3" fill="var(--muted)" opacity="0.45" />
              ))}
              {curve.length > 1 ? <path d={pathOf(curveXs, curveYs)} fill="none" stroke="var(--fg)" strokeWidth="1.75" /> : null}
              <rect
                x={xAt(minVariance.annualVolatility) - 5}
                y={yAt(minVariance.annualReturn) - 5}
                width="10"
                height="10"
                fill="var(--bench)"
                transform={`rotate(45 ${xAt(minVariance.annualVolatility)} ${yAt(minVariance.annualReturn)})`}
              />
              <circle cx={xAt(maxSharpe.annualVolatility)} cy={yAt(maxSharpe.annualReturn)} r="6" fill="var(--accent)" />
              <circle
                cx={xAt(current.annualVolatility)}
                cy={yAt(current.annualReturn)}
                r="8"
                fill="none"
                stroke="var(--fg)"
                strokeWidth="1.75"
              />
              <text x={pad.l} y={14} fill="var(--muted)" fontSize="11">
                Return
              </text>
              <text x={pad.l + plotW} y={size.h - 22} textAnchor="end" fill="var(--muted)" fontSize="11">
                Volatility
              </text>
            </svg>
          )
        }}
      </ChartBox>
      <p className="frontier-note">
        Min variance: {mixLabel(minVariance.weights, tickers)}. Model volatility {formatPct(minVariance.annualVolatility)}, model Sharpe{" "}
        {formatRatio(minVariance.sharpe)}.
      </p>
      <p className="frontier-note">
        Max Sharpe: {mixLabel(maxSharpe.weights, tickers)}. Model return {formatPct(maxSharpe.annualReturn, 1, true)}, model Sharpe{" "}
        {formatRatio(maxSharpe.sharpe)}.
      </p>
      <div className="actions">
        <button type="button" className="btn" disabled={busy} onClick={() => onApply(minVariance.weights)}>
          Use min-variance weights
        </button>
        <button type="button" className="btn primary" disabled={busy} onClick={() => onApply(maxSharpe.weights)}>
          Use max-Sharpe weights
        </button>
      </div>
      <p className="frontier-note">
        These weights are fit on this same window. They are not a mix you could have chosen in advance. The cloud uses average return and covariance, not the rebalance path.
      </p>
    </figure>
  )
}
