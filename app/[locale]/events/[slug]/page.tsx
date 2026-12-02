import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import { ShareButtons } from "@/components/blog/ShareButtons";
import { countryName } from "@/lib/countries";
import { formatEventDay, formatEventTime, isoWithOffset } from "@/lib/event-time";
import { getPublishedEvent, type PublishedEvent } from "@/lib/events";

const SITE_URL = "https://www.w3runn3rs.com";
const APP_URL = "https://app.w3runn3rs.com";

export const revalidate = 300;

type Props = { params: Promise<{ slug: string; locale: string }> };

// The content is written in one language: both /en and /es render it (UI
// translated), and the canonical points at the event's own language.
const canonicalUrl = (e: Pick<PublishedEvent, "language" | "slug">) => `${SITE_URL}/${e.language}/events/${e.slug}`;
const summary = (text: string) => {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > 160 ? `${flat.slice(0, 157).trimEnd()}…` : flat;
};
const hasEnded = (e: PublishedEvent, now = new Date()) =>
  (e.endsAt ?? new Date(e.startsAt.getTime() + 86_400_000)) < now;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const event = await getPublishedEvent(slug);
  if (!event) return {};
  const title = `${event.title} · ${event.city}`;
  const description = summary(event.description);
  const image = event.coverImageUrl ?? event.cardImageUrl ?? `${SITE_URL}/images/share.png`;
  return {
    title: `${title} · We Runners`,
    description,
    alternates: { canonical: canonicalUrl(event) },
    openGraph: { title, description, url: canonicalUrl(event), images: [{ url: image, alt: event.title }], type: "website" },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

function eventSchema(event: PublishedEvent) {
  const images = [event.coverImageUrl, event.cardImageUrl].filter(Boolean);
  const organizerUrl =
    event.url ??
    (event.organizerInstagram ? `https://instagram.com/${event.organizerInstagram}` : undefined) ??
    event.organizerFacebook ??
    undefined;
  return {
    "@context": "https://schema.org",
    "@type": event.type === "RACE" || event.type === "TRAIL" ? "SportsEvent" : "Event",
    name: event.title,
    description: event.description,
    startDate: isoWithOffset(event.startsAt, event.timezone),
    ...(event.endsAt ? { endDate: isoWithOffset(event.endsAt, event.timezone) } : {}),
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    location: {
      "@type": "Place",
      name: event.venue ?? event.city,
      address: {
        "@type": "PostalAddress",
        ...(event.address ? { streetAddress: event.address } : {}),
        addressLocality: event.city,
        addressCountry: event.country,
      },
    },
    ...(images.length ? { image: images } : {}),
    organizer: { "@type": "Organization", name: event.organizerName, ...(organizerUrl ? { url: organizerUrl } : {}) },
    url: canonicalUrl(event),
  };
}

export default async function EventPage({ params }: Props) {
  const { slug, locale } = await params;
  const event = await getPublishedEvent(slug);
  if (!event) notFound();
  const t = await getTranslations({ locale, namespace: "eventsPage" });
  const tt = await getTranslations({ locale, namespace: "eventTypes" });

  const day = formatEventDay(event.startsAt, event.timezone, locale);
  const time = formatEventTime(event.startsAt, event.timezone, locale);
  const endTime = event.endsAt ? formatEventTime(event.endsAt, event.timezone, locale) : null;
  const place = [event.venue, event.address, event.city, countryName(event.country, locale)].filter(Boolean);
  const mapsQuery = encodeURIComponent(place.join(", "));
  const languageName = new Intl.DisplayNames([locale], { type: "language" }).of(event.language) ?? event.language;
  const ended = hasEnded(event);

  const row = (label: string, children: React.ReactNode) => (
    <div className="border-b border-line py-4 last:border-b-0">
      <p className="text-xs font-semibold uppercase tracking-widest text-muted mb-1">{label}</p>
      <div className="text-foreground">{children}</div>
    </div>
  );

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(eventSchema(event)) }} />
      <Header />
      <main className="min-h-screen bg-background pt-24 pb-16 px-4">
        <div className="max-w-5xl mx-auto">
          <Link href={`/${locale}/events`} className="inline-flex items-center gap-1 text-sm text-muted hover:text-brand-lime mb-10 transition-colors">
            ← {t("back")}
          </Link>

          <header className="mb-8">
            <div className="flex flex-wrap gap-2 mb-4">
              <span className="text-xs px-2.5 py-1 rounded-full border border-line text-foreground">{tt(event.type)}</span>
              {event.distances.map((d) => (
                <span key={d} className="text-xs px-2.5 py-1 rounded-full bg-brand-lime/15 font-semibold text-brand-lime">
                  {d}
                </span>
              ))}
            </div>
            <h1 className="text-3xl md:text-5xl font-extrabold text-foreground leading-tight mb-4">{event.title}</h1>
            <p className="text-muted first-letter:uppercase">
              {day} · {time} · {event.city}
            </p>
          </header>

          {ended && (
            <p className="mb-8 rounded-2xl border border-line bg-surface-alt px-5 py-3 text-sm text-muted">{t("happened")}</p>
          )}

          {event.coverImageUrl && (
            <div className="relative w-full aspect-[16/7] rounded-2xl overflow-hidden mb-10">
              <Image src={event.coverImageUrl} alt={event.title} fill priority sizes="(min-width: 1024px) 1024px, 100vw" className="object-cover" />
            </div>
          )}

          <div className="grid gap-10 lg:grid-cols-[1fr_340px]">
            <div>
              {event.language !== locale && <p className="mb-4 text-xs text-muted">{t("inLanguage", { language: languageName })}</p>}
              <div className="whitespace-pre-line text-foreground/80 leading-relaxed text-lg">{event.description}</div>
              <ShareButtons slug={event.slug} locale={event.language} title={event.title} section="events" />
            </div>

            <aside className="h-fit rounded-2xl border border-line bg-surface-alt px-6 py-2 lg:sticky lg:top-28">
              {row(
                t("when"),
                <>
                  <p className="font-semibold first-letter:uppercase">{day}</p>
                  <p>
                    {time}
                    {endTime && ` – ${endTime}`}
                  </p>
                  <p className="text-xs text-muted mt-1">{t("localTime", { tz: event.timezone.replace(/_/g, " ") })}</p>
                </>
              )}
              {row(
                t("where"),
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${mapsQuery}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-brand-lime"
                >
                  {event.venue && <span className="block font-semibold">{event.venue}</span>}
                  <span className="block text-sm text-muted">{place.filter((p) => p !== event.venue).join(", ")}</span>
                </a>
              )}
              {event.distances.length > 0 && row(t("distances"), <p>{event.distances.join(" · ")}</p>)}
              {row(
                t("organizer"),
                <>
                  <p className="font-semibold">{event.organizerName}</p>
                  <div className="mt-1 flex flex-wrap gap-3 text-sm">
                    {event.organizerInstagram && (
                      <a href={`https://instagram.com/${event.organizerInstagram}`} target="_blank" rel="noopener noreferrer" className="text-brand-lime hover:underline">
                        @{event.organizerInstagram}
                      </a>
                    )}
                    {event.organizerFacebook && (
                      <a href={event.organizerFacebook} target="_blank" rel="noopener noreferrer" className="text-brand-lime hover:underline">
                        Facebook
                      </a>
                    )}
                  </div>
                </>
              )}
              {event.club &&
                row(
                  t("club"),
                  <a href={`${APP_URL}/clubs/${event.club.slug}`} className="font-semibold hover:text-brand-lime">
                    {event.club.name}
                  </a>
                )}
              {event.url && !ended && (
                <div className="py-5">
                  <a
                    href={event.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block rounded-full bg-brand-lime px-6 py-3 text-center text-sm font-bold text-black transition-opacity hover:opacity-90"
                  >
                    {t("register")} →
                  </a>
                </div>
              )}
            </aside>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
