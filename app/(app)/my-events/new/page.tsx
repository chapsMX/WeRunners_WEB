import Link from "next/link"
import { getAppTranslator } from "@/lib/app-i18n"
import { countryOptions } from "@/lib/countries"
import { EventForm } from "@/components/app/admin/events/EventForm"
import { EMPTY_EVENT_FORM } from "@/lib/event-form"
import { submitEventAction } from "../actions"

// A signed-in runner proposes an event (reviewed before it's public).
export default async function NewMyEventPage() {
  const { t, locale } = await getAppTranslator("eventSubmit")
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-6 py-8 lg:px-8">
      <div>
        <Link href="/my-events" className="text-sm text-muted hover:text-brand-green">
          ← {t("backToMine")}
        </Link>
        <h1 className="mt-2 text-2xl font-bold text-foreground sm:text-3xl">{t("title")}</h1>
        <p className="mt-2 text-sm text-muted">{t("intro")}</p>
      </div>
      <EventForm
        initial={{ ...EMPTY_EVENT_FORM, language: locale === "en" ? "en" : "es", status: "PENDING" }}
        clubs={[]}
        countries={countryOptions(locale)}
        action={submitEventAction}
        mode="create"
        variant="submit"
      />
    </div>
  )
}
