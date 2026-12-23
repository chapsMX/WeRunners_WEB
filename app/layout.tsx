import type { ReactNode } from "react";
import { headers } from "next/headers";
import { Space_Grotesk, Space_Mono } from "next/font/google";
import { getAppLocale } from "@/lib/app-i18n";
import { isAppLocale, type AppLocale } from "@/lib/app-locale";
import "./globals.css";

// Space Grotesk — modern, athletic, geometric
const spaceSans = Space_Grotesk({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
});

const spaceMono = Space_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  weight: ["400", "700"],
});

/** URL language on the marketing site (set by next-intl's middleware); the app's cookie elsewhere. */
async function getHtmlLang(): Promise<AppLocale> {
  const urlLocale = (await headers()).get("x-next-intl-locale");
  return isAppLocale(urlLocale) ? urlLocale : getAppLocale();
}

/**
 * Root layout requerido por Next.js 15.
 * Provee <html> y <body> con las fuentes.
 *
 * El locale y los providers (ThemeProvider, NextIntlClientProvider)
 * viven en app/[locale]/layout.tsx.
 * This layout doesn't re-render on client navigation, so <LangSetter> still
 * updates lang when switching languages on the marketing site.
 */
export default async function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang={await getHtmlLang()}
      suppressHydrationWarning  // next-themes sets the class; LangSetter may update lang
    >
      <body
        className={`${spaceSans.variable} ${spaceMono.variable} antialiased`}
        suppressHydrationWarning
      >
        {children}
      </body>
    </html>
  );
}
