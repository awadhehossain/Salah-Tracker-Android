/// <reference types="@capacitor-firebase/authentication" />
/// <reference types="@capacitor/local-notifications" />
/// <reference types="@capacitor/splash-screen" />
import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.awadhehossain.salahtracker',
  appName: 'Salah Tracker',
  webDir: 'dist',
  // Night-sky colour behind the WebView, so there is no white flash at start-up.
  backgroundColor: '#0b0d1f',
  android: {
    // Never ship a debuggable WebView in release builds.
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    SystemBars: {
      // Edge-to-edge: Capacitor injects --safe-area-inset-* CSS variables we pad with.
      insetsHandling: 'css',
      initialViewportFitValueHint: 'cover',
      style: 'DARK',
    },
    SplashScreen: {
      launchShowDuration: 900,
      launchAutoHide: false,
      backgroundColor: '#0b0d1f',
      showSpinner: false,
    },
    FirebaseAuthentication: {
      // Native Google account picker, then the Firebase JS SDK holds the session
      // so Firestore works exactly as on the website.
      skipNativeAuth: true,
      providers: ['google.com'],
    },
    LocalNotifications: {
      smallIcon: 'ic_stat_salah',
      iconColor: '#8f85ff',
    },
  },
}

export default config
