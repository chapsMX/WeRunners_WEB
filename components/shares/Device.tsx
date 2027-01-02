import { BRANDS, BrandLogo } from "@/components/brand-logos"
import { getAppTranslator } from "@/lib/app-i18n"
import { settingsUrl } from "@/lib/app-links"
import { needsPermissionsRecheck, recheckGarminPermissions, sharingState } from "@/lib/garmin/permissions"
import { prisma } from "@/lib/prisma"
import { sharesConnectLinks, type SharesViewer } from "@/lib/shares-access"
import { isSharesOnly } from "@/lib/shares/only"
import { Brands } from "./Brands"
import { Disconnect } from "./Disconnect"
import { TrackedLink } from "./TrackedLink"

/** Garmin is connected, but the runner didn't let it share their runs. */
async function isSharingOff(userId: string): Promise<boolean> {
  const conn = await prisma.deviceConnectionGarmin.findFirst({
    where: { userId, isActive: true },
    select: { isActive: true, permissions: true, permissionsUpdatedAt: true },
  })
  const fresh = needsPermissionsRecheck(conn) ? await recheckGarminPermissions(userId) : null
  return conn !== null && sharingState(fresh ?? conn) === "off"
}

/** The runner's watch: connect one, or see and disconnect the one they have. */
export async function Device({ viewer }: { viewer: SharesViewer }) {
  const { t, locale } = await getAppTranslator("shares")
  const brand = BRANDS.find((b) => b === viewer.connectedProvider?.toLowerCase())
  if (!brand) {
    return (
      <section className="device" id="connect">
        <h2>{t("guest.connect")}</h2>
        <p className="soft">{t("deviceNone")}</p>
        <Brands />
      </section>
    )
  }

  const [sharesOnly, sharingOff, connect] = await Promise.all([
    isSharesOnly(viewer.id),
    brand === "garmin" && isSharingOff(viewer.id),
    sharesConnectLinks(locale),
  ])
  return (
    <section className="device box">
      <h2>{t("deviceTitle")}</h2>
      <BrandLogo brand={brand} textHeight={18} className="my-4" />
      <p className="soft">{t(sharingOff ? "deviceSharingOff" : "deviceReady")}</p>
      {sharingOff && (
        <TrackedLink track={{ event: "connect", brand }} href={connect(brand)} className="btn">
          {t("deviceReconnect")}
        </TrackedLink>
      )}
      {/* In the app, disconnecting also stops their club's kilometers: they do it there. */}
      {sharesOnly ? (
        <Disconnect brand={brand} />
      ) : (
        <p className="quiet">
          <a href={settingsUrl} className="underline">
            {t("deviceManage")}
          </a>
        </p>
      )}
    </section>
  )
}
