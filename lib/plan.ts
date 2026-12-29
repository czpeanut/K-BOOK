import { addDays, daysTo, parse } from './date'
import { uid, type Block, type Habits } from './store'

export type PlanUnit = { key: string; name: string; s: string; weak: number }   // weak 0–100，越大越需要時間
const toMin = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m }
const toTime = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

/**
 * 排讀書計畫：只排在學生勾選的日子，每天不超過設定的時間。
 * 前 60% 讀書（弱的單元多排一次）→ 接著練習 → 最後兩天考前掃雷。
 */
export function makePlan(units: PlanUnit[], exam: string, h: Habits, today: string, cap = 84): Block[] {
  const left = Math.min(cap, daysTo(exam, today)), days: string[] = []
  for (let i = 0; i < left; i++) { const d = addDays(today, i); if (h.days[(parse(d).getDay() + 6) % 7]) days.push(d) }
  if (!days.length || !units.length) return []
  const len = Math.max(15, h.focus), slot = len + h.brk, per = Math.max(1, Math.min(8, Math.floor((h.daily + h.brk) / slot))), start = toMin(h.start)
  const order = [...units].sort((a, b) => b.weak - a.weak), out: Block[] = []
  const nSweep = days.length >= 5 ? 2 : days.length >= 2 ? 1 : 0, body = days.slice(0, days.length - nSweep), nRead = Math.max(1, Math.round(body.length * per * 0.62))
  // 弱的單元出現兩次；換科目排，避免整天同一科
  const queue: PlanUnit[] = [...order, ...order.filter(u => u.weak >= 50)], mixed: PlanUnit[] = []
  while (queue.length) { const i = queue.findIndex(u => u.s !== mixed.at(-1)?.s); mixed.push(...queue.splice(Math.max(0, i), 1)) }
  let n = 0
  const put = (date: string, i: number, kind: Block['kind'], title: string, s: string, u?: string) => out.push({ id: uid(), date, start: toTime(start + i * slot), min: len, title, kind, s, u })
  for (const d of body) for (let i = 0; i < per; i++, n++) {
    const u = n < nRead ? mixed[n % mixed.length] : order[(n - nRead) % order.length], read = n < nRead && n < mixed.length
    put(d, i, read ? 'read' : 'practice', `${read ? '讀' : '練'}：${u.s} ${u.name}`, u.s, u.key)
  }
  const subs = [...new Set(order.map(u => u.s))]; let k = 0
  for (const d of days.slice(body.length)) for (let i = 0; i < per; i++, k++) { const s = subs[k % subs.length]; put(d, i, 'sweep', `考前掃雷：${s}`, s) }
  return out
}

// ── Google 行事曆 ──
const stamp = (d: string, t: string, add = 0) => { const m = toMin(t) + add, x = addDays(d, Math.floor(m / 1440)); return `${x.replaceAll('-', '')}T${toTime(m).replace(':', '')}00` }
const TZ = 'Asia/Taipei'
export const googleLink = (b: Block) => `https://calendar.google.com/calendar/render?${new URLSearchParams({ action: 'TEMPLATE', text: `K-BOOK ${b.title}`, dates: `${stamp(b.date, b.start)}/${stamp(b.date, b.start, b.min)}`, ctz: TZ })}`
export function toIcs(blocks: Block[], name: string) {
  const esc = (s: string) => s.replace(/[\\;,]/g, m => `\\${m}`)
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//K-BOOK//ZH-TW', `X-WR-CALNAME:${esc(name)}`, 'BEGIN:VTIMEZONE', `TZID:${TZ}`, 'BEGIN:STANDARD', 'DTSTART:19700101T000000', 'TZOFFSETFROM:+0800', 'TZOFFSETTO:+0800', 'END:STANDARD', 'END:VTIMEZONE',
    ...blocks.flatMap(b => ['BEGIN:VEVENT', `UID:${b.id}@k-book`, `DTSTAMP:${stamp(b.date, '00:00')}Z`, `DTSTART;TZID=${TZ}:${stamp(b.date, b.start)}`, `DTEND;TZID=${TZ}:${stamp(b.date, b.start, b.min)}`, `SUMMARY:${esc(`K-BOOK ${b.title}`)}`, 'BEGIN:VALARM', 'TRIGGER:-PT10M', 'ACTION:DISPLAY', 'DESCRIPTION:K-BOOK', 'END:VALARM', 'END:VEVENT']), 'END:VCALENDAR'].join('\r\n')
}
export const googleEvent = (b: Block) => { const iso = (add: number) => { const s = stamp(b.date, b.start, add); return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 11)}:${s.slice(11, 13)}:00` }
  return { id: `kbook${[...b.id].map(c => c.charCodeAt(0).toString(16)).join('')}`, summary: `K-BOOK ${b.title}`, start: { dateTime: iso(0), timeZone: TZ }, end: { dateTime: iso(b.min), timeZone: TZ }, reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: 10 }] } } }
