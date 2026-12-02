// Shared dark layout for runner-facing emails (same look as waitlistWelcome).
// Callers must pass already-escaped HTML for any user-provided text.

export function darkEmailLayout({
  title,
  emoji,
  heading,
  bodyHtml,
  cta,
  afterCtaHtml = "",
  showSocials = true,
  lang = "en",
}: {
  title: string;
  /** Emoji + heading on top of the card; leave both out for a plain letter. */
  emoji?: string;
  heading?: string;
  bodyHtml: string;
  cta?: { href: string; label: string };
  afterCtaHtml?: string;
  showSocials?: boolean;
  lang?: string;
}): string {
  const ctaHtml = cta
    ? `
              <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:32px;">
                <tr>
                  <td align="center">
                    <a href="${cta.href}" style="display:inline-block;background-color:#a3e635;color:#0a0a0a;font-weight:800;font-size:15px;text-decoration:none;padding:14px 32px;border-radius:999px;">
                      ${cta.label}
                    </a>
                  </td>
                </tr>
              </table>`
    : "";

  const socialsHtml = showSocials
    ? `
              <hr style="border:none;border-top:1px solid #1f2937;margin:0 0 28px;" />
              <p style="margin:0 0 16px;font-size:12px;font-weight:600;color:#6b7280;text-align:center;text-transform:uppercase;letter-spacing:0.1em;">Follow us</p>
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td align="center">
                    <a href="https://x.com/w3runn3rs" style="display:inline-block;margin:0 10px;color:#9ca3af;font-size:13px;text-decoration:none;">Twitter / X</a>
                    <a href="https://www.instagram.com/w3runn3rs" style="display:inline-block;margin:0 10px;color:#9ca3af;font-size:13px;text-decoration:none;">Instagram</a>
                    <a href="https://farcaster.xyz/w3runn3rs" style="display:inline-block;margin:0 10px;color:#9ca3af;font-size:13px;text-decoration:none;">Farcaster</a>
                    <a href="https://www.strava.com/clubs/runn3rs" style="display:inline-block;margin:0 10px;color:#9ca3af;font-size:13px;text-decoration:none;">Strava</a>
                  </td>
                </tr>
              </table>`
    : "";

  return /* html */ `
<!DOCTYPE html>
<html lang="${lang}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title}</title>
</head>
<body style="margin:0;padding:0;background-color:#0a0a0a;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#0a0a0a;padding:40px 16px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
          <tr>
            <td align="center" style="padding-bottom:32px;">
              <img src="https://www.w3runn3rs.com/images/logoAzul.png" alt="We Runners" width="160" style="height:auto;display:block;" />
            </td>
          </tr>
          <tr>
            <td style="background-color:#111827;border:1px solid #1f2937;border-radius:16px;padding:40px 36px;">
              ${emoji ? `<p style="margin:0 0 16px;font-size:48px;text-align:center;">${emoji}</p>` : ""}
              ${heading ? `<h1 style="margin:0 0 12px;font-size:28px;font-weight:800;color:#ffffff;text-align:center;line-height:1.2;">${heading}</h1>` : ""}
              ${bodyHtml}
              ${ctaHtml}
              ${afterCtaHtml}
              ${socialsHtml}
            </td>
          </tr>
          <tr>
            <td style="padding-top:28px;text-align:center;">
              <p style="margin:0 0 8px;font-size:12px;color:#4b5563;">© 2026 We Runners. All rights reserved.</p>
              <p style="margin:0;font-size:12px;color:#4b5563;">
                <a href="https://www.w3runn3rs.com/en/privacy-policy" style="color:#6b7280;text-decoration:none;">Privacy Policy</a>
                &nbsp;·&nbsp;
                <a href="https://www.w3runn3rs.com/en/terms-of-service" style="color:#6b7280;text-decoration:none;">Terms of Service</a>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
`;
}

export function paragraph(html: string, last = false): string {
  return `<p style="margin:0 0 ${last ? 32 : 8}px;font-size:15px;color:#9ca3af;text-align:center;line-height:1.6;">${html}</p>`;
}
