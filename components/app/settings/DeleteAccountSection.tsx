"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useTranslations } from "next-intl"
import { deleteAccountAction } from "@/app/(app)/(protected)/(onboarded)/settings/delete-account"
import { authClient } from "@/lib/auth-client"
import { setUserId } from "@/lib/analytics"

/** Settings → Delete account. Admins can't from here: they hold the keys to every club. */
export function DeleteAccountSection({
  username,
  ownedClub,
  isAdmin,
}: {
  username: string
  ownedClub: { name: string; slug: string } | null
  isAdmin: boolean
}) {
  const t = useTranslations("settings.deleteAccount")
  const [open, setOpen] = useState(false)

  return (
    <section className="border border-red-500/40 bg-surface-alt/40 p-6">
      <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-muted">{t("label")}</h2>
      <p className="text-sm text-muted">{isAdmin ? t("errors.admin") : t("intro")}</p>
      {!isAdmin && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="mt-4 border border-red-500/60 px-4 py-2 text-sm font-semibold text-red-400 transition-colors hover:bg-red-500/10"
        >
          {t("button")}
        </button>
      )}
      {open && <DeleteAccountModal username={username} ownedClub={ownedClub} onClose={() => setOpen(false)} />}
    </section>
  )
}

function DeleteAccountModal({
  username,
  ownedClub,
  onClose,
}: {
  username: string
  ownedClub: { name: string; slug: string } | null
  onClose: () => void
}) {
  const t = useTranslations("settings.deleteAccount")
  const [typed, setTyped] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const matches = typed.trim().replace(/^@/, "").toLowerCase() === username

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busy && onClose()
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [onClose, busy])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!matches || busy) return
    setBusy(true)
    setError(null)
    try {
      const res = await deleteAccountAction(typed)
      if (!res.ok) {
        setError(t(`errors.${res.error}`))
        setBusy(false)
        return
      }
    } catch {
      setError(t("errors.unknown"))
      setBusy(false)
      return
    }
    // The session is already gone on the server; this clears its cookie.
    setUserId(null)
    await authClient.signOut().catch(() => {})
    window.location.assign("/auth/sign-in?deleted=1")
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4 sm:p-8"
      role="dialog"
      aria-modal="true"
      aria-labelledby="da-title"
    >
      <form onSubmit={submit} className="w-full max-w-lg border border-line bg-background">
        <header className="border-b border-line px-5 py-4">
          <h2 id="da-title" className="text-lg font-bold text-foreground">
            {t("title")}
          </h2>
        </header>

        <div className="space-y-4 p-5 text-sm text-muted">
          <ul className="list-disc space-y-2 pl-5">
            <li>{t("removes")}</li>
            <li>{t("keeps")}</li>
            <li>{t("final")}</li>
          </ul>
          {ownedClub && (
            <p className="border border-yellow-400/40 bg-yellow-400/10 px-4 py-3 text-yellow-200">
              {t.rich("owner", {
                club: ownedClub.name,
                link: (chunks) => (
                  <Link href={`/clubs/${ownedClub.slug}/manage`} className="font-semibold underline">
                    {chunks}
                  </Link>
                ),
              })}
            </p>
          )}
          <div>
            <label htmlFor="da-username" className="block text-sm font-semibold text-foreground">
              {t("confirmLabel", { username })}
            </label>
            <input
              id="da-username"
              autoFocus
              value={typed}
              disabled={busy}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              className="mt-2 w-full border border-line bg-surface-alt px-3 py-2 text-foreground focus:border-red-400 focus:outline-none disabled:opacity-50"
            />
          </div>
        </div>

        <footer className="flex flex-wrap items-center gap-4 border-t border-line px-5 py-4">
          {error && (
            <p role="alert" className="text-sm text-red-400">
              {error}
            </p>
          )}
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="ml-auto text-sm font-semibold text-muted hover:text-foreground disabled:opacity-50"
          >
            {t("cancel")}
          </button>
          <button
            type="submit"
            disabled={busy || !matches}
            className="bg-red-600 px-5 py-2.5 text-sm font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {busy ? t("deleting") : t("confirm")}
          </button>
        </footer>
      </form>
    </div>
  )
}
