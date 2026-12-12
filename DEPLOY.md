# Deploy

The app is a Next.js project for Vercel’s free tier. It uses Node.js 22.x. It does not need environment variables, a database, or a paid API.

## Git import

1. Push this repository to GitHub.
2. In Vercel, choose **Add New Project** and import the repository.
3. Framework preset: **Next.js**. Leave the build command as `npm run build` and the install command as `npm install`.
4. Set the Node.js version to **22.x** (Project Settings → General → Node.js Version). `package.json` already declares `"node": "22.x"`.
5. Do not add environment variables.
6. Deploy.

The home page and `/methodology` should both load. A shared portfolio looks like:

```text
/?h=VTI:60,BND:40&from=2016-01-01&to=2026-12-11&cash=10000&reb=yearly&bench=SPY
```

## CLI

From this directory, with the [Vercel CLI](https://vercel.com/docs/cli) logged in:

```bash
npx vercel
```

Accept the defaults. Do not set environment variables when the CLI asks. For a production deploy:

```bash
npx vercel --prod
```

## What runs in production

- Pages are server-rendered. The backtest itself is `POST /api/backtest`.
- Yahoo Finance chart data is requested from the server (`query1`, then `query2` if the first host fails) and cached in memory for six hours per instance.
- FRED `DGS3MO` is cached for twelve hours. If that request fails, Sharpe and Sortino use a labeled 4% fallback.
- The route allows 30 backtests a minute per IP, in memory, so a busy free instance is less likely to get Yahoo to refuse the server.

Vercel’s filesystem is ephemeral, so the cache does not survive a new instance. That is expected. Nothing is written to disk.

## Checks before you ship

```bash
npm test
npm run lint
npm run typecheck
npm run build
```
