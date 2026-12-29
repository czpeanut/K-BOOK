'use client'
import { useEffect, useState } from 'react'

export type Q = { i: string; k: string; u: string; d: number; s: string; o: string[]; a: number; c: string; e?: string }
export type Skill = { k: string; n: string; c: number }
export type Unit = { id: string; t: string; ch: string; s: Skill[] }
export type Catalog = { source: string; total: number; subjects: Record<string, Record<string, Unit[]>> }
export type Scopes = { schools: Record<string, Record<string, string>>; slots: Record<string, Record<string, string[]>> }
export type Shard = { desc: Record<string, string>; questions: Q[] }

export const SLUG: Record<string, string> = { 數學: 'math', 國文: 'zh', 英語: 'en', 理化: 'sci', 生物: 'bio', 地科: 'earth', 歷史: 'hist', 地理: 'geo', 公民: 'civ', 物理: 'phy', 化學: 'chem' }
const JUNIOR = ['國文', '英語', '數學', '理化', '生物', '地科', '歷史', '地理', '公民'], SENIOR = ['國文', '英語', '數學', '物理', '化學', '生物', '地科', '歷史', '地理', '公民']
export const subjectsOf = (grade: number) => (grade >= 10 ? SENIOR : JUNIOR)
export const GRADES: [number, string][] = [[7, '國一'], [8, '國二'], [9, '國三'], [10, '高一'], [11, '高二'], [12, '高三']]
export const bookName = (b: string) => { const [g, s] = b.split('-'); return `${GRADES.find(x => x[0] === +g)?.[1] ?? g}${s === '1' ? '上' : '下'}` }
/** 單元顯示名稱：代號＋標題（有版本的把版本放後面） */
export const unitName = (u: Pick<Unit, 'id' | 't'>) => { const [p, c] = u.id.includes('/') ? u.id.split('/') : ['', u.id]; const code = /^[A-Z]{2}-/.test(c) || /^[EB]\d/.test(c) ? '' : c + ' '; return `${code}${u.t === c ? '' : u.t}`.trim() + (p ? `（${p}）` : '') }

const base = () => (globalThis as { __KBASE?: string }).__KBASE ?? ''
const cache = new Map<string, Promise<unknown>>()
function get<T>(f: string): Promise<T> {
  let p = cache.get(f)
  if (!p) { p = fetch(`${base()}/bank/${f}`).then(r => { if (!r.ok) throw new Error(`題庫檔讀取失敗（${r.status}）`); return r.json() }); p.catch(() => cache.delete(f)); cache.set(f, p) }
  return p as Promise<T>
}
export const loadCatalog = () => get<Catalog>('catalog.json')
export const loadScopes = () => get<Scopes>('scopes.json')
export const loadShard = (s: string, b: string) => get<Shard>(`${SLUG[s]}-${b}.json`)
/** 讀多個單元（代號 科目|冊|單元）的題目 */
export async function loadUnits(keys: string[]) {
  const by = new Map<string, Set<string>>()
  for (const k of keys) { const [s, b, u] = k.split('|'); const f = `${s}|${b}`; if (!by.has(f)) by.set(f, new Set()); by.get(f)!.add(u) }
  const desc: Record<string, string> = {}, qs: (Q & { subj: string; b: string })[] = []
  await Promise.all([...by].map(async ([f, us]) => { const [s, b] = f.split('|'), sh = await loadShard(s, b); Object.assign(desc, sh.desc); for (const q of sh.questions) if (us.has(q.u)) qs.push({ ...q, subj: s, b }) }))
  return { desc, qs }
}

export function useLoad<T>(f: () => Promise<T>, dep: unknown = 0) {
  const [r, set] = useState<{ data?: T; err?: string }>({})
  useEffect(() => { let on = true; set({}); f().then(d => on && set({ data: d }), e => on && set({ err: String(e.message ?? e) })); return () => { on = false } }, [dep]) // eslint-disable-line react-hooks/exhaustive-deps
  return r
}
export const useCatalog = () => useLoad(loadCatalog)
export const findUnit = (c: Catalog | undefined, key: string) => { const [s, b, u] = key.split('|'); return c?.subjects[s]?.[b]?.find(x => x.id === u) }

/** 歷屆範圍：先看該校，沒有就用全台同版本 */
export function inferScope(sc: Scopes, school: string, s: string, grade: number, sem: number, seq: number): { units: string[]; from: string } | null {
  const slot = `${s}|${grade}|${sem}|${seq}`, pub = sc.schools[school]?.[s] ?? ''
  const own = school && sc.slots[school]?.[slot]; if (own) return { units: own, from: `${school.split('|')[1]}歷屆段考卷` }
  for (const p of [pub, '', '翰林', '康軒', '南一']) { const u = sc.slots[`*${p}`]?.[slot]; if (u) return { units: u, from: `全台${p ? `${p}版` : ''}段考卷` } }
  return null
}
