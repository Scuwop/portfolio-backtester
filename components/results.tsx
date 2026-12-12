import { AnnualChart, CorrelationTable, EquityChart, FrontierChart, UnderwaterChart } from "@/components/charts"
import { formatDate, formatMoney, formatPct, formatRatio } from "@/lib/format"
import { narrative } from "@/lib/narrative"
import type { BacktestSuccess, Metrics } from "@/lib/types"

function Metric({
  label,
  value,
  benchmark,
  detail,
  title,
}: {
  label: string
  value: string
  benchmark: string
  detail?: string
  title?: string
}) {
  return (
    <article className="desk-card metric">
      <p className="label">{label}</p>
      <p className="value font-display" title={title}>
        {value}
      </p>
      <p className="sub">{benchmark}</p>
      {detail ? <p className="dates">{detail}</p> : null}
    </article>
  )
}

function ratioTitle(value: number, kind: "Sharpe" | "Sortino"): string | undefined {
  if (value === Number.POSITIVE_INFINITY) return `No variation in the excess return, so the ${kind} ratio is infinite.`
  if (value === Number.NEGATIVE_INFINITY) return `The excess return is negative with no variation.`
  return undefined
}

export function Results({
  result,
  busy,
  onApply,
}: {
  result: BacktestSuccess
  busy: boolean
  onApply: (weights: number[]) => void
}) {
  const portfolio = result.portfolio.metrics
  const bench = result.benchmark.metrics
  const benchLabel = result.benchmarkTicker
  const names = result.holdings
    .map((holding) => `${formatPct(holding.weight, holding.weightPercent % 1 === 0 ? 0 : 2)} ${holding.ticker}`)
    .join(" · ")

  return (
    <div className="stack" aria-busy={busy}>
      {busy ? <p className="updating">Updating the backtest…</p> : null}
      {result.warnings.length > 0 ? (
        <div className="desk-card" role="status">
          <ul className="warnings">
            {result.warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </div>
      ) : null}
      <section aria-labelledby="summary-heading">
        <div className="section-head">
          <h2 id="summary-heading" className="font-display">
            Results
          </h2>
          <p className="meta-line">
            {names} · {result.rebalance === "none" ? "buy and hold" : `${result.rebalance} rebalance`} · {formatMoney(result.initial)}
          </p>
        </div>
        <p className="narrative">{narrative(result)}</p>
        <div className="metrics">
          <Metric label="CAGR" value={formatPct(portfolio.cagr, 1, true)} benchmark={`${benchLabel} ${formatPct(bench.cagr, 1, true)}`} />
          <Metric label="Volatility" value={formatPct(portfolio.volatility)} benchmark={`${benchLabel} ${formatPct(bench.volatility)}`} />
          <Metric
            label="Sharpe"
            value={formatRatio(portfolio.sharpe)}
            benchmark={`${benchLabel} ${formatRatio(bench.sharpe)}`}
            title={ratioTitle(portfolio.sharpe, "Sharpe")}
          />
          <Metric
            label="Sortino"
            value={formatRatio(portfolio.sortino)}
            benchmark={`${benchLabel} ${formatRatio(bench.sortino)}`}
            title={ratioTitle(portfolio.sortino, "Sortino")}
          />
          <Metric
            label="Max drawdown"
            value={formatPct(portfolio.maxDrawdown)}
            benchmark={`${benchLabel} ${formatPct(bench.maxDrawdown)}`}
            detail={drawdownDetail(portfolio)}
          />
          <Metric label="Ending value" value={formatMoney(portfolio.endingValue)} benchmark={`${benchLabel} ${formatMoney(bench.endingValue)}`} />
        </div>
        <p className="meta-line">
          {result.tradingDays.toLocaleString("en-US")} daily returns · {formatDate(result.start)} – {formatDate(result.end)} · risk-free{" "}
          {formatPct(result.riskFreeAnnual, 2)} ({result.riskFreeSource === "default" ? "4% fallback" : "FRED DGS3MO"})
        </p>
        <p className="meta-line">{result.riskFreeDetail}</p>
        <p className="names">
          {result.holdings.map((holding) => (
            <span key={holding.ticker}>
              {holding.ticker}
              {holding.name ? ` · ${holding.name}` : ""}
              {holding.ticker === result.holdings[result.holdings.length - 1].ticker ? "" : " · "}
            </span>
          ))}
          {result.benchmarkName ? ` · Benchmark ${benchLabel} · ${result.benchmarkName}` : ` · Benchmark ${benchLabel}`}
        </p>
      </section>
      <section className="desk-card" aria-labelledby="equity-heading">
        <div className="section-head">
          <h2 id="equity-heading" className="font-display">
            Equity curve
          </h2>
          <a className="jm-link" href="/methodology">
            How this is calculated
          </a>
        </div>
        <EquityChart portfolio={result.portfolio.equity} benchmark={result.benchmark.equity} benchmarkTicker={benchLabel} />
      </section>
      <div className="split">
        <section className="desk-card" aria-labelledby="underwater-heading">
          <h2 id="underwater-heading" className="font-display">
            Underwater
          </h2>
          <UnderwaterChart portfolio={result.portfolio.drawdown} benchmark={result.benchmark.drawdown} benchmarkTicker={benchLabel} />
        </section>
        <section className="desk-card" aria-labelledby="annual-heading">
          <h2 id="annual-heading" className="font-display">
            Annual returns
          </h2>
          <AnnualChart annual={result.annual} benchmarkTicker={benchLabel} />
        </section>
      </div>
      <div className="split">
        <section className="desk-card" aria-labelledby="corr-heading">
          <h2 id="corr-heading" className="font-display">
            Correlation
          </h2>
          <CorrelationTable tickers={result.correlation.tickers} matrix={result.correlation.matrix} />
        </section>
        <section className="desk-card" aria-labelledby="frontier-heading">
          <h2 id="frontier-heading" className="font-display">
            Efficient frontier
          </h2>
          {result.frontier ? (
            <FrontierChart
              tickers={result.holdings.map((holding) => holding.ticker)}
              samples={result.frontier.samples}
              curve={result.frontier.curve}
              maxSharpe={result.frontier.maxSharpe}
              minVariance={result.frontier.minVariance}
              current={result.frontier.current}
              riskFree={result.riskFreeAnnual}
              busy={busy}
              onApply={onApply}
            />
          ) : (
            <p className="meta-line">The frontier needs a longer overlapping history than this window has.</p>
          )}
        </section>
      </div>
    </div>
  )
}

function drawdownDetail(metrics: Metrics): string | undefined {
  if (!metrics.peakDate || !metrics.troughDate || metrics.maxDrawdown === 0) return "No decline in this window"
  return `${formatDate(metrics.peakDate)} – ${formatDate(metrics.troughDate)}`
}
