import type { Metadata } from "next"
import Link from "next/link"

export const metadata: Metadata = {
  title: "Methodology",
  description:
    "How the portfolio backtester computes CAGR, volatility, Sharpe, Sortino, drawdown, correlation, and the efficient frontier — and what it leaves out.",
}

export default function MethodologyPage() {
  return (
    <main id="content" className="wrap page">
      <p className="eyebrow">methodology</p>
      <h1 className="font-display">How the numbers are made</h1>
      <p className="lede">
        The app is a calculator for a path you specify. It is not a forecast, and it is not a recommendation.{" "}
        <Link className="jm-link" href="/">
          Back to the backtester
        </Link>
        .
      </p>
      <article className="prose">
        <h2 className="font-display">Prices</h2>
        <p>
          Daily bars come from Yahoo Finance&apos;s chart endpoint, requested on the server. The series is the adjusted close when Yahoo provides one, otherwise the close. Adjusted close folds in splits and treats dividends as if they were reinvested, which is the right free-data proxy for a total return and a slightly wrong clock for the cash.
        </p>
        <p>
          Every holding and the benchmark are inner-joined on the calendar date, in America/New_York. A day missing for any symbol is dropped for all of them. If query1 does not answer, the same request goes to query2. A dotted class share that Yahoo does not know, such as BRK.B, is retried as BRK-B. Responses are cached in memory for six hours on that server instance. Nothing here needs an API key.
        </p>

        <h2 className="font-display">The portfolio path</h2>
        <p>
          You choose weights, a starting dollar amount, and a rebalance frequency: none, monthly, quarterly, or yearly. Weights that do not sum to 100% are rescaled so the book is fully invested. On the first close, the starting amount is split into fractional shares. After that, shares stay put until a rebalance.
        </p>
        <p>
          A rebalance happens at the close of the first session of the new month, quarter, or year. The portfolio is worth whatever the old shares fetch that day, then those dollars are put back on the target weights. There is no cash residual, commission, spread, tax, or turnover limit. The benchmark is the same starting amount in one fund, buy and hold, on the same dates.
        </p>
        <p className="formula">Value on day t = sum of shares × adjusted close</p>

        <h2 className="font-display">CAGR</h2>
        <p>
          Compound annual growth uses the calendar, not a 252-day year. The year fraction is the number of days from the first equity point to the last, divided by 365.25.
        </p>
        <p className="formula">CAGR = (ending value / starting value) ^ (1 / years) − 1</p>
        <p>A total loss is reported as −100%. A zero or negative start is left blank.</p>

        <h2 className="font-display">Volatility</h2>
        <p>Daily simple returns are ending value divided by the previous value, minus one. Volatility is the sample standard deviation of those returns, divisor N − 1, multiplied by the square root of 252.</p>
        <p className="formula">Volatility = s(r) × √252</p>
        <p>The square-root rule treats daily returns as uncorrelated. Real markets cluster, so this is a convention, not a measured annual variance.</p>

        <h2 className="font-display">Sharpe ratio</h2>
        <p>
          The risk-free rate is an annual number. Each day is charged r_f / 252. The Sharpe ratio is the mean of that excess return, divided by its sample standard deviation, times √252. If the excess return never varies and the mean is positive, the ratio is infinite and the card shows ∞.
        </p>
        <p className="formula">Sharpe = mean(r − r_f / 252) / s(r − r_f / 252) × √252</p>

        <h2 className="font-display">Sortino ratio</h2>
        <p>
          Sortino uses the same excess return, but the denominator only punishes shortfalls. Downside deviation is the square root of the average squared negative excess return. Every day is in the average, including the up days as zeros. That is the second lower partial moment with divisor N, not N − 1. The minimum acceptable return is the same daily risk-free rate. A window with no down days and a positive mean is infinite.
        </p>
        <p className="formula">Sortino = mean(excess) / √(mean(min(excess, 0)²)) × √252</p>

        <h2 className="font-display">Drawdown</h2>
        <p>The underwater chart is the equity curve divided by its running peak, minus one. It is zero at a new high and negative in a hole. Max drawdown is the most negative point. The dates on the card are the peak that preceded that trough, and the trough itself.</p>
        <p className="formula">Drawdown(t) = value(t) / max value up to t − 1</p>

        <h2 className="font-display">Annual returns</h2>
        <p>
          A calendar year&apos;s return is the last value in that year divided by the last value of the previous year, minus one. The first year uses the first point in the window as the base, so it is a partial year whenever the window does not open in early January. A year is marked partial when its first sample is after January 10 or its last sample is before December 20. That is an approximation of the exchange calendar, not the calendar itself.
        </p>

        <h2 className="font-display">Correlation</h2>
        <p>
          The matrix is the Pearson correlation of daily simple returns over the aligned window. A constant series has no correlation and shows a dash. The benchmark is added as a column when it is not already one of the holdings.
        </p>

        <h2 className="font-display">Efficient frontier</h2>
        <p>
          The frontier is a single-period mean-variance picture of the same daily returns. It is not the rebalance path. Asset means are multiplied by 252. The sample covariance is multiplied by 252. A tiny ridge is added to the diagonal so a pair of near-duplicate funds still has a solution.
        </p>
        <p>
          Random portfolios are long-only draws on the simplex (normalized exponential random variables, a flat Dirichlet). Minimum variance and maximum Sharpe are found by gradient descent on softmax logits, so every candidate stays positive and sums to one. Several starting points are tried, including each corner. The curve is the same optimizer with a heavy penalty for missing a target return, from the global minimum-variance return up to the highest single-asset mean.
        </p>
        <p>For two uncorrelated assets the minimum-variance mix is known. With annual variances 0.04 and 0.01, the weights are 20% and 80%, and the portfolio volatility is √0.008, about 8.9%. The tests check that case, and the tangency portfolio for a matching pair of means.</p>
        <p>
          The buttons write those weights back into the form and run the path again. That second path can look excellent because the weights were chosen with knowledge of the same sample. It is a description of the past, not a strategy you could have traded.
        </p>

        <h2 className="font-display">The risk-free rate</h2>
        <p>
          The default source is FRED series DGS3MO, the 3-month Treasury bill secondary-market rate, read from the public CSV. No key. The app averages the prints inside the backtest window and divides by 100. If the window has no prints, it uses the latest print on or before the end date. If FRED cannot be read, the rate is a flat 4% and the page says so.
        </p>
        <p>
          DGS3MO is a discount yield, not a compounded total-return series, and it is held constant for the whole window. A Sharpe ratio built this way is the usual textbook shortcut. It is not the excess return over a rolled T-bill.
        </p>

        <h2 className="font-display">What this leaves out</h2>
        <ul>
          <li>Trading costs, spreads, taxes, and the gap between the close you rebalance on and a price you could have traded.</li>
          <li>Cash drag, integer shares, and funds that did not exist for the whole window. You picked symbols that Yahoo lists today, so dead companies never enter.</li>
          <li>Yahoo can be wrong, late, or missing. A bad ticker is reported. A quiet data error is not.</li>
          <li>The √252 scaling, the constant risk-free rate, and the in-sample frontier all flatter a clean story. A short window makes the ratios noisy. A long one hides that the mix was chosen after the fact.</li>
        </ul>
        <p>None of this is investment advice. Past prices are not a forecast.</p>
      </article>
    </main>
  )
}
