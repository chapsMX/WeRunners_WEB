// Server-only: runners who use Shares and nothing else. Their runs are kept in
// Shares alone: no Activity, no raw provider summary and no stored notification.
import { prisma } from "@/lib/prisma"

/**
 * Opened Shares, but has no We Runners profile (onboarding) and no club. The
 * moment they get either, their next runs are also kept by the app.
 */
export async function isSharesOnly(userId: string): Promise<boolean> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { onboardingCompletedAt: true, memberships: { where: { activeUserId: { not: null } }, select: { id: true } } },
  })
  // Asked apart, so that nothing wrong with Shares can hold up a club's runs.
  if (!user || user.onboardingCompletedAt || user.memberships.length > 0) return false
  return (await prisma.sharesProfile.findUnique({ where: { userId }, select: { userId: true } })) !== null
}
