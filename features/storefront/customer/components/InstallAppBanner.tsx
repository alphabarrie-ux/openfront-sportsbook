'use client'

import { useEffect, useState } from 'react'
import { Download, Share, X } from 'lucide-react'
import { INSTALL_DISMISSED_KEY, installMode, type InstallMode } from './install-mode'

type InstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }

const readDismissed = () => { try { return window.localStorage.getItem(INSTALL_DISMISSED_KEY) === '1' } catch { return false } }
const saveDismissed = () => { try { window.localStorage.setItem(INSTALL_DISMISSED_KEY, '1') } catch { /* private mode: just hide for now */ } }

/** "Install the LionBet app" strip under the header. Hidden once installed or dismissed. */
export function InstallAppBanner() {
  const [promptEvent, setPromptEvent] = useState<InstallPromptEvent | null>(null)
  const [mode, setMode] = useState<InstallMode>(null)

  useEffect(() => {
    const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
    const decide = (hasPrompt: boolean) => setMode(installMode({ userAgent: navigator.userAgent, standalone, hasPrompt, dismissed: readDismissed() }))
    decide(false)
    const onPrompt = (event: Event) => { event.preventDefault(); setPromptEvent(event as InstallPromptEvent); decide(true) }
    const onInstalled = () => setMode(null)
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => { window.removeEventListener('beforeinstallprompt', onPrompt); window.removeEventListener('appinstalled', onInstalled) }
  }, [])

  if (!mode) return null
  const dismiss = () => { saveDismissed(); setMode(null) }
  const install = async () => {
    if (!promptEvent) return
    await promptEvent.prompt()
    const { outcome } = await promptEvent.userChoice
    setPromptEvent(null)
    if (outcome === 'accepted') setMode(null)
  }

  return (
    <aside className="lb-install" aria-label="Install the LionBet app">
      <div className="frame">
        {mode === 'prompt' ? (
          <>
            <p>Get the LionBet app on your home screen.</p>
            <button type="button" className="lb-install-go" onClick={install}><Download aria-hidden="true" size={16} />Install app</button>
          </>
        ) : (
          <p>Get the LionBet app: tap <Share aria-label="Share" size={15} className="lb-install-share" /> then <strong>Add to Home Screen</strong>.</p>
        )}
        <button type="button" className="lb-install-close" aria-label="Don't show again" onClick={dismiss}><X aria-hidden="true" size={18} /></button>
      </div>
    </aside>
  )
}
