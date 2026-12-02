"use server"

import { headers } from "next/headers"
import { revalidatePath } from "next/cache"
import { auth } from "@/lib/auth"
import { isSuperadmin } from "@/lib/club-admin"
import { getOutreachHistory, sendOutreach, type SendOutreachInput, type SendOutreachResult } from "@/lib/admin/outreach-send"

async function adminId(): Promise<string | null> {
  const session = await auth.api.getSession({ headers: await headers() })
  return (await isSuperadmin(session?.user.id)) ? session!.user.id : null
}

export async function sendOutreachAction(input: SendOutreachInput): Promise<SendOutreachResult | { ok: false; error: "forbidden" }> {
  const id = await adminId()
  if (!id) return { ok: false, error: "forbidden" }
  const result = await sendOutreach(input, id)
  if (result.ok) revalidatePath("/admin/waitlist")
  return result
}

export async function outreachHistoryAction(waitlistEntryId: string) {
  if (!(await adminId()) || typeof waitlistEntryId !== "string") return []
  return getOutreachHistory(waitlistEntryId)
}
