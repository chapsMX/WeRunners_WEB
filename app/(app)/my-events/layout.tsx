import type { ReactNode } from "react"
import type { Metadata } from "next"
import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { auth } from "@/lib/auth"
import { getShellProps } from "@/lib/app-shell"
import { AppShell } from "@/components/app/AppShell"
import { PublicProfileHeader } from "@/components/app/profile/PublicProfileHeader"
import AppFooter from "@/components/layout/AppFooter"

export const metadata: Metadata = { title: "My events · We Runners", robots: { index: false, follow: false } }

// Proposing an event only needs an account: no beta access, no onboarding
// (it sits outside the (protected) group on purpose). Onboarded runners get
// the usual app shell; everyone else a simple header.
export default async function MyEventsLayout({ children }: { children: ReactNode }) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) redirect("/auth/sign-in?callbackUrl=/my-events/new")
  const shell = await getShellProps(session.user)
  if (shell) return <AppShell {...shell}>{children}</AppShell>
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <PublicProfileHeader showSignIn={false} />
      <div className="flex-1">{children}</div>
      <AppFooter />
    </div>
  )
}
