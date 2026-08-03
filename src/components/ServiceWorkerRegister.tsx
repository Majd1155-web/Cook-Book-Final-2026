"use client";

import { useEffect } from "react";

/** Registers the offline service worker (production only — dev HMR hates SWs). */
export default function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {
      /* offline support is progressive enhancement — never block the app */
    });
  }, []);
  return null;
}
