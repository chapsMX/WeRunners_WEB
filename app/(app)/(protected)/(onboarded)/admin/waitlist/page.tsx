import Link from "next/link"
import { getAppTranslator } from "@/lib/app-i18n"
import { getWaitlistOverview, type AccessRow } from "@/lib/admin-data"
import { hasSoloClub } from "@/lib/admin/outreach-send"
import { GrantBetaButton } from "@/components/app/clubs/ApproveRegistrationButton"
import { AdminStatStrip } from "@/components/app/admin/AdminStatStrip"
import { OutreachTable } from "@/components/app/admin/waitlist/OutreachTable"
import { cn } from "@/lib/utils"
import type { WatchProvider } from "@/lib/admin/access-status"

const WATCH_LABEL: Record<WatchProvider, string> = { GARMIN: "Garmin", POLAR: "Polar", SUUNTO: "Suunto" }

const TABS = ["waitlist", "active", "onboarding", "noAccount"] as const
type Tab = (typeof TABS)[number]

const empty = "border border-dashed border-line bg-surface-alt/30 p-6 text-center text-sm text-muted"
const hintCls = "text-xs text-muted"

// Superadmin › Waitlist: who's waiting for access, and where everyone with
// access stands (active / needs onboarding / no account), with invites and
// reminders sent from here (logged in outreach_emails).
export default async function AdminWaitlistPage({ searchParams }: { searchParams: Promise<{ tab?: string | string[] }> }) {
  const { tab: tabParam } = await searchParams
  const tab: Tab = TABS.includes(tabParam as Tab) ? (tabParam as Tab) : "waitlist"
  const { t, locale } = await getAppTranslator("clubAdmin.waitlist")
  const [{ pending, access, totals }, soloClub] = await Promise.all([getWaitlistOverview(), hasSoloClub()])
  const date = (d: Date) => d.toLocaleDateString(locale, { dateStyle: "medium" })

  const groups: Record<Exclude<Tab, "waitlist">, AccessRow[]> = {
    active: access.filter((r) => r.status === "ACTIVE"),
    onboarding: access.filter((r) => r.status === "NEEDS_ONBOARDING"),
    noAccount: access.filter((r) => r.status === "NO_ACCOUNT"),
  }
  const count: Record<Tab, number> = {
    waitlist: pending.length,
    active: groups.active.length,
    onboarding: groups.onboarding.length,
    noAccount: groups.noAccount.length,
  }

  return (
    <div className="space-y-8">
      <AdminStatStrip
        items={[
          { label: t("total"), value: totals.total },
          { label: t("withAccess"), value: totals.withAccess },
          { label: t("withAccount"), value: totals.withAccount },
          { label: t("onboarded"), value: totals.onboarded },
        ]}
      />

      <nav className="flex flex-wrap gap-2" aria-label="Waitlist">
        {TABS.map((key) => (
          <Link
            key={key}
            href={key === "waitlist" ? "/admin/waitlist" : `/admin/waitlist?tab=${key}`}
            aria-current={tab === key ? "page" : undefined}
            className={cn(
              "border px-3 py-1.5 text-sm font-semibold transition-colors",
              tab === key ? "border-brand-green bg-brand-green text-brand-navy" : "border-line text-muted hover:border-brand-green hover:text-foreground"
            )}
          >
            {t(`tabs.${key}`, { count: count[key] })}
          </Link>
        ))}
      </nav>

      {tab === "waitlist" && (
        <section className="space-y-2">
          {pending.length === 0 ? (
            <p className={empty}>{t("pendingEmpty")}</p>
          ) : (
            <ul className="divide-y divide-line border border-line bg-surface-alt/40">
              {pending.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-4 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-foreground">{r.name || r.email}</p>
                    <p className="truncate text-xs text-muted">
                      {r.name ? `${r.email} · ` : ""}
                      {t("joined", { date: date(r.createdAt) })} · {r.hasAccount ? t("status.onboarding") : t("status.noAccount")}
                      {r.inviteClubName && <span className="text-brand-green"> · {t("viaInvite", { club: r.inviteClubName })}</span>}
                    </p>
                  </div>
                  <GrantBetaButton email={r.email} />
                </li>
              ))}
            </ul>
          )}
          <p className={hintCls}>{t("hint")}</p>
        </section>
      )}

      {tab === "active" && (
        <section className="space-y-2">
          <p className={hintCls}>{t("activeHint")}</p>
          {groups.active.length === 0 ? (
            <p className={empty}>{t("emptyActive")}</p>
          ) : (
            <div className="overflow-x-auto border border-line bg-surface-alt/40">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="border-b border-line text-xs uppercase tracking-wide text-muted">
                  <tr>
                    <th className="px-4 py-3 font-semibold">{t("cols.runner")}</th>
                    <th className="px-2 py-3 font-semibold">{t("cols.club")}</th>
                    <th className="px-2 py-3 font-semibold">{t("cols.watch")}</th>
                    <th className="px-4 py-3 font-semibold">{t("cols.joinedList")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {groups.active.map((r) => (
                    <tr key={r.id}>
                      <td className="max-w-[280px] px-4 py-3">
                        <p className="truncate font-semibold text-foreground">
                          {r.account?.name || r.name || r.email}
                          {r.account?.username && (
                            <Link href={`/u/${r.account.username}`} className="ml-2 text-xs font-normal text-muted hover:text-brand-green">
                              @{r.account.username}
                            </Link>
                          )}
                        </p>
                        <p className="truncate text-xs text-muted">{r.email}</p>
                      </td>
                      <td className="px-2 py-3 text-foreground">{r.account?.clubName}</td>
                      <td className="px-2 py-3 text-foreground">{r.account?.watches.map((w) => WATCH_LABEL[w]).join(", ")}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-muted">{date(r.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {(tab === "onboarding" || tab === "noAccount") && (
        <section className="space-y-2">
          <p className={hintCls}>{t(tab === "onboarding" ? "onboardingHint" : "noAccountHint")}</p>
          {groups[tab].length === 0 ? (
            <p className={empty}>{t(tab === "onboarding" ? "emptyOnboarding" : "emptyNoAccount")}</p>
          ) : (
            <OutreachTable
              key={tab}
              rows={groups[tab]}
              type={tab === "onboarding" ? "ONBOARDING_REMINDER" : "ACCOUNT_INVITE"}
              locale={locale}
              soloClub={soloClub}
            />
          )}
        </section>
      )}
    </div>
  )
}
