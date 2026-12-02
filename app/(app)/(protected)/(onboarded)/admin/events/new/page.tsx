import Link from "next/link"
import { getAppTranslator } from "@/lib/app-i18n"
import { countryOptions } from "@/lib/countries"
import { prisma } from "@/lib/prisma"
import { EventForm } from "@/components/app/admin/events/EventForm"
import { EMPTY_EVENT_FORM } from "@/lib/event-form"
import { createEventAction } from "../actions"

export default async function NewEventPage() {
  const { t, locale } = await getAppTranslator("eventAdmin")
  const clubs = await prisma.club.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } })
  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin/events" className="text-sm text-muted hover:text-brand-green">
          ← {t("back")}
        </Link>
        <h2 className="mt-2 text-xl font-bold text-foreground">{t("newEvent")}</h2>
      </div>
      <EventForm initial={EMPTY_EVENT_FORM} clubs={clubs} countries={countryOptions(locale)} action={createEventAction} mode="create" />
    </div>
  )
}
