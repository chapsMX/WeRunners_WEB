// GA4 event helpers — GoogleAnalytics component (next/third-parties) injects
// window.gtag automatically. All calls are no-ops during SSR or if gtag hasn't
// loaded yet, so they're safe to call from any client component.

type Params = Record<string, string | number>;

declare function gtag(command: "event", action: string, params?: Params): void;
declare function gtag(command: "set", params: Record<string, string | null>): void;

// Events fired on mount (e.g. sign_up after onboarding) can run before the GA
// script has defined gtag; retry briefly instead of silently dropping them.
const RETRY_MS = 250;
const MAX_RETRIES = 20; // ~5 s

function whenGtag(run: () => void, attempt = 0) {
  if (typeof window === "undefined") return;
  if (typeof gtag === "undefined") {
    if (attempt < MAX_RETRIES) {
      window.setTimeout(() => whenGtag(run, attempt + 1), RETRY_MS);
    }
    return;
  }
  run();
}

function track(action: string, params?: Params) {
  whenGtag(() => gtag("event", action, params));
}

/**
 * GA4 user_id: the internal account id (Better Auth cuid), never email/name/
 * username. null clears it.
 */
export function setUserId(id: string | null) {
  whenGtag(() => gtag("set", { user_id: id }));
}

const videoParams = ({ shape, sample }: VideoContext) => ({
  format: shape === "wide" ? "horizontal" : "vertical",
  run: sample ? "sample" : "own",
});

export const trackEvent = {
  /** Sign-up CTA clicked (landing). Not a sign-up: that's sign_up, after onboarding. */
  signUpClick: (location: "hero" | "community") =>
    track("sign_up_click", { location }),

  /** Club registration CTA clicked (landing). Not a registration. */
  registerClubClick: (location: "hero" | "for_clubs") =>
    track("register_club_click", { location }),

  /** A club registration was actually submitted (landing form 201, or the app form). */
  registerClub: (location: "for_clubs" | "app") =>
    track("register_club", { location }),

  ambassadorApply: () =>
    track("ambassador_apply"),

  languageSwitch: (language: "en" | "es") =>
    track("language_switch", { language }),

  themeToggle: (theme: "dark" | "light") =>
    track("theme_toggle", { theme }),

  // ── App (app.w3runn3rs.com) ── never send PII (email, name, username).

  /** Fired once, when a new runner finishes onboarding. GA4 recommended event. */
  signUp: (method: SignUpMethod) =>
    track("sign_up", { method }),

  deviceConnectClick: (provider: DeviceProvider) =>
    track("device_connect_click", { provider }),

  /** Outcome of the provider OAuth flow (?garmin=<result> on the dashboard). */
  deviceConnectResult: (provider: DeviceProvider, result: string) =>
    track("device_connect_result", { provider, result }),

  profileUpdate: () =>
    track("profile_update"),

  avatarUpload: () =>
    track("avatar_upload"),

  /** Joined a club, or asked to join an approval club. GA4 recommended event. */
  joinGroup: (p: { clubId: string; status: JoinStatus; method: JoinMethod; switched?: boolean }) =>
    track("join_group", {
      group_id: p.clubId,
      status: p.status,
      method: p.method,
      switched: p.switched ? "true" : "false",
    }),

  /** A club admin approved or rejected a join request (fired from the admin's session). */
  joinRequestDecided: (clubId: string, decision: "approved" | "rejected") =>
    track("join_request_decided", { group_id: clubId, decision }),

  /** GA4 recommended event. */
  share: (p: { method: ShareMethod; contentType: ShareContentType; itemId?: string }) =>
    track("share", {
      method: p.method,
      content_type: p.contentType,
      ...(p.itemId ? { item_id: p.itemId } : {}),
    }),

  disconnectDevice: (provider: DeviceProvider) =>
    track("disconnect_device", { provider }),

  /** Once per runner: their first run that counts for a club, seen on the dashboard. */
  firstActivitySynced: (provider: DeviceProvider) =>
    track("first_activity_synced", { provider }),

  // ── Shares (shares.w3runn3rs.com) ── never send the run's route, title or id.

  /** "Connect my wearable" in the visitors' hero. */
  sharesCtaClick: () =>
    track("shares_cta_click"),

  /** A new account reached Shares. sign_up is for those who finish the app's onboarding. */
  sharesSignUp: (method: SignUpMethod) =>
    track("shares_sign_up", { method }),

  /** "Find a club", after making a video. */
  sharesClubClick: () =>
    track("shares_club_click"),

  videoOpen: (v: VideoContext) =>
    track("video_open", videoParams(v)),

  videoGenerate: (v: VideoContext, p: { figures: string[]; endsHidden: boolean }) =>
    track("video_generate", {
      ...videoParams(v),
      figures: p.figures.join(",") || "none",
      ends: p.endsHidden ? "hidden" : "shown",
    }),

  /** The file is ready. `seconds`: how long this device took. */
  videoReady: (v: VideoContext, p: { seconds: number; silent: boolean }) =>
    track("video_ready", { ...videoParams(v), seconds: p.seconds, sound: p.silent ? "no" : "yes" }),

  videoCancel: (v: VideoContext) =>
    track("video_cancel", videoParams(v)),

  /** preview: it couldn't even be shown. unsupported: this browser has no encoder. */
  videoError: (v: VideoContext, reason: "preview" | "unsupported" | "failed") =>
    track("video_error", { ...videoParams(v), reason }),

  videoDownload: (v: VideoContext) =>
    track("video_download", videoParams(v)),

  /** Sent from the phone's share sheet, which doesn't say to which app. */
  videoShare: (v: VideoContext) =>
    track("share", { method: "share_sheet", content_type: "video", ...videoParams(v) }),
};

/** Which video: its shape, and whether it's of the sample run. */
export type VideoContext = { shape: "tall" | "wide"; sample: boolean };
export type SignUpMethod = "google" | "email";
export type DeviceProvider = "garmin" | "polar" | "suunto";
export type JoinStatus = "joined" | "requested";
export type JoinMethod = "club_page" | "onboarding" | "assigned";
export type ShareMethod = "x" | "farcaster" | "facebook" | "quilcast" | "copy_link";
export type ShareContentType = "run" | "club_invite" | "leaderboard";
