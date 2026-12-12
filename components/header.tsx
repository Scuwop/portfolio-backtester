"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { THEME_STORAGE_KEY } from "@/lib/theme"

function Mark() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="9" fill="currentColor" />
      <circle cx="16" cy="16" r="11" fill="none" stroke="var(--accent)" strokeWidth="1.6" />
      <path d="M10.2 11.2h5.2M12.8 11.2v6.4a2.5 2.5 0 0 1-2.5 2.5" fill="none" stroke="var(--bg)" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M17.2 20.2V11.4l2.7 4.2 2.7-4.2v8.8" fill="none" stroke="var(--bg)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function Header() {
  const pathname = usePathname()

  function toggleTheme() {
    const next = document.documentElement.classList.contains("light-mode") ? "dark" : "light"
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next)
    } catch {
      // Private browsing can reject storage. The class still updates for this view.
    }
    document.documentElement.classList.toggle("light-mode", next === "light")
    document.documentElement.style.colorScheme = next
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) meta.setAttribute("content", next === "light" ? "#f3efe4" : "#07141c")
  }

  return (
    <header className="site-header">
      <Link href="/" className="mark" aria-label="Portfolio backtester home">
        <Mark />
      </Link>
      <nav className="site-nav" aria-label="pages">
        <Link href="/" aria-current={pathname === "/" ? "page" : undefined}>
          Backtest
        </Link>
        <Link href="/methodology" aria-current={pathname.startsWith("/methodology") ? "page" : undefined}>
          Methodology
        </Link>
        <a href="https://julian-menjivar.vercel.app" target="_blank" rel="noopener noreferrer">
          Site
        </a>
      </nav>
      <button type="button" className="btn theme-btn" onClick={toggleTheme}>
        <span className="when-dark">Light mode</span>
        <span className="when-light">Dark mode</span>
      </button>
    </header>
  )
}
