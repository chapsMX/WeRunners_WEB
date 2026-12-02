import Link from "next/link"
import { notFound } from "next/navigation"
import { getAppTranslator } from "@/lib/app-i18n"
import { countryOptions } from "@/lib/countries"
import { prisma } from "@/lib/prisma"
import { getEventForAdmin } from "@/lib/events"
import { utcToZoned } from "@/lib/event-time"
import { EventForm } from "@/components/app/admin/events/EventForm"
import type { EventFormInitial } from "@/lib/event-form"
import { EventModeration } from "@/components/app/admin/events/EventModeration"
import { deleteEventAction, moderateEventAction, updateEventAction } from "../actions"

// Public event pages live on www (relative in dev: localhost serves both).
const WWW = process.env.NODE_ENV === "production" ? "https://www.w3runn3rs.com" : ""

export default async function EditEventPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [{ t, locale }, event, clubs] = await Promise.all([
    getAppTranslator("eventAdmin"),
    getEventForAdmin(id),
    prisma.club.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ])
  if (!event) notFound()

  const initial: EventFormInitial = {
    title: event.title,
    slug: event.slug,
    type: event.type,
    status: event.status,
    language: event.language,
    startsAt: utcToZoned(event.startsAt, event.timezone),
    endsAt: event.endsAt ? utcToZoned(event.endsAt, event.timezone) : "",
    timezone: event.timezone,
    city: event.city,
    country: event.country,
    venue: event.venue ?? "",
    address: event.address ?? "",
    distances: event.distances,
    description: event.description,
    coverImageUrl: event.coverImageUrl,
    cardImageUrl: event.cardImageUrl,
    url: event.url ?? "",
    organizerName: event.organizerName,
    organizerInstagram: event.organizerInstagram ?? "",
    organizerFacebook: event.organizerFacebook ?? "",
    clubId: event.clubId ?? "",
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link href="/admin/events" className="text-sm text-muted hover:text-brand-green">
            ← {t("back")}
          </Link>
          <h2 className="mt-2 text-xl font-bold text-foreground">{t("editEvent")}</h2>
        </div>
        {event.status === "APPROVED" && (
          <a href={`${WWW}/${event.language}/events/${event.slug}`} target="_blank" rel="noreferrer" className="text-sm font-semibold text-brand-green hover:underline">
            {t("viewPublic")} ↗
          </a>
        )}
      </div>
      {event.status === "PENDING" && (
        <div className="space-y-2 border border-amber-400/60 bg-amber-400/5 p-4">
          <p className="text-sm text-foreground">{t("pendingNotice")}</p>
          <EventModeration onDecide={moderateEventAction.bind(null, event.id)} />
        </div>
      )}
      <EventForm
        initial={initial}
        clubs={clubs}
        countries={countryOptions(locale)}
        action={updateEventAction.bind(null, event.id)}
        onDelete={deleteEventAction.bind(null, event.id)}
        mode="edit"
      />
    </div>
  )
}
