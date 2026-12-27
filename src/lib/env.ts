import { isNative } from './platform'

/**
 * Google blocks sign-in inside many in-app browsers (Facebook, Messenger, Instagram…),
 * which is where shared links often get opened. Detect them so we can tell people
 * to open the link in Chrome or Safari instead of showing a cryptic Google error.
 * Our own Android app also runs in a WebView, but it signs in natively, so it never warns.
 */
export function isInAppBrowser(ua = navigator.userAgent): boolean {
  if (isNative) return false
  return /FBAN|FBAV|FB_IAB|FBIOS|Messenger|Instagram|Line\/|MicroMessenger|Snapchat|TikTok|musical_ly|Twitter|LinkedInApp|\bwv\)/i.test(
    ua,
  )
}

export const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

let haptics: Promise<typeof import('@capacitor/haptics')> | null = null

/** A short tap of feedback: native haptics in the app, the Vibration API in browsers. */
export function vibrate(ms = 12) {
  if (isNative) {
    haptics ??= import('@capacitor/haptics')
    haptics
      .then(({ Haptics, ImpactStyle }) => Haptics.impact({ style: ImpactStyle.Light }))
      .catch(() => {})
    return
  }
  try {
    navigator.vibrate?.(ms)
  } catch {
    /* unsupported */
  }
}
