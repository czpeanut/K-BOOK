import prereq from './data/prereq-math.json'
import { byKey, unitKey, type Mastery } from './mastery'
import { DAY, daysTo, ymd } from './date'
import type { Attempt, Exam, Score, State } from './store'

export const CAUSES = ['觀念不清', '粗心', '看錯題意', '計算錯誤', '時間不夠'] as const
export const median = (l: number[]) => { if (!l.length) return 0; const s = [...l].sort((a, b) => a - b); return s[Math.floor(s.length / 2)] }

/** 粗心：學生自己標的，或已經熟練的題型卻答得特別快又錯 */
export function careless(attempts: Attempt[]) {
  const m = byKey(attempts, a => a.k), ok = median(attempts.filter(a => a.ok).map(a => a.ms))
  return attempts.filter(a => !a.ok && (a.cause === '粗心' || (!a.cause && ok > 0 && a.ms < ok * 0.4 && (m.get(a.k)?.score ?? 0) >= 60)))
}

/** 下一次考試（今天或之後最近的一場） */
export const nextExam = (exams: Exam[], today = ymd(Date.now())) => exams.filter(e => e.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0]
export const scopeKeys = (e: Exam | undefined) => (e ? Object.values(e.scope).flat() : [])

export type Stuck = { key: string; s: string; skill: string; m: Mastery; score: number; why: string[]; base: { key: string; why: string } | null }
/** 關鍵卡點：錯得多、最近還在錯、又在考試範圍內的排前面；數學往前追前置單元 */
export function stuckPoints(st: Pick<State, 'attempts' | 'exams' | 'level'>, now = Date.now()): Stuck[] {
  const ex = nextExam(st.exams, ymd(now)), scope = new Set(scopeKeys(ex)), units = byKey(st.attempts, a => unitKey(a.s, a.b, a.u), now), out: Stuck[] = []
  const last = new Map<string, Attempt>(); for (const a of st.attempts) { const p = last.get(a.k); if (!p || a.t > p.t) last.set(a.k, a) }
  for (const [skill, m] of byKey(st.attempts, a => a.k, now)) {
    const a = last.get(skill)!, wrong = m.n - m.right; if (m.eff >= 70 || (!wrong && m.eff > 25)) continue
    const key = unitKey(a.s, a.b, a.u), why: string[] = []; let score = (100 - m.eff) + Math.min(30, wrong * 8)
    if (wrong) why.push(`${m.n} 題錯 ${wrong} 題`)
    else why.push('練得還不夠，記憶正在變淡')
    if (scope.has(key) && ex) { score += 30; why.push(`在${ex.name}範圍內`) }
    if ((st.level[a.s] ?? 3) <= 2) { score += 10; why.push('你標記的弱科') }
    let base: Stuck['base'] = null
    if (a.s === '數學') for (const [from, reason] of (prereq as unknown as Record<string, [string, string][]>)[`${a.b}:${a.u}`] ?? []) {
      const [b, u] = from.split(':'), k = unitKey('數學', b, u), e = units.get(k)?.eff
      if (wrong && (e === undefined || e < 60)) { base = { key: k, why: reason }; break }
    }
    out.push({ key, s: a.s, skill, m, score, why, base })
  }
  return out.sort((a, b) => b.score - a.score)
}

/** 學科建模：每科的熟練度、練習覆蓋、最近成績 */
export function subjectModel(st: State, subjects: string[], now = Date.now()) {
  return subjects.map(s => {
    const l = st.attempts.filter(a => a.s === s), ms = [...byKey(l, a => a.k, now).values()], sc = st.scores.filter(x => x.s === s).sort((a, b) => a.date.localeCompare(b.date))
    return { s, n: l.length, acc: l.length ? Math.round(l.filter(a => a.ok).length / l.length * 100) : null, eff: ms.length ? Math.round(ms.reduce((a, m) => a + m.eff, 0) / ms.length) : null, skills: ms.length, score: sc.at(-1)?.score ?? null, prev: sc.at(-2)?.score ?? null, self: st.level[s] ?? null }
  })
}

