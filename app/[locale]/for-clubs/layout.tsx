import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { buildPageMetadata } from "@/lib/metadata";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "meta.forClubs" });
  return buildPageMetadata(locale, "/for-clubs", {
    title: t("title"),
    description: t("description"),
  });
}

export default function ForClubsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
