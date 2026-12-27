/**
 * Prayer-time notifications for the Android app.
 * Times are calculated on the phone (adhan) and scheduled as local notifications for the next
 * few days, each with a "Mark as prayed" button. Rescheduled whenever the app opens or settings change.
 */
import { PRAYERS } from './prayers'
import { addDays, isFriday, todayYmd, type Ymd } from './dates'
import { computeTimes, formatTime, type PrayerTimeSettings } from './prayerTimes'
import { isNative } from './platform'

export interface ReminderSettings {
  enabled: boolean
  /** One flag per prayer, Fajr to Isha. */
  prayers: boolean[]
}

export interface ReminderStatus {
  /** Whether Android lets the app show notifications. */
  permission: 'granted' | 'denied' | 'prompt' | 'unknown'
  /** Whether notifications can fire at the exact minute (Android 12+ "Alarms & reminders"). */
  exact: boolean
}

const KEY = 'salah:v1:reminders'
const CHANNEL_ID = 'prayer-times'
const ACTION_TYPE = 'PRAYER_REMINDER'
export const MARK_ACTION = 'done'
const DAYS_AHEAD = 7

export const DEFAULT_REMINDERS: ReminderSettings = { enabled: false, prayers: PRAYERS.map(() => true) }

export function loadReminderSettings(): ReminderSettings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (raw && typeof raw.enabled === 'boolean' && Array.isArray(raw.prayers) && raw.prayers.length === PRAYERS.length) {
      return { enabled: raw.enabled, prayers: raw.prayers.map(Boolean) }
    }
  } catch {
    /* ignore */
  }
  return DEFAULT_REMINDERS
}

export function saveReminderSettings(s: ReminderSettings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s))
  } catch {
    /* ignore */
  }
}

let plugin: Promise<typeof import('@capacitor/local-notifications')> | null = null
const load = () => (plugin ??= import('@capacitor/local-notifications'))

let setupDone: Promise<void> | null = null
/** Channel (sound, vibration, importance) and the "Mark as prayed" button: created once per launch. */
function setup(): Promise<void> {
  setupDone ??= load().then(async ({ LocalNotifications }) => {
    await LocalNotifications.createChannel({
      id: CHANNEL_ID,
      name: 'Prayer times',
      description: 'A reminder when each prayer time begins',
      importance: 4,
      visibility: 1,
      vibration: true,
      lights: true,
      lightColor: '#8F85FF',
    })
    await LocalNotifications.registerActionTypes({
      types: [{ id: ACTION_TYPE, actions: [{ id: MARK_ACTION, title: 'Mark as prayed' }] }],
    })
  }).catch((err) => {
    setupDone = null // try again on the next reschedule
    throw err
  })
  return setupDone
}

export async function getReminderStatus(): Promise<ReminderStatus> {
  if (!isNative) return { permission: 'unknown', exact: false }
  const { LocalNotifications } = await load()
  const perm = await LocalNotifications.checkPermissions().catch(() => null)
  const exact = await LocalNotifications.checkExactNotificationSetting().catch(() => null)
  const display = perm?.display
  return {
    permission: display === 'granted' ? 'granted' : display === 'denied' ? 'denied' : display ? 'prompt' : 'unknown',
    exact: exact?.exact_alarm === 'granted',
  }
}

export async function requestNotificationPermission(): Promise<boolean> {
  if (!isNative) return false
  const { LocalNotifications } = await load()
  const res = await LocalNotifications.requestPermissions()
  return res.display === 'granted'
}

/** Opens Android's "Alarms & reminders" screen; resolves to whether exact timing is now allowed. */
export async function requestExactAlarms(): Promise<boolean> {
  if (!isNative) return false
  const { LocalNotifications } = await load()
  const res = await LocalNotifications.changeExactNotificationSetting()
  return res.exact_alarm === 'granted'
}

