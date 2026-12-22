// Server-only: tell the provider the runner is gone (disconnecting their device
// or deleting their account). Garmin requires it. Never throws: true = the
// provider confirmed it, or had already revoked us. Nothing changes on our side;
// the caller deactivates or deletes the connection.
import type { DeviceConnectionGarmin, DeviceConnectionPolar, DeviceConnectionSuunto } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { decryptToken } from "@/lib/garmin/crypto"
import { deleteGarminRegistration, describeGarminError, GarminApiError } from "@/lib/garmin/client"
import { getValidAccessToken as getGarminToken } from "@/lib/garmin/connection"
import { deregisterUser, describePolarError, PolarApiError } from "@/lib/polar/client"
import { deauthorize, describeSuuntoError, isRevokedError } from "@/lib/suunto/client"
import { getValidAccessToken as getSuuntoToken } from "@/lib/suunto/connection"

/** DELETE /user/registration. */
export async function deregisterGarmin(conn: DeviceConnectionGarmin): Promise<boolean> {
  try {
    await deleteGarminRegistration(await getGarminToken(conn))
    return true
  } catch (e) {
    // 401/403: token already revoked on Garmin's side → nothing left to delete.
    if (e instanceof GarminApiError && (e.status === 401 || e.status === 403)) return true
    console.error("[device-deregister] Garmin DELETE registration failed", describeGarminError(e))
    return false
  }
}

/** DELETE /v3/users/{id} (revokes the token). */
export async function deregisterPolar(conn: DeviceConnectionPolar): Promise<boolean> {
  try {
    await deregisterUser(decryptToken(conn.accessToken), conn.polarUserId)
    return true
  } catch (e) {
    if (e instanceof PolarApiError && (e.status === 401 || e.status === 403 || e.status === 404)) return true
    console.error("[device-deregister] Polar DELETE user failed", describePolarError(e))
    return false
  }
}

/** GET /oauth/deauthorize (refreshing the token first if it expired). */
export async function deregisterSuunto(conn: DeviceConnectionSuunto): Promise<boolean> {
  try {
    // null = the grant was already gone (and the connection is now inactive).
    const accessToken = await getSuuntoToken(prisma, conn)
    if (accessToken) await deauthorize(accessToken)
    return true
  } catch (e) {
    if (isRevokedError(e)) return true
    console.error("[device-deregister] Suunto deauthorize failed", describeSuuntoError(e))
    return false
  }
}
