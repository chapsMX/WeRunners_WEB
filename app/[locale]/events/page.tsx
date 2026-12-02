import type { Metadata } from "next";
import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { buildPageMetadata } from "@/lib/metadata";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import { EventCard } from "@/components/events/EventCard";
import { getPastEvents, getUpcomingEvents } from "@/lib/events";

// Events come from the DB (admin, and later moderated runner submissions):
// cached for 5 minutes, and the admin actions revalidate on save.
export const revalidate = 300;

// Proposing an event happens in the app (needs an account, not beta access).
const SUBMIT_URL = `${process.env.NODE_ENV === "production" ? "https://app.w3runn3rs.com" : ""}/my-events/new`;

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "eventsPage" });
  return buildPageMetadata(locale, "/events", {
    title: t("metaTitle"),
    description: t("metaDescription"),
  });
}

export default async function EventsPage({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "eventsPage" });
  const [upcoming, past] = await Promise.all([getUpcomingEvents(), getPastEvents()]);

  return (
    <>
      <Header />

      <section className="relative h-[50vh] min-h-[360px] flex items-end overflow-hidden">
        <Image src="/images/fondoHero.webp" alt="" fill priority className="object-cover object-center" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/40 to-black/20" />
        <div className="relative z-10 w-full max-w-6xl mx-auto px-6 pb-14">
          <p className="text-brand-lime text-sm font-bold uppercase tracking-widest mb-3">{t("eyebrow")}</p>
          <h1 className="text-5xl md:text-7xl font-extrabold text-white tracking-tight leading-none mb-4">{t("title")}</h1>
          <p className="text-slate-300 text-lg md:text-xl max-w-xl">{t("subtitle")}</p>
          <a
            href={SUBMIT_URL}
            className="mt-6 inline-flex rounded-full bg-brand-lime px-6 py-3 text-sm font-bold text-black transition-opacity hover:opacity-90"
          >
            {t("submitCta")} →
          </a>
        </div>
      </section>

      <main className="bg-background py-16 px-6 min-h-[40vh]">
        <div className="max-w-6xl mx-auto space-y-16">
          <section>
            <h2 className="text-2xl md:text-3xl font-extrabold text-foreground mb-8">{t("upcoming")}</h2>
            {upcoming.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-line p-10 text-center text-muted">
                <p className="text-5xl mb-4">🏃</p>
                <p className="mb-6">{t("empty")}</p>
                <a href={SUBMIT_URL} className="inline-flex rounded-full border border-brand-lime px-5 py-2 text-sm font-semibold text-brand-lime hover:bg-brand-lime hover:text-black transition-colors">
                  {t("submitCta")}
                </a>
              </div>
            ) : (
              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {upcoming.map((event) => (
                  <EventCard key={event.id} event={event} locale={locale} />
                ))}
              </div>
            )}
            {upcoming.length > 0 && (
              <p className="mt-10 text-center text-sm text-muted">
                {t("submit")}{" "}
                <a href={SUBMIT_URL} className="font-semibold text-brand-lime hover:underline">
                  {t("submitCta")} →
                </a>
              </p>
            )}
          </section>

          {past.length > 0 && (
            <section>
              <h2 className="text-2xl md:text-3xl font-extrabold text-foreground mb-8">{t("past")}</h2>
              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {past.map((event) => (
                  <EventCard key={event.id} event={event} locale={locale} past />
                ))}
              </div>
            </section>
          )}
        </div>
      </main>

      <Footer />
    </>
  );
}