/** Stable 32-bit id per day and prayer, e.g. 2027-01-05 Asr -> 2701052. */
export const notificationId = (day: Ymd, index: number) => ((day.y % 100) * 10000 + (day.m + 1) * 100 + day.d) * 10 + index

export interface ReminderNotification {
  id: number
  title: string
  body: string
  at: Date
  hex: string
  extra: { kind: 'prayer'; y: number; m: number; d: number; i: number }
}

/** Pure: the reminders to schedule from `now` for the next DAYS_AHEAD days. */
export function buildReminders(times: PrayerTimeSettings, settings: ReminderSettings, now: Date, days = DAYS_AHEAD): ReminderNotification[] {
  const out: ReminderNotification[] = []
  const today = todayYmd(now)
  for (let offset = 0; offset < days; offset++) {
    const day = addDays(today, offset)
    const dayTimes = computeTimes(day, times)
    if (!dayTimes) continue
    for (const p of PRAYERS) {
      if (!settings.prayers[p.index]) continue
      const at = dayTimes[p.index]
      if (at.getTime() <= now.getTime() + 5000) continue
      const name = isFriday(day) && p.id === 'dhuhr' ? "Jumu'ah" : p.name
      out.push({
        id: notificationId(day, p.index),
        title: `${name} · ${p.arabic}`,
        body: `${name} time has started (${formatTime(at)}). Tap "Mark as prayed" once you have prayed.`,
        at,
        hex: p.hex,
        extra: { kind: 'prayer', y: day.y, m: day.m, d: day.d, i: p.index },
      })
    }
  }
  return out
}

let chain: Promise<unknown> = Promise.resolve()

/** Cancels every pending prayer reminder and schedules the next DAYS_AHEAD days again. Calls run one at a time. */
export function scheduleReminders(times: PrayerTimeSettings | null, settings: ReminderSettings, status: ReminderStatus) {
  if (!isNative) return Promise.resolve()
  chain = chain
    .then(async () => {
      const { LocalNotifications } = await load()
      await setup()
      const pending = await LocalNotifications.getPending()
      if (pending.notifications.length) {
        await LocalNotifications.cancel({ notifications: pending.notifications.map((n) => ({ id: n.id })) })
      }
      if (!times || !settings.enabled || status.permission !== 'granted') return
      const notifications = buildReminders(times, settings, new Date()).map((r) => ({
        id: r.id,
        title: r.title,
        body: r.body,
        channelId: CHANNEL_ID,
        actionTypeId: ACTION_TYPE,
        smallIcon: 'ic_stat_salah',
        iconColor: r.hex,
        // Ask for an exact alarm only when Android already allows it: otherwise the plugin
        // would open the system settings screen on every reschedule.
        isExactNotification: status.exact,
        schedule: { at: r.at, allowWhileIdle: true },
        extra: r.extra,
      }))
      if (notifications.length) await LocalNotifications.schedule({ notifications })
    })
    .catch((err) => console.error('Could not schedule prayer reminders', err))
  return chain
}

export interface ReminderAction {
  day: Ymd
  index: number
  /** True for the "Mark as prayed" button, false for a tap on the notification itself. */
  markPrayed: boolean
}

/**
 * Listens for taps on reminders. Android keeps the event until a listener is added,
 * so a tap that launches the app is still delivered once the tracker has loaded.
 */
export async function onReminderAction(listener: (a: ReminderAction) => void): Promise<() => void> {
  if (!isNative) return () => {}
  const { LocalNotifications } = await load()
  const handle = await LocalNotifications.addListener('localNotificationActionPerformed', (event) => {
    const ex = event.notification?.extra as { kind?: string; y?: number; m?: number; d?: number; i?: number } | undefined
    if (ex?.kind !== 'prayer' || ex.y === undefined || ex.m === undefined || ex.d === undefined || ex.i === undefined) return
    listener({ day: { y: ex.y, m: ex.m, d: ex.d }, index: ex.i, markPrayed: event.actionId === MARK_ACTION })
  })
  return () => {
    handle.remove()
  }
}
