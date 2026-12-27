import { useCallback, useEffect, useRef, useState } from 'react'
import { isNative } from '../lib/platform'
import type { PrayerTimeSettings } from '../lib/prayerTimes'
import {
  getReminderStatus,
  loadReminderSettings,
  requestExactAlarms,
  requestNotificationPermission,
  saveReminderSettings,
  scheduleReminders,
  type ReminderSettings,
  type ReminderStatus,
} from '../lib/reminders'

/** Reminder settings plus the side effect that keeps Android's scheduled notifications in step with them. */
export function useReminders(times: PrayerTimeSettings | null) {
  const [settings, setSettingsState] = useState<ReminderSettings>(loadReminderSettings)
  const [status, setStatus] = useState<ReminderStatus>({ permission: 'unknown', exact: false })

  const setSettings = useCallback((s: ReminderSettings) => {
    saveReminderSettings(s)
    setSettingsState(s)
  }, [])

  const refresh = useCallback(() => {
    if (!isNative) return Promise.resolve()
    return getReminderStatus().then((st) => {
      setStatus(st)
      return scheduleReminders(times, settings, st)
    })
  }, [times, settings])

  // Reschedule whenever the settings change (Android's alarm manager is the external system here)...
  useEffect(() => {
    if (!isNative) return
    let alive = true
    getReminderStatus().then((st) => {
      if (!alive) return
      setStatus(st)
      return scheduleReminders(times, settings, st)
    })
    return () => {
      alive = false
    }
  }, [times, settings])

  // ...and whenever the app comes back to the foreground (new day, changed permissions).
  const refreshRef = useRef(refresh)
  useEffect(() => {
    refreshRef.current = refresh
  })
  useEffect(() => {
    if (!isNative) return
    let remove: (() => void) | undefined
    let alive = true
    import('@capacitor/app').then(({ App }) =>
      App.addListener('appStateChange', ({ isActive }) => {
        if (isActive) void refreshRef.current()
      }).then((h) => {
        if (alive) remove = () => h.remove()
        else h.remove()
      }),
    )
    return () => {
      alive = false
      remove?.()
    }
  }, [])

  /** Asks for notification permission if needed; resolves to whether reminders are now on. */
  const enable = useCallback(async () => {
    const granted = status.permission === 'granted' || (await requestNotificationPermission())
    if (!granted) {
      setStatus((s) => ({ ...s, permission: 'denied' }))
      return false
    }
    setStatus((s) => ({ ...s, permission: 'granted' }))
    setSettings({ ...settings, enabled: true })
    return true
  }, [settings, setSettings, status.permission])

  const disable = useCallback(() => setSettings({ ...settings, enabled: false }), [settings, setSettings])

  const togglePrayer = useCallback(
    (index: number) => setSettings({ ...settings, prayers: settings.prayers.map((on, i) => (i === index ? !on : on)) }),
    [settings, setSettings],
  )

  const allowExact = useCallback(async () => {
    const exact = await requestExactAlarms().catch(() => false)
    setStatus((s) => ({ ...s, exact }))
    void refreshRef.current()
  }, [])

  return { supported: isNative, settings, status, enable, disable, togglePrayer, allowExact }
}

export type RemindersApi = ReturnType<typeof useReminders>
