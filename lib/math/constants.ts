/** Trading days used to annualize daily mean and variance. */
export const TRADING_DAYS = 252

/** Average Gregorian year, for CAGR from calendar dates. */
export const DAYS_PER_YEAR = 365.25

/**
 * Stand-in 3-month Treasury yield when FRED DGS3MO cannot be read.
 * Near the mid-2020s bill yield, and labeled as a fallback in the UI.
 */
export const DEFAULT_RISK_FREE = 0.04

export const MAX_HOLDINGS = 8
export const MIN_TRADING_DAYS = 30
export const MAX_WINDOW_YEARS = 40
