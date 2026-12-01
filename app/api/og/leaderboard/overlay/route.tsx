/* eslint-disable @next/next/no-img-element -- Satori (next/og) renders plain <img>, next/image does not apply */
import type { NextRequest } from "next/server"
import en from "@/messages/en.json"
import es from "@/messages/es.json"
import { getClubLeaderboard, getMonthLeaderboard, parseLeaderboardMonth } from "@/lib/leaderboard"
import { ogLang, ogResponse, remoteImage } from "@/lib/og"

// Video overlay: the monthly top 3 on a transparent PNG (no photo, no brand),
// for editing on top of footage. Public, like every /api/og/* image.
//   ?month=YYYY-MM  a closed month's final top 3 (default: this month, live)
//   ?lang=en|es     month name and labels
//   ?format=story   1080×1920 instead of 1920×1080
//   ?theme=dark     dark text, for light footage (default: white text + shadow)

const GREEN = "#63f807"
const SIZES = { landscape: { width: 1920, height: 1080 }, story: { width: 1080, height: 1920 } }

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams
  const lang = ogLang(params.get("lang"))
  const t = (lang === "es" ? es : en).leaderboard
  const story = params.get("format") === "story"
  const dark = params.get("theme") === "dark"
  const month = parseLeaderboardMonth(params.get("month"))

  const board = month ? await getMonthLeaderboard(month) : await getClubLeaderboard("month")
  const top = board.rows.filter((r) => r.rank != null).slice(0, 3)
  const logoSize = story ? 150 : 132
  const logos = await Promise.all(top.map((r) => remoteImage(r.club.logoUrl, { width: logoSize * 2, height: logoSize * 2 }, { keepAlpha: true })))

  const monthName = board.start.toLocaleDateString(lang, { month: "long", year: "numeric", timeZone: "UTC" })
  const eyebrow = (month ? t.og.topMonth : t.og.liveMonth).replace("{month}", monthName)
  // es-MX: decimal point (78.9 km), as in Mexico; plain "es" would give 78,9.
  const km = (m: number) => `${(m / 1000).toLocaleString(lang === "es" ? "es-MX" : "en", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km`

  const text = dark ? "#11326e" : "#ffffff"
  const accent = dark ? "#2f8a00" : GREEN
  const shadow = dark ? undefined : "0 2px 12px rgba(0,0,0,0.55)"
  const s = story
    ? { pad: 90, eyebrow: 36, rank: 96, name: 64, km: 60, gap: 64, rankW: 130 }
    : { pad: 140, eyebrow: 48, rank: 104, name: 76, km: 72, gap: 52, rankW: 150 }

  const card = (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        width: "100%",
        height: "100%",
        padding: `0 ${s.pad}px`,
        fontFamily: "Space Grotesk",
        color: text,
        ...(shadow ? { textShadow: shadow } : {}), // Satori chokes on textShadow: undefined
      }}
    >
      <div style={{ display: "flex", fontSize: s.eyebrow, fontWeight: 700, color: accent, letterSpacing: 3, textTransform: "uppercase", marginBottom: s.gap }}>
        {eyebrow}
      </div>
      {top.length === 0 && <div style={{ display: "flex", fontSize: s.name, fontWeight: 700 }}>{t.og.empty}</div>}
      <div style={{ display: "flex", flexDirection: "column", gap: s.gap }}>
        {top.map((r, i) => (
          <div key={r.club.id} style={{ display: "flex", flexDirection: story ? "column" : "row", alignItems: story ? "flex-start" : "center" }}>
            <div style={{ display: "flex", alignItems: "center", flexGrow: 1, minWidth: 0 }}>
              <span style={{ display: "flex", width: s.rankW, fontSize: s.rank, fontWeight: 700, color: accent }}>#{r.rank}</span>
              {logos[i] ? (
                <img src={logos[i]!} width={logoSize} height={logoSize} style={{ borderRadius: logoSize, objectFit: "cover", marginRight: 36 }} alt="" />
              ) : (
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    width: logoSize,
                    height: logoSize,
                    borderRadius: logoSize,
                    marginRight: 36,
                    background: "#081226",
                    color: GREEN,
                    fontSize: logoSize * 0.45,
                    fontWeight: 700,
                    textShadow: "none",
                  }}
                >
                  {r.club.name.charAt(0).toUpperCase()}
                </div>
              )}
              <span style={{ display: "flex", flexShrink: 1, fontSize: s.name, fontWeight: 700, lineHeight: 1.1 }}>{r.club.name}</span>
            </div>
            <span
              style={{
                display: "flex",
                fontSize: s.km,
                fontWeight: 700,
                marginLeft: story ? s.rankW + logoSize + 36 : 48,
                marginTop: story ? 8 : 0,
                opacity: 0.92,
              }}
            >
              {km(r.distanceMeters)}
            </span>
          </div>
        ))}
      </div>
    </div>
  )

  return ogResponse(card, {
    size: story ? SIZES.story : SIZES.landscape,
    // A closed month doesn't change; the live one does.
    headers: month ? {} : { "Cache-Control": "public, max-age=300, s-maxage=300, stale-while-revalidate=3600" },
  })
}
