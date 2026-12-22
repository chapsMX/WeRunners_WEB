import { NextResponse } from "next/server"
import { headers } from "next/headers"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { deregisterPolar } from "@/lib/device-deregister"

// Disconnect Polar from our side: DELETE /v3/users/{id} (revokes the token).
// Always deactivated locally so the user is never stuck.
export async function POST() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 })

  const conn = await prisma.deviceConnectionPolar.findUnique({ where: { userId: session.user.id } })
  if (!conn || !conn.isActive) return NextResponse.json({ error: "not_connected" }, { status: 404 })

  const polarDeregistered = await deregisterPolar(conn)

  await prisma.$transaction([
    prisma.deviceConnectionPolar.update({
      where: { id: conn.id },
      data: { isActive: false, deregisteredAt: new Date(), accessToken: "" },
    }),
    prisma.user.update({ where: { id: session.user.id }, data: { connectedProvider: null } }),
  ])
  return NextResponse.json({ ok: true, polarDeregistered })
}
