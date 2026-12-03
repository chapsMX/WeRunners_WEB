"use client"

import { useEffect } from "react"
import { setUserId } from "@/lib/analytics"

/**
 * Sets the GA4 user_id to the internal account id (Better Auth cuid) for the
 * signed-in runner. Never pass email, name or username.
 */
export function AnalyticsUser({ userId }: { userId: string }) {
  useEffect(() => {
    setUserId(userId)
  }, [userId])

  return null
}
