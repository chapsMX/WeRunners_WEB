"use client"

import { cn } from "@/lib/utils"
import { trackEvent, type ShareContentType, type ShareMethod } from "@/lib/analytics"
import { FacebookIcon, FarcasterIcon, QuilcastIcon, XIcon } from "@/components/ui/SocialIcons"

/**
 * Share buttons: X + Farcaster, plus Facebook and Quilcast when their links are
 * given (run shares). `tone="light"` for use over images (banner).
 * `track` fires GA4 `share` on click (leave it out for admin shares).
 */
export function ShareButtons({
  links,
  labels,
  tone = "default",
  track,
}: {
  links: { x: string; farcaster: string; facebook?: string; quilcast?: string | null }
  labels: { x: string; farcaster: string; facebook?: string; quilcast?: string }
  tone?: "default" | "light"
  track?: { contentType: ShareContentType; itemId?: string }
}) {
  // No preventDefault: the link opens as usual.
  const onShare = (method: ShareMethod) =>
    track ? () => trackEvent.share({ method, contentType: track.contentType, itemId: track.itemId }) : undefined
  const cls = cn(
    "flex h-8 w-8 shrink-0 items-center justify-center border transition-colors",
    tone === "light"
      ? "border-white/25 bg-black/30 text-white backdrop-blur-sm hover:border-brand-green hover:text-brand-green"
      : "border-line text-muted hover:border-brand-green hover:text-brand-green"
  )
  return (
    <span className="flex shrink-0 gap-1.5">
      <a href={links.x} onClick={onShare("x")} target="_blank" rel="noopener noreferrer" aria-label={labels.x} title={labels.x} className={cls}>
        <XIcon size={14} />
      </a>
      {links.facebook && (
        <a href={links.facebook} onClick={onShare("facebook")} target="_blank" rel="noopener noreferrer" aria-label={labels.facebook ?? "Facebook"} title={labels.facebook ?? "Facebook"} className={cls}>
          <FacebookIcon size={14} />
        </a>
      )}
      <a href={links.farcaster} onClick={onShare("farcaster")} target="_blank" rel="noopener noreferrer" aria-label={labels.farcaster} title={labels.farcaster} className={cls}>
        <FarcasterIcon size={14} />
      </a>
      {links.quilcast && (
        <a href={links.quilcast} onClick={onShare("quilcast")} target="_blank" rel="noopener noreferrer" aria-label={labels.quilcast ?? "Quilcast"} title={labels.quilcast ?? "Quilcast"} className={cls}>
          <QuilcastIcon size={14} />
        </a>
      )}
    </span>
  )
}
