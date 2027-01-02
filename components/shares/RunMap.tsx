"use client"

import dynamic from "next/dynamic"

// The map brings three.js with it: only the browser loads it, after the page.
export const RunMap = dynamic(() => import("./StepMap").then((m) => m.StepMap), {
  ssr: false,
  loading: () => <div className="map" />,
})
