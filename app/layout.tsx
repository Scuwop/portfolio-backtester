import type { Metadata, Viewport } from "next"
import type { ReactNode } from "react"
import { Fraunces, Outfit } from "next/font/google"
import { Header } from "@/components/header"
import { themeBootScript } from "@/lib/theme"
import "./globals.css"

const outfit = Outfit({
  subsets: ["latin"],
  variable: "--font-outfit",
  display: "swap",
})

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-fraunces",
  display: "swap",
})

const description =
  "Backtest a weighted mix of stocks and ETFs. Equity curve, CAGR, volatility, Sharpe, Sortino, drawdowns, and an efficient frontier. Not investment advice."

export const metadata: Metadata = {
  metadataBase: new URL(process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000"),
  title: {
    default: "Portfolio backtester · Julian Menjivar",
    template: "%s · Portfolio backtester",
  },
  description,
  applicationName: "Portfolio backtester",
  authors: [{ name: "Julian Menjivar", url: "https://julian-menjivar.vercel.app" }],
  openGraph: {
    title: "Portfolio backtester",
    description,
    type: "website",
    locale: "en_US",
  },
  twitter: {
    card: "summary_large_image",
    title: "Portfolio backtester",
    description,
  },
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#07141c",
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${outfit.variable} ${fraunces.variable}`} suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
        <a className="skip-link" href="#content">
          Skip to content
        </a>
        <Header />
        {children}
        <footer className="site-footer">
          <a className="jm-link" href="https://julian-menjivar.vercel.app">
            Julian Menjivar
          </a>
          <span>Not investment advice</span>
        </footer>
      </body>
    </html>
  )
}
