import { MONTHS, MONTHS_SHORT, WEEKDAYS_SHORT, addDays, daysInMonth, todayYmd, weekday, ymdNum, type Ymd } from './dates'
import { ALL_DONE, PRAYER_COUNT, PRAYERS, countDone, isDone } from './prayers'
import { maskOf, pct, type YearData } from './stats'

/* ------------------------------------------------------------------ */
/* Periods                                                             */
/* ------------------------------------------------------------------ */

export type ReportKind = 'week' | 'month' | 'year'

export const REPORT_KINDS: readonly { id: ReportKind; label: string }[] = [
  { id: 'week', label: 'Weekly' },
  { id: 'month', label: 'Monthly' },
  { id: 'year', label: 'Yearly' },
]

export interface Period {
  kind: ReportKind
  start: Ymd
  end: Ymd
}

/** The week (starting on `firstDay`), month or year that contains `anchor`. */
export function periodFor(kind: ReportKind, anchor: Ymd, firstDay: number): Period {
  if (kind === 'week') {
    const back = (weekday(anchor) - firstDay + 7) % 7
    const start = addDays(anchor, -back)
    return { kind, start, end: addDays(start, 6) }
  }
  if (kind === 'month') {
    return { kind, start: { y: anchor.y, m: anchor.m, d: 1 }, end: { y: anchor.y, m: anchor.m, d: daysInMonth(anchor.y, anchor.m) } }
  }
  return { kind, start: { y: anchor.y, m: 0, d: 1 }, end: { y: anchor.y, m: 11, d: 31 } }
}

/** The period `delta` steps before (negative) or after (positive) `p`. */
export function shiftPeriod(p: Period, delta: number, firstDay: number): Period {
  if (p.kind === 'week') return periodFor('week', addDays(p.start, 7 * delta), firstDay)
  if (p.kind === 'month') return periodFor('month', todayYmd(new Date(p.start.y, p.start.m + delta, 1)), firstDay)
  return periodFor('year', { y: p.start.y + delta, m: 0, d: 1 }, firstDay)
}

export type PeriodStatus = 'past' | 'current' | 'future'

export function periodStatus(p: Period, today: Ymd): PeriodStatus {
  const t = ymdNum(today)
  if (t < ymdNum(p.start)) return 'future'
  if (t > ymdNum(p.end)) return 'past'
  return 'current'
}

/** Calendar years a period touches (a week can straddle New Year). */
export function periodYears(p: Period): number[] {
  const out: number[] = []
  for (let y = p.start.y; y <= p.end.y; y++) out.push(y)
  return out
}

const dm = (d: Ymd) => `${d.d} ${MONTHS_SHORT[d.m]}`

/** "21–27 Dec 2026", "28 Dec 2026 – 3 Jan 2027", "December 2026", "2026". */
export function periodLabel(p: Period): string {
  if (p.kind === 'year') return String(p.start.y)
  if (p.kind === 'month') return `${MONTHS[p.start.m]} ${p.start.y}`
  const { start: s, end: e } = p
  if (s.y !== e.y) return `${dm(s)} ${s.y} – ${dm(e)} ${e.y}`
  if (s.m !== e.m) return `${dm(s)} – ${dm(e)} ${e.y}`
  return `${s.d}–${e.d} ${MONTHS_SHORT[s.m]} ${s.y}`
}

const NOUN: Record<ReportKind, string> = { week: 'week', month: 'month', year: 'year' }

/** "This week", "Last month", "2 years ago", or null when it's further away (the label says it then). */
export function relativeName(p: Period, today: Ymd, firstDay: number): string | null {
  const cur = periodFor(p.kind, today, firstDay)
  const n = NOUN[p.kind]
  if (ymdNum(cur.start) === ymdNum(p.start)) return `This ${n}`
  if (ymdNum(shiftPeriod(cur, -1, firstDay).start) === ymdNum(p.start)) return `Last ${n}`
  return null
}

/* ------------------------------------------------------------------ */
/* Totals                                                              */
/* ------------------------------------------------------------------ */

export interface Totals {
  /**
   * Days counted: those already over, plus today once all five prayers are logged.
   * (Before Isha has even started, today can't fairly count as a day with prayers missed.)
   */
  days: number
  done: number
  possible: number
  perfectDays: number
  /** Started days with nothing logged at all. */
  emptyDays: number
  perPrayer: number[]
  /** Longest run of perfect days inside the period. */
  bestRun: number
  /** Completion per weekday (0 = Sunday), as [done, possible]. */
  byWeekday: [number, number][]
}

