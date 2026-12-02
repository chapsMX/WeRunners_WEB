"use server"

import { headers } from "next/headers"
import { revalidatePath } from "next/cache"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { isSuperadmin } from "@/lib/club-admin"
import { createEvent, eventFromForm, moderateEvent, updateEvent } from "@/lib/events"
import { sendEventDecisionEmail } from "@/lib/event-emails"
import type { EventFormState } from "@/lib/event-form"

async function requireAdmin(): Promise<boolean> {
  const session = await auth.api.getSession({ headers: await headers() })
  return isSuperadmin(session?.user.id)
}

// The public pages (www) cache for a few minutes; refresh the ones this event touches.
function revalidateEventPages(...slugs: string[]) {
  revalidatePath("/admin/events")
  for (const locale of ["en", "es"]) {
    revalidatePath(`/${locale}/events`)
    for (const slug of slugs) revalidatePath(`/${locale}/events/${slug}`)
  }
}

export async function createEventAction(_prev: EventFormState, form: FormData): Promise<EventFormState> {
  if (!(await requireAdmin())) return { error: "forbidden" }
  const parsed = eventFromForm(form)
  if (!parsed.ok) return { error: parsed.error }
  const event = await createEvent(parsed.input)
  revalidateEventPages(event.slug)
  return { ok: true, id: event.id, slug: event.slug }
}

export async function updateEventAction(id: string, _prev: EventFormState, form: FormData): Promise<EventFormState> {
  if (!(await requireAdmin())) return { error: "forbidden" }
  const parsed = eventFromForm(form)
  if (!parsed.ok) return { error: parsed.error }
  const result = await updateEvent(id, parsed.input)
  if (!result.ok) return { error: result.error }
  revalidateEventPages(result.event.slug, result.previousSlug)
  revalidatePath(`/admin/events/${id}`)
  return { ok: true, id, slug: result.event.slug }
}

export async function deleteEventAction(id: string): Promise<{ ok: boolean }> {
  if (!(await requireAdmin())) return { ok: false }
  const event = await prisma.event.delete({ where: { id }, select: { slug: true } }).catch(() => null)
  if (!event) return { ok: false }
  revalidateEventPages(event.slug)
  return { ok: true }
}

/**
 * Approve or reject a (usually runner-submitted) event. The runner gets an
 * email with the link or the reason; admin-created events email nobody.
 */
export async function moderateEventAction(
  id: string,
  decision: "APPROVED" | "REJECTED",
  reason: string | null
): Promise<{ ok: boolean; emailed?: boolean }> {
  if (!(await requireAdmin())) return { ok: false }
  const event = await moderateEvent(id, decision, reason)
  if (!event) return { ok: false }
  const emailed = event.submittedBy
    ? await sendEventDecisionEmail(event, event.submittedBy, decision, event.rejectionReason)
    : undefined
  revalidateEventPages(event.slug)
  revalidatePath(`/admin/events/${id}`)
  revalidatePath("/my-events")
  return { ok: true, emailed }
}
