import { NextResponse } from "next/server"
import { executeBacktest } from "@/lib/backtest/execute"
import { parseBacktestRequest } from "@/lib/backtest/request"
import { BacktestError } from "@/lib/errors"
import { allowRequest } from "@/lib/rate-limit"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export const maxDuration = 60

export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local"
  if (!allowRequest(ip)) {
    return NextResponse.json(
      { ok: false, error: "Too many backtests from this network. Wait a minute and try again." },
      { status: 429 },
    )
  }

  let body: unknown
  try {
    const text = await request.text()
    if (text.length > 20_000) {
      return NextResponse.json({ ok: false, error: "That request is too large." }, { status: 400 })
    }
    body = JSON.parse(text) as unknown
  } catch {
    return NextResponse.json({ ok: false, error: "The request body was not valid JSON." }, { status: 400 })
  }

  try {
    const parsed = parseBacktestRequest(body)
    const result = await executeBacktest(parsed)
    return NextResponse.json(result)
  } catch (error) {
    if (error instanceof BacktestError) {
      return NextResponse.json({ ok: false, error: error.message }, { status: error.status })
    }
    console.error(error)
    return NextResponse.json({ ok: false, error: "Something went wrong running the backtest." }, { status: 500 })
  }
}
