import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { buildPageMetadata } from "@/lib/metadata";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import { TermsEn } from "@/components/legal/TermsEn";
import { TermsEs } from "@/components/legal/TermsEs";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "meta.terms" });
  return buildPageMetadata(locale, "/terms-of-service", {
    title: t("title"),
    description: t("description"),
  });
}

export default async function TermsOfServicePage({ params }: Props) {
  const { locale } = await params;
  return (
    <>
      <Header />
      <main className="min-h-screen bg-background pt-24 pb-16 px-4">
        <div className="max-w-3xl mx-auto prose prose-invert prose-lime">
          {locale === "es" ? <TermsEs /> : <TermsEn />}
        </div>
      </main>
      <Footer />
    </>
  );
}
