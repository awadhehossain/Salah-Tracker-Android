import { useEffect, useMemo, useRef, useState } from 'react'
import {
  CalendarCheck, ChevronLeft, ChevronRight, CircleSlash, Download, Flame, Lightbulb, Minus, Share2, Star,
  TrendingDown, TrendingUp, X,
} from 'lucide-react'
import { PRAYERS } from '../lib/prayers'
import type { Ymd } from '../lib/dates'
import type { YearData } from '../lib/stats'
import {
  REPORT_KINDS, buildReport, periodFor, periodStatus, periodYears, points, relativeName, reportFileName, shiftPeriod,
  type Period, type Report, type ReportKind,
} from '../lib/report'
import { SAVE_IS_SHARE, SAVE_PDF_LABEL, saveFile } from '../lib/saveFile'
import { cssVars } from '../lib/css'

interface Props {
  open: boolean
  onClose: () => void
  data: YearData
  today: Ymd
  firstDay: number
  userName?: string | null
  /** Years the open report needs loaded (its own and the previous period's). */
  onNeedYears: (years: number[]) => void
}

const KIND_KEY = 'salah:v1:report-kind'
const SITE = 'salah-tracker-wu53.vercel.app'
const NOUN: Record<ReportKind, string> = { week: 'week', month: 'month', year: 'year' }

function readKind(): ReportKind {
  try {
    const k = localStorage.getItem(KIND_KEY)
    if (k === 'week' || k === 'month' || k === 'year') return k
  } catch {
    /* ignore */
  }
  return 'week'
}

export function ReportsDialog({ open, onClose, data, today, firstDay, userName, onNeedYears }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const [kind, setKindState] = useState<ReportKind>(readKind)
  const [period, setPeriod] = useState<Period>(() => periodFor(kind, today, firstDay))
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])

  // Each time it opens, start from the current week, month or year.
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setPeriod(periodFor(kind, today, firstDay))
      setStatus('')
    }
  }

  const prev = useMemo(() => shiftPeriod(period, -1, firstDay), [period, firstDay])
  const next = useMemo(() => shiftPeriod(period, 1, firstDay), [period, firstDay])
  const neededKey = [...new Set([...periodYears(period), ...periodYears(prev)])].join(',')
  useEffect(() => {
    if (open) onNeedYears(neededKey.split(',').map(Number))
  }, [open, neededKey, onNeedYears])

  // Built only while the dialog is open.
  const report = useMemo(
    () => (open ? buildReport(data, period, today, firstDay) : null),
    [open, data, period, today, firstDay],
  )
  const rel = relativeName(period, today, firstDay)
  const noun = NOUN[kind]
  const canNext = periodStatus(next, today) !== 'future'

  const setKind = (k: ReportKind) => {
    setKindState(k)
    try {
      localStorage.setItem(KIND_KEY, k)
    } catch {
      /* ignore */
    }
    // Stay around the same dates: the last day already reached in the period being viewed.
    const anchor = periodStatus(period, today) === 'past' ? period.end : today
    setPeriod(periodFor(k, anchor, firstDay))
    setStatus('')
  }

  const go = (p: Period) => {
    setPeriod(p)
    setStatus('')
  }

  const save = async () => {
    if (!report) return
    setBusy(true)
    setStatus('')
    try {
      const { reportPdf } = await import('../lib/reportPdf')
      const blob = await reportPdf(report, { name: userName, relative: rel, generatedAt: new Date(), site: SITE })
      const done = await saveFile(blob, reportFileName(period))
      if (done && !SAVE_IS_SHARE) setStatus(`Saved ${reportFileName(period)} to your downloads.`)
    } catch (err) {
      console.error(err)
      setStatus('Could not create the report. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <dialog
      ref={ref}
      className="dialog reports-dialog"
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-labelledby="rep-title"
    >
      {report && (
        <div className="dialog-body">
          <header className="dialog-head">
            <h2 id="rep-title">Reports</h2>
            <button className="icon-btn" onClick={onClose} aria-label="Close">
              <X size={18} />
            </button>
          </header>

          <div className="segmented rep-kinds" role="group" aria-label="Report type">
            {REPORT_KINDS.map((k) => (
              <button key={k.id} type="button" aria-pressed={kind === k.id} onClick={() => setKind(k.id)}>
                {k.label}
              </button>
            ))}
          </div>

          <div className="rep-nav">
            <button className="icon-btn" onClick={() => go(prev)} aria-label={`Previous ${noun}`}>
              <ChevronLeft size={18} />
            </button>
            <div className="rep-period" aria-live="polite">
              <b>{report.label}</b>
              <span>
                {rel ?? `${noun[0].toUpperCase()}${noun.slice(1)} report`}
                {report.status === 'current' && ' · in progress'}
                {report.status !== 'current' && (
                  <>
                    {' · '}
                    <button className="link-btn" onClick={() => go(periodFor(kind, today, firstDay))}>
                      Go to this {noun}
                    </button>
                  </>
                )}
              </span>
            </div>
            <button className="icon-btn" onClick={() => go(next)} disabled={!canNext} aria-label={`Next ${noun}`}>
              <ChevronRight size={18} />
            </button>
          </div>

          {report.loaded ? <ReportBody report={report} /> : (
            <p className="rep-loading" role="status">
              Loading this {noun}…
            </p>
          )}

          <footer className="rep-actions">
            <p className="rep-status" aria-live="polite">
              {status}
            </p>
            <button
              className="btn primary"
              onClick={() => void save()}
              disabled={busy || !report.loaded || report.totals.days === 0}
            >
              {SAVE_IS_SHARE ? <Share2 size={17} /> : <Download size={17} />}
              {busy ? 'Preparing…' : SAVE_PDF_LABEL}
            </button>
          </footer>
        </div>
      )}
    </dialog>
  )
}

function Ring({ value }: { value: number }) {
  const r = 42
  const c = 2 * Math.PI * r
  return (
    <svg className="ring" viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <linearGradient id="rep-ring-g" x1="0" y1="0" x2="1" y2="1">
          {PRAYERS.map((p, i) => (
            <stop key={p.id} offset={i / (PRAYERS.length - 1)} stopColor={p.hex} />
          ))}
        </linearGradient>
      </defs>
      <circle cx="50" cy="50" r={r} className="ring-track" />
      <circle
        cx="50"
        cy="50"
        r={r}
        className="ring-value"
        stroke="url(#rep-ring-g)"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - value / 100)}
        transform="rotate(-90 50 50)"
      />
    </svg>
  )
}

