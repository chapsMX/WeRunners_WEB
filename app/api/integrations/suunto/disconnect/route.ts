import { NextResponse } from "next/server"
import { headers } from "next/headers"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { deregisterSuunto } from "@/lib/device-deregister"
import { deactivateSuuntoConnection } from "@/lib/suunto/connection"

// Disconnect Suunto from our side: GET /oauth/deauthorize (refreshing the token
// first if it expired). Best effort: always deactivated locally so the user is
// never stuck.
export async function POST() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 })

  const conn = await prisma.deviceConnectionSuunto.findUnique({ where: { userId: session.user.id } })
  if (!conn || !conn.isActive) return NextResponse.json({ error: "not_connected" }, { status: 404 })

  const suuntoDeauthorized = await deregisterSuunto(conn)

  await deactivateSuuntoConnection(prisma, conn)
  return NextResponse.json({ ok: true, suuntoDeauthorized })
}
