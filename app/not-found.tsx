import Link from "next/link"

export default function NotFound() {
  return (
    <main id="content" className="wrap page">
      <p className="eyebrow">404</p>
      <h1 className="font-display">This page is not here.</h1>
      <p className="lede">
        <Link className="jm-link" href="/">
          Back to the backtester
        </Link>
      </p>
    </main>
  )
}