const phi = (z: number) => { const t = 1 / (1 + 0.2316419 * Math.abs(z)), d = 0.3989423 * Math.exp(-z * z / 2), p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p }
/** PR 值：有填實際 PR 就用實際的；否則由平均與標準差估算；都沒有就是 null（不硬猜） */
export function prOf(s: Score): { pr: number; est: boolean } | null {
  if (s.pr) return { pr: s.pr, est: false }
  if (s.avg === undefined || !s.sd) return null
  return { pr: Math.max(1, Math.min(99, Math.floor(phi((s.score - s.avg) / s.sd) * 100 + 1e-4))), est: true }
}

export type Range = 'day' | 'week' | 'month'
export function report(st: Pick<State, 'attempts' | 'sessions'>, r: Range, now = Date.now()) {
  const n = { day: 1, week: 7, month: 30 }[r], end = new Date(now); end.setHours(24, 0, 0, 0)
  const from = new Date(end); from.setDate(from.getDate() - n); const pf = new Date(from); pf.setDate(pf.getDate() - n)
  const cut = (a: number, b: number) => { const at = st.attempts.filter(x => x.t >= a && x.t < b), ss = st.sessions.filter(x => x.t >= a && x.t < b); const ok = at.filter(a => a.ok).length; return { n: at.length, ok, acc: at.length ? Math.round(ok / at.length * 100) : null, min: Math.round(ss.reduce((p, s) => p + s.min, 0) + at.reduce((p, a) => p + a.ms, 0) / 60000), at } }
  const cur = cut(from.getTime(), end.getTime()), prev = cut(pf.getTime(), from.getTime())
  const days = Array.from({ length: n }, (_, i) => { const a = new Date(from); a.setDate(a.getDate() + i); const b = new Date(a); b.setDate(b.getDate() + 1); const c = cut(a.getTime(), b.getTime()); return { date: ymd(a), n: c.n, ok: c.ok, min: c.min } })
  const causes = [...CAUSES, '未標記'].map(c => ({ c, n: cur.at.filter(a => !a.ok && (a.cause ?? '未標記') === c).length }))
  return { cur, prev, days, causes, sec: Math.round(median(cur.at.map(a => a.ms)) / 1000) }
}
/** 連續學習天數（今天還沒讀也不會中斷） */
export function streak(st: Pick<State, 'attempts' | 'sessions'>, now = Date.now()) {
  const d = new Set([...st.attempts, ...st.sessions].map(x => ymd(x.t))); let n = 0, t = now
  if (!d.has(ymd(t))) t -= DAY
  while (d.has(ymd(t))) { n++; t -= DAY }
  return n
}

/** 學習側寫：由設定與紀錄推出來，沒資料的部分回 null，不編造 */
export function portrait(st: State, subjects: string[]) {
  const h = st.habits, hour = +h.start.split(':')[0]
  const rhythm = !h.set ? null : `${hour < 12 ? '晨光' : hour < 18 ? '午後' : '夜讀'}${h.focus <= 20 ? '短衝' : h.focus >= 45 ? '長跑' : '穩步'}型`
  const model = subjectModel(st, subjects)
  // 每科強度：實際紀錄優先（熟練度、成績），沒有才用自評
  const power = model.map(m => { const v = [m.eff !== null && m.n >= 5 ? m.eff : null, m.score].filter((x): x is number => x !== null); return { s: m.s, v: v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : m.self ? m.self * 20 - 10 : null, self: !v.length } })
  const known = power.filter(p => p.v !== null).sort((a, b) => b.v! - a.v!), ex = nextExam(st.exams)
  const wrong = st.attempts.filter(a => !a.ok), cc = careless(st.attempts).length
  return { rhythm, power, strong: known.filter(p => p.v! >= 65).slice(0, 2).map(p => p.s), weak: known.filter(p => p.v! < 60).slice(-2).reverse().map(p => p.s), exam: ex ? { name: ex.name, days: daysTo(ex.date) } : null, careless: wrong.length >= 5 ? Math.round(cc / wrong.length * 100) : null,
    done: [!!st.name && !!st.grade, h.set, st.scores.length > 0 || Object.keys(st.level).length > 0, st.exams.some(e => scopeKeys(e).length > 0)] }
}
