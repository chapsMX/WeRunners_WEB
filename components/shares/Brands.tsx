import { BRANDS, BrandLogo } from "@/components/brand-logos"
import { StravaIcon } from "@/components/ui/SocialIcons"
import { getAppTranslator } from "@/lib/app-i18n"
import { sharesConnectLinks } from "@/lib/shares-access"
import { TrackedLink } from "./TrackedLink"

/** The watches to choose from. Without a session, each one starts at "create account". */
export async function Brands() {
  const { t, locale } = await getAppTranslator("shares")
  const connect = await sharesConnectLinks(locale)
  return (
    <ul className="brands">
      {BRANDS.map((brand) => (
        <li key={brand}>
          {/* Full navigation: the route redirects to the provider. */}
          <TrackedLink track={{ event: "connect", brand }} href={connect(brand)}>
            <BrandLogo brand={brand} textHeight={17} />
            <span>{t("guest.brand")}</span>
          </TrackedLink>
        </li>
      ))}
      {/* Strava lets in one athlete until it approves the app for more. */}
      <li className="soon">
        <b>
          <StravaIcon size={24} /> Strava
        </b>
        <span>{t("guest.soon")}</span>
      </li>
    </ul>
  )
}
