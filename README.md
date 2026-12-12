# Portfolio backtester

A small Next.js app that backtests a weighted mix of stocks and ETFs against a benchmark. Built by [Julian Menjivar](https://julian-menjivar.vercel.app), a finance major at St. Edward’s University who also builds forecasting models.

No API key. No database. Not investment advice.

![Portfolio backtester on a desktop screen](docs/screenshot-1280.png)

![Portfolio backtester on a phone screen](docs/screenshot-360.png)

## Run

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The 60/40 preset runs on its own.

```bash
npm test          # metrics, simulation, and frontier math
npm run lint
npm run typecheck
npm run build
```

Deploy steps are in [DEPLOY.md](DEPLOY.md). Node.js 22.x. No environment variables.

## What you can do

- Pick stocks and ETFs, with weights that are rescaled to 100% if they do not already sum to it.
- Set a date range, a starting amount, and a rebalance frequency: none, monthly, quarterly, or yearly.
- Compare the path to a benchmark. The default is SPY, buy and hold.
- Read CAGR, volatility, Sharpe, Sortino, max drawdown (with the peak and trough dates), and ending value, next to the same numbers for the benchmark.
- See the equity curve, an underwater chart, calendar-year returns, and a correlation matrix.
- See an efficient frontier: random long-only portfolios, the minimum-variance mix, and the maximum-Sharpe mix. Buttons write those weights back into the form and run the path again. Those weights are fit on the same window.
- Start from a preset: 60/40 (VTI/BND), an all-weather-style mix (VTI, TLT, IEF, GLD, DBC), or S&P 500 only (SPY).
- Share the portfolio. The URL carries the holdings, dates, cash, rebalance frequency, and benchmark.
- Export a CSV of the metrics, daily values, annual returns, and correlations.
- Switch light and dark mode. The palette matches the navy, paper, and emerald of [julian-menjivar.vercel.app](https://julian-menjivar.vercel.app).

Prices are adjusted closes from Yahoo Finance, fetched on the server and cached in memory. If `query1` does not answer, the same request goes to `query2`. A bad ticker gets a named error. The risk-free rate is the average 3-month Treasury yield, FRED series `DGS3MO`, over the window. If FRED is unreachable the app says so and uses 4%.

## Methodology

Daily simple return is today’s adjusted close divided by yesterday’s, minus one. The portfolio is fully invested. Shares are set on the first close and reset to the target weights at the close of the first session of each later rebalance period. No commissions, spreads, taxes, or cash left over. Fractional shares are allowed. The benchmark is the same starting amount in one fund, never rebalanced, on the same dates.

Calendar CAGR uses the day count divided by 365.25:

```text
CAGR = (ending / starting) ^ (1 / years) − 1
```

Volatility is the sample standard deviation of daily returns (divisor N − 1) times √252. The Sharpe ratio uses excess return over `r_f / 252`, the same sample standard deviation, and the same √252. Sortino uses that excess return too, but the denominator is the downside deviation: the square root of the average squared negative excess return, with every day in the average (divisor N). A flat positive excess return is reported as infinite.

Drawdown is the value divided by the running peak, minus one. Max drawdown is the lowest point on that path. A calendar-year return runs from the prior year-end (or from the first day, for the opening year). A year is marked partial when it starts after January 10 or ends before December 20.

Correlation is Pearson correlation of those daily simple returns. The frontier annualizes the same sample: mean times 252, covariance times 252. Random portfolios are long-only. Minimum variance and maximum Sharpe are long-only too, found by gradient descent on the simplex. The curve is the minimum-variance mix at a grid of target returns. It describes this sample. It is not a strategy you could have chosen in advance, and it ignores the rebalance path.

`DGS3MO` is a discount yield, held constant for the window, not a rolled T-bill total return. The √252 scaling assumes daily returns are uncorrelated. Yahoo’s history can be wrong or missing, and a symbol list chosen today never includes funds that disappeared. The same explanation, including a two-asset minimum-variance check, is on the methodology page at `/methodology`.

## Not investment advice

Past prices are not a forecast. This is a calculator for a path you specify.
