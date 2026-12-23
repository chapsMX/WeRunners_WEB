import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { buildPageMetadata } from "@/lib/metadata";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import Hero from "@/components/sections/Hero";
import WhatIs from "@/components/sections/WhatIs";
import HowItWorks from "@/components/sections/HowItWorks";
import ForClubs from "@/components/sections/ForClubs";
import ParallaxBanner from "@/components/sections/ParallaxBanner";
// import TheMovement from "@/components/sections/TheMovement";
// import IrlEvents from "@/components/sections/IrlEvents";
import Community from "@/components/sections/Community";
import { RecentPosts } from "@/components/blog/RecentPosts";
import Faq from "@/components/sections/Faq";
import AsSeenOn from "@/components/sections/AsSeenOn";
import PoweredBy from "@/components/sections/PoweredBy";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "meta.home" });
  return buildPageMetadata(locale, "", {
    title: t("title"),
    description: t("description"),
  });
}

export default async function HomePage({ params }: Props) {
  const { locale } = await params;
  return (
    <>
      <Header />
      <main>
        <Hero />
        <WhatIs />
        <HowItWorks />
        <PoweredBy />
        <ParallaxBanner />
        <ForClubs />
        {/* <TheMovement /> */}
        {/* <IrlEvents /> */}
        <Community />
        <RecentPosts locale={locale} />
        <Faq />
        <AsSeenOn />
      </main>
      <Footer />
    </>
  );
}
