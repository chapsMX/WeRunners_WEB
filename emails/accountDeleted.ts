import { escapeHtml } from "./escape";
import { darkEmailLayout, paragraph } from "./layout";

type Locale = "en" | "es";

const COPY = {
  en: {
    title: "Your account is deleted",
    greeting: (name: string | null) => (name ? `Hi ${name},` : "Hi,"),
    body: "we deleted your We Runners account and your personal data, as you asked.",
    kept: "The kilometers you ran for your club stay in its totals, without your name or any of your details.",
    provider: (p: string) =>
      `We couldn't confirm the disconnection with ${p}. To be sure it stops sharing your runs, remove We Runners from the connected apps in your ${p} account.`,
    notYou: "Wasn't it you? Reply to this email and tell us.",
    bye: "Thanks for the kilometers. If you ever want to come back, you can sign up again.",
  },
  es: {
    title: "Tu cuenta quedó borrada",
    greeting: (name: string | null) => (name ? `Hola, ${name}.` : "Hola."),
    body: "Borramos tu cuenta de We Runners y tus datos personales, como lo pediste.",
    kept: "Los kilómetros que corriste para tu club se quedan en sus totales, sin tu nombre ni ningún dato tuyo.",
    provider: (p: string) =>
      `No pudimos confirmar la desconexión con ${p}. Para asegurarte de que deje de compartir tus carreras, quita We Runners de las apps conectadas en tu cuenta de ${p}.`,
    notYou: "¿No fuiste tú? Responde a este correo y cuéntanos.",
    bye: "Gracias por los kilómetros. Si algún día quieres volver, puedes registrarte de nuevo.",
  },
};

/** To the runner, once their account is gone. */
export function accountDeletedHtml(opts: {
  name: string | null;
  /** Some of their runs counted for a club and stay in its totals. */
  keptRuns: boolean;
  /** Provider that didn't confirm the disconnection ("Garmin"), if any. */
  pendingProvider: string | null;
  locale: Locale;
}): string {
  const c = COPY[opts.locale];
  const first = opts.name?.trim().split(/\s+/)[0];
  return darkEmailLayout({
    title: c.title,
    heading: c.title,
    bodyHtml: [
      paragraph(`${c.greeting(first ? escapeHtml(first) : null)} ${c.body}`),
      ...(opts.keptRuns ? [paragraph(c.kept)] : []),
      ...(opts.pendingProvider ? [paragraph(c.provider(opts.pendingProvider))] : []),
      paragraph(c.bye),
      paragraph(c.notYou, true),
    ].join(""),
    showSocials: false,
    lang: opts.locale,
  });
}

export const accountDeletedSubject = (locale: Locale) => COPY[locale].title;
