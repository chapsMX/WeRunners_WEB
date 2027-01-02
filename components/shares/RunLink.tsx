"use client"

import Link from "next/link"
import { createContext, useContext, useState, type ReactNode } from "react"

// Pointing at a run of the week lights it up on the map.
const Lit = createContext<{ lit: string | null; setLit: (id: string | null) => void }>({ lit: null, setLit: () => {} })

export function LitRun({ children }: { children: ReactNode }) {
  const [lit, setLit] = useState<string | null>(null)
  return <Lit.Provider value={{ lit, setLit }}>{children}</Lit.Provider>
}

export const useLitRun = () => useContext(Lit).lit

/** Opens a run of the week in the same page. */
export function RunLink({ id, className, label, current, children }: {
  id: string
  className?: string
  label?: string
  current?: boolean
  children: ReactNode
}) {
  const { setLit } = useContext(Lit)
  return (
    <Link
      href={`?run=${encodeURIComponent(id)}`}
      className={className}
      aria-label={label}
      title={label}
      aria-current={current || undefined}
      onPointerEnter={() => setLit(id)}
      onPointerLeave={() => setLit(null)}
      onClick={() => setLit(null)}
    >
      {children}
    </Link>
  )
}
