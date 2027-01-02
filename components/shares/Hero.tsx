import Image from "next/image"
import { getAppTranslator } from "@/lib/app-i18n"
import { TrackedLink } from "./TrackedLink"

/** What visitors without an account see first: the website's hero, for Shares. */
export async function Hero() {
  const { t } = await getAppTranslator("shares")
  return (
    <header className="hero">
      <Image src="/images/fondoHero.webp" alt="" fill priority sizes="100vw" className="object-cover object-center" />
      <div className="hero-text">
        <h1>
          {t("introTitle")}{" "}
          <span className="beta">{t("beta")}</span>
        </h1>
        <p className="tagline">{t("guest.tagline")}</p>
        <p className="lead">{t("guest.intro")}</p>
        <TrackedLink track={{ event: "cta" }} href="#connect" className="btn">
          {t("guest.cta")} <span aria-hidden>→</span>
        </TrackedLink>
        <a href="#sample" className="see">
          {t("guest.see")}
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
            <path d="M12 4v15M5 12l7 7 7-7" />
          </svg>
        </a>
        <p className="note">{t("introData")}</p>
      </div>
    </header>
  )
}
