import { getAppTranslator } from "@/lib/app-i18n"
import { Brands } from "./Brands"

const STEPS = ["connect", "run", "share"]
const DATA = ["own", "week", "app"]

/** What visitors without an account read under the sample week: how Shares works and how to join. */
export async function Welcome() {
  const { t } = await getAppTranslator("shares")
  return (
    <div className="welcome">
      <section>
        <h2>{t("guest.howTitle")}</h2>
        <ol className="steps">
          {STEPS.map((step) => (
            <li key={step}>
              <h3>{t(`guest.how.${step}.title`)}</h3>
              <p>{t(`guest.how.${step}.text`)}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="connect">
        <h2>{t("guest.connectTitle")}</h2>
        <p className="soft">{t("guest.connectText")}</p>
        <Brands />
      </section>

      <section>
        <h2>{t("guest.dataTitle")}</h2>
        <ul className="facts">
          {DATA.map((fact) => (
            <li key={fact}>
              <h3>{t(`guest.data.${fact}.title`)}</h3>
              <p>{t(`guest.data.${fact}.text`)}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
