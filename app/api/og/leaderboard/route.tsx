import type { NextRequest } from "next/server"
import en from "@/messages/en.json"
import es from "@/messages/es.json"
import { getClubLeaderboard, getMonthLeaderboard, parseLeaderboardMonth } from "@/lib/leaderboard"
import { distanceIn } from "@/lib/format"
import { HeroCard, localImage, ogLang, ogResponse } from "@/lib/og"

// Share image for /leaderboard (?lang=en|es): hero photo, title and this month's
// top 3 — or a closed month's final top 3 (?month=YYYY-MM). Miles in English,
// kilometers in Spanish.
export async function GET(request: NextRequest) {
  const lang = ogLang(request.nextUrl.searchParams.get("lang"))
  const t = (lang === "es" ? es : en).leaderboard
  const month = parseLeaderboardMonth(request.nextUrl.searchParams.get("month"))
  const [bg, board] = await Promise.all([
    localImage("/images/fondoHero.jpg"),
    month ? getMonthLeaderboard(month) : getClubLeaderboard("month"),
  ])
  const monthName = month?.start.toLocaleDateString(lang, { month: "long", year: "numeric", timeZone: "UTC" })
  const topLabel = monthName ? t.og.topMonth.replace("{month}", monthName) : t.og.top
  const top = board.rows.filter((r) => r.rank != null).slice(0, 3)
  const distance = (m: number) => {
    const { value, unit } = distanceIn(lang, m)
    return `${Math.round(value).toLocaleString(lang)} ${unit}`
  }

  return ogResponse(
    <HeroCard
      bg={bg}
      eyebrow={t.og.eyebrow}
      titleA={t.title}
      subtitle={top.length ? undefined : month ? t.og.subtitle : `${t.og.subtitle} ${t.og.empty}`}
      footer={`app.w3runn3rs.com/leaderboard${month ? `?month=${month.key}` : ""}`}
      extra={
        top.length ? (
          <div style={{ display: "flex", flexDirection: "column", marginTop: 30, gap: 10 }}>
            <div style={{ display: "flex", fontSize: 24, color: "rgba(255,255,255,0.7)", textTransform: "uppercase", letterSpacing: 2 }}>{topLabel}</div>
            {top.map((r) => (
              <div key={r.club.id} style={{ display: "flex", alignItems: "center", fontSize: 36, color: "white" }}>
                <span style={{ display: "flex", width: 64, color: "#63f807", fontWeight: 700 }}>#{r.rank}</span>
                <span style={{ display: "flex", flexGrow: 1, fontWeight: 700 }}>{r.club.name}</span>
                <span style={{ display: "flex", color: "rgba(255,255,255,0.85)" }}>{distance(r.distanceMeters)}</span>
              </div>
            ))}
          </div>
        ) : undefined
      }
    />
  )
}
