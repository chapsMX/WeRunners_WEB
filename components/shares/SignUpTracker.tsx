"use client"

import { useEffect } from "react"
import { trackEvent, type SignUpMethod } from "@/lib/analytics"

const KEY = "shares-signed-up"

/** Counts a brand-new account the first time it reaches Shares, once per browser. */
export function SignUpTracker({ userId, method }: { userId: string; method: SignUpMethod }) {
  useEffect(() => {
    try {
      if (localStorage.getItem(KEY) === userId) return
      localStorage.setItem(KEY, userId)
    } catch {
      return // Can't remember it was counted: better none than one per visit.
    }
    trackEvent.sharesSignUp(method)
  }, [userId, method])

  return null
}
