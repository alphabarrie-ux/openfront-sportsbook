'use client'

import { useEffect } from 'react'

/** Registers the LionBet service worker (offline page only, see public/sw.js). Production builds only. */
export function ServiceWorkerRegistration() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
      // The site works fully without it; the only loss is the offline page.
    })
  }, [])
  return null
}
