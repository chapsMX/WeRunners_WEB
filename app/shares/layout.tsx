import type { ReactNode } from "react"
import type { Metadata, Viewport } from "next"
import { Archivo } from "next/font/google"
import { NextIntlClientProvider } from "next-intl"
import { ThemeProvider } from "next-themes"
import Footer from "@/components/layout/Footer"
import Header from "@/components/layout/Header"
import { SharesAnalytics } from "@/components/shares/SharesAnalytics"
import { LangSetter } from "@/components/LangSetter"
import { getAppLocale, getAppMessages } from "@/lib/app-i18n"
import { SHARES_ORIGIN } from "@/lib/hosts"
import { sharesGaId, sharesSignIn, sharesUserId } from "@/lib/shares-access"
import "./shares.css"

const archivo = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-archivo" })

// Shares (working name): shares.w3runn3rs.com, phone first. The middleware maps
// that host here. Private while it's being built (lib/shares-access).
export const metadata: Metadata = {
  metadataBase: new URL(SHARES_ORIGIN),
  title: "Shares · We Runners",
  robots: { index: false, follow: false },
}

export const viewport: Viewport = { themeColor: "#071b40" }

export default async function SharesLayout({ children }: { children: ReactNode }) {
  const locale = await getAppLocale()
  const { app, shares, nav, footer, dashboard } = await getAppMessages(locale)
  const [userId, gaId] = await Promise.all([sharesUserId(), sharesGaId()])
  const signInHref = userId ? undefined : await sharesSignIn({ lang: locale })

  return (
    <NextIntlClientProvider locale={locale} messages={{ app, shares, nav, footer, dashboard: { devices: dashboard.devices } }}>
      <LangSetter locale={locale} />
      <ThemeProvider attribute="class" forcedTheme="dark" enableSystem={false} disableTransitionOnChange>
        <Header shares signInHref={signInHref} />
        <div className={`shares ${archivo.variable}`}>
          <main>{children}</main>
        </div>
        <Footer shares />
      </ThemeProvider>
      {gaId && <SharesAnalytics gaId={gaId} userId={userId} />}
    </NextIntlClientProvider>
  )
}
