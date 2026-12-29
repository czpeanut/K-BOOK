// 工程計算機：自己寫的運算式解析（不用 eval）。支援 + − × ÷ ^ ! % 括號、函數、常數、隱含乘法（2π、3sin30）。
export type Angle = 'deg' | 'rad'
const FN: Record<string, (x: number, a: Angle) => number> = {
  sin: (x, a) => Math.sin(rad(x, a)), cos: (x, a) => Math.cos(rad(x, a)), tan: (x, a) => { const c = Math.cos(rad(x, a)); if (Math.abs(c) < 1e-12) throw new Error('tan 在這個角度沒有定義'); return Math.sin(rad(x, a)) / c },
  asin: (x, a) => back(dom(Math.asin(x)), a), acos: (x, a) => back(dom(Math.acos(x)), a), atan: (x, a) => back(Math.atan(x), a),
  ln: x => dom(Math.log(pos(x))), log: x => dom(Math.log10(pos(x))), sqrt: x => dom(Math.sqrt(x)), cbrt: x => Math.cbrt(x), abs: Math.abs, exp: Math.exp,
}
const rad = (x: number, a: Angle) => (a === 'deg' ? x * Math.PI / 180 : x), back = (x: number, a: Angle) => (a === 'deg' ? x * 180 / Math.PI : x)
const dom = (x: number) => { if (Number.isNaN(x)) throw new Error('超出定義範圍'); return x }
const pos = (x: number) => { if (x <= 0) throw new Error('對數的真數要大於 0'); return x }

export function evaluate(src: string, angle: Angle = 'deg', ans = 0): number {
  const s = src.replace(/×/g, '*').replace(/÷/g, '/').replace(/[−–]/g, '-').replace(/π/g, 'pi').replace(/√/g, 'sqrt').replace(/²/g, '^2').replace(/³/g, '^3').replace(/\s+/g, '')
  const tk = s.match(/\d+\.?\d*(?:E[+-]?\d+)?|\.\d+|[A-Za-z]+|[-+*/^!%(),]/g) ?? []
  if (tk.join('') !== s) throw new Error('有看不懂的符號')
  if (!tk.length) throw new Error('請輸入算式')
  let i = 0
  const eat = (t: string) => tk[i] === t && (i++, true)
  const expr = (): number => { let x = term(); for (;;) { if (eat('+')) x += term(); else if (eat('-')) x -= term(); else return x } }
  const term = (): number => {
    let x = unary()
    for (;;) {
      if (eat('*')) x *= unary()
      else if (eat('/')) { const y = unary(); if (y === 0) throw new Error('不能除以 0'); x /= y }
      else if (i < tk.length && /^[\d.A-Za-z(]/.test(tk[i])) x *= power()
      else return x
    }
  }
  const unary = (): number => (eat('-') ? -unary() : eat('+') ? unary() : power())
  const power = (): number => { const b = post(); return eat('^') ? dom(b ** unary()) : b }
  const post = (): number => {
    let x = atom()
    for (;;) {
      if (eat('!')) { if (x < 0 || x > 170 || !Number.isInteger(x)) throw new Error('階乘只能用 0～170 的整數'); let r = 1; for (let k = 2; k <= x; k++) r *= k; x = r }
      else if (eat('%')) x /= 100
      else return x
    }
  }
  const atom = (): number => {
    const t = tk[i++]
    if (t === undefined) throw new Error('算式還沒寫完')
    if (/^[\d.]/.test(t)) return parseFloat(t)
    if (t === '(') { const x = expr(); if (!eat(')') && i < tk.length) throw new Error('括號沒有對上'); return x }
    if (t === 'pi') return Math.PI
    if (t === 'e') return Math.E
    if (t === 'Ans') return ans
    if (FN[t]) { if (eat('(')) { const x = expr(); if (!eat(')') && i < tk.length) throw new Error('括號沒有對上'); return FN[t](x, angle) } return FN[t](power(), angle) }
    throw new Error(`看不懂「${t}」`)
  }
  const x = expr()
  if (i < tk.length) throw new Error('算式有多餘的符號')
  if (!Number.isFinite(x)) throw new Error('數字太大')
  return Math.abs(x) < 1e-14 ? 0 : x
}
export const format = (x: number) => { const r = Number(x.toPrecision(12)); return Math.abs(r) >= 1e13 || (r !== 0 && Math.abs(r) < 1e-7) ? r.toExponential().replace('e+', '×10^').replace('e', '×10^') : String(r) }

/** 小數 → 最簡分數（分母 ≤ 10000），找不到就回 null */
export function toFraction(x: number): [number, number] | null {
  if (Number.isInteger(x)) return null
  let a = Math.floor(x), h0 = 1, h1 = a, k0 = 0, k1 = 1, f = x - a
  for (let n = 0; n < 24 && Math.abs(x - h1 / k1) > 1e-11 && f > 1e-12; n++) { const r = 1 / f; a = Math.floor(r); f = r - a; [h0, h1] = [h1, a * h1 + h0]; [k0, k1] = [k1, a * k1 + k0]; if (k1 > 10000) return null }
  return Math.abs(x - h1 / k1) < 1e-10 && k1 > 1 ? [h1, k1] : null
}
/** ax²＋bx＋c＝0（a 可以是 0） */
export function solveQuadratic(a: number, b: number, c: number): string {
  if (a === 0) return b === 0 ? (c === 0 ? '任何數都是解' : '無解') : `x = ${format(-c / b + 0)}`
  const D = b * b - 4 * a * c, m = -b / (2 * a) + 0
  if (D < 0) return `沒有實數解（判別式 ${format(D)}）；複數解 ${format(m)} ± ${format(Math.sqrt(-D) / Math.abs(2 * a))}i`
  if (D === 0) return `x = ${format(m)}（重根）`
  const r = Math.sqrt(D) / (2 * a); return `x = ${format(m + Math.abs(r))} 或 x = ${format(m - Math.abs(r))}（判別式 ${format(D)}）`
}
