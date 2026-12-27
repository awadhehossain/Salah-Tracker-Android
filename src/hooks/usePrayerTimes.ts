import { useCallback, useMemo, useState } from 'react'
import type { Ymd } from '../lib/dates'
import { getApproxPosition, LocationError } from '../lib/location'
import {
  computeTimes,
  guessMadhab,
  guessMethod,
  loadSettings,
  saveSettings,
  type PrayerTimeSettings,
} from '../lib/prayerTimes'

export function usePrayerTimes(day: Ymd) {
  const [settings, setSettingsState] = useState<PrayerTimeSettings | null>(loadSettings)
  const [locating, setLocating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const setSettings = useCallback((s: PrayerTimeSettings | null) => {
    saveSettings(s)
    setSettingsState(s)
  }, [])

  /** Resolves to the new settings, or null if location could not be found. */
  const requestLocation = useCallback(async (): Promise<PrayerTimeSettings | null> => {
    setLocating(true)
    setError(null)
    try {
      const pos = await getApproxPosition()
      // Round to ~1 km: plenty for prayer times, kinder to privacy.
      const lat = Math.round(pos.lat * 100) / 100
      const lng = Math.round(pos.lng * 100) / 100
      const prev = loadSettings()
      const method = prev?.method ?? guessMethod(lat, lng)
      const next = { lat, lng, method, madhab: prev?.madhab ?? guessMadhab(method) }
      setSettings(next)
      return next
    } catch (err) {
      setError(err instanceof LocationError ? err.message : 'Could not get your location.')
      return null
    } finally {
      setLocating(false)
    }
  }, [setSettings])

  const times = useMemo(() => (settings ? computeTimes(day, settings) : null), [day, settings])

  return { settings, setSettings, times, requestLocation, locating, error }
}
