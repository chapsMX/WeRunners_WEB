import Link from "next/link"
import { getAppTranslator } from "@/lib/app-i18n"
import { countryName } from "@/lib/countries"
import { listEventsForAdmin } from "@/lib/events"
import { AdminStatStrip } from "@/components/app/admin/AdminStatStrip"
import { EventModeration } from "@/components/app/admin/events/EventModeration"
import { moderateEventAction } from "./actions"
import { cn } from "@/lib/utils"

// Public event pages live on www (relative in dev: localhost serves both).
const WWW = process.env.NODE_ENV === "production" ? "https://www.w3runn3rs.com" : ""

// Superadmin › Events: the moderation queue (pending, with approve/reject) on
// top, then every other event by date.
export default async function AdminEventsPage() {
  const { t, locale } = await getAppTranslator("eventAdmin")
  const { t: tt } = await getAppTranslator("eventTypes")
  const events = await listEventsForAdmin()
  const count = (s: string) => events.filter((e) => e.status === s).length

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <AdminStatStrip
          items={[
            { label: t("total"), value: events.length },
            { label: t("status.APPROVED"), value: count("APPROVED") },
            { label: t("status.PENDING"), value: count("PENDING") },
            { label: t("status.REJECTED"), value: count("REJECTED") },
          ]}
        />
        <Link href="/admin/events/new" className="bg-brand-green px-4 py-2 text-sm font-bold text-brand-navy hover:opacity-90">
          {t("newEvent")}
        </Link>
      </div>

      {events.length === 0 ? (
        <p className="border border-dashed border-line bg-surface-alt/30 p-6 text-center text-sm text-muted">{t("empty")}</p>
      ) : (
        <ul className="divide-y divide-line border border-line bg-surface-alt/40">
          {events.map((e) => (
            <li key={e.id} className="space-y-3 px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-foreground">
                    {e.title}
                    <span
                      className={cn(
                        "ml-2 border px-1.5 py-0.5 align-middle text-[10px] font-bold uppercase tracking-wide",
                        e.status === "APPROVED" ? "border-brand-green text-brand-green" : e.status === "PENDING" ? "border-amber-400 text-amber-400" : "border-line text-muted"
                      )}
                    >
                      {t(`status.${e.status}`)}
                    </span>
                  </p>
                  <p className="text-xs text-muted">
                    {e.startsAt.toLocaleString(locale, { dateStyle: "medium", timeStyle: "short", timeZone: e.timezone })} · {e.city},{" "}
                    {countryName(e.country, locale)} · {tt(e.type)}
                  </p>
                  {e.submittedBy && (
                    <p className="text-xs text-muted">
                      {t("proposedBy", { name: e.submittedBy.name })}{" "}
                      {e.submittedBy.username ? (
                        <Link href={`/u/${e.submittedBy.username}`} className="hover:text-brand-green">
                          @{e.submittedBy.username}
                        </Link>
                      ) : (
                        <span>{e.submittedBy.email}</span>
                      )}
                    </p>
                  )}
                  {e.status === "REJECTED" && e.rejectionReason && (
                    <p className="text-xs text-muted">{t("rejectedWith", { reason: e.rejectionReason })}</p>
                  )}
                </div>
                <div className="flex gap-3 text-sm font-semibold">
                  {e.status === "APPROVED" && (
                    <a href={`${WWW}/${e.language}/events/${e.slug}`} target="_blank" rel="noreferrer" className="text-muted hover:text-brand-green">
                      {t("viewPublic")}
                    </a>
                  )}
                  <Link href={`/admin/events/${e.id}`} className="text-brand-green hover:underline">
                    {t("edit")}
                  </Link>
                </div>
              </div>
              {e.status === "PENDING" && <EventModeration onDecide={moderateEventAction.bind(null, e.id)} />}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
