"use client"

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main id="content" className="wrap page">
      <p className="eyebrow">Error</p>
      <h1 className="font-display">This page failed to render.</h1>
      <p className="lede">The backtester hit an unexpected error. The prices themselves are unchanged.</p>
      <button type="button" className="btn primary" onClick={reset}>
        Try again
      </button>
    </main>
  )
}
