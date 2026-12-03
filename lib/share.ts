// Share intents (X, Farcaster). Spaces encoded as %20, not "+".
export const APP_URL = "https://app.w3runn3rs.com"

export function clubPageUrl(slug: string): string {
  return `${APP_URL}/clubs/${slug}`
}

/** Club invite link: preview = the club card; people land in sign-up with the club picked. */
export function clubInviteUrl(slug: string): string {
  return `${APP_URL}/clubs/${slug}/join`
}

export function shareLinks(text: string, url: string | null): { x: string; farcaster: string } {
  const q = (pairs: [string, string][]) =>
    pairs.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join("&")
  return {
    x: `https://x.com/intent/tweet?${q(url ? [["text", text], ["url", url]] : [["text", text]])}`,
    farcaster: `https://farcaster.xyz/~/compose?${q(url ? [["text", text], ["embeds[]", url]] : [["text", text]])}`,
  }
}

// ── Run shares (UTM-tagged per network) ─────────────────────

export type ShareCampaign = "share_admin" | "share_user"
export type ShareNetwork = "x" | "facebook" | "farcaster" | "quilcast"
export type RunShareLinks = { x: string; facebook: string; farcaster: string; quilcast: string | null }

/** The link with utm_source=<network>, utm_medium=social, utm_campaign=<campaign>. */
export function withUtm(url: string, source: ShareNetwork, campaign: ShareCampaign): string {
  const u = new URL(url)
  u.searchParams.set("utm_source", source)
  u.searchParams.set("utm_medium", "social")
  u.searchParams.set("utm_campaign", campaign)
  return u.toString()
}

/**
 * Quilcast compose link: same parameters as Farcaster's (text, embeds[]) on
 * quilcast.com. Quilcast is rolling it out; until then it opens without the prefill.
 */
const quilcastCompose: ((text: string, url: string) => string) | null = (text, url) =>
  shareLinks(text, url).farcaster.replace("https://farcaster.xyz/", "https://quilcast.com/")

/** X, Facebook, Farcaster (+ Quilcast) share links for a run, each with its own UTMs. */
export function runShareLinks(text: string, url: string, campaign: ShareCampaign): RunShareLinks {
  const tagged = (n: ShareNetwork) => withUtm(url, n, campaign)
  return {
    x: shareLinks(text, tagged("x")).x,
    farcaster: shareLinks(text, tagged("farcaster")).farcaster,
    // Facebook's sharer takes only the link (no prefilled text).
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(tagged("facebook"))}`,
    quilcast: quilcastCompose ? quilcastCompose(text, tagged("quilcast")) : null,
  }
}
