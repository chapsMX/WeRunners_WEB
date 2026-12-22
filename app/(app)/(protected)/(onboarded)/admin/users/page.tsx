import Link from "next/link"
import { getAppTranslator } from "@/lib/app-i18n"
import { getAssignableClubs, getWaitlistOverview, type AccessRow } from "@/lib/admin-data"
import { SOLO_CLUB_SLUG } from "@/lib/admin/outreach-send"
import { AdminStatStrip } from "@/components/app/admin/AdminStatStrip"
import { OutreachTable } from "@/components/app/admin/waitlist/OutreachTable"
import { cn } from "@/lib/utils"
import { WATCH_LABEL } from "@/lib/admin/access-status"

const TABS = ["active", "onboarding", "noAccount"] as const
type Tab = (typeof TABS)[number]

const empty = "border border-dashed border-line bg-surface-alt/30 p-6 text-center text-sm text-muted"
const hintCls = "text-xs text-muted"

// Superadmin › Users: where everyone with access stands (active / needs
// onboarding / no account), with invites and reminders sent from here (logged
// in outreach_emails). Default tab: Active.
export default async function AdminUsersPage({ searchParams }: { searchParams: Promise<{ tab?: string | string[] }> }) {
  const { tab: tabParam } = await searchParams
  const tab: Tab = TABS.includes(tabParam as Tab) ? (tabParam as Tab) : "active"
  const { t, locale } = await getAppTranslator("clubAdmin.waitlist")
  const [{ access, totals }, clubs] = await Promise.all([getWaitlistOverview(), getAssignableClubs()])
  const soloClubId = clubs.find((c) => c.slug === SOLO_CLUB_SLUG)?.id ?? null
  const date = (d: Date) => d.toLocaleDateString(locale, { dateStyle: "medium" })

  const groups: Record<Tab, AccessRow[]> = {
    active: access.filter((r) => r.status === "ACTIVE"),
    onboarding: access.filter((r) => r.status === "NEEDS_ONBOARDING"),
    noAccount: access.filter((r) => r.status === "NO_ACCOUNT"),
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

      <nav className="flex flex-wrap gap-2" aria-label="Users">
        {TABS.map((key) => (
          <Link
            key={key}
            href={key === "active" ? "/admin/users" : `/admin/users?tab=${key}`}
            aria-current={tab === key ? "page" : undefined}
            className={cn(
              "border px-3 py-1.5 text-sm font-semibold transition-colors",
              tab === key ? "border-brand-green bg-brand-green text-brand-navy" : "border-line text-muted hover:border-brand-green hover:text-foreground"
            )}
          >
            {t(`tabs.${key}`, { count: groups[key].length })}
          </Link>
        ))}
      </nav>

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
              clubs={clubs}
              soloClubId={soloClubId}
            />
          )}
        </section>
      )}
    </div>
  )
}
