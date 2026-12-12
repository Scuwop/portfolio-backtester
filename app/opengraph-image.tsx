import { ImageResponse } from "next/og"

export const alt = "Portfolio backtester by Julian Menjivar"
export const size = { width: 1200, height: 630 }
export const contentType = "image/png"

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#07141c",
          color: "#e7eef2",
          padding: "72px",
        }}
      >
        <div style={{ display: "flex", fontSize: 28, color: "#1fa97a", letterSpacing: 1 }}>finance @ st. edward&apos;s</div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: 84, lineHeight: 1.05, fontFamily: "Georgia" }}>Portfolio backtester</div>
          <div style={{ display: "flex", marginTop: 24, fontSize: 32, color: "#9aafbc" }}>
            Julian Menjivar · weights, drawdowns, and a benchmark
          </div>
        </div>
        <div style={{ display: "flex", fontSize: 24, color: "#9aafbc" }}>Not investment advice</div>
      </div>
    ),
    { ...size },
  )
}
