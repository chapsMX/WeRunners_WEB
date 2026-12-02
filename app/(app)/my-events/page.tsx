import Link from "next/link"
import { headers } from "next/headers"
import { auth } from "@/lib/auth"
import { getAppTranslator } from "@/lib/app-i18n"
import { listUserEvents, MAX_PENDING_SUBMISSIONS } from "@/lib/events"
import { cn } from "@/lib/utils"

const WWW = process.env.NODE_ENV === "production" ? "https://www.w3runn3rs.com" : ""

// The events a runner has proposed, with their review status.
export default async function MyEventsPage({ searchParams }: { searchParams: Promise<{ sent?: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() })
  const [{ t, locale }, { t: ts }, { sent }] = await Promise.all([
    getAppTranslator("eventSubmit"),
    getAppTranslator("eventAdmin.status"),
    searchParams,
  ])
  const events = session ? await listUserEvents(session.user.id) : []
  const pending = events.filter((e) => e.status === "PENDING").length

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-6 py-8 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground sm:text-3xl">{t("mineTitle")}</h1>
          <p className="mt-2 text-sm text-muted">{t("mineIntro")}</p>
        </div>
        {pending < MAX_PENDING_SUBMISSIONS && (
          <Link href="/my-events/new" className="bg-brand-green px-4 py-2 text-sm font-bold text-brand-navy hover:opacity-90">
            {t("newEvent")}
          </Link>
        )}
      </div>

      {sent && <p className="border border-brand-green bg-brand-green/10 p-4 text-sm text-foreground">{t("sent")}</p>}
      {pending >= MAX_PENDING_SUBMISSIONS && <p className="text-sm text-muted">{t("limitReached", { max: MAX_PENDING_SUBMISSIONS })}</p>}

      {events.length === 0 ? (
        <p className="border border-dashed border-line bg-surface-alt/30 p-6 text-center text-sm text-muted">{t("empty")}</p>
      ) : (
        <ul className="divide-y divide-line border border-line bg-surface-alt/40">
          {events.map((e) => (
            <li key={e.id} className="space-y-1 px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="font-semibold text-foreground">
                  {e.title}
                  <span
                    className={cn(
                      "ml-2 border px-1.5 py-0.5 align-middle text-[10px] font-bold uppercase tracking-wide",
                      e.status === "APPROVED" ? "border-brand-green text-brand-green" : e.status === "PENDING" ? "border-amber-400 text-amber-400" : "border-line text-muted"
                    )}
                  >
                    {ts(e.status)}
                  </span>
                </p>
                {e.status === "APPROVED" && (
                  <a href={`${WWW}/${e.language}/events/${e.slug}`} className="text-sm font-semibold text-brand-green hover:underline">
                    {t("viewEvent")} ↗
                  </a>
                )}
              </div>
              <p className="text-xs text-muted">
                {e.startsAt.toLocaleString(locale, { dateStyle: "medium", timeStyle: "short", timeZone: e.timezone })} · {e.city}
              </p>
              {e.status === "REJECTED" && e.rejectionReason && (
                <p className="text-xs text-muted">{t("reason", { reason: e.rejectionReason })}</p>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
