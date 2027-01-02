"use client"

import { createContext, useContext, useState, type CSSProperties, type ReactNode } from "react"

// Pointing at a run of the week lights it up on the map.
const Lit = createContext<{ lit: string | null; setLit: (id: string | null) => void }>({ lit: null, setLit: () => {} })

export function LitRun({ children }: { children: ReactNode }) {
  const [lit, setLit] = useState<string | null>(null)
  return <Lit.Provider value={{ lit, setLit }}>{children}</Lit.Provider>
}

export const useLitRun = () => useContext(Lit).lit

/**
 * Opens a run of the week in its own page. A full load, like every link to or
 * from a run: on client navigations GA4 reports the real address, with the run's id.
 */
export function RunLink({ id, href, style, label, current, children }: {
  id: string
  href: string
  style?: CSSProperties
  label?: string
  /** The run on the map. */
  current?: boolean
  children: ReactNode
}) {
  const { setLit } = useContext(Lit)
  return (
    <a
      href={href}
      style={style}
      aria-label={label}
      title={label}
      data-current={current || undefined}
      onPointerEnter={() => setLit(id)}
      onPointerLeave={() => setLit(null)}
      onClick={() => setLit(null)}
    >
      {children}
    </a>
  )
}
