import createMiddleware from "next-intl/middleware"
import { NextRequest, NextResponse } from "next/server"
import { getSessionCookie } from "better-auth/cookies"
import { routing } from "./i18n/routing"
import { AMBASSADOR_APPLY_PATH, AMBASSADOR_INTENT_COOKIE, AMBASSADOR_INTENT_MAX_AGE } from "./lib/ambassador-intent"
import { APP_ORIGIN, isProductionHost, isSharesHost, isSharesOpen, isSharesPath, SHARES_ORIGIN, SHARES_PATH } from "./lib/hosts"
import { findLegacySession, SESSION_COOKIE_PREFIX, upgradeBrowserCookies, upgradeRequestCookies } from "./lib/session-cookie"
import { APP_LOCALE_COOKIE, APP_LOCALE_MAX_AGE, isAppLocale } from "./lib/app-locale"

const intlMiddleware = createMiddleware(routing)

// Rutas del app que no requieren sesión activa
// "/u/" = perfiles públicos de corredores (compartibles sin login)
// "/leaderboard" = leaderboard global de clubes (compartible sin login)
// "/runs/", "/r/" = tarjeta de una corrida (id interno / código corto; compartibles sin login)
const APP_PUBLIC_PATHS = ["/auth/sign-in", "/auth/sign-up", "/auth/waiting", "/u/", "/leaderboard", "/runs/", "/r/"]

// Public club pages: /clubs/<slug> exactly (not /clubs, /clubs/new or /manage),
// and their invite link /clubs/<slug>/join (handles guests itself).
const PUBLIC_CLUB_PAGE = /^\/clubs\/(?!new\/?$)[^/]+\/?$/
const CLUB_INVITE_LINK = /^\/clubs\/[^/]+\/join\/?$/
const CLUB_DIRECTORY = /^\/clubs\/?$/ // the public club directory

function isPublicAppPath(pathname: string): boolean {
  return (
    APP_PUBLIC_PATHS.some((p) => pathname.startsWith(p)) ||
    PUBLIC_CLUB_PAGE.test(pathname) ||
    CLUB_INVITE_LINK.test(pathname) ||
    CLUB_DIRECTORY.test(pathname)
  )
}

// La cookie de sesión de Better Auth se llama "werunners.session_token" en
// HTTP (local) y "__Secure-werunners.session_token" en HTTPS (producción).
// getSessionCookie resuelve ambos nombres (lib/session-cookie).
function hasSessionCookie(request: NextRequest): boolean {
  return Boolean(getSessionCookie(request, { cookiePrefix: SESSION_COOKIE_PREFIX }))
}

// Prefijos de rutas que pertenecen al app — se saltan i18n en cualquier host
const APP_PATH_PREFIXES = [
  "/auth/",
  "/onboarding",
  "/dashboard",
  "/u/",
  "/profile",
  "/clubs",
  "/leaderboard",
  "/settings",
  "/admin",
  "/runs/",
  "/r/",
  "/ambassadors/", // /ambassadors/apply (the app); /ambassadors itself is the landing (www, i18n)
  "/my-events", // events a runner proposes (needs an account, not beta access)
]

function isAppSubdomain(request: NextRequest): boolean {
  const host = request.headers.get("host") ?? ""
  return host.startsWith("app.")
}

function isAppPath(pathname: string): boolean {
  return APP_PATH_PREFIXES.some((p) => pathname.startsWith(p))
}

function handleAppRequest(request: NextRequest): NextResponse {
  const { pathname } = request.nextUrl

  // Checa solo la existencia de la cookie — sin DB, edge-compatible.
  // La validación real de sesión + beta gate ocurre en (protected)/layout.tsx
  const hasSession = hasSessionCookie(request)
  const isPublic = isPublicAppPath(pathname) || (isSharesPath(pathname) && isSharesOpen(request.headers.get("host")))

  if (!isPublic && !hasSession) {
    const signInUrl = new URL("/auth/sign-in", request.url)
    signInUrl.searchParams.set("callbackUrl", pathname)
    const redirect = NextResponse.redirect(signInUrl)
    if (isAmbassadorIntent(request)) setAmbassadorIntentCookie(redirect)
    setLocaleFromQuery(request, redirect)
    return redirect
  }

  // With the request's headers: its session cookie may have just been renamed.
  const response = NextResponse.next({ request: { headers: request.headers } })
  if (isAmbassadorIntent(request)) setAmbassadorIntentCookie(response)
  setLocaleFromQuery(request, response)
  return response
}

