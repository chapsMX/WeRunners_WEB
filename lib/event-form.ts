// Shared by the event form (client) and the pages that render it (server).
// Kept out of the "use client" module: a server component can't read plain
// values exported from one (it only gets a client reference).

export type EventFormState = { ok?: boolean; error?: string; id?: string; slug?: string }

export type EventFormInitial = {
  title: string
  slug: string
  type: string
  status: string
  language: string
  startsAt: string // "2026-12-06T09:30", wall clock in `timezone`
  endsAt: string
  timezone: string
  city: string
  country: string
  venue: string
  address: string
  distances: string[]
  description: string
  coverImageUrl: string | null
  cardImageUrl: string | null
  url: string
  organizerName: string
  organizerInstagram: string
  organizerFacebook: string
  clubId: string
}

export const EMPTY_EVENT_FORM: EventFormInitial = {
  title: "",
  slug: "",
  type: "RACE",
  status: "APPROVED",
  language: "es",
  startsAt: "",
  endsAt: "",
  timezone: "America/Mexico_City",
  city: "",
  country: "MX",
  venue: "",
  address: "",
  distances: [],
  description: "",
  coverImageUrl: null,
  cardImageUrl: null,
  url: "",
  organizerName: "",
  organizerInstagram: "",
  organizerFacebook: "",
  clubId: "",
}
