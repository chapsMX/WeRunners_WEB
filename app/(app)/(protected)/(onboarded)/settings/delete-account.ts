"use server"

import { headers } from "next/headers"
import { revalidatePath } from "next/cache"
import { del } from "@vercel/blob"
import { auth } from "@/lib/auth"
import { deleteAccount, deletionBlock } from "@/lib/account-deletion"
import { sendAccountDeletedEmails } from "@/lib/account-emails"
import { isBlobImageUrl } from "@/lib/blob-upload"
import { deregisterGarmin, deregisterPolar, deregisterSuunto } from "@/lib/device-deregister"
import { prisma } from "@/lib/prisma"

export type DeleteAccountResult = { ok: true } | { ok: false; error: "unauthorized" | "admin" | "mismatch" | "unknown" }

/** Disconnects the active device at its provider. Returns the provider's name if it didn't confirm. */
async function deregisterDevices(userId: string): Promise<string | null> {
  const where = { userId, isActive: true }
  const [garmin, polar, suunto] = await Promise.all([
    prisma.deviceConnectionGarmin.findFirst({ where }),
    prisma.deviceConnectionPolar.findFirst({ where }),
    prisma.deviceConnectionSuunto.findFirst({ where }),
  ])
  if (garmin && !(await deregisterGarmin(garmin))) return "Garmin"
  if (polar && !(await deregisterPolar(polar))) return "Polar"
  if (suunto && !(await deregisterSuunto(suunto))) return "Suunto"
  return null
}

/** The signed-in runner deletes their account. They type their username to confirm. */
export async function deleteAccountAction(typedUsername: string): Promise<DeleteAccountResult> {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return { ok: false, error: "unauthorized" }
  if (typeof typedUsername !== "string") return { ok: false, error: "mismatch" }
  const userId = session.user.id

  // Before touching the device: the provider can't be undone.
  const blocked = await deletionBlock(prisma, userId, typedUsername)
  if (blocked) return { ok: false, error: blocked === "not_found" ? "unauthorized" : blocked }

  // The provider needs the token, which goes away with the account.
  const pendingProvider = await deregisterDevices(userId)

  let result
  try {
    result = await prisma.$transaction((tx) => deleteAccount(tx, userId, typedUsername), { maxWait: 15_000, timeout: 30_000 })
  } catch (e) {
    console.error("[account] delete failed", (e as Error).message)
    return { ok: false, error: "unknown" }
  }
  if (!result.ok) return { ok: false, error: result.error === "not_found" ? "unauthorized" : result.error }

  const { account } = result
  const images = account.images.filter(isBlobImageUrl)
  if (images.length > 0) {
    await del(images).catch((e) => console.error("[account] delete images failed", (e as Error).message))
  }
  await sendAccountDeletedEmails({ ...account, keptRuns: account.keptRuns > 0, pendingProvider })

  const slugs = new Set([account.clubSlug, account.ownedClub?.slug].filter(Boolean))
  for (const path of ["/clubs", "/leaderboard", ...[...slugs].map((s) => `/clubs/${s}`)]) revalidatePath(path)
  return { ok: true }
}