function ReportBody({ report: r }: { report: Report }) {
  const t = r.totals
  const soFar = r.status === 'current' ? ' so far' : ''
  const prevName = r.previous?.label.toLowerCase()
  return (
    <>
      <section className="rep-summary" aria-label="Summary">
        <div className="ring-box">
          <Ring value={r.pct} />
          <span className="ring-label">
            <b>{r.pct}%</b>
          </span>
        </div>
        <div className="rep-summary-text">
          <p className="rep-big">
            {r.status === 'future'
              ? 'Not started yet'
              : t.days === 0
                ? 'Just started'
                : `${t.done} of ${t.possible} prayers${soFar}`}
          </p>
          <p className="muted">
            {r.status === 'future'
              ? 'Come back when it begins.'
              : `${t.days} ${t.days === 1 ? 'day' : 'days'} counted${
                  r.buckets.some((b) => b.inProgress) ? ' · today counts once all five are logged' : ''
                }`}
          </p>
          {r.change !== null && r.previous && (
            <span className={`rep-change ${r.change > 0 ? 'up' : r.change < 0 ? 'down' : ''}`}>
              {r.change > 0 ? <TrendingUp size={15} /> : r.change < 0 ? <TrendingDown size={15} /> : <Minus size={15} />}
              {r.change === 0
                ? `Same as ${prevName}`
                : `${r.change > 0 ? '+' : '−'}${points(r.change)} vs ${prevName} (${r.previous.pct}%)`}
            </span>
          )}
        </div>
      </section>

      <div className="stat-tiles rep-tiles">
        <div className="stat-tile star">
          <Star size={18} />
          <b>{t.perfectDays}</b>
          <span>perfect {t.perfectDays === 1 ? 'day' : 'days'}</span>
        </div>
        <div className="stat-tile missed">
          <CircleSlash size={18} />
          <b>{r.missed}</b>
          <span>{r.missed === 1 ? 'prayer' : 'prayers'} missed</span>
        </div>
        <div className="stat-tile flame">
          <Flame size={18} />
          <b>{t.bestRun}</b>
          <span>best run (days)</span>
        </div>
        <div className="stat-tile target">
          <CalendarCheck size={18} />
          <b>{r.strongest !== null ? PRAYERS[r.strongest].name : '–'}</b>
          <span>most consistent</span>
        </div>
      </div>

      <section>
        <h3 className="sub-h">{r.period.kind === 'year' ? 'Month by month' : 'Day by day'}</h3>
        {r.period.kind === 'week' ? <WeekGrid report={r} /> : <BarChart report={r} />}
      </section>

      <section>
        <h3 className="sub-h">By prayer</h3>
        <ul className="bars rep-prayer-bars">
          {PRAYERS.map((p, i) => (
            <li key={p.id}>
              <span className="bar-name">{p.name}</span>
              <span className="bar" aria-hidden="true">
                <i style={{ width: `${r.perPrayerPct[i]}%`, background: p.hex }} />
              </span>
              <span className="bar-val">
                {t.perPrayer[i]}/{t.days} · {r.perPrayerPct[i]}%
              </span>
            </li>
          ))}
        </ul>
      </section>

      <ul className="rep-insights">
        {r.insights.map((text) => (
          <li key={text}>
            <Lightbulb size={16} />
            <span>{text}</span>
          </li>
        ))}
      </ul>
    </>
  )
}