function totals(data: YearData, start: Ymd, end: Ymd, today: Ymd): Totals {
  const t: Totals = {
    days: 0,
    done: 0,
    possible: 0,
    perfectDays: 0,
    emptyDays: 0,
    perPrayer: new Array(PRAYER_COUNT).fill(0),
    bestRun: 0,
    byWeekday: Array.from({ length: 7 }, () => [0, 0] as [number, number]),
  }
  const last = Math.min(ymdNum(end), ymdNum(today))
  const todayNum = ymdNum(today)
  let run = 0
  for (let day = start; ymdNum(day) <= last; day = addDays(day, 1)) {
    const mask = maskOf(data, day)
    if (ymdNum(day) === todayNum && mask !== ALL_DONE) continue
    const n = countDone(mask)
    t.days++
    t.done += n
    t.possible += PRAYER_COUNT
    if (mask === ALL_DONE) {
      t.perfectDays++
      run++
      if (run > t.bestRun) t.bestRun = run
    } else run = 0
    if (mask === 0) t.emptyDays++
    for (let i = 0; i < PRAYER_COUNT; i++) if (isDone(mask, i)) t.perPrayer[i]++
    const wd = t.byWeekday[weekday(day)]
    wd[0] += n
    wd[1] += PRAYER_COUNT
  }
  return t
}

/* ------------------------------------------------------------------ */
/* Report                                                              */
/* ------------------------------------------------------------------ */

export interface Bucket {
  /** Short axis label: "Mon", "5", "Jan". */
  label: string
  /** Full label for tooltips and screen readers: "Mon 21 Dec", "5 Dec", "January". */
  title: string
  done: number
  possible: number
  /** Day buckets only: the day's prayer mask. */
  mask: number | null
  started: boolean
  /** Today, while it isn't complete: shown, but not counted yet. */
  inProgress?: boolean
}

export interface Report {
  period: Period
  label: string
  status: PeriodStatus
  /** False until every year the report needs has loaded. */
  loaded: boolean
  totals: Totals
  pct: number
  missed: number
  perPrayerPct: number[]
  buckets: Bucket[]
  previous: { label: string; pct: number; done: number; possible: number } | null
  /** Change in completion, in percentage points, against the previous period. */
  change: number | null
  strongest: number | null
  weakest: number | null
  insights: string[]
}

function buckets(data: YearData, p: Period, today: Ymd): Bucket[] {
  const t = ymdNum(today)
  if (p.kind === 'year') {
    return MONTHS.map((name, m) => {
      const start = { y: p.start.y, m, d: 1 }
      const end = { y: p.start.y, m, d: daysInMonth(p.start.y, m) }
      const s = totals(data, start, end, today)
      return {
        label: MONTHS_SHORT[m],
        title: name,
        done: s.done,
        possible: s.possible,
        mask: null,
        started: ymdNum(start) <= t && s.days > 0,
      }
    })
  }
  const out: Bucket[] = []
  for (let day = p.start; ymdNum(day) <= ymdNum(p.end); day = addDays(day, 1)) {
    const started = ymdNum(day) <= t
    const mask = started ? maskOf(data, day) : 0
    const wd = WEEKDAYS_SHORT[weekday(day)]
    out.push({
      label: p.kind === 'week' ? wd : String(day.d),
      title: `${wd} ${day.d} ${MONTHS_SHORT[day.m]}`,
      done: countDone(mask),
      possible: started ? PRAYER_COUNT : 0,
      mask: started ? mask : null,
      started,
      inProgress: ymdNum(day) === t && mask !== ALL_DONE,
    })
  }
  return out
}

/** "1 point", "12 points" (sign dropped). */
export const points = (n: number): string => `${Math.abs(n)} ${Math.abs(n) === 1 ? 'point' : 'points'}`

const WEEKDAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

