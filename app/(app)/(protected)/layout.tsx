import type { ReactNode } from "react"
import { cookies, headers } from "next/headers"
import { redirect } from "next/navigation"
import { auth } from "@/lib/auth"
import { resolveBetaAccess } from "@/lib/beta-access"
import { inviteClubIdFromCookie } from "@/lib/club-invite"
import { AMBASSADOR_INTENT_COOKIE } from "@/lib/ambassador-intent"
import { AnalyticsUser } from "@/components/app/AnalyticsUser"

// Capa 1 del área protegida: sesión + beta gate.
// El gate de onboarding y el AppShell viven en el grupo (onboarded);
// /onboarding queda fuera de ese grupo para no hacer loop de redirect.
export default async function ProtectedLayout({ children }: { children: ReactNode }) {
  const session = await auth.api.getSession({ headers: await headers() })

  if (!session) {
    redirect("/auth/sign-in")
  }

  // Beta gate: si betaOpen = true, cualquier usuario registrado pasa; quien
  // llega por el link de invitación de un club (cookie) o va a aplicar como
  // embajador también. Deja constancia en WaitlistEntry (betaAccess) de quien pasa.
  const ambassadorIntent = (await cookies()).has(AMBASSADOR_INTENT_COOKIE)
  if (!(await resolveBetaAccess(session.user, await inviteClubIdFromCookie(), ambassadorIntent))) {
    redirect("/auth/waiting")
  }

  // GA4 user_id (internal id, never email). Before children so it's set
  // before their on-mount events (sign_up, join_group).
  return (
    <>
      <AnalyticsUser userId={session.user.id} />
      {children}
    </>
  )
}
