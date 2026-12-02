"use client"

import Image from "next/image"
import { useRouter } from "next/navigation"
import { useActionState, useEffect, useRef, useState, useTransition } from "react"
import { upload } from "@vercel/blob/client"
import { useTranslations } from "next-intl"
import { cn } from "@/lib/utils"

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

// Fixed list (not Intl.supportedValuesOf) so server and browser render the same options.
const TIME_ZONES = [
  "America/Mexico_City",
  "America/Monterrey",
  "America/Cancun",
  "America/Tijuana",
  "America/Hermosillo",
  "America/Mazatlan",
  "America/Guatemala",
  "America/Costa_Rica",
  "America/Panama",
  "America/Bogota",
  "America/Lima",
  "America/Caracas",
  "America/Santiago",
  "America/Argentina/Buenos_Aires",
  "America/Sao_Paulo",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "America/Toronto",
  "Europe/London",
  "Europe/Madrid",
  "Europe/Paris",
  "Europe/Amsterdam",
  "Europe/Berlin",
  "Asia/Manila",
  "Asia/Tokyo",
  "Australia/Sydney",
  "UTC",
]

const TYPES = ["RACE", "SOCIAL_RUN", "CLUB_RUN", "TRAIL", "OTHER"] as const
const STATUSES = ["APPROVED", "PENDING", "REJECTED"] as const
const DISTANCES = ["3K", "5K", "10K", "15K", "21K", "42K"]

const input =
  "mt-2 w-full border border-line bg-surface-alt/40 px-3 py-2.5 text-sm text-foreground placeholder:text-muted/50 transition-colors focus:border-brand-green focus:outline-none"
const label = "block text-sm font-semibold text-foreground"
const hint = "mt-1 text-xs text-muted"
const smallBtn =
  "border border-line px-3 py-1.5 text-sm font-semibold text-foreground transition-colors hover:border-brand-green hover:text-brand-green disabled:opacity-50"

type ImageKind = "cover" | "card"