function insights(r: Omit<Report, 'insights'>): string[] {
  const n = NOUN[r.period.kind]
  const t = r.totals
  if (r.status === 'future') return [`This ${n} hasn't started yet.`]
  if (t.days === 0) return [`This ${n} has just started. Today counts once all five prayers are logged, or when the day is over.`]
  if (t.done === 0) return [`No prayers were logged in this ${n}${r.status === 'current' ? ' yet' : ''}.`]

  const out: string[] = []
  const soFar = r.status === 'current' ? ' so far' : ''
  if (r.pct === 100) out.push(`Every prayer, every day${soFar}. MashaAllah!`)
  else if (r.strongest !== null && r.weakest !== null && r.strongest !== r.weakest) {
    const s = PRAYERS[r.strongest]
    const w = PRAYERS[r.weakest]
    out.push(
      `${s.name} was your most consistent prayer (${r.perPrayerPct[r.strongest]}%). ` +
        `${w.name} needs the most care (${r.perPrayerPct[r.weakest]}%).`,
    )
  }

  if (r.previous && r.change !== null) {
    const prev = `${r.previous.label.toLowerCase()} (${r.previous.pct}% to ${r.pct}%)`
    if (r.change > 0) out.push(`Up ${points(r.change)} from ${prev}. Keep it going!`)
    else if (r.change < 0) out.push(`Down ${points(r.change)} from ${prev}. A fresh start is one prayer away.`)
    else out.push(`Same completion as ${r.previous.label.toLowerCase()} (${r.pct}%).`)
  }

  if (t.perfectDays > 0) {
    const days = `${t.perfectDays} perfect ${t.perfectDays === 1 ? 'day' : 'days'} with all five prayers`
    out.push(t.bestRun >= 2 ? `${days}; your longest run was ${t.bestRun} days in a row.` : `${days}.`)
  } else if (r.pct < 100) {
    out.push('Aim for one day with all five prayers: it starts a streak.')
  }

  // Which weekday is hardest, once there's enough history to say.
  if (r.period.kind !== 'week' && t.days >= 14) {
    const rates = t.byWeekday.map(([d, p]) => (p ? d / p : 1))
    const min = Math.min(...rates)
    const max = Math.max(...rates)
    if (max - min >= 0.1) out.push(`${WEEKDAYS_LONG[rates.indexOf(min)]} is usually your hardest day.`)
  }
  return out.slice(0, 4)
}

const PREV_NAME: Record<ReportKind, string> = { week: 'Last week', month: 'Last month', year: 'Last year' }

export function buildReport(data: YearData, period: Period, today: Ymd, firstDay: number): Report {
  const prevPeriod = shiftPeriod(period, -1, firstDay)
  const loaded = periodYears(period).every((y) => data[y] !== undefined)
  const t = totals(data, period.start, period.end, today)
  const perPrayerPct = t.perPrayer.map((v) => pct(v, t.days))

  let strongest: number | null = null
  let weakest: number | null = null
  if (t.days > 0 && t.done > 0) {
    strongest = perPrayerPct.indexOf(Math.max(...perPrayerPct))
    weakest = perPrayerPct.lastIndexOf(Math.min(...perPrayerPct))
  }

  // Compare only with a previous period that has data loaded and something logged:
  // "+80% vs last week" means little if the app wasn't used last week.
  let previous: Report['previous'] = null
  if (periodYears(prevPeriod).every((y) => data[y] !== undefined)) {
    const pt = totals(data, prevPeriod.start, prevPeriod.end, today)
    if (pt.done > 0) previous = { label: PREV_NAME[period.kind], pct: pct(pt.done, pt.possible), done: pt.done, possible: pt.possible }
  }

  const base: Omit<Report, 'insights'> = {
    period,
    label: periodLabel(period),
    status: periodStatus(period, today),
    loaded,
    totals: t,
    pct: pct(t.done, t.possible),
    missed: t.possible - t.done,
    perPrayerPct,
    buckets: buckets(data, period, today),
    previous,
    change: null,
    strongest,
    weakest,
  }
  if (previous && t.days > 0) base.change = base.pct - previous.pct
  return { ...base, insights: insights(base) }
}

/** File name for a downloaded report, e.g. "salah-report-week-2026-12-21.pdf". */
export function reportFileName(p: Period): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  const { y, m, d } = p.start
  const stamp = p.kind === 'year' ? `${y}` : p.kind === 'month' ? `${y}-${pad(m + 1)}` : `${y}-${pad(m + 1)}-${pad(d)}`
  return `salah-report-${p.kind}-${stamp}.pdf`
}
