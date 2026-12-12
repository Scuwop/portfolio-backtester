import { Backtester } from "@/components/backtester"
import { defaultQuery, queryFromSearchParams } from "@/lib/url"

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const params = await searchParams
  const initial = queryFromSearchParams(params) ?? defaultQuery()

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "Portfolio backtester",
    applicationCategory: "FinanceApplication",
    operatingSystem: "Web",
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    author: {
      "@type": "Person",
      name: "Julian Menjivar",
      url: "https://julian-menjivar.vercel.app",
    },
    description:
      "Educational portfolio backtester for stocks and ETFs. Not investment advice.",
  }

  return (
    <main id="content" className="wrap page">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <p className="eyebrow">finance @ st. edward&apos;s · portfolio piece</p>
      <h1 className="font-display">Portfolio backtester</h1>
      <p className="lede">
        Pick stocks and ETFs, set the weights, and see the path against a benchmark. Growth, risk, drawdowns, and the mix that looked best on this same history.
      </p>
      <p className="disclaimer" id="disclaimer">
        Not investment advice. This is a study of past prices, with no costs, taxes, or forecast. Read the{" "}
        <a className="jm-link" href="/methodology">
          methodology
        </a>{" "}
        before trusting a number. Julian Menjivar, finance at St. Edward&apos;s University.{" "}
        <a className="jm-link" href="https://julian-menjivar.vercel.app">
          More projects
        </a>
        .
      </p>
      <Backtester initial={initial} />
    </main>
  )
}
