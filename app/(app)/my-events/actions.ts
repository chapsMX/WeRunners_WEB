"use server"

import { headers } from "next/headers"
import { revalidatePath } from "next/cache"
import { auth } from "@/lib/auth"
import { eventFromForm, submitEvent } from "@/lib/events"
import { sendEventSubmittedEmails } from "@/lib/event-emails"
import type { EventFormState } from "@/lib/event-form"

/** A signed-in runner proposes an event → PENDING + emails (team inbox, runner). */
export async function submitEventAction(_prev: EventFormState, form: FormData): Promise<EventFormState> {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return { error: "forbidden" }
  const parsed = eventFromForm(form)
  if (!parsed.ok) return { error: parsed.error }
  const result = await submitEvent(session.user.id, parsed.input)
  if (!result.ok) return { error: result.error }
  await sendEventSubmittedEmails(result.event, {
    email: session.user.email,
    name: session.user.name,
    locale: (session.user as { locale?: string | null }).locale,
  })
  revalidatePath("/my-events")
  revalidatePath("/admin/events")
  return { ok: true, id: result.event.id }
}
