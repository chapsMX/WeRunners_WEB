"use client"

import { useTranslations } from "next-intl"
import { useEffect, useRef, useState, type ReactNode } from "react"

const SEEN_KEY = "shares-how-seen"

type Props = {
  /** No watch yet: the button leads to the brands (#connect). */
  canConnect: boolean
  /** Open by itself, once per browser. */
  autoOpen: boolean
  children: ReactNode
}

/** "How it works": the link that opens it, and the modal. */
export function HowModal({ canConnect, autoOpen, children }: Props) {
  const t = useTranslations("shares")
  const dialog = useRef<HTMLDialogElement>(null)
  // As the page was when it loaded: disconnecting a watch must not open it.
  const [openOnLoad] = useState(autoOpen)

  function open() {
    if (!dialog.current?.open) dialog.current?.showModal()
    try {
      localStorage.setItem(SEEN_KEY, "1")
    } catch {
      // Storage blocked: it opens again next time.
    }
  }
  const close = () => dialog.current?.close()

  useEffect(() => {
    if (!openOnLoad) return
    try {
      if (localStorage.getItem(SEEN_KEY)) return
    } catch {
      return // Can't remember it was seen: don't open it on every visit.
    }
    open()
  }, [openOnLoad])

  return (
    <>
      <button type="button" className="how-link" aria-haspopup="dialog" onClick={open}>
        {t("guest.howTitle")}
      </button>
      {/* Only the backdrop has the dialog itself as target: the panel covers the rest. */}
      <dialog ref={dialog} className="how" aria-labelledby="how-title" onClick={(e) => e.target === e.currentTarget && close()}>
        <div className="how-panel">
          <header>
            <h2 id="how-title">{t("guest.howTitle")}</h2>
            <button type="button" aria-label={t("howClose")} onClick={close}>
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                <path d="M5 5l14 14M19 5L5 19" />
              </svg>
            </button>
          </header>
          <div className="how-body">{children}</div>
          <footer>
            {canConnect ? (
              <a href="#connect" className="btn" onClick={close}>
                {t("howConnect")}
              </a>
            ) : (
              <button type="button" className="btn" onClick={close}>
                {t("howDone")}
              </button>
            )}
          </footer>
        </div>
      </dialog>
    </>
  )
}
