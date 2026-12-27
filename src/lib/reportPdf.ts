import { PRAYERS } from './prayers'
import { REPORT_KINDS, points, type Report } from './report'

export interface PdfOptions {
  /** Shown as "Prepared for …" when it can be printed with the PDF's built-in font. */
  name?: string | null
  /** "This week", "Last month" … or null. */
  relative: string | null
  generatedAt: Date
  site: string
}

type RGB = [number, number, number]

const hexRgb = (hex: string): RGB => {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
const mix = (a: RGB, b: RGB, t: number): RGB => a.map((v, i) => Math.round(v + (b[i] - v) * t)) as RGB

const INK: RGB = [29, 27, 58]
const MUTED: RGB = [107, 106, 133]
const BRAND: RGB = [74, 63, 209]
const BRAND_SOFT: RGB = [210, 206, 250]
const TRACK: RGB = [236, 235, 245]
const TILE: RGB = [246, 245, 255]
const GOOD: RGB = [22, 140, 74]
const BAD: RGB = [205, 45, 45]

/** The PDF's standard fonts only cover Latin-1; drop a name they can't print rather than print boxes. */
const printable = (s: string) => /^[\u0020-\u007e\u00a0-\u00ff]+$/.test(s)

/** Builds the report as an A4 PDF. jsPDF is loaded only when someone actually downloads a report. */
export async function reportPdf(r: Report, opts: PdfOptions): Promise<Blob> {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true })
  const kind = REPORT_KINDS.find((k) => k.id === r.period.kind)!.label
  doc.setProperties({ title: `Salah Tracker ${kind.toLowerCase()} report, ${r.label}`, creator: 'Salah Tracker' })

  const W = 210
  const M = 16
  const inner = W - 2 * M
  const fill = (c: RGB) => doc.setFillColor(c[0], c[1], c[2])
  const ink = (c: RGB) => doc.setTextColor(c[0], c[1], c[2])
  const font = (size: number, style: 'normal' | 'bold' = 'normal') => {
    doc.setFont('helvetica', style)
    doc.setFontSize(size)
  }

  /* ---------- Header band ---------- */
  fill(BRAND)
  doc.rect(0, 0, W, 40, 'F')
  fill([139, 128, 255])
  doc.circle(W - 20, -6, 34, 'F')
  fill(BRAND)
  doc.circle(W - 30, 2, 26, 'F')
  // Crescent and star, like the app icon.
  fill([255, 246, 224])
  doc.circle(M + 7, 20, 7.5, 'F')
  fill(BRAND)
  doc.circle(M + 10.2, 17.6, 6.4, 'F')
  fill([255, 196, 87])
  doc.circle(M + 12.6, 13.4, 1.3, 'F')

  ink([255, 255, 255])
  font(20, 'bold')
  doc.text('Salah Tracker', M + 20, 19)
  font(11)
  doc.text(`${kind} report  ·  ${r.label}`, M + 20, 27)
  font(9)
  const name = opts.name?.trim()
  const by = name && printable(name) ? `Prepared for ${name}` : 'Your prayer report'
  doc.text(by, W - M, 33, { align: 'right' })

  /* ---------- Summary ---------- */
  let y = 54
  ink(BRAND)
  font(38, 'bold')
  doc.text(`${r.pct}%`, M, y + 10)
  const pctW = doc.getTextWidth(`${r.pct}%`)
  const sx = M + pctW + 6
  ink(INK)
  font(12, 'bold')
  const soFar = r.status === 'current' ? ' so far' : ''
  doc.text(`${r.totals.done} of ${r.totals.possible} prayers prayed${soFar}`, sx, y + 2)
  font(9.5)
  ink(MUTED)
  const inProgress = r.buckets.some((b) => b.inProgress)
  const sub = `${opts.relative ? `${opts.relative}, ` : ''}${r.totals.days} ${r.totals.days === 1 ? 'day' : 'days'} counted${
    inProgress ? ' (today counts once all five are logged)' : r.status === 'current' ? ' (in progress)' : ''
  }`
  doc.text(sub, sx, y + 7.5)
  if (r.change !== null && r.previous) {
    const c = r.change
    ink(c > 0 ? GOOD : c < 0 ? BAD : MUTED)
    font(9.5, 'bold')
    const sign = c > 0 ? '+' : '-'
    const prevName = r.previous.label.toLowerCase()
    doc.text(
      c === 0 ? `Same as ${prevName} (${r.previous.pct}%)` : `${sign}${points(c)} vs ${prevName} (${r.previous.pct}%)`,
      sx,
      y + 13,
    )
  }

  /* ---------- Tiles ---------- */
  y = 76
  const tiles: [string, string][] = [
    [String(r.totals.perfectDays), r.totals.perfectDays === 1 ? 'perfect day' : 'perfect days'],
    [String(r.missed), r.missed === 1 ? 'prayer missed' : 'prayers missed'],
    [String(r.totals.bestRun), 'best run (days)'],
    [r.strongest !== null ? PRAYERS[r.strongest].name : '-', 'most consistent'],
  ]
  const gap = 4
  const tw = (inner - gap * 3) / 4
  tiles.forEach(([v, label], i) => {
    const x = M + i * (tw + gap)
    fill(TILE)
    doc.roundedRect(x, y, tw, 20, 3, 3, 'F')
    ink(INK)
    font(16, 'bold')
    doc.text(v, x + 5, y + 10)
    ink(MUTED)
    font(8.5)
    doc.text(label, x + 5, y + 16)
  })

  /* ---------- By prayer ---------- */
  y = 108
  ink(INK)
  font(12, 'bold')
  doc.text('By prayer', M, y)
  y += 6
  const trackX = M + 26
  const trackW = inner - 26 - 34
  PRAYERS.forEach((p, i) => {
    const rowY = y + i * 8.5
    ink(INK)
    font(10, 'bold')
    doc.text(p.name, M, rowY + 3.6)
    fill(TRACK)
    doc.roundedRect(trackX, rowY, trackW, 4.6, 2.3, 2.3, 'F')
    const v = r.perPrayerPct[i]
    if (v > 0) {
      fill(hexRgb(p.hex))
      doc.roundedRect(trackX, rowY, Math.max(4.6, (trackW * v) / 100), 4.6, 2.3, 2.3, 'F')
    }
    ink(MUTED)
    font(9)
    doc.text(`${r.totals.perPrayer[i]}/${r.totals.days}  ·  ${v}%`, W - M, rowY + 3.6, { align: 'right' })
  })

  /* ---------- Breakdown chart ---------- */
  y = 166
  ink(INK)
  font(12, 'bold')
  doc.text(r.period.kind === 'year' ? 'Month by month' : 'Day by day', M, y)
  y += 6
  const chartH = r.period.kind === 'week' ? 50 : 44

  if (r.period.kind === 'week') {
    const labelW = 22
    const colW = (inner - labelW) / 7
    PRAYERS.forEach((p, i) => {
      ink(MUTED)
      font(8.5)
      doc.text(p.name, M, y + 10 + i * 7.6)
    })
    r.buckets.forEach((b, col) => {
      const cx = M + labelW + col * colW + colW / 2
      ink(b.started ? INK : MUTED)
      font(8.5, 'bold')
      doc.text(b.label, cx, y + 2, { align: 'center' })
      PRAYERS.forEach((p, i) => {
        const cy = y + 9 + i * 7.6
        if (!b.started) {
          doc.setDrawColor(TRACK[0], TRACK[1], TRACK[2])
          doc.setLineWidth(0.4)
          doc.circle(cx, cy, 2.4, 'S')
        } else if (b.mask !== null && (b.mask >> i) & 1) {
          fill(hexRgb(p.hex))
          doc.circle(cx, cy, 2.6, 'F')
        } else {
          const c = mix(hexRgb(p.hex), [255, 255, 255], 0.55)
          doc.setDrawColor(c[0], c[1], c[2])
          doc.setLineWidth(0.6)
          doc.circle(cx, cy, 2.3, 'S')
        }
      })
      ink(MUTED)
      font(7.5)
      doc.text(b.title.split(' ').slice(1).join(' '), cx, y + 9 + 5 * 7.6, { align: 'center' })
    })
  } else {
    const n = r.buckets.length
    const slot = inner / n
    const bw = Math.min(slot * 0.68, 9)
    const base = y + chartH - 6
    const maxH = chartH - 14
    doc.setDrawColor(TRACK[0], TRACK[1], TRACK[2])
    doc.setLineWidth(0.3)
    doc.line(M, base, W - M, base)
    r.buckets.forEach((b, i) => {
      const x = M + i * slot + (slot - bw) / 2
      const ratio = b.possible ? b.done / b.possible : 0
      if (b.started && ratio > 0) {
        const h = Math.max(1, maxH * ratio)
        fill(mix(BRAND_SOFT, BRAND, ratio))
        doc.rect(x, base - h, bw, h, 'F')
      } else if (b.started) {
        fill(TRACK)
        doc.rect(x, base - 0.8, bw, 0.8, 'F')
      }
      const showLabel = r.period.kind === 'year' || i === 0 || (i + 1) % 5 === 0
      if (showLabel) {
        ink(MUTED)
        font(7.5)
        doc.text(b.label, x + bw / 2, base + 4.5, { align: 'center' })
      }
      if (r.period.kind === 'year' && b.started && b.possible) {
        ink(INK)
        font(7.5, 'bold')
        doc.text(`${Math.round(ratio * 100)}%`, x + bw / 2, base - maxH * ratio - 1.5, { align: 'center' })
      }
    })
    if (r.period.kind === 'month') {
      ink(MUTED)
      font(7.5)
      doc.text('Bar height = prayers logged that day (out of 5)', W - M, y, { align: 'right' })
    }
  }

  /* ---------- Insights ---------- */
  y = 166 + 6 + chartH + 10
  ink(INK)
  font(12, 'bold')
  doc.text('Insights', M, y)
  y += 7
  font(10)
  for (const line of r.insights) {
    const wrapped = doc.splitTextToSize(line, inner - 7) as string[]
    fill(BRAND)
    doc.circle(M + 1.4, y - 1.2, 1.1, 'F')
    ink(INK)
    doc.text(wrapped, M + 6, y)
    y += wrapped.length * 5 + 2.5
  }

  /* ---------- Footer ---------- */
  doc.setDrawColor(TRACK[0], TRACK[1], TRACK[2])
  doc.setLineWidth(0.3)
  doc.line(M, 282, W - M, 282)
  ink(MUTED)
  font(8)
  doc.text(`Salah Tracker  ·  ${opts.site}`, M, 287)
  const stamp = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(opts.generatedAt)
  doc.text(`Generated ${stamp}`, W - M, 287, { align: 'right' })

  return doc.output('blob')
}
