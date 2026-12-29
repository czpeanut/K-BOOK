'use client'
import { useEffect, useRef, useState } from 'react'
import MathText from './MathText'
import { CAUSES } from '@/lib/analysis'
import { update, type Mode } from '@/lib/store'
import type { Q } from '@/lib/bank'

export type BankQ = Q & { subj: string; b: string }
const L = 'ABCDE'
/** 一次一題：作答 → 對錯 → 答錯標原因 → 下一題。作答紀錄直接寫進學情 */
export default function Question({ q, mode, desc, skill, limit, onDone, nextLabel = '下一題' }: { q: BankQ; mode: Mode; desc?: string; skill: string; limit?: number; onDone: (ok: boolean) => void; nextLabel?: string }) {
  const [pick, setPick] = useState<number | null>(null), [cause, setCause] = useState<string>(), [left, setLeft] = useState(limit ?? 0)
  const t0 = useRef(Date.now()), stamp = useRef(0), box = useRef<HTMLDivElement>(null), done = pick !== null, ok = pick === q.a
  const answer = (i: number) => {
    if (stamp.current) return
    const t = stamp.current = Date.now(); setPick(i); if (i < 0) setCause('時間不夠')
    update(s => ({ attempts: [...s.attempts, { t, q: q.i, k: q.k, u: q.u, s: q.subj, b: q.b, d: q.d, ok: i === q.a, ms: Math.min(600_000, t - t0.current), m: mode, ...(i < 0 ? { cause: '時間不夠' } : {}) }] }))
  }
  const mark = (c: string) => { setCause(c); update(s => ({ attempts: s.attempts.map(a => (a.t === stamp.current && a.q === q.i ? { ...a, cause: c } : a)) })) }
  const act = useRef({ answer, onDone, done, ok }); act.current = { answer, onDone, done, ok }
  useEffect(() => { box.current?.focus({ preventScroll: true }) }, [])
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if ((e.target as HTMLElement).closest('input,textarea,select,button')) return; const c = act.current, i = '12345'.indexOf(e.key) >= 0 && e.key ? '12345'.indexOf(e.key) : L.indexOf(e.key.toUpperCase()); if (!c.done && e.key.length === 1 && i >= 0 && i < q.o.length) c.answer(i); else if (c.done && e.key === 'Enter') c.onDone(c.ok) }
    addEventListener('keydown', f); return () => removeEventListener('keydown', f)
  }, [q.o.length])
  useEffect(() => { if (!limit || done) return; const t = setInterval(() => { const r = limit - Math.floor((Date.now() - t0.current) / 1000); setLeft(Math.max(0, r)); if (r <= 0) act.current.answer(-1) }, 250); return () => clearInterval(t) }, [limit, done])
  return <div className="q" ref={box} tabIndex={-1}>
    <div className="qhead"><span className="tag">{q.subj}</span><span>{skill}</span><span className="diff" aria-label={`難度 ${q.d}`}>{[1, 2, 3, 4].map(i => <i key={i} data-on={i <= q.d} />)}</span>{!!limit && <b className={left <= 10 && !done ? 'timer hot' : 'timer'}>{left} 秒</b>}</div>
    <div className="stem"><MathText block>{q.s}</MathText></div>
    <div className="opts">{q.o.map((o, i) => <button key={i} type="button" disabled={done} data-r={done ? (i === q.a ? 'ok' : i === pick ? 'no' : 'off') : ''} onClick={() => answer(i)}><b>{L[i]}</b><MathText>{o}</MathText>{done && i === q.a && <em>正解</em>}{done && i === pick && !ok && <em>你的答案</em>}</button>)}</div>
    {done && <div className={`after ${ok ? 'good' : 'bad'}`} role="status">
      <h3>{ok ? '答對了！' : pick! < 0 ? `時間到，答案是 ${L[q.a]}` : `答案是 ${L[q.a]}`}</h3>
      {q.e && <MathText block>{q.e}</MathText>}
      {!ok && desc && <p className="tip"><b>這題在考：</b><MathText>{desc}</MathText></p>}
      {!ok && <div><p>是哪裡出錯？</p><div className="chips">{CAUSES.map(c => <button key={c} type="button" aria-pressed={cause === c} onClick={() => mark(c)}>{c}</button>)}</div></div>}
      <button type="button" className="btn red" onClick={() => onDone(ok)}>{nextLabel}</button>
    </div>}
    <p className="cite">出處：{q.c}　題號 {q.i}</p>
  </div>
}
