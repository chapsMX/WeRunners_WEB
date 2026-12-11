"use client"

import { useEffect } from "react"
import { useTranslations } from "next-intl"
import { cn } from "@/lib/utils"
import type { GarminResult } from "@/lib/garmin/results"
import type { PolarResult } from "@/lib/polar/results"
import type { SuuntoResult } from "@/lib/suunto/results"
import { trackEvent, type DeviceProvider } from "@/lib/analytics"
import { DeviceIcon } from "../icons"
import { BRANDS, BrandLogo } from "@/components/brand-logos"

/** Full navigation (plain <a>, not next/link): the route redirects to Garmin. */
export const GARMIN_CONNECT_PATH = "/api/integrations/garmin/connect"
export const POLAR_CONNECT_PATH = "/api/integrations/polar/connect"
export const SUUNTO_CONNECT_PATH = "/api/integrations/suunto/connect"

// Providers shown in the banner (all live). A provider without href renders disabled.
const DEVICES: readonly { id: DeviceProvider; label: string; href: string | null }[] = [
  { id: "garmin", label: "Garmin", href: GARMIN_CONNECT_PATH },
  { id: "polar", label: "Polar", href: POLAR_CONNECT_PATH },
  { id: "suunto", label: "Suunto", href: SUUNTO_CONNECT_PATH },
]

/** "No device connected" banner with one button per provider. */
export function ConnectDeviceBanner() {
  const t = useTranslations("dashboard.devices")

  return (
    <section className="flex flex-col gap-4 border border-line bg-surface-alt/40 p-5 sm:flex-row sm:items-center">
      <div className="flex flex-1 items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center bg-brand-green/10 text-brand-green">
          <DeviceIcon size={18} />
        </div>
        <div>
          <h2 className="font-semibold text-foreground">{t("title")}</h2>
          <p className="mt-1 text-sm text-muted">{t("text")}</p>
          <div className="mt-4 flex flex-wrap items-center gap-x-7 gap-y-3 text-foreground/90">
            {BRANDS.map((brand) => (
              <BrandLogo key={brand} brand={brand} textHeight={13} />
            ))}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {DEVICES.map((d) =>
          d.href ? (
            // Plain <a>: the route redirects to the provider, so we want a full navigation.
            <a
              key={d.id}
              href={d.href}
              onClick={() => trackEvent.deviceConnectClick(d.id)}
              className="border border-brand-green bg-brand-green px-4 py-2 text-sm font-semibold text-brand-navy transition-colors hover:bg-brand-green/90"
            >
              {d.label}
            </a>
          ) : (
            <span
              key={d.id}
              aria-disabled="true"
              title={t("soon")}
              className="flex cursor-not-allowed flex-col items-center border border-line px-4 py-1.5 text-sm font-semibold text-muted"
            >
              {d.label}
              <span className="text-[10px] font-medium uppercase tracking-wide">{t("soon")}</span>
            </span>
          )
        )}
      </div>
    </section>
  )
}

type Tone = "ok" | "warn" | "error"
const GARMIN_TONE: Record<GarminResult, Tone> = {
  connected: "ok",
  connected_no_activity: "warn",
  denied: "warn",
  invalid_state: "error",
  in_use: "error",
  other_provider: "warn",
  failed: "error",
}
const POLAR_TONE: Record<PolarResult, Tone> = {
  connected: "ok",
  consent_required: "warn",
  denied: "warn",
  invalid_state: "error",
  in_use: "error",
  other_provider: "warn",
  failed: "error",
}

const SUUNTO_TONE: Record<SuuntoResult, Tone> = {
  connected: "ok",
  denied: "warn",
  invalid_state: "error",
  in_use: "error",
  other_provider: "warn",
  failed: "error",
}

type ResultProps =
  | { provider: "garmin"; result: GarminResult }
  | { provider: "polar"; result: PolarResult }
  | { provider: "suunto"; result: SuuntoResult }

const RESULT_NAMESPACE = {
  garmin: "dashboard.devices.result",
  polar: "dashboard.devices.polarResult",
  suunto: "dashboard.devices.suuntoResult",
} as const

function toneOf(props: ResultProps): Tone {
  switch (props.provider) {
    case "garmin":
      return GARMIN_TONE[props.result]
    case "polar":
      return POLAR_TONE[props.result]
    case "suunto":
      return SUUNTO_TONE[props.result]
  }
}

/** One-time notice after returning from a provider (?garmin= / ?polar= / ?suunto=<result>). */
export function DeviceResultNotice(props: ResultProps) {
  const t = useTranslations(RESULT_NAMESPACE[props.provider])
  const { provider, result } = props

  // Track the outcome once, then drop the query param so a refresh doesn't
  // show (or count) it again. history.replaceState keeps this render.
  useEffect(() => {
    trackEvent.deviceConnectResult(provider, result)
    const url = new URL(window.location.href)
    url.searchParams.delete(provider)
    window.history.replaceState(window.history.state, "", url)
  }, [provider, result])

  const tone = toneOf(props)
  return (
    <p
      role="status"
      className={cn(
        "border px-4 py-3 text-sm",
        tone === "ok" && "border-brand-green/40 bg-brand-green/10 text-brand-green",
        tone === "warn" && "border-yellow-400/40 bg-yellow-400/10 text-yellow-200",
        tone === "error" && "border-red-500/40 bg-red-500/10 text-red-300"
      )}
    >
      {t(result)}
    </p>
  )
}

/** Connected to Garmin but activity sharing is off → no runs will arrive. */
export function ActivitySharingWarning() {
  const t = useTranslations("dashboard.devices")
  return (
    <section className="flex flex-col gap-3 border border-yellow-400/40 bg-yellow-400/10 p-5 sm:flex-row sm:items-center">
      <p className="flex-1 text-sm text-yellow-100">{t("sharingOff")}</p>
      <div className="flex flex-wrap gap-2">
        <a
          href="https://connect.garmin.com/modern/settings/accountInformation"
          target="_blank"
          rel="noopener noreferrer"
          className="border border-yellow-400/60 px-4 py-2 text-sm font-semibold text-yellow-100 transition-colors hover:bg-yellow-400/10"
        >
          {t("sharingManage")} ↗
        </a>
        <a
          href={GARMIN_CONNECT_PATH}
          className="border border-brand-green bg-brand-green px-4 py-2 text-sm font-semibold text-brand-navy transition-colors hover:bg-brand-green/90"
        >
          {t("sharingReconnect")}
        </a>
      </div>
    </section>
  )
}
