import { getAppTranslator } from "@/lib/app-i18n"
import { Brands } from "./Brands"
import { DataFacts, Steps } from "./HowItWorks"

/** What visitors without an account read under the sample week: how Shares works and how to join. */
export async function Welcome() {
  const { t } = await getAppTranslator("shares")
  return (
    <div className="welcome">
      <section>
        <h2>{t("guest.howTitle")}</h2>
        <Steps />
      </section>

      <section id="connect">
        <h2>{t("guest.connectTitle")}</h2>
        <p className="soft">{t("guest.connectText")}</p>
        <Brands />
      </section>

      <section>
        <h2>{t("guest.dataTitle")}</h2>
        <DataFacts />
      </section>
    </div>
  )
}