/** Admin form for an event: create (then go to its edit page) or edit. */
export function EventForm({
  initial,
  clubs,
  countries,
  action,
  mode,
  onDelete,
}: {
  initial: EventFormInitial
  clubs: { id: string; name: string }[]
  /** Built on the server: Intl country names differ between Node and browsers (hydration). */
  countries: { code: string; name: string }[]
  action: (prev: EventFormState, form: FormData) => Promise<EventFormState>
  mode: "create" | "edit"
  onDelete?: () => Promise<{ ok: boolean }>
}) {
  const t = useTranslations("eventAdmin")
  const tt = useTranslations("eventTypes")
  const router = useRouter()
  const files = { cover: useRef<HTMLInputElement>(null), card: useRef<HTMLInputElement>(null) }
  const [images, setImages] = useState<Record<ImageKind, string | null>>({ cover: initial.coverImageUrl, card: initial.cardImageUrl })
  const [uploading, setUploading] = useState<ImageKind | null>(null)
  const [uploadError, setUploadError] = useState(false)
  const [state, formAction, pending] = useActionState(action, {})
  const [, startSubmit] = useTransition()
  const [deleting, startDelete] = useTransition()
  const timeZones = TIME_ZONES.includes(initial.timezone) ? TIME_ZONES : [initial.timezone, ...TIME_ZONES]
  const known = new Set(DISTANCES)
  const otherDistances = initial.distances.filter((d) => !known.has(d)).join(", ")

  useEffect(() => {
    if (mode === "create" && state.ok && state.id) router.push(`/admin/events/${state.id}`)
  }, [mode, state, router])

  async function handleImage(kind: ImageKind, e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setUploadError(false)
    setUploading(kind)
    try {
      const blob = await upload(`events/${kind}-${file.name}`, file, { access: "public", handleUploadUrl: "/api/admin/events/image" })
      setImages((prev) => ({ ...prev, [kind]: blob.url }))
    } catch {
      setUploadError(true)
    } finally {
      setUploading(null)
      e.target.value = ""
    }
  }

  const imagePicker = (kind: ImageKind, aspect: string, sizes: string) => {
    const name = kind === "cover" ? "coverImageUrl" : "cardImageUrl"
    return (
      <div>
        <p className={label}>{t(`form.${kind}Image`)}</p>
        <p className={hint}>{t(`form.${kind}ImageHint`)}</p>
        <div className={cn("relative mt-2 overflow-hidden border border-line bg-surface-alt", aspect)}>
          {images[kind] && <Image src={images[kind]!} alt="" fill sizes={sizes} className="object-cover" />}
        </div>
        <input type="hidden" name={name} value={images[kind] ?? ""} />
        <input ref={files[kind]} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => handleImage(kind, e)} />
        <div className="mt-2 flex gap-2">
          <button type="button" onClick={() => files[kind].current?.click()} disabled={uploading !== null} className={smallBtn}>
            {uploading === kind ? t("form.uploading") : images[kind] ? t("form.replace") : t("form.upload")}
          </button>
          {images[kind] && (
            <button type="button" onClick={() => setImages((prev) => ({ ...prev, [kind]: null }))} className={smallBtn}>
              {t("form.remove")}
            </button>
          )}
        </div>
      </div>
    )
  }

  const text = (name: keyof EventFormInitial, opts: { type?: string; placeholder?: string; required?: boolean } = {}) => (
    <div>
      <label htmlFor={`ev-${name}`} className={label}>
        {t(`form.${name}`)}
      </label>
      <input
        id={`ev-${name}`}
        name={name}
        type={opts.type ?? "text"}
        defaultValue={initial[name] as string}
        placeholder={opts.placeholder}
        required={opts.required}
        className={input}
      />
    </div>
  )

  const select = (name: keyof EventFormInitial, options: { value: string; label: string }[]) => (
    <div>
      <label htmlFor={`ev-${name}`} className={label}>
        {t(`form.${name}`)}
      </label>
      <select id={`ev-${name}`} name={name} defaultValue={initial[name] as string} className={input}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  )

  return (
    <form
      // Dispatched by hand: a plain `action={formAction}` makes React reset every field
      // after the action, even when it comes back with a validation error.
      onSubmit={(e) => {
        e.preventDefault()
        const data = new FormData(e.currentTarget)
        startSubmit(() => formAction(data))
      }}
      className="space-y-6"
    >
      {text("title", { required: true })}

      <div className="grid gap-5 sm:grid-cols-3">
        {select("type", TYPES.map((v) => ({ value: v, label: tt(v) })))}
        {select("language", [
          { value: "es", label: "Español" },
          { value: "en", label: "English" },
        ])}
        {select("status", STATUSES.map((v) => ({ value: v, label: t(`status.${v}`) })))}
      </div>

      <div className="grid gap-5 sm:grid-cols-3">
        {text("startsAt", { type: "datetime-local", required: true })}
        {text("endsAt", { type: "datetime-local" })}
        {select("timezone", timeZones.map((z) => ({ value: z, label: z.replace(/_/g, " ") })))}
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        {text("city", { required: true })}
        {select("country", countries.map((c) => ({ value: c.code, label: c.name })))}
        {text("venue", { placeholder: t("form.venuePlaceholder") })}
        {text("address")}
      </div>

      <fieldset>
        <legend className={label}>{t("form.distances")}</legend>
        <div className="mt-2 flex flex-wrap gap-3">
          {DISTANCES.map((d) => (
            <label key={d} className="flex items-center gap-2 border border-line px-3 py-1.5 text-sm text-foreground">
              <input type="checkbox" name="distances" value={d} defaultChecked={initial.distances.includes(d)} className="accent-brand-green" />
              {d}
            </label>
          ))}
        </div>
        <label htmlFor="ev-otherDistances" className="mt-3 block text-xs font-semibold text-muted">
          {t("form.otherDistances")}
        </label>
        <input id="ev-otherDistances" name="otherDistances" defaultValue={otherDistances} placeholder={t("form.otherDistancesHint")} className={input} />
      </fieldset>

      <div>
        <label htmlFor="ev-description" className={label}>
          {t("form.description")}
        </label>
        <p className={hint}>{t("form.descriptionHint")}</p>
        <textarea id="ev-description" name="description" rows={8} defaultValue={initial.description} required className={input} />
      </div>

      <div className="grid gap-6 sm:grid-cols-[2fr_1fr]">
        {imagePicker("cover", "aspect-[16/7]", "(min-width: 1024px) 640px, 100vw")}
        {imagePicker("card", "aspect-[4/5]", "320px")}
      </div>
      {uploadError && <p className="text-xs text-red-400">{t("form.uploadError")}</p>}

      <div className="grid gap-5 sm:grid-cols-2">
        {text("url", { type: "url", placeholder: "https://" })}
        {text("organizerName", { required: true })}
        {text("organizerInstagram", { placeholder: "@" })}
        {text("organizerFacebook", { type: "url", placeholder: "https://facebook.com/…" })}
        {select("clubId", [{ value: "", label: t("form.noClub") }, ...clubs.map((c) => ({ value: c.id, label: c.name }))])}
        <div>
          <label htmlFor="ev-slug" className={label}>
            {t("form.slug")}
          </label>
          <input id="ev-slug" name="slug" defaultValue={initial.slug} className={input} />
          <p className={hint}>{t("form.slugHint")}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-4 border-t border-line pt-5">
        <button
          type="submit"
          disabled={pending || uploading !== null}
          className="bg-brand-green px-5 py-2.5 text-sm font-bold text-brand-navy transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {pending ? t("form.saving") : mode === "create" ? t("form.create") : t("form.save")}
        </button>
        {state.error && <p className="text-sm text-red-400">{t(`form.errors.${state.error}`)}</p>}
        {state.ok && mode === "edit" && <p className="text-sm text-brand-green">{t("form.saved")}</p>}
        {onDelete && (
          <button
            type="button"
            disabled={deleting}
            onClick={() => {
              if (!confirm(t("form.deleteConfirm"))) return
              startDelete(async () => {
                if ((await onDelete()).ok) router.push("/admin/events")
              })
            }}
            className="ml-auto text-sm font-semibold text-red-400 hover:underline disabled:opacity-50"
          >
            {t("form.delete")}
          </button>
        )}
      </div>
    </form>
  )
}
