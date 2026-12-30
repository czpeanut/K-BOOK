'use client'
import { useEffect, useId, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { bookName, findUnit, subjectsOf, unitName, useCatalog, type Catalog } from '@/lib/bank'
import { unitKey } from '@/lib/mastery'

export function Card({ title, note, children, tone, className = '' }: { title?: ReactNode; note?: ReactNode; children: ReactNode; tone?: 'navy' | 'pink'; className?: string }) {
  return <section className={`card ${tone ?? ''} ${className}`}>{title && <header><h2>{title}</h2>{note && <span className="note">{note}</span>}</header>}{children}</section>
}
export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) { return <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label> }
export function Chips<T extends string | number>({ items, value, onPick, label }: { items: readonly (readonly [T, string])[]; value: T | null; onPick: (v: T) => void; label: string }) {
  return <div className="chips" role="group" aria-label={label}>{items.map(([v, t]) => <button key={v} type="button" aria-pressed={v === value} onClick={() => onPick(v)}>{t}</button>)}</div>
}
export function Meter({ v, label }: { v: number | null; label: string }) { return <div className="meter" role="img" aria-label={`${label} ${v ?? '沒有資料'}`}><i style={{ width: `${v ?? 0}%` }} data-l={v === null ? '' : v < 40 ? 'low' : v < 70 ? 'mid' : 'high'} /></div> }
export function Empty({ children, action }: { children: ReactNode; action?: ReactNode }) { return <div className="empty"><p>{children}</p>{action}</div> }
export function Wait({ err }: { err?: string }) { return err ? <p className="err" role="alert">{err}</p> : <p className="wait" role="status">讀取中…</p> }
/** 二段式刪除按鈕（不用瀏覽器的 confirm） */
export function Danger({ children, ask = '確定刪除？', onYes }: { children: ReactNode; ask?: string; onYes: () => void }) {
  const [on, set] = useState(false); useEffect(() => { if (!on) return; const t = setTimeout(() => set(false), 3500); return () => clearTimeout(t) }, [on])
  return <button type="button" className={`btn small ${on ? 'red' : 'ghost'}`} onClick={() => { if (on) { set(false); onYes() } else set(true) }}>{on ? ask : children}</button>
}

const GO = 'kbook.go'
/** 帶著範圍跳到練習／讀書／掃雷 */
export function useGo() { const r = useRouter(); return (href: string, units?: string[]) => { try { if (units) sessionStorage.setItem(GO, JSON.stringify(units)); else sessionStorage.removeItem(GO) } catch { /* 沒有 sessionStorage 就讓學生自己選 */ } r.push(href) } }
export const takeGo = (): string[] => { try { const s = sessionStorage.getItem(GO); sessionStorage.removeItem(GO); return s ? JSON.parse(s) : [] } catch { return [] } }

export const nameOf = (c: Catalog | undefined, key: string) => { const u = findUnit(c, key), [s, b, id] = key.split('|'); return u ? `${bookName(b)} ${unitName(u)}` : `${s} ${id}` }
export const skillName = (c: Catalog | undefined, key: string, k: string) => findUnit(c, key)?.s.find(x => x.k === k)?.n ?? nameOf(c, key)

/** 單元選擇器：科目 → 冊 → 單元（依章分組）。value 是「科目|冊|單元」陣列 */
export function UnitPicker({ grade, value, onChange, subject, lock }: { grade: number; value: string[]; onChange: (v: string[]) => void; subject?: string; lock?: boolean }) {
  const { data, err } = useCatalog(), subs = subjectsOf(grade || 7), id = useId()
  const [s0, setS] = useState(subject ?? value[0]?.split('|')[0] ?? '數學'), s = lock && subject ? subject : s0
  const books = Object.keys(data?.subjects[s] ?? {}).filter(b => (grade >= 10 ? +b.split('-')[0] >= 10 : +b.split('-')[0] <= 9)).sort((a, b) => parseInt(a) * 10 + +a.slice(-1) - parseInt(b) * 10 - +b.slice(-1))
  const month = new Date().getMonth() + 1, want = `${grade || 7}-${month >= 2 && month <= 7 ? 2 : 1}`
  const [b0, setB] = useState<string | null>(value[0]?.split('|')[1] ?? null), b = b0 && books.includes(b0) ? b0 : books.includes(want) ? want : books[0]
  const pubs = [...new Set((data?.subjects[s]?.[b] ?? []).map(u => u.id.includes('/') ? u.id.split('/')[0] : ''))].filter(Boolean), [p0, setP] = useState<string | null>(null)
  const had = value.find(k => k.startsWith(`${s}|${b}|`))?.split('|')[2], pub = pubs.length ? (p0 && pubs.includes(p0) ? p0 : had?.includes('/') ? had.split('/')[0] : pubs[0]) : null
  if (!data) return <Wait err={err} />
  const units = (data.subjects[s]?.[b] ?? []).filter(u => !pub || u.id.startsWith(pub + '/')), chs = [...new Set(units.map(u => u.ch))], on = new Set(value)
  const flip = (ks: string[]) => { const all = ks.every(k => on.has(k)); onChange(all ? value.filter(k => !ks.includes(k)) : [...new Set([...value, ...ks])]) }
  return <div className="picker">
    {!lock && <Chips label="科目" items={subs.filter(x => data.subjects[x]).map(x => [x, x] as const)} value={s} onPick={v => { setS(v); setB(null); setP(null) }} />}
    <div className="row"><Field label="冊別"><select value={b ?? ''} onChange={e => setB(e.target.value)}>{books.map(x => <option key={x} value={x}>{bookName(x)}</option>)}</select></Field>
      {pub && <Field label="版本"><select value={pub} onChange={e => setP(e.target.value)}>{pubs.map(x => <option key={x}>{x}</option>)}</select></Field>}</div>
    <div className="units">{chs.map((ch, i) => { const us = units.filter(u => u.ch === ch), ks = us.map(u => unitKey(s, b, u.id)); return <fieldset key={ch + i}>
      <legend>{ch || '單元'}<button type="button" className="link" onClick={() => flip(ks)}>{ks.every(k => on.has(k)) ? '取消' : '全選'}</button></legend>
      {us.map((u, j) => <label key={u.id} className="check"><input id={`${id}${i}-${j}`} type="checkbox" checked={on.has(ks[j])} onChange={() => flip([ks[j]])} /><span>{unitName({ ...u, id: u.id.split('/').pop()! })}</span><small>{u.s.reduce((a, x) => a + x.c, 0)} 題</small></label>)}
    </fieldset> })}</div>
    {!units.length && <p className="note">這一冊沒有可用的題目。</p>}
  </div>
}

/** 過關時落下的花瓣 */
export const Petals = () => <div className="fall" aria-hidden>{Array.from({ length: 34 }, (_, i) => <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i * 53) % 900}ms`, ['--x' as string]: `${((i * 71) % 160) - 80}px`, ['--r' as string]: `${200 + (i * 97) % 500}deg` }} />)}</div>
