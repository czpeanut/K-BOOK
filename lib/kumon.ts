// 公文式數學：由淺入深的級別，每張 10 題。答對 9 題以上，而且在標準時間內，才升級。
export type Sum = { q: string; a: string }      // q 是 LaTeX，a 是標準答案（用鍵盤輸入的寫法）
type R = (a: number, b: number) => number
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a))
const frac = (n: number, d: number) => { const g = gcd(n, d) || 1, s = d < 0 ? -1 : 1; n = n / g * s; d = d / g * s; return d === 1 ? String(n) : `${n}/${d}` }
const tf = (n: number, d: number) => (n < 0 ? '-' : '') + `\\frac{${Math.abs(n)}}{${d}}`
const p = (n: number) => (n < 0 ? `(${n})` : `${n}`)
const nz = (r: R, a: number, b: number) => { let x = 0; while (!x) x = r(a, b); return x }
/** 多項式：係數由高次到常數 → 文字（LaTeX 與輸入法相同：x^2+3x-4） */
export const poly = (c: number[]) => { let s = ''; c.forEach((k, i) => { const e = c.length - 1 - i; if (!k) return; s += (k < 0 ? '-' : s ? '+' : '') + (Math.abs(k) === 1 && e ? '' : Math.abs(k)) + (e ? 'x' + (e > 1 ? `^${e}` : '') : '') }); return s || '0' }

export const LEVELS: { name: string; sec: number; keys?: string; gen: (r: R) => Sum }[] = [
  { name: '兩位數加減', sec: 60, gen: r => { const a = r(12, 89), b = r(11, 89); return r(0, 1) ? { q: `${a}+${b}`, a: `${a + b}` } : { q: `${Math.max(a, b)}-${Math.min(a, b)}`, a: `${Math.abs(a - b)}` } } },
  { name: '九九與除法', sec: 45, gen: r => { const a = r(3, 9), b = r(3, 12); return r(0, 1) ? { q: `${a}\\times${b}`, a: `${a * b}` } : { q: `${a * b}\\div${a}`, a: `${b}` } } },
  { name: '兩位數乘法', sec: 120, gen: r => { const a = r(12, 49), b = r(11, 29); return { q: `${a}\\times${b}`, a: `${a * b}` } } },
  { name: '四則混合', sec: 110, gen: r => { const a = r(10, 50), b = r(2, 9), c = r(2, 9), d = r(2, 9); return r(0, 1) ? { q: `${a}+${b}\\times${c}`, a: `${a + b * c}` } : { q: `(${a}-${b})\\times${d}`, a: `${(a - b) * d}` } } },
  { name: '分數加減', sec: 180, keys: '/', gen: r => { const b = r(2, 9), d = r(2, 9), a = r(1, b - 1), c = r(1, d - 1), s = r(0, 1) && a * d > c * b ? -1 : 1; return { q: `${tf(a, b)}${s > 0 ? '+' : '-'}${tf(c, d)}`, a: frac(a * d + s * c * b, b * d) } } },
  { name: '分數乘除', sec: 160, keys: '/', gen: r => { const a = r(1, 9), b = r(2, 9), c = r(1, 9), d = r(2, 9); return r(0, 1) ? { q: `${tf(a, b)}\\times${tf(c, d)}`, a: frac(a * c, b * d) } : { q: `${tf(a, b)}\\div${tf(c, d)}`, a: frac(a * d, b * c) } } },
  { name: '正負數加減', sec: 70, keys: '-', gen: r => { const a = nz(r, -30, 30), b = nz(r, -30, 30); return r(0, 1) ? { q: `${p(a)}+${p(b)}`, a: `${a + b}` } : { q: `${p(a)}-${p(b)}`, a: `${a - b}` } } },
  { name: '正負數乘除', sec: 70, keys: '-', gen: r => { const a = nz(r, -12, 12), b = nz(r, -12, 12); return r(0, 1) ? { q: `${p(a)}\\times${p(b)}`, a: `${a * b}` } : { q: `${p(a * b)}\\div${p(a)}`, a: `${b}` } } },
  { name: '乘方運算', sec: 80, keys: '-', gen: r => { const a = r(2, 5), n = r(2, 3), b = r(1, 20); return [{ q: `(-${a})^${n}+${b}`, a: `${(-a) ** n + b}` }, { q: `-${a}^${n}+${b}`, a: `${-(a ** n) + b}` }][r(0, 1)] } },
  { name: '化簡一次式', sec: 130, keys: '-+x', gen: r => { const a = nz(r, -7, 7), b = nz(r, -9, 9), c = nz(r, -7, 7), d = nz(r, -9, 9), k = r(2, 5); return r(0, 1) ? { q: `(${poly([a, b])})+(${poly([c, d])})`, a: poly([a + c, b + d]) } : { q: `${k}(${poly([a, b])})-(${poly([c, d])})`, a: poly([k * a - c, k * b - d]) } } },
  { name: '一元一次方程式', sec: 170, keys: '-', gen: r => { const x = nz(r, -9, 9), a = r(2, 8), c = nz(r, -6, 6), b = nz(r, -20, 20); const k = a === c ? c + 1 : c; if (!k) return { q: `${poly([a, b])}=${a * x + b}`, a: `${x}` }; return { q: `${poly([a, b])}=${poly([k, a * x + b - k * x])}`, a: `${x}` } } },
  { name: '乘法公式', sec: 170, keys: '-+x^', gen: r => { const a = r(1, 9), b = r(2, 4), s = r(0, 1) ? 1 : -1; return r(0, 2) ? { q: `(${poly([b, s * a])})^2`, a: poly([b * b, 2 * s * a * b, a * a]) } : { q: `(${poly([b, a])})(${poly([b, -a])})`, a: poly([b * b, 0, -a * a]) } } },
  { name: '因式分解求根', sec: 200, keys: '-,', gen: r => { const m = nz(r, -9, 9); let n = nz(r, -9, 9); if (n === m) n = m === 9 ? 8 : m + 1; if (!n) n = 1 === m ? 2 : 1; const [a, b] = [m, n].sort((x, y) => x - y); return { q: `${poly([1, -(a + b), a * b])}=0`, a: `${a},${b}` } } },
]
export function sheet(lv: number, rnd = Math.random, n = 10): Sum[] {
  const r: R = (a, b) => a + Math.floor(rnd() * (b - a + 1)), out: Sum[] = []
  for (let g = 0; out.length < n && g < 500; g++) { const s = LEVELS[lv].gen(r); if (!out.some(o => o.q === s.q)) out.push(s) }
  return out
}
/** 比對答案：忽略空白；分數要最簡；根的順序不拘；多項式的項可以換順序 */
export function check(input: string, a: string) {
  const c = (s: string) => s.replace(/\s/g, '').replace(/[−－]/g, '-').replace(/，/g, ',').replace(/^\+/, '')
  const x = c(input), y = c(a); if (x === y) return true
  if (y.includes(',')) return x.split(',').sort().join() === y.split(',').sort().join()
  if (y.includes('x')) { const t = (s: string) => (s.match(/[+-]?[^+-]+/g) ?? []).map(m => m.replace(/^\+/, '')).sort().join(); return t(x) === t(y) }
  return false
}
