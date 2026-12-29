import type { Mode } from './store'

// 靶向卷 → 淬鍊 → 再淬鍊（純函式引擎，畫面只負責顯示）
//   靶向卷：一次一題；答對難度＋1、答錯難度−1，用最少的題數找出弱點
//   淬鍊：每個答錯的題型，連續答對 2 題才算過，題目由易到難
//   再淬鍊：過關的題型混合再考一次，難度更高；八成以上才通過
export type Item = { i: string; k: string; d: number }
export type Stage = Extract<Mode, 'target' | 'forge' | 'temper'>
export type Log = { q: string; k: string; d: number; ok: boolean; stage: Stage }
const LEN = 8, FORGE_MAX = 6

export class Run<T extends Item> {
  stage: Stage | 'done' = 'target'; level: number; log: Log[] = []; missed: string[] = []; now: T | null = null
  forge: { k: string; streak: number; n: number; d: number }[] = []; private temper: string[] = []; private temperN = 0
  private used = new Set<string>(); private by = new Map<string, T[]>()

  constructor(pool: T[], private o: { mastery: (k: string) => number | null; seen?: Set<string>; start?: number; rnd?: () => number }) {
    for (const q of pool) { const l = this.by.get(q.k); if (l) l.push(q); else this.by.set(q.k, [q]) }
    this.level = o.start ?? 2; this.next()
  }
  private rnd() { return (this.o.rnd ?? Math.random)() }
  private take(k: string, d: number) {
    const l = (this.by.get(k) ?? []).filter(q => !this.used.has(q.i)); if (!l.length) return null
    const cost = (q: T) => Math.abs(q.d - d) * 2 + (this.o.seen?.has(q.i) ? 1 : 0) + this.rnd() * 0.5
    let best = l[0], c = Infinity; for (const q of l) { const x = cost(q); if (x < c) { c = x; best = q } }
    this.used.add(best.i); return best
  }
  /** 先挑還沒考過、熟練度低的題型；沒有紀錄的視為 45 分（比已知弱點晚、比已熟練早） */
  private pickSkill() {
    const count = new Map<string, number>(); for (const l of this.log) count.set(l.k, (count.get(l.k) ?? 0) + 1)
    let best: string | null = null, c = Infinity
    for (const [k, l] of this.by) {
      if (!l.some(q => !this.used.has(q.i))) continue
      const near = Math.min(...l.filter(q => !this.used.has(q.i)).map(q => Math.abs(q.d - this.level)))
      const x = (this.o.mastery(k) ?? 45) + (count.get(k) ?? 0) * 60 + near * 14 + this.rnd() * 22; if (x < c) { c = x; best = k }
    }
    return best
  }

  next(): T | null {
    if (this.stage === 'target') {
      const k = this.log.length < LEN ? this.pickSkill() : null, q = k ? this.take(k, this.level) : null
      if (q) return (this.now = q)
      this.missed = [...new Set(this.log.filter(l => !l.ok).map(l => l.k))]
      this.forge = this.missed.map(k => ({ k, streak: 0, n: 0, d: Math.max(1, Math.min(...this.log.filter(l => l.k === k).map(l => l.d)) - 1) }))
      this.stage = 'forge'
    }
    if (this.stage === 'forge') {
      for (const f of this.forge) if (f.streak < 2 && f.n < FORGE_MAX) { const q = this.take(f.k, f.d); if (q) return (this.now = q); f.n = FORGE_MAX }
      const rest = [...new Set(this.log.filter(l => l.ok && !this.missed.includes(l.k)).map(l => l.k))].sort((a, b) => (this.o.mastery(a) ?? 45) - (this.o.mastery(b) ?? 45))
      this.temper = [...this.missed, ...rest].slice(0, Math.max(5, Math.min(8, this.missed.length + 2))).sort(() => this.rnd() - 0.5); this.temperN = this.temper.length
      this.stage = 'temper'
    }
    if (this.stage === 'temper') {
      while (this.temper.length) { const k = this.temper.shift()!, q = this.take(k, Math.min(4, Math.max(...this.log.filter(l => l.k === k).map(l => l.d)) + 1)); if (q) return (this.now = q) }
      this.stage = 'done'
    }
    return (this.now = null)
  }
  answer(ok: boolean) {
    const q = this.now; if (!q || this.stage === 'done') return
    this.log.push({ q: q.i, k: q.k, d: q.d, ok, stage: this.stage })
    if (this.stage === 'target') this.level = Math.max(1, Math.min(4, this.level + (ok ? 1 : -1)))
    if (this.stage === 'forge') { const f = this.forge.find(x => x.k === q.k); if (f) { f.n++; f.streak = ok ? f.streak + 1 : 0; f.d = Math.max(1, Math.min(4, f.d + (ok ? 1 : -1))) } }
  }
  get progress() {
    if (this.stage === 'target') return { at: this.log.length + 1, of: LEN }
    if (this.stage === 'forge') return { at: this.forge.filter(f => f.streak >= 2 || f.n >= FORGE_MAX).length + 1, of: this.forge.length }
    return { at: this.temperN - this.temper.length, of: this.temperN }
  }
  get result() {
    const of = (s: Stage) => { const l = this.log.filter(x => x.stage === s); return { n: l.length, ok: l.filter(x => x.ok).length } }
    const t = of('temper')
    return { target: of('target'), forge: of('forge'), temper: t, pass: t.n > 0 && t.ok / t.n >= 0.8, left: [...new Set(this.log.filter(l => l.stage === 'temper' && !l.ok).map(l => l.k))], top: Math.max(0, ...this.log.filter(l => l.ok).map(l => l.d)) }
  }
}
