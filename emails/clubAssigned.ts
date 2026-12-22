import { escapeHtml } from "./escape";
import { darkEmailLayout, paragraph } from "./layout";

type Locale = "en" | "es";

const COPY = {
  en: {
    title: (club: string) => `You're in ${club}`,
    greeting: (name: string | null) => (name ? `Hi ${name},` : "Hi,"),
    body: (club: string) =>
      `you didn't have a club on We Runners yet, so we added you to ${club}. From now on, the runs you record with your connected device count for the club. Runs from before today stay on your profile, but don't add to the club's total.`,
    freeSwitch: "Already run with another club? You can switch whenever you want from the clubs page. Choose it carefully: once you switch, it's 6 months before you can ask for another change.",
    locked: "Not your club? Reply to this email and we'll fix it.",
    cta: "See your club",
  },
  es: {
    title: (club: string) => `Ya estás en ${club}`,
    greeting: (name: string | null) => (name ? `Hola, ${name}.` : "Hola."),
    body: (club: string) =>
      `Todavía no tenías club en We Runners, así que te agregamos a ${club}. Desde ahora, las carreras que grabes con tu dispositivo conectado cuentan para el club. Las anteriores se quedan en tu perfil, pero no suman al total del club.`,
    freeSwitch: "¿Ya corres con otro club? Puedes cambiarte cuando quieras desde la página de clubes. Elígelo bien: una vez que te cambies, pasan 6 meses antes de que puedas pedir otro cambio.",
    locked: "¿No es tu club? Responde a este correo y lo arreglamos.",
    cta: "Ver tu club",
  },
};

/** To the runner: a superadmin added them to a club. */
export function clubAssignedHtml(opts: {
  name: string | null;
  clubName: string;
  clubUrl: string;
  /** They can leave for another club on their own (Solo Running Club). */
  freeSwitch: boolean;
  locale: Locale;
}): string {
  const c = COPY[opts.locale];
  const club = escapeHtml(opts.clubName);
  const first = opts.name?.trim().split(/\s+/)[0];
  return darkEmailLayout({
    title: c.title(club),
    emoji: "🎉",
    heading: c.title(club),
    bodyHtml:
      paragraph(`${c.greeting(first ? escapeHtml(first) : null)} ${c.body(`<strong>${club}</strong>`)}`) +
      paragraph(opts.freeSwitch ? c.freeSwitch : c.locked, true),
    cta: { href: opts.clubUrl, label: c.cta },
    lang: opts.locale,
  });
}

export const clubAssignedSubject = (clubName: string, locale: Locale) => COPY[locale].title(clubName);