function WeekGrid({ report: r }: { report: Report }) {
  return (
    <div className="rep-week">
      <div className="rep-week-names" aria-hidden="true">
        <span />
        {PRAYERS.map((p) => (
          <span key={p.id}>{p.name}</span>
        ))}
      </div>
      {r.buckets.map((b) => (
        <div
          key={b.title}
          className={`rep-week-day${b.started ? '' : ' is-future'}${b.inProgress ? ' is-today' : ''}`}
          role="img"
          aria-label={
            b.started ? `${b.title}${b.inProgress ? ' (today)' : ''}: ${b.done} of 5 prayers` : `${b.title}: not yet`
          }
          title={b.inProgress ? `${b.title} (today, in progress)` : b.title}
        >
          <span className="rep-week-label">
            <b>{b.label}</b>
            <small>{b.title.split(' ')[1]}</small>
          </span>
          {PRAYERS.map((p, i) => (
            <i
              key={p.id}
              className={b.mask !== null && (b.mask >> i) & 1 ? 'is-done' : ''}
              style={cssVars({ '--c': p.hex })}
            />
          ))}
        </div>
      ))}
    </div>
  )
}

function BarChart({ report: r }: { report: Report }) {
  const year = r.period.kind === 'year'
  const summary = r.buckets
    .filter((b) => b.started)
    .map((b) => `${b.title}: ${b.possible ? Math.round((b.done / b.possible) * 100) : 0}%`)
    .join(', ')
  return (
    <div className={`rep-chart${year ? ' is-year' : ''}`} role="img" aria-label={summary || 'No days yet'}>
      <div className="rep-chart-bars" style={{ gridTemplateColumns: `repeat(${r.buckets.length}, minmax(0, 1fr))` }}>
        {r.buckets.map((b) => {
          const ratio = b.possible ? b.done / b.possible : 0
          return (
            <span
              key={b.title}
              className={b.started ? (b.inProgress ? 'is-today' : '') : 'is-future'}
              title={b.started ? `${b.title}: ${b.done}/${b.possible}${b.inProgress ? ' (today, in progress)' : ''}` : b.title}
            >
              {year && b.started && <em>{Math.round(ratio * 100)}%</em>}
              <i style={{ height: `${Math.max(b.started ? 3 : 0, ratio * 100)}%`, opacity: 0.35 + 0.65 * ratio }} />
            </span>
          )
        })}
      </div>
      <div className="rep-chart-labels" style={{ gridTemplateColumns: `repeat(${r.buckets.length}, minmax(0, 1fr))` }} aria-hidden="true">
        {r.buckets.map((b, i) => (
          <span key={b.title}>{year || i === 0 || (i + 1) % 5 === 0 ? b.label : ''}</span>
        ))}
      </div>
      {!year && <p className="rep-chart-note">Bar height = prayers logged that day, out of 5</p>}
    </div>
  )
}
