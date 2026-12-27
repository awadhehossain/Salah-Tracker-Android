import { useEffect, useRef } from 'react'
import { Bell, BellOff, MapPin, X } from 'lucide-react'
import { METHODS, type MethodKey, type PrayerTimeSettings } from '../lib/prayerTimes'
import { PRAYERS } from '../lib/prayers'
import { cssVars } from '../lib/css'
import { useBackHandler } from '../hooks/useBackHandler'
import type { RemindersApi } from '../hooks/useReminders'

interface Props {
  open: boolean
  settings: PrayerTimeSettings | null
  locating: boolean
  onClose: () => void
  onChange: (s: PrayerTimeSettings | null) => void
  onRelocate: () => void
  /** Android app only. */
  reminders?: RemindersApi
  onTurnOnReminders?: () => void
}

export function PrayerTimesDialog({ open, settings, locating, onClose, onChange, onRelocate, reminders, onTurnOnReminders }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  useBackHandler(open, onClose)

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      className="dialog"
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-labelledby="pt-title"
    >
      <div className="dialog-body">
        <header className="dialog-head">
          <h2 id="pt-title">Prayer times</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </header>
        {settings ? (
          <>
            <p className="muted">
              Calculated on your device for {settings.lat.toFixed(2)}°, {settings.lng.toFixed(2)}°. Your location is never
              uploaded.
            </p>
            <label className="field">
              <span>Calculation method</span>
              <select
                value={settings.method}
                onChange={(e) => onChange({ ...settings, method: e.target.value as MethodKey })}
              >
                {(Object.keys(METHODS) as MethodKey[]).map((k) => (
                  <option key={k} value={k}>
                    {METHODS[k]}
                  </option>
                ))}
              </select>
            </label>
            <fieldset className="field">
              <legend>Asr time</legend>
              <div className="segmented">
                <button
                  type="button"
                  aria-pressed={settings.madhab === 'hanafi'}
                  onClick={() => onChange({ ...settings, madhab: 'hanafi' })}
                >
                  Hanafi (later)
                </button>
                <button
                  type="button"
                  aria-pressed={settings.madhab === 'shafi'}
                  onClick={() => onChange({ ...settings, madhab: 'shafi' })}
                >
                  Shafi'i, Maliki, Hanbali
                </button>
              </div>
            </fieldset>

            {reminders?.supported && <RemindersSection reminders={reminders} onTurnOn={onTurnOnReminders} />}

            <div className="dialog-actions">
              <button className="btn ghost" onClick={onRelocate} disabled={locating}>
                <MapPin size={16} /> {locating ? 'Locating…' : 'Update my location'}
              </button>
              <button
                className="btn ghost danger"
                onClick={() => {
                  onChange(null)
                  onClose()
                }}
              >
                Hide prayer times
              </button>
            </div>
          </>
        ) : (
          <p className="muted">Prayer times are turned off.</p>
        )}
      </div>
    </dialog>
  )
}

function RemindersSection({ reminders, onTurnOn }: { reminders: RemindersApi; onTurnOn?: () => void }) {
  const { settings, status } = reminders
  return (
    <fieldset className="field reminders">
      <legend>Reminders</legend>
      <div className="reminder-row">
        <span className="reminder-state">
          {settings.enabled ? <Bell size={16} /> : <BellOff size={16} />}
          {settings.enabled ? 'A notification at each prayer time' : 'Reminders are off'}
        </span>
        <button
          type="button"
          className={`switch ${settings.enabled ? 'on' : ''}`}
          role="switch"
          aria-checked={settings.enabled}
          aria-label="Prayer reminders"
          onClick={() => (settings.enabled ? reminders.disable() : onTurnOn ? onTurnOn() : void reminders.enable())}
        >
          <i />
        </button>
      </div>

      {status.permission === 'denied' && (
        <p className="err-text">
          Notifications are blocked. Turn them on in Android Settings → Apps → Salah Tracker → Notifications.
        </p>
      )}

      {settings.enabled && (
        <>
          <div className="reminder-prayers" role="group" aria-label="Remind me for">
            {PRAYERS.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`chip-toggle ${settings.prayers[p.index] ? 'on' : ''}`}
                style={cssVars({ '--c': p.hex })}
                aria-pressed={settings.prayers[p.index]}
                onClick={() => reminders.togglePrayer(p.index)}
              >
                {p.name}
              </button>
            ))}
          </div>
          <p className="muted reminder-exact">
            {status.exact ? (
              'Precise timing is on: reminders arrive at the exact minute.'
            ) : (
              <>
                Android may deliver reminders a few minutes late.{' '}
                <button type="button" className="link-btn" onClick={() => void reminders.allowExact()}>
                  Allow precise timing
                </button>
              </>
            )}
          </p>
        </>
      )}
    </fieldset>
  )
}
