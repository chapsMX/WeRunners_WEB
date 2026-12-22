"use server"

import { headers } from "next/headers"
import { revalidatePath } from "next/cache"
import { Prisma } from "@prisma/client"
import { auth } from "@/lib/auth"
import { sendClubAssignedEmail } from "@/lib/admin-emails"
import { isSuperadmin } from "@/lib/club-admin"
import { assignClub, type AssignOutcome } from "@/lib/clubs"
import { prisma } from "@/lib/prisma"
import { getOutreachHistory, sendOutreach, type SendOutreachInput, type SendOutreachResult } from "@/lib/admin/outreach-send"

async function adminId(): Promise<string | null> {
  const session = await auth.api.getSession({ headers: await headers() })
  return (await isSuperadmin(session?.user.id)) ? session!.user.id : null
}

export async function sendOutreachAction(input: SendOutreachInput): Promise<SendOutreachResult | { ok: false; error: "forbidden" }> {
  const id = await adminId()
  if (!id) return { ok: false, error: "forbidden" }
  const result = await sendOutreach(input, id)
  if (result.ok) revalidatePath("/admin/users")
  return result
}

export async function outreachHistoryAction(waitlistEntryId: string) {
  if (!(await adminId()) || typeof waitlistEntryId !== "string") return []
  return getOutreachHistory(waitlistEntryId)
}

export type AssignClubResult =
  | { ok: true; clubName: string; emailed: boolean }
  | { ok: false; error: "forbidden" | "not_found" | "has_club" }

/** Add a runner without a club to one, then tell them by email (a failed email doesn't undo it). */
export async function assignClubAction(userId: string, clubId: string): Promise<AssignClubResult> {
  const actor = await adminId()
  if (!actor) return { ok: false, error: "forbidden" }
  if (typeof userId !== "string" || typeof clubId !== "string") return { ok: false, error: "not_found" }

  let result: AssignOutcome
  try {
    result = await prisma.$transaction((tx) => assignClub(tx, actor, userId, clubId))
  } catch (e) {
    // The runner joined a club at the same moment (unique activeUserId).
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return { ok: false, error: "has_club" }
    throw e
  }
  if (!result.ok) return { ok: false, error: result.error }

  const { clubName, clubSlug, freeSwitch, user } = result
  const emailed = await sendClubAssignedEmail({ ...user, clubName, clubSlug, freeSwitch })
  for (const path of ["/admin/users", "/admin/activity", "/admin/clubs", "/dashboard", "/clubs", "/leaderboard", `/clubs/${clubSlug}`]) {
    revalidatePath(path)
  }
  return { ok: true, clubName, emailed }
}
