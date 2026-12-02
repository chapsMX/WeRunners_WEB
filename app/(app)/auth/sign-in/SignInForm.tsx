"use client"

import { useState } from "react"
import Image from "next/image"
import { useSearchParams } from "next/navigation"
import { authClient } from "@/lib/auth-client"

type Mode = "signin" | "signup"

export default function SignInForm({
  inviteClub,
}: {
  /** Club whose invite link brought them here (most are new: start on "Create account"). */
  inviteClub: { name: string; logoUrl: string | null } | null
}) {
  const searchParams = useSearchParams()
  const callbackUrl = searchParams.get("callbackUrl") ?? "/dashboard"

  // ?mode=signup (e.g. the admin's account invite email) opens on "create account".
  const [mode, setMode] = useState<Mode>(inviteClub || searchParams.get("mode") === "signup" ? "signup" : "signin")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [name, setName] = useState("")
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)
  // "sent": account created, verification link emailed (no session until verified).
  const [verifySent, setVerifySent] = useState(false)

  async function handleGoogle() {
    setLoading(true)
    await authClient.signIn.social({
      provider: "google",
      callbackURL: callbackUrl,
    })
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError("")
    setLoading(true)

    if (mode === "signup") {
      const { error: err } = await authClient.signUp.email({
        email,
        password,
        name,
        callbackURL: callbackUrl,
      })
      if (err) {
        setError(err.message ?? "Failed to create account")
        setLoading(false)
      } else {
        // Email verification is required: no session yet, the link was emailed.
        setVerifySent(true)
        setLoading(false)
      }
    } else {
      const { error: err } = await authClient.signIn.email({
        email,
        password,
        callbackURL: callbackUrl,
      })
      if (err) {
        setError(
          err.code === "EMAIL_NOT_VERIFIED"
            ? "Please verify your email first. We just sent you a new link."
            : err.message ?? "Invalid email or password"
        )
        setLoading(false)
      } else {
        // Full navigation: the callback may be a route handler (club invite link).
        window.location.assign(callbackUrl)
      }
    }
  }

  return (
    <div className="w-full">
      {/* Logo — mobile only */}
      <div className="text-center mb-8 lg:hidden">
        <span className="text-brand-green font-bold text-3xl tracking-tight">WE</span>{" "}
        <span className="text-white font-bold text-3xl tracking-tight">RUNNERS</span>
        <p className="text-white/60 text-sm mt-1">Pick your running club, make it count.</p>
      </div>

      {/* Card */}
      {verifySent ? (
        <div role="status" className="bg-slate-900/90 backdrop-blur-sm border border-slate-700 p-8 space-y-4 text-center">
          <p className="text-4xl">✉️</p>
          <h1 className="text-white text-2xl font-bold">Check your email</h1>
          <p className="text-slate-400 text-sm leading-relaxed">
            We sent a verification link to <span className="text-white font-medium">{email}</span>.
            Open it to finish creating your account. The link expires in 24 hours.
          </p>
          <p className="text-slate-500 text-xs">
            Can&apos;t find it? Check your spam folder, or sign in again to get a new link.
          </p>
          <button
            onClick={() => { setVerifySent(false); setMode("signin"); setPassword("") }}
            className="text-brand-green hover:text-brand-emerald text-sm font-medium transition-colors"
          >
            Back to sign in
          </button>
        </div>
      ) : (
      <div className="bg-slate-900/90 backdrop-blur-sm border border-slate-700 p-8 space-y-6">

        {inviteClub && (
          <div className="flex items-center gap-3 border border-brand-green/40 bg-brand-green/10 px-4 py-3">
            <span className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-800">
              {inviteClub.logoUrl ? (
                <Image src={inviteClub.logoUrl} alt="" fill sizes="40px" className="object-cover" />
              ) : (
                <span className="text-sm font-bold text-brand-green">{inviteClub.name.charAt(0).toUpperCase()}</span>
              )}
            </span>
            <p className="text-sm text-slate-300">
              You&apos;re joining <span className="font-semibold text-white">{inviteClub.name}</span>. Sign in or create
              your account to make your kilometers count for it.
            </p>
          </div>
        )}

        <h1 className="text-white text-2xl font-bold text-center">
          {mode === "signin" ? "Welcome back" : "Join We Runners"}
        </h1>

        {/* Google */}
        <button
          onClick={handleGoogle}
          disabled={loading}
          className="w-full flex items-center justify-center gap-3 bg-white hover:bg-slate-100 text-slate-900 font-medium py-3  transition-colors disabled:opacity-50"
        >
          <GoogleIcon />
          Continue with Google
        </button>

        {/* Divider */}
        <div className="flex items-center gap-3">
          <div className="flex-1 h-px bg-slate-700" />
          <span className="text-slate-500 text-sm">or</span>
          <div className="flex-1 h-px bg-slate-700" />
        </div>

        {/* Email form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === "signup" && (
            <div>
              <label className="block text-slate-400 text-sm mb-1.5">Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                placeholder="Your name"
                className="w-full bg-slate-800 border border-slate-700  px-4 py-3 text-white placeholder-slate-500 focus:outline-none focus:border-brand-green transition-colors"
              />
            </div>
          )}

          <div>
            <label className="block text-slate-400 text-sm mb-1.5">Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              placeholder="you@example.com"
              className="w-full bg-slate-800 border border-slate-700  px-4 py-3 text-white placeholder-slate-500 focus:outline-none focus:border-brand-green transition-colors"
            />
          </div>

          <div>
            <label className="block text-slate-400 text-sm mb-1.5">Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={8}
              placeholder="Minimum 8 characters"
              className="w-full bg-slate-800 border border-slate-700  px-4 py-3 text-white placeholder-slate-500 focus:outline-none focus:border-brand-green transition-colors"
            />
          </div>

          {error && (
            <p className="text-red-400 text-sm text-center">{error}</p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-brand-green hover:bg-brand-emerald text-slate-900 font-bold py-3  transition-colors disabled:opacity-50"
          >
            {loading
              ? "..."
              : mode === "signin"
              ? "Sign in"
              : "Create account"}
          </button>
        </form>

        {/* Mode toggle */}
        <p className="text-center text-slate-400 text-sm">
          {mode === "signin" ? "First time here?" : "Already have an account?"}
          {" "}
          <button
            onClick={() => { setMode(mode === "signin" ? "signup" : "signin"); setError("") }}
            className="text-brand-green hover:text-brand-emerald font-medium transition-colors"
          >
            {mode === "signin" ? "Create account" : "Sign in"}
          </button>
        </p>

        {/* Legal */}
        <p className="text-center text-slate-600 text-xs">
          By continuing you agree to our{" "}
          <a href="https://www.w3runn3rs.com/en/terms-of-service" className="underline hover:text-slate-400">
            Terms
          </a>{" "}
          and{" "}
          <a href="https://www.w3runn3rs.com/en/privacy-policy" className="underline hover:text-slate-400">
            Privacy Policy
          </a>
        </p>
      </div>
      )}
    </div>
  )
}

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" xmlns="http://www.w3.org/2000/svg">
      <path d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844c-.209 1.125-.843 2.078-1.796 2.717v2.258h2.908c1.702-1.567 2.684-3.874 2.684-6.615z" fill="#4285F4"/>
      <path d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z" fill="#34A853"/>
      <path d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332z" fill="#FBBC05"/>
      <path d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58z" fill="#EA4335"/>
    </svg>
  )
}
