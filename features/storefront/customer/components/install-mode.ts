/** Which install help to show: the browser's own prompt (Android, desktop Chrome/Edge), iPhone steps, or nothing. */
export type InstallMode = 'prompt' | 'ios' | null

export function installMode(input: { userAgent: string; standalone: boolean; hasPrompt: boolean; dismissed: boolean }): InstallMode {
  if (input.standalone || input.dismissed) return null
  if (input.hasPrompt) return 'prompt'
  const ua = input.userAgent
  const isIos = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && /Mobile\//.test(ua))
  // Only Safari can add to the iPhone home screen in a way that opens as an app; skip in-app browsers.
  const isSafari = /Safari\//.test(ua) && !/CriOS|FxiOS|EdgiOS|FBAN|FBAV|Instagram/.test(ua)
  return isIos && isSafari ? 'ios' : null
}

export const INSTALL_DISMISSED_KEY = 'lionbet:install-dismissed'
