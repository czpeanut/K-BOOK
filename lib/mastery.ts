import { DAY } from './date'
import type { Attempt } from './store'

// 熟練度：加權 BKT＋記憶保留。參數沿用 CODEXSTUDY（student-app lib/services/mastery），一律由作答紀錄重算，不累加。
const T = 0.08, G = 0.2, S = 0.1, L0 = 0.1
const WEIGHT = { target: 0.8, forge: 0.6, temper: 0.95, sweep: 0.95 }
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))

export type Mastery = { score: number; eff: number; n: number; right: number; last: number; status: 'weak' | 'learning' | 'mastered' }

export function compute(list: Attempt[], now = Date.now()): Mastery {
  let L = L0, stab = 2, right = 0, last = 0; const recent: number[] = []
  for (const a of [...list].sort((x, y) => x.t - y.t)) {
    const W = clamp(WEIGHT[a.m] * (0.7 + 0.15 * (a.d - 1)), 0, 1), R = a.ok ? 1 : 0
    const lc = (L * (1 - S)) / (L * (1 - S) + (1 - L) * G), lw = (L * S) / (L * S + (1 - L) * (1 - G))
    const o = L + W * ((R ? lc : lw) - L); L = clamp(o + (1 - o) * T * W, 0, 1)
    stab = clamp(stab * (a.ok ? 1.5 : 0.5), 1, 180); right += R; last = a.t; recent.push(R)
  }
  const score = Math.round(L * 100), eff = Math.round(L * 100 * Math.exp(-Math.max(0, now - last) / DAY / stab / 4))
  const r3 = recent.slice(-3)
  return { score, eff, n: list.length, right, last, status: score >= 80 && list.length >= 4 && r3.every(Boolean) ? 'mastered' : score < 40 ? 'weak' : 'learning' }
}

export function byKey(attempts: Attempt[], key: (a: Attempt) => string, now = Date.now()) {
  const g = new Map<string, Attempt[]>()
  for (const a of attempts) { const k = key(a); const l = g.get(k); if (l) l.push(a); else g.set(k, [a]) }
  return new Map([...g].map(([k, l]) => [k, compute(l, now)]))
}
/** 單元的唯一代號：科目|冊|單元 */
export const unitKey = (s: string, b: string, u: string) => `${s}|${b}|${u}`
export const STATUS = { weak: '需要補強', learning: '學習中', mastered: '已掌握' } as const
