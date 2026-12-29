'use client'
import { useEffect, useRef, useState } from 'react'
import { evaluate, format, solveQuadratic, toFraction, type Angle } from '@/lib/calc'
import { Card, Chips, Field } from '../ui'

const KEYS = [['sin(', 'cos(', 'tan(', '(', ')'], ['asin(', 'acos(', 'atan(', '^', '√('], ['log(', 'ln(', 'π', 'e', '!'], ['7', '8', '9', '÷', '⌫'], ['4', '5', '6', '×', 'AC'], ['1', '2', '3', '−', 'Ans'], ['0', '.', '%', '+', '=']]
const SHOW: Record<string, string> = { 'sin(': 'sin', 'cos(': 'cos', 'tan(': 'tan', 'asin(': 'sin⁻¹', 'acos(': 'cos⁻¹', 'atan(': 'tan⁻¹', 'log(': 'log', 'ln(': 'ln', '√(': '√', '^': 'xʸ', '!': 'n!' }
const ARIA: Record<string, string> = { '⌫': '刪除一格', AC: '全部清除', '^': '次方', '√(': '根號', '!': '階乘', '=': '等於' }

export default function Calculator() {
  const [src, setSrc] = useState(''), [ang, setAng] = useState<Angle>('deg'), [ans, setAns] = useState(0), [out, setOut] = useState<{ v?: number; e?: string }>({}), [log, setLog] = useState<{ s: string; v: number }[]>([]), [q, setQ] = useState(['1', '-5', '6']), inp = useRef<HTMLInputElement>(null)
  useEffect(() => { inp.current?.focus({ preventScroll: true }) }, [])
  const run = () => { try { const v = evaluate(src, ang, ans); setOut({ v }); setAns(v); setLog(l => [{ s: src, v }, ...l].slice(0, 12)) } catch (e) { setOut({ e: (e as Error).message }) } }
  const press = (k: string) => {
    if (k === '=') return run()
    if (k === 'AC') { setSrc(''); return setOut({}) }
    const el = inp.current, a = el?.selectionStart ?? src.length, b = el?.selectionEnd ?? a
    const [s, at] = k === '⌫' ? (() => { const m = a === b ? src.slice(0, a).match(/(?:a?(?:sin|cos|tan)|log|ln|√)\($|Ans$/)?.[0].length ?? 1 : 0; const i = Math.max(0, a - m); return [src.slice(0, i) + src.slice(b), i] as const })() : [src.slice(0, a) + k + src.slice(b), a + k.length] as const
    setSrc(s); requestAnimationFrame(() => el?.setSelectionRange(at, at))
  }
  const f = out.v !== undefined ? toFraction(out.v) : null, [a, b, c] = q.map(Number), good = q.every(x => x.trim() !== '' && !Number.isNaN(Number(x)))
  return <div className="two"><Card className="calc">
    <div className="row between"><Chips label="角度單位" items={[['deg', '角度 DEG'], ['rad', '弳度 RAD']] as const} value={ang} onPick={setAng} /></div>
    <div className="lcd"><input ref={inp} value={src} aria-label="算式" inputMode="none" spellCheck={false} autoComplete="off" placeholder="輸入算式" onChange={e => setSrc(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') run() }} />
      <output aria-live="polite">{out.e ? <span className="err">{out.e}</span> : out.v !== undefined ? <>{f && <small>{f[0]}／{f[1]} =</small>} {format(out.v)}</> : '0'}</output></div>
    <div className="keys">{KEYS.flat().map(k => <button key={k} type="button" aria-label={ARIA[k]} data-k={/^[\d.]$/.test(k) ? 'n' : k === '=' ? 'eq' : /^[÷×−+]$/.test(k) ? 'op' : 'fn'} onClick={() => press(k)}>{SHOW[k] ?? k}</button>)}</div>
  </Card><div className="stack">
    <Card title="解方程式" note="ax² + bx + c = 0"><div className="row">{['a', 'b', 'c'].map((n, i) => <Field key={n} label={n}><input inputMode="text" value={q[i]} onChange={e => setQ(q.map((x, j) => (j === i ? e.target.value : x)))} /></Field>)}</div><p className="big">{good ? solveQuadratic(a, b, c) : '三格都要填數字'}</p><p className="note">a 填 0 就是一次方程式。</p></Card>
    <Card title="計算紀錄">{log.length ? <ul className="log">{log.map((x, i) => <li key={i}><button type="button" onClick={() => setSrc(x.s)}>{x.s}</button><b>{format(x.v)}</b></li>)}</ul> : <p className="note">算過的會留在這裡，點一下可以再用。</p>}</Card></div></div>
}
