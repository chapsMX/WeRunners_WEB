import { BRANDS, BrandLogo, type Brand } from "@/components/brand-logos"
import { getAppTranslator } from "@/lib/app-i18n"
import { dashboardUrl } from "@/lib/app-links"
import { prisma } from "@/lib/prisma"
import { requireSharesUser } from "@/lib/shares-access"

const asBrand = (provider: string | null | undefined): Brand | null =>
  BRANDS.find((b) => b === provider?.toLowerCase()) ?? null

// Stage 1: proves the shared session and the device already connected in the
// app. The latest run and the week come next.
export default async function SharesHome() {
  const sessionUser = await requireSharesUser()
  const [{ t }, user] = await Promise.all([
    getAppTranslator("shares"),
    prisma.user.findUnique({ where: { id: sessionUser.id }, select: { name: true, connectedProvider: true } }),
  ])
  const brand = asBrand(user?.connectedProvider)
  const firstName = (user?.name ?? "").trim().split(/\s+/)[0]

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-4xl font-bold tracking-tight">{firstName ? t("hello", { name: firstName }) : t("helloNoName")}</h1>
        <p className="mt-3 max-w-md text-white/70">{t("intro")}</p>
      </div>

      <section className="border border-line bg-brand-navy/40 p-5">
        <h2 className="text-sm text-white/60">{t("deviceTitle")}</h2>
        {brand ? (
          <>
            <div className="mt-3">
              <BrandLogo brand={brand} textHeight={18} />
            </div>
            <p className="mt-3 text-sm text-white/70">{t("deviceReady")}</p>
          </>
        ) : (
          <>
            <p className="mt-2">{t("deviceNone")}</p>
            <a href={dashboardUrl} className="mt-4 inline-block bg-brand-green px-5 py-3 font-bold text-slate-900 transition-colors hover:bg-brand-emerald">
              {t("deviceConnect")}
            </a>
          </>
        )}
      </section>
    </div>
  )
}
