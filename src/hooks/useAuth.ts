import { useCallback, useEffect, useState } from 'react'
import {
  GoogleAuthProvider,
  getRedirectResult,
  onAuthStateChanged,
  signInWithCredential,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth'
import { auth, isFirebaseConfigured } from '../lib/firebase'
import { isNative } from '../lib/platform'

export type AuthStatus = 'loading' | 'signedOut' | 'signedIn' | 'guest'

const GUEST_KEY = 'salah:v1:guest'

function readGuestFlag(): boolean {
  try {
    return localStorage.getItem(GUEST_KEY) === '1'
  } catch {
    return false
  }
}

function writeGuestFlag(on: boolean) {
  try {
    if (on) localStorage.setItem(GUEST_KEY, '1')
    else localStorage.removeItem(GUEST_KEY)
  } catch {
    /* ignore */
  }
}

function friendlyError(err: unknown): string | null {
  const code = (err as { code?: string })?.code ?? ''
  const message = String((err as { message?: string })?.message ?? '')
  // The native Google account picker reports a cancel as an error message, not a Firebase code.
  if (isNative && /cancel/i.test(message)) return null
  switch (code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
    case 'auth/user-cancelled':
      return null
    case 'auth/unauthorized-domain':
      return `This website (${location.hostname}) isn't authorised for Google sign-in yet. In Firebase: Authentication → Settings → Authorised domains → add it.`
    case 'auth/operation-not-allowed':
      return 'Google sign-in is not enabled for this Firebase project (Authentication → Sign-in method → Google).'
    case 'auth/network-request-failed':
      return 'Network problem. Check your connection and try again.'
    case 'auth/web-storage-unsupported':
      return 'Your browser is blocking storage needed for sign-in. Try a normal (non-private) window.'
    case 'native/no-token':
      return 'Google did not return a sign-in token. Please try again.'
    default:
      if (isNative) {
        console.error('Native Google sign-in failed', err)
        return "Google sign-in didn't work. If this is a new build, add its SHA-1 fingerprint in Firebase and download google-services.json again."
      }
      return 'Could not sign in. Please try again.'
  }
}

export function useAuth() {
  const [user, setUser] = useState<User | null>(null)
  const [ready, setReady] = useState(!isFirebaseConfigured)
  const [guest, setGuest] = useState(readGuestFlag)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!auth) return
    const a = auth
    if (!isNative) getRedirectResult(a).catch((err) => setError(friendlyError(err)))
    return onAuthStateChanged(a, (u) => {
      setUser(u)
      setReady(true)
      if (u) {
        writeGuestFlag(false)
        setGuest(false)
      }
    })
  }, [])

  const signInWithGoogle = useCallback(async () => {
    if (!auth) return
    setError(null)
    setBusy(true)
    if (isNative) {
      // Android: native account picker, then hand the Google ID token to the Firebase JS SDK,
      // so Firestore sees the same signed-in user as on the website.
      try {
        const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication')
        const result = await FirebaseAuthentication.signInWithGoogle({ skipNativeAuth: true })
        const idToken = result.credential?.idToken
        if (!idToken) throw Object.assign(new Error('No ID token'), { code: 'native/no-token' })
        await signInWithCredential(auth, GoogleAuthProvider.credential(idToken))
      } catch (err) {
        setError(friendlyError(err))
      } finally {
        setBusy(false)
      }
      return
    }
    const provider = new GoogleAuthProvider()
    provider.setCustomParameters({ prompt: 'select_account' })
    try {
      await signInWithPopup(auth, provider)
    } catch (err) {
      const code = (err as { code?: string })?.code
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-environment') {
        await signInWithRedirect(auth, provider).catch((e) => setError(friendlyError(e)))
      } else {
        setError(friendlyError(err))
      }
    } finally {
      setBusy(false)
    }
  }, [])

  const signOutUser = useCallback(async () => {
    if (isNative) {
      // Also forget the Google account choice, so the picker shows next time.
      await import('@capacitor-firebase/authentication')
        .then(({ FirebaseAuthentication }) => FirebaseAuthentication.signOut())
        .catch(() => {})
    }
    if (auth) await signOut(auth)
  }, [])

  const continueAsGuest = useCallback(() => {
    writeGuestFlag(true)
    setGuest(true)
  }, [])

  const leaveGuest = useCallback(() => {
    writeGuestFlag(false)
    setGuest(false)
  }, [])

  const clearError = useCallback(() => setError(null), [])

  const status: AuthStatus = !ready ? 'loading' : user ? 'signedIn' : guest ? 'guest' : 'signedOut'

  return {
    status,
    user,
    error,
    busy,
    clearError,
    signInWithGoogle,
    signOutUser,
    continueAsGuest,
    leaveGuest,
  }
}

export type AuthApi = ReturnType<typeof useAuth>
