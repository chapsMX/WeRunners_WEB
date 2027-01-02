import type { ReactNode } from "react"
import type { Metadata, Viewport } from "next"
import { Archivo } from "next/font/google"
import Image from "next/image"
import { NextIntlClientProvider } from "next-intl"
import { ThemeProvider } from "next-themes"
import { LanguageToggle } from "@/components/app/LanguageToggle"
import { LangSetter } from "@/components/LangSetter"
import { getAppLocale, getAppMessages } from "@/lib/app-i18n"
import { SHARES_ORIGIN } from "@/lib/hosts"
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
  const { app, shares } = await getAppMessages(locale)

  return (
    <NextIntlClientProvider locale={locale} messages={{ app, shares }}>
      <LangSetter locale={locale} />
      <ThemeProvider attribute="class" forcedTheme="dark" enableSystem={false} disableTransitionOnChange>
        <div className={`shares ${archivo.variable}`}>
          <header className="shares-top">
            <div>
              <span>
                <Image src="/images/logoBlanco.png" alt="We Runners" width={32} height={32} className="h-8 w-8" priority />
                Shares
              </span>
              <LanguageToggle />
            </div>
          </header>
          <main>{children}</main>
        </div>
      </ThemeProvider>
    </NextIntlClientProvider>
  )
}
