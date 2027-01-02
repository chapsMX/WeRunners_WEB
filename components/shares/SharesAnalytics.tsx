"use client"

import Script from "next/script"

// Same GA4 property as the website and the app: split reports by hostname.
// Not <GoogleAnalytics>, which would send each run's id in the page's address.
// Links to and from a run load the whole page, so this runs on each one (see RunLink).
const RUN_PAGE = /\/runs\/[^/?#]+/

/** `userId`: the internal account id, never email or name. null for visitors. */
export function SharesAnalytics({ gaId, userId }: { gaId: string; userId: string | null }) {
  const init = `
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    gtag('js', new Date());
    gtag('set', {user_id: ${JSON.stringify(userId)}, page_location: location.href.replace(${RUN_PAGE}, '/runs/run'), page_referrer: document.referrer.replace(${RUN_PAGE}, '/runs/run')});
    gtag('config', ${JSON.stringify(gaId)});`
  return (
    <>
      <Script id="shares-ga-init" dangerouslySetInnerHTML={{ __html: init }} />
      <Script id="shares-ga" src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`} />
    </>
  )
}
