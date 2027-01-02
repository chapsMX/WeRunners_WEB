import { getAppTranslator } from "@/lib/app-i18n"
import { HowModal } from "./HowModal"

const STEPS = ["connect", "run", "share"]
const DATA = ["own", "week", "app"]

/** Connect, run, share. */
export async function Steps() {
  const { t } = await getAppTranslator("shares")
  return (
    <ol className="steps">
      {STEPS.map((step) => (
        <li key={step}>
          <h3>{t(`guest.how.${step}.title`)}</h3>
          <p>{t(`guest.how.${step}.text`)}</p>
        </li>
      ))}
    </ol>
  )
}

/** What happens to the runner's data. */
export async function DataFacts() {
  const { t } = await getAppTranslator("shares")
  return (
    <ul className="facts">
      {DATA.map((fact) => (
        <li key={fact}>
          <h3>{t(`guest.data.${fact}.title`)}</h3>
          <p>{t(`guest.data.${fact}.text`)}</p>
        </li>
      ))}
    </ul>
  )
}

/** For people with an account: what visitors read on the page (Welcome), in a modal. */
export async function HowItWorks({ canConnect, autoOpen }: { canConnect: boolean; autoOpen: boolean }) {
  const { t } = await getAppTranslator("shares")
  return (
    <HowModal canConnect={canConnect} autoOpen={autoOpen}>
      <Steps />
      <h3 className="how-data">{t("guest.dataTitle")}</h3>
      <DataFacts />
    </HowModal>
  )
}
