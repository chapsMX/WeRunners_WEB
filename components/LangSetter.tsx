"use client";

import { useEffect } from "react";

/**
 * Keeps <html lang> right when switching languages without a full page load:
 * the server sets it in app/layout.tsx, but that layout doesn't re-render on
 * client navigation.
 */
export function LangSetter({ locale }: { locale: string }) {
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  return null;
}
