"use client"

import type { ComponentProps } from "react"
import { trackEvent, type DeviceProvider } from "@/lib/analytics"

type Props = ComponentProps<"a"> & { track: { event: "cta" } | { event: "connect"; brand: DeviceProvider } }

/** A plain link of a server component that is counted when it's clicked. */
export function TrackedLink({ track, ...props }: Props) {
  return (
    <a
      {...props}
      onClick={() => (track.event === "cta" ? trackEvent.sharesCtaClick() : trackEvent.deviceConnectClick(track.brand))}
    />
  )
}
