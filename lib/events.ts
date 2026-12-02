// Server-only: running events (www.w3runn3rs.com/{en,es}/events).
// The admin creates events (published right away); runner submissions (PENDING
// → moderation) come later on the same table. Only APPROVED events are public.
import type { EventStatus, EventType, Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { isCountryCode } from "@/lib/countries"
import { cleanSocialHandle } from "@/lib/ambassadors"
import { isBlobImageUrl } from "@/lib/blob-upload"
import { isTimeZone, zonedToUtc } from "@/lib/event-time"

type Db = Pick<typeof prisma, "event">

export const EVENT_TYPES = ["RACE", "SOCIAL_RUN", "CLUB_RUN", "TRAIL", "OTHER"] as const satisfies readonly EventType[]
export const EVENT_STATUSES = ["APPROVED", "PENDING", "REJECTED"] as const satisfies readonly EventStatus[]
export const EVENT_LANGUAGES = ["es", "en"] as const
/** Checkboxes in the form; anything else goes in "other distances". */
export const COMMON_DISTANCES = ["3K", "5K", "10K", "15K", "21K", "42K"] as const

export const EVENT_LIMITS = { title: 120, city: 80, venue: 120, address: 200, organizer: 120, description: 5000, distances: 8 } as const

// ── Public reads ────────────────────────────────────────────

const cardSelect = {
  id: true,
  slug: true,
  title: true,
  type: true,
  language: true,
  startsAt: true,
  timezone: true,
  city: true,
  country: true,
  venue: true,
  distances: true,
  cardImageUrl: true,
  coverImageUrl: true,
  organizerName: true,
} satisfies Prisma.EventSelect

export type EventCard = Prisma.EventGetPayload<{ select: typeof cardSelect }>

/** Published events that haven't ended yet (ended = endsAt, or start + 1 day). */
export async function getUpcomingEvents(now = new Date(), db: Db = prisma): Promise<EventCard[]> {
  const dayAgo = new Date(now.getTime() - 86_400_000)
  return db.event.findMany({
    where: { status: "APPROVED", OR: [{ endsAt: { gte: now } }, { endsAt: null, startsAt: { gte: dayAgo } }] },
    orderBy: { startsAt: "asc" },
    select: cardSelect,
  })
}

/** Published events that already happened, newest first. */
export async function getPastEvents(now = new Date(), limit = 12, db: Db = prisma): Promise<EventCard[]> {
  const dayAgo = new Date(now.getTime() - 86_400_000)
  return db.event.findMany({
    where: { status: "APPROVED", OR: [{ endsAt: { lt: now } }, { endsAt: null, startsAt: { lt: dayAgo } }] },
    orderBy: { startsAt: "desc" },
    take: limit,
    select: cardSelect,
  })
}

export async function getPublishedEvent(slug: string, db: Db = prisma) {
  return db.event.findFirst({
    where: { slug, status: "APPROVED" },
    include: { club: { select: { name: true, slug: true } } },
  })
}

export type PublishedEvent = NonNullable<Awaited<ReturnType<typeof getPublishedEvent>>>

/** For the www sitemap: one URL per event, in its own language. */
export async function getEventSitemapEntries(db: Db = prisma) {
  return db.event.findMany({
    where: { status: "APPROVED" },
    select: { slug: true, language: true, updatedAt: true },
    orderBy: { startsAt: "desc" },
  })
}

// ── Admin ───────────────────────────────────────────────────

/** Every event, pending ones first (the moderation queue), then by date. */
export async function listEventsForAdmin(db: Db = prisma) {
  const events = await db.event.findMany({
    orderBy: [{ startsAt: "desc" }],
    select: {
      id: true,
      slug: true,
      title: true,
      status: true,
      type: true,
      startsAt: true,
      timezone: true,
      city: true,
      country: true,
      language: true,
      rejectionReason: true,
      submittedBy: { select: { name: true, username: true, email: true } },
    },
  })
  return [...events.filter((e) => e.status === "PENDING"), ...events.filter((e) => e.status !== "PENDING")]
}

export async function getEventForAdmin(id: string, db: Db = prisma) {
  return db.event.findUnique({ where: { id } })
}

// ── Form → data ─────────────────────────────────────────────

export type EventFormError =
  | "title"
  | "startsAt"
  | "endsAt"
  | "timezone"
  | "city"
  | "country"
  | "description"
  | "organizer"
  | "url"
  | "facebook"
  | "image"
  | "slug"
  | "slugTaken"
  | "limit"

export type EventInput = {
  title: string
  slug: string | null // null = generate from title + date
  type: EventType
  status: EventStatus
  language: string
  startsAt: Date
  endsAt: Date | null
  timezone: string
  city: string
  country: string
  venue: string | null
  address: string | null
  distances: string[]
  description: string
  coverImageUrl: string | null
  cardImageUrl: string | null
  url: string | null
  organizerName: string
  organizerInstagram: string | null
  organizerFacebook: string | null
  clubId: string | null
}

const str = (form: FormData, key: string) => {
  const v = form.get(key)
  return typeof v === "string" ? v.trim() : ""
}
const opt = (form: FormData, key: string, max: number) => str(form, key).slice(0, max) || null

function httpsUrl(value: string): string | null {
  if (!value) return null
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`)
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null
  } catch {
    return null
  }
}

/** "5K, 10k , medio maratón" + checkboxes → ["5K", "10K", "medio maratón"] (deduped, max 8). */
export function cleanDistances(checked: string[], other: string): string[] {
  const all = [...checked, ...other.split(",")].map((d) => d.trim()).filter(Boolean)
  const seen = new Set<string>()
  const out: string[] = []
  for (const d of all) {
    const label = /^\d+(\.\d+)?k$/i.test(d) ? d.toUpperCase() : d.slice(0, 30)
    if (seen.has(label.toLowerCase())) continue
    seen.add(label.toLowerCase())
    out.push(label)
  }
  return out.slice(0, EVENT_LIMITS.distances)
}

export function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "")
}

export function eventFromForm(form: FormData): { ok: true; input: EventInput } | { ok: false; error: EventFormError } {
  const title = str(form, "title").slice(0, EVENT_LIMITS.title)
  if (title.length < 3) return { ok: false, error: "title" }

  const timezone = str(form, "timezone")
  if (!isTimeZone(timezone)) return { ok: false, error: "timezone" }
  const startsAt = zonedToUtc(str(form, "startsAt"), timezone)
  if (!startsAt) return { ok: false, error: "startsAt" }
  const endsRaw = str(form, "endsAt")
  const endsAt = endsRaw ? zonedToUtc(endsRaw, timezone) : null
  if (endsRaw && (!endsAt || endsAt <= startsAt)) return { ok: false, error: "endsAt" }

  const city = str(form, "city").slice(0, EVENT_LIMITS.city)
  if (!city) return { ok: false, error: "city" }
  const country = str(form, "country")
  if (!isCountryCode(country)) return { ok: false, error: "country" }

  const description = str(form, "description").slice(0, EVENT_LIMITS.description)
  if (description.length < 20) return { ok: false, error: "description" }
  const organizerName = str(form, "organizerName").slice(0, EVENT_LIMITS.organizer)
  if (!organizerName) return { ok: false, error: "organizer" }

  const urlRaw = str(form, "url")
  const url = httpsUrl(urlRaw)
  if (urlRaw && !url) return { ok: false, error: "url" }
  const fbRaw = str(form, "organizerFacebook")
  const organizerFacebook = httpsUrl(fbRaw)
  if (fbRaw && !organizerFacebook) return { ok: false, error: "facebook" }

  const coverImageUrl = str(form, "coverImageUrl") || null
  const cardImageUrl = str(form, "cardImageUrl") || null
  if ((coverImageUrl && !isBlobImageUrl(coverImageUrl)) || (cardImageUrl && !isBlobImageUrl(cardImageUrl))) {
    return { ok: false, error: "image" }
  }

  const slugRaw = str(form, "slug")
  const slug = slugRaw ? slugify(slugRaw) : null
  if (slugRaw && !slug) return { ok: false, error: "slug" }

  const type = EVENT_TYPES.find((t) => t === str(form, "type")) ?? "OTHER"
  const status = EVENT_STATUSES.find((s) => s === str(form, "status")) ?? "APPROVED"
  const language = EVENT_LANGUAGES.find((l) => l === str(form, "language")) ?? "es"
  const checked = form.getAll("distances").filter((d): d is string => typeof d === "string")

  return {
    ok: true,
    input: {
      title,
      slug,
      type,
      status,
      language,
      startsAt,
      endsAt,
      timezone,
      city,
      country,
      venue: opt(form, "venue", EVENT_LIMITS.venue),
      address: opt(form, "address", EVENT_LIMITS.address),
      distances: cleanDistances(checked, str(form, "otherDistances")),
      description,
      coverImageUrl,
      cardImageUrl,
      url,
      organizerName,
      organizerInstagram: cleanSocialHandle(str(form, "organizerInstagram")),
      organizerFacebook,
      clubId: str(form, "clubId") || null,
    },
  }
}

/** "social-run-01-2026-12-06", with -2, -3… if taken. */
async function uniqueSlug(base: string, db: Db, exceptId?: string): Promise<string> {
  for (let i = 1; ; i++) {
    const slug = i === 1 ? base : `${base}-${i}`
    const hit = await db.event.findUnique({ where: { slug }, select: { id: true } })
    if (!hit || hit.id === exceptId) return slug
  }
}

function slugBase(input: EventInput): string {
  const date = input.startsAt.toISOString().slice(0, 10)
  return slugify(`${input.title} ${input.city} ${date}`) || `event-${date}`
}

/** Admin create: published right away unless the form says otherwise. */
export async function createEvent(input: EventInput, db: Db = prisma) {
  const slug = await uniqueSlug(input.slug ?? slugBase(input), db)
  const { slug: _ignored, ...data } = input
  return db.event.create({ data: { ...data, slug, reviewedAt: input.status === "PENDING" ? null : new Date() } })
}

/** Admin edit. A custom slug that another event uses is an error (URLs shouldn't shift silently). */
export async function updateEvent(id: string, input: EventInput, db: Db = prisma) {
  const current = await db.event.findUnique({ where: { id }, select: { slug: true, status: true } })
  if (!current) return { ok: false as const, error: "slug" as const }
  let slug = current.slug
  if (input.slug && input.slug !== current.slug) {
    const taken = await db.event.findUnique({ where: { slug: input.slug }, select: { id: true } })
    if (taken && taken.id !== id) return { ok: false as const, error: "slugTaken" as const }
    slug = input.slug
  }
  const { slug: _ignored, ...data } = input
  const event = await db.event.update({
    where: { id },
    data: { ...data, slug, ...(current.status !== input.status ? { reviewedAt: new Date() } : {}) },
  })
  return { ok: true as const, event, previousSlug: current.slug }
}

// ── Runner submissions (moderated) ──────────────────────────

/** Pending events a runner can have at once (anti-spam). */
export const MAX_PENDING_SUBMISSIONS = 3

/**
 * A signed-in runner proposes an event: always PENDING, no club link, slug
 * generated. Only an admin decision makes it public.
 */
export async function submitEvent(userId: string, input: EventInput, db: Db = prisma) {
  const pending = await db.event.count({ where: { submittedById: userId, status: "PENDING" } })
  if (pending >= MAX_PENDING_SUBMISSIONS) return { ok: false as const, error: "limit" as const }
  const event = await createEvent({ ...input, status: "PENDING", slug: null, clubId: null }, db)
  const withSubmitter = await db.event.update({ where: { id: event.id }, data: { submittedById: userId } })
  return { ok: true as const, event: withSubmitter }
}

export async function listUserEvents(userId: string, db: Db = prisma) {
  return db.event.findMany({
    where: { submittedById: userId },
    orderBy: { createdAt: "desc" },
    select: { id: true, slug: true, title: true, status: true, language: true, startsAt: true, timezone: true, city: true, rejectionReason: true },
  })
}

/**
 * Admin decision on an event. Returns what the decision email needs (the
 * submitter is null for events the admin created).
 */
export async function moderateEvent(
  id: string,
  decision: "APPROVED" | "REJECTED",
  reason: string | null,
  db: Db = prisma
) {
  const current = await db.event.findUnique({ where: { id }, select: { id: true } })
  if (!current) return null
  return db.event.update({
    where: { id },
    data: { status: decision, reviewedAt: new Date(), rejectionReason: decision === "REJECTED" ? reason?.trim().slice(0, 500) || null : null },
    include: { submittedBy: { select: { email: true, name: true, locale: true } } },
  })
}