// ?lang=en|es (landing CTAs, e.g. /auth/sign-in?mode=signup&lang=es): the app
// has no locale in its URLs, so remember the landing's language in the same
// cookie the app's language toggle uses. Next makes cookies set here visible
// to cookies() in this same request, so the page already renders in it.
function setLocaleFromQuery(request: NextRequest, response: NextResponse) {
  const lang = request.nextUrl.searchParams.get("lang")
  if (!isAppLocale(lang) || request.cookies.get(APP_LOCALE_COOKIE)?.value === lang) return
  response.cookies.set(APP_LOCALE_COOKIE, lang, { path: "/", maxAge: APP_LOCALE_MAX_AGE, sameSite: "lax" })
}

// Heading to the ambassador application (landing "Apply now" → sign-in with
// callbackUrl=/ambassadors/apply, or the page itself): remember it so the beta
// gate lets them in and onboarding brings them back (lib/ambassador-intent).
function isAmbassadorIntent(request: NextRequest): boolean {
  const { pathname, searchParams } = request.nextUrl
  if (pathname.startsWith(AMBASSADOR_APPLY_PATH)) return true
  return pathname.startsWith("/auth/sign-in") && (searchParams.get("callbackUrl") ?? "").startsWith(AMBASSADOR_APPLY_PATH)
}

function setAmbassadorIntentCookie(response: NextResponse) {
  response.cookies.set(AMBASSADOR_INTENT_COOKIE, "1", {
    path: "/",
    maxAge: AMBASSADOR_INTENT_MAX_AGE,
    sameSite: "lax",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
  })
}

// shares.w3runn3rs.com/x → app/shares/x. Signing in happens in the app, which
// shares its session cookie and sends the runner back here.
function handleSharesRequest(request: NextRequest): NextResponse {
  const { pathname, search } = request.nextUrl
  if (!hasSessionCookie(request) && !isSharesOpen(request.headers.get("host"))) {
    const signIn = new URL("/auth/sign-in", APP_ORIGIN)
    signIn.searchParams.set("callbackUrl", `${SHARES_ORIGIN}${pathname}${search}`)
    return NextResponse.redirect(signIn)
  }
  const url = request.nextUrl.clone()
  url.pathname = pathname === "/" ? SHARES_PATH : `${SHARES_PATH}${pathname}`
  const response = NextResponse.rewrite(url, { request: { headers: request.headers } })
  setLocaleFromQuery(request, response)
  return response
}

export default function middleware(request: NextRequest): NextResponse {
  const legacy = findLegacySession(request)
  if (legacy) upgradeRequestCookies(request, legacy)
  const response = route(request)
  if (legacy) upgradeBrowserCookies(request, response, legacy)
  return response
}

function route(request: NextRequest): NextResponse {
  const { pathname } = request.nextUrl
  const host = request.headers.get("host")

  if (isSharesHost(host)) return handleSharesRequest(request)

  // Shares has its own domain; by path it only opens on localhost and previews.
  if (isSharesPath(pathname)) {
    if (!isProductionHost(host)) return handleAppRequest(request)
    return NextResponse.redirect(new URL(pathname.slice(SHARES_PATH.length) || "/", SHARES_ORIGIN))
  }

  // app.* no tiene página en "/" → al dashboard. Sin sesión, /dashboard
  // a su vez manda al login con callbackUrl=/dashboard.
  if (isAppSubdomain(request) && pathname === "/") {
    return NextResponse.redirect(new URL("/dashboard", request.url))
  }

  // Rutas del app: por subdominio (prod) o por path (dev + prod)
  if (isAppSubdomain(request) || isAppPath(pathname)) {
    return handleAppRequest(request)
  }

  // Subdominio marketing (www) — aplicar routing de next-intl
  return intlMiddleware(request)
}

export const config = {
  matcher: [
    "/",
    "/(en|es)/:path*",
    "/((?!_next|_vercel|api|.*\\..*).*)",
  ],
}
