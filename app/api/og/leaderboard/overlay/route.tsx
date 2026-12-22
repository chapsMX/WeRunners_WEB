/* eslint-disable @next/next/no-img-element -- Satori (next/og) renders plain <img>, next/image does not apply */
import type { NextRequest } from "next/server"
import en from "@/messages/en.json"
import es from "@/messages/es.json"
import { getClubLeaderboard, getMonthLeaderboard, parseLeaderboardMonth } from "@/lib/leaderboard"
import { distanceIn } from "@/lib/format"
import { ogLang, ogResponse, remoteImage } from "@/lib/og"

// Video overlay: a centered title ("Current leaderboard" + the date it was
// generated, or "Final leaderboard" + the closed month) and the monthly top 3
// on a transparent PNG (no photo, no brand), for editing on top of footage.
// Public, like every /api/og/* image.
//   ?month=YYYY-MM  a closed month's final top 3 (default: this month, live)
//   ?lang=en|es     texts and units (en: miles, es: kilometers)
//   ?format=story   1080×1920 instead of 1920×1080
//   ?theme=dark     dark text, for light footage (default: white text + shadow)

const GREEN = "#63f807"
const SIZES = { landscape: { width: 1920, height: 1080 }, story: { width: 1080, height: 1920 } }

/** "November 2026" / "noviembre 2026" (plain es would add "de"). */
function monthLabel(start: Date, lang: "en" | "es"): string {
  return `${start.toLocaleDateString(lang, { month: "long", timeZone: "UTC" })} ${start.getUTCFullYear()}`
}

/**
 * Today in Mexico City, where the videos are made: "December 21, 2026" /
 * "21 diciembre 2026". The board's month is UTC and starts 6 h earlier there,
 * so the date never falls before the month's first day.
 */
function dayLabel(monthStart: Date, lang: "en" | "es", now = new Date()): string {
  const today = new Date(`${now.toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" })}T00:00:00Z`)
  const date = today < monthStart ? monthStart : today
  const month = date.toLocaleDateString(lang, { month: "long", timeZone: "UTC" })
  const day = date.getUTCDate()
  return lang === "es" ? `${day} ${month} ${date.getUTCFullYear()}` : `${month} ${day}, ${date.getUTCFullYear()}`
}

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

  const dateLine = month ? monthLabel(month.start, lang) : dayLabel(board.start, lang)
  const title = month ? t.og.finalTitle : t.og.currentTitle
  // Story: one word per line ("CURRENT / LEADERBOARD"); landscape: a single line.
  const titleLines = story ? title.split(" ") : [title]
  // es-MX: decimal point (78.9 km), as in Mexico; plain "es" would give 78,9.
  const distance = (m: number) => {
    const { value, unit } = distanceIn(lang, m)
    return `${value.toLocaleString(lang === "es" ? "es-MX" : "en", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} ${unit}`
  }

  const text = dark ? "#11326e" : "#ffffff"
  const accent = dark ? "#2f8a00" : GREEN
  const shadow = dark ? undefined : "0 2px 12px rgba(0,0,0,0.55)"
  const s = story
    ? { pad: 90, title: 120, month: 72, listGap: 80, rank: 96, name: 64, distance: 60, gap: 64, rankW: 130, nameW: 584 }
    : { pad: 140, title: 110, month: 60, listGap: 48, rank: 104, name: 76, distance: 72, gap: 52, rankW: 150, nameW: 840 }
  // nameW: what's left for the name next to the rank and logo (and, in landscape, the distance).
  // Story: centered between the areas Instagram and TikTok cover with their UI
  // (250 top, 340 bottom). Landscape: anchored to the top, so the list doesn't
  // move when there are fewer than 3 clubs or a name takes two lines.
  const frame = story ? { justifyContent: "center", padding: `250px ${s.pad}px 340px` } : { padding: `80px ${s.pad}px 0` }

  const card = (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width: "100%",
        height: "100%",
        ...frame,
        fontFamily: "Space Grotesk",
        color: text,
        ...(shadow ? { textShadow: shadow } : {}), // Satori chokes on textShadow: undefined
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", textTransform: "uppercase", fontWeight: 700, marginBottom: s.listGap }}>
        {titleLines.map((line) => (
          <div key={line} style={{ display: "flex", fontSize: s.title, lineHeight: 1.05 }}>
            {line}
          </div>
        ))}
        <div style={{ display: "flex", marginTop: 18, fontSize: s.month, lineHeight: 1.2, color: accent, letterSpacing: 3 }}>{dateLine}</div>
      </div>
      {top.length === 0 && <div style={{ display: "flex", fontSize: s.name, fontWeight: 700 }}>{t.og.empty}</div>}
      <div style={{ display: "flex", flexDirection: "column", gap: s.gap }}>
        {top.map((r, i) => (
          <div key={r.club.id} style={{ display: "flex", flexDirection: story ? "column" : "row", alignItems: story ? "flex-start" : "center" }}>
            <div style={{ display: "flex", alignItems: "center", flexGrow: 1, minWidth: 0 }}>
              <span style={{ display: "flex", flexShrink: 0, width: s.rankW, fontSize: s.rank, fontWeight: 700, color: accent }}>#{r.rank}</span>
              {logos[i] ? (
                <img src={logos[i]!} width={logoSize} height={logoSize} style={{ borderRadius: logoSize, objectFit: "cover", marginRight: 36, flexShrink: 0 }} alt="" />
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
                    flexShrink: 0,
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
              {/* Long names: two lines at most, then "…". */}
              <span style={{ display: "block", maxWidth: s.nameW, fontSize: s.name, fontWeight: 700, lineHeight: 1.1, lineClamp: 2, wordBreak: "break-word" }}>{r.club.name}</span>
            </div>
            <span
              style={{
                display: "flex",
                flexShrink: 0,
                fontSize: s.distance,
                fontWeight: 700,
                marginLeft: story ? s.rankW + logoSize + 36 : 48,
                marginTop: story ? 8 : 0,
                opacity: 0.92,
              }}
            >
              {distance(r.distanceMeters)}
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
