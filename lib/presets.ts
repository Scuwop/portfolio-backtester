export type PresetHolding = { ticker: string; weightPercent: number }

export type Preset = {
  id: string
  name: string
  blurb: string
  holdings: PresetHolding[]
}

export const PRESETS: readonly Preset[] = [
  {
    id: "60-40",
    name: "60/40",
    blurb: "US stocks and bonds",
    holdings: [
      { ticker: "VTI", weightPercent: 60 },
      { ticker: "BND", weightPercent: 40 },
    ],
  },
  {
    id: "all-weather",
    name: "All-weather",
    blurb: "A Dalio-style mix",
    holdings: [
      { ticker: "VTI", weightPercent: 30 },
      { ticker: "TLT", weightPercent: 40 },
      { ticker: "IEF", weightPercent: 15 },
      { ticker: "GLD", weightPercent: 7.5 },
      { ticker: "DBC", weightPercent: 7.5 },
    ],
  },
  {
    id: "sp500",
    name: "S&P 500",
    blurb: "The index fund itself",
    holdings: [{ ticker: "SPY", weightPercent: 100 }],
  },
]

export const SUGGESTED_TICKERS = [
  "SPY",
  "VOO",
  "IVV",
  "QQQ",
  "VTI",
  "VXUS",
  "VEA",
  "VWO",
  "BND",
  "AGG",
  "TLT",
  "IEF",
  "SHY",
  "GLD",
  "DBC",
  "VNQ",
  "AAPL",
  "MSFT",
  "AMZN",
  "GOOGL",
  "META",
  "NVDA",
  "JPM",
  "XOM",
  "BRK-B",
] as const
