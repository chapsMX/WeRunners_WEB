// Server-only: DeviceConnectionSuunto writes shared by the OAuth routes (and
// the ingest in PR 2). The db is passed in so tests can run in a transaction.
import type { DeviceConnectionSuunto, PrismaClient } from "@prisma/client"
import { decryptToken, encryptToken } from "@/lib/garmin/crypto"
import { isRevokedError, needsRefresh, refreshTokens, type SuuntoToken } from "@/lib/suunto/client"

type Db = Pick<PrismaClient, "deviceConnectionSuunto" | "user" | "$transaction">

export type SaveResult = "connected" | "in_use" | "other_provider"

/**
 * Stores the connection after a successful token exchange.
 * - One Suunto account ↔ one We Runners account: an active link on another
 *   user is never taken over ("in_use"); a stale, inactive one is freed up.
 * - One device provider per runner ("other_provider": the caller revokes the
 *   new grant).
 */
export async function saveSuuntoConnection(db: Db, userId: string, token: SuuntoToken): Promise<SaveResult> {
  const [existing, user] = await Promise.all([
    db.deviceConnectionSuunto.findUnique({
      where: { suuntoUsername: token.username },
      select: { id: true, userId: true, isActive: true },
    }),
    db.user.findUnique({ where: { id: userId }, select: { connectedProvider: true } }),
  ])
  if (existing && existing.userId !== userId && existing.isActive) return "in_use"
  if (user?.connectedProvider && user.connectedProvider !== "SUUNTO") return "other_provider"

  const data = {
    suuntoUsername: token.username,
    accessToken: encryptToken(token.accessToken),
    refreshToken: encryptToken(token.refreshToken),
    tokenExpiresAt: token.expiresAt,
    scope: token.scope,
    connectedAt: new Date(),
    isActive: true,
    deregisteredAt: null,
  }
  await db.$transaction([
    ...(existing && existing.userId !== userId ? [db.deviceConnectionSuunto.delete({ where: { id: existing.id } })] : []),
    db.deviceConnectionSuunto.upsert({ where: { userId }, create: { userId, ...data }, update: data }),
    db.user.update({ where: { id: userId }, data: { connectedProvider: "SUUNTO" } }),
  ])
  return "connected"
}

/** Deactivates the connection and frees the runner's device slot. Tokens are wiped. */
export async function deactivateSuuntoConnection(db: Db, conn: Pick<DeviceConnectionSuunto, "id" | "userId">): Promise<void> {
  await db.$transaction([
    db.deviceConnectionSuunto.update({
      where: { id: conn.id },
      data: { isActive: false, deregisteredAt: new Date(), accessToken: "", refreshToken: "" },
    }),
    db.user.updateMany({ where: { id: conn.userId, connectedProvider: "SUUNTO" }, data: { connectedProvider: null } }),
  ])
}

/**
 * A usable access token: refreshed (and the rotated refresh token stored) when
 * it has < 10 min left. A refused refresh means the runner revoked us in the
 * Suunto App (there is no deregistration webhook) → connection deactivated,
 * returns null.
 */
export async function getValidAccessToken(db: Db, conn: DeviceConnectionSuunto): Promise<string | null> {
  if (!conn.isActive || !conn.refreshToken) return null
  if (!needsRefresh(conn.tokenExpiresAt)) return decryptToken(conn.accessToken)
  try {
    const token = await refreshTokens(decryptToken(conn.refreshToken))
    await db.deviceConnectionSuunto.update({
      where: { id: conn.id },
      data: {
        accessToken: encryptToken(token.accessToken),
        refreshToken: encryptToken(token.refreshToken),
        tokenExpiresAt: token.expiresAt,
        scope: token.scope ?? conn.scope,
      },
    })
    return token.accessToken
  } catch (e) {
    if (isRevokedError(e)) {
      await deactivateSuuntoConnection(db, conn)
      return null
    }
    throw e
  }
}
