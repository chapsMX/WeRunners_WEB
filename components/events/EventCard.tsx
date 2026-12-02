import Image from "next/image"
import Link from "next/link"
import { getTranslations } from "next-intl/server"
import { countryName } from "@/lib/countries"
import { eventBadge, formatEventDay, formatEventTime } from "@/lib/event-time"
import type { EventCard as EventCardData } from "@/lib/events"

/** Listing card: card image (4:5, falls back to the cover), date badge, title, place, distances. */
export async function EventCard({ event, locale, past = false }: { event: EventCardData; locale: string; past?: boolean }) {
  const tt = await getTranslations({ locale, namespace: "eventTypes" })
  const image = event.cardImageUrl ?? event.coverImageUrl
  const badge = eventBadge(event.startsAt, event.timezone, locale)
  const place = [event.venue, event.city, countryName(event.country, locale)].filter(Boolean).join(" · ")

  return (
    <Link
      href={`/${locale}/events/${event.slug}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-line bg-surface-alt shadow-sm transition-all duration-300 hover:border-brand-lime hover:shadow-md"
    >
      <div className="relative aspect-[4/5] w-full overflow-hidden bg-background">
        {image ? (
          <Image
            src={image}
            alt={event.title}
            fill
            sizes="(min-width: 1024px) 360px, (min-width: 768px) 50vw, 100vw"
            className={`object-cover transition-transform duration-500 group-hover:scale-105 ${past ? "grayscale" : ""}`}
          />
        ) : (
          <div className="flex h-full items-center justify-center text-6xl">🏃</div>
        )}
        <div className="absolute left-4 top-4 flex flex-col items-center rounded-xl bg-background/90 px-3 py-2 text-center shadow">
          <span className="text-xs font-bold tracking-wide text-brand-lime">{badge.month}</span>
          <span className="text-2xl font-extrabold leading-none text-foreground">{badge.day}</span>
        </div>
      </div>
      <div className="flex flex-1 flex-col p-6">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-line px-2.5 py-0.5 text-xs text-foreground">{tt(event.type)}</span>
          {event.distances.map((d) => (
            <span key={d} className="rounded-full bg-brand-lime/15 px-2.5 py-0.5 text-xs font-semibold text-brand-lime">
              {d}
            </span>
          ))}
        </div>
        <h3 className="mb-2 text-xl font-extrabold leading-tight text-foreground transition-colors group-hover:text-brand-lime">{event.title}</h3>
        <p className="text-sm text-muted first-letter:uppercase">
          {formatEventDay(event.startsAt, event.timezone, locale)} · {formatEventTime(event.startsAt, event.timezone, locale)}
        </p>
        <p className="mt-1 text-sm text-muted">{place}</p>
      </div>
    </Link>
  )
}
