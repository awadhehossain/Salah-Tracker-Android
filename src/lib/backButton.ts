import { isNative } from './platform'

/**
 * Android's back button closes whatever is open on top (a dialog, a menu) before leaving the app.
 * Components push a handler while they are open; the most recent one runs first.
 */
type Handler = () => void
const stack: Handler[] = []
let started = false

export function pushBackHandler(handler: Handler): () => void {
  stack.push(handler)
  return () => {
    const i = stack.lastIndexOf(handler)
    if (i >= 0) stack.splice(i, 1)
  }
}

export function initBackButton() {
  if (!isNative || started) return
  started = true
  import('@capacitor/app')
    .then(({ App }) =>
      App.addListener('backButton', () => {
        const top = stack[stack.length - 1]
        if (top) top()
        else App.minimizeApp()
      }),
    )
    .catch(() => {})
}
