'use client'
import { useEffect, useRef, useState } from 'react'
import type { Score } from '@/lib/store'
import { md } from '@/lib/date'

/** 橫條：單一數列、單一顏色，數字直接標在旁邊 */
export function Bars({ rows, max, unit }: { rows: { k: string; v: number; sub?: string }[]; max?: number; unit: string }) {
  const m = max ?? Math.max(1, ...rows.map(r => r.v))
  return <ul className="bars">{rows.map(r => <li key={r.k} title={`${r.k}：${r.v}${unit}${r.sub ? `（${r.sub}）` : ''}`}><span>{r.k}</span><div><i style={{ width: `${r.v / m * 100}%` }} /></div><b>{r.v}{unit}</b>{r.sub && <small>{r.sub}</small>}</li>)}</ul>
}
export function DayBars({ days }: { days: { date: string; n: number; ok: number; min: number }[] }) {
  const m = Math.max(5, ...days.map(d => d.n)), [on, set] = useState<number | null>(null), d = on !== null ? days[on] : null, every = days.length > 10 ? 7 : 1
  return <div className="daybars"><p className="read">{d ? `${md(d.date)}：${d.n} 題，答對 ${d.ok} 題，${d.min} 分鐘` : `最多一天 ${Math.max(...days.map(x => x.n))} 題`}</p>
    <div onMouseLeave={() => set(null)}>{days.map((x, i) => <button key={x.date} type="button" data-on={i === on} aria-label={`${md(x.date)} ${x.n} 題`} onMouseEnter={() => set(i)} onFocus={() => set(i)} onClick={() => set(i)}><i style={{ height: `${x.n / m * 100}%` }} /></button>)}</div>
    <footer>{days.map((x, i) => <span key={x.date}>{(days.length - 1 - i) % every === 0 ? `${+x.date.slice(5, 7)}/${+x.date.slice(8)}` : ''}</span>)}</footer></div>
}
/** 成績走勢：自己的分數（實線）＋平均（灰虛線），同一條 0–100 軸 */
export function ScoreLine({ scores }: { scores: Score[] }) {
  const box = useRef<HTMLDivElement>(null), [w, setW] = useState(640), [on, set] = useState<number | null>(null), H = 220, L = 34, R = 26, T = 18, B = 34
  useEffect(() => { const ro = new ResizeObserver(() => box.current && setW(box.current.clientWidth)); ro.observe(box.current!); return () => ro.disconnect() }, [])
  const n = scores.length, x = (i: number) => (n === 1 ? (L + w - R) / 2 : L + 14 + (w - L - R - 28) * i / (n - 1)), y = (v: number) => T + (H - T - B) * (1 - v / 100), avg = scores.map((s, i) => [i, s.avg] as const).filter((a): a is readonly [number, number] => a[1] !== undefined), cur = scores[on ?? n - 1], many = Math.ceil(n / Math.max(1, Math.floor((w - 60) / 64)))
  return <div className="line" ref={box}><p className="read">{cur && `${cur.exam}（${md(cur.date)}）：${cur.score} 分${cur.avg !== undefined ? `，平均 ${cur.avg}` : ''}`}</p>
    <svg width={w} height={H} role="img" aria-label={`成績走勢：${scores.map(s => `${s.exam} ${s.score} 分`).join('、')}`} onMouseLeave={() => set(null)} onMouseMove={e => { const px = e.clientX - e.currentTarget.getBoundingClientRect().left; let b = 0; scores.forEach((_, i) => { if (Math.abs(x(i) - px) < Math.abs(x(b) - px)) b = i }); set(b) }}>
      {[0, 60, 100].map(v => <g key={v}><line x1={L} x2={w - R} y1={y(v)} y2={y(v)} className="gridl" /><text x={L - 8} y={y(v) + 4} textAnchor="end">{v}</text></g>)}
      {on !== null && <line x1={x(on)} x2={x(on)} y1={T} y2={H - B} className="cross" />}
      <polyline points={avg.map(([i, v]) => `${x(i)},${y(v)}`).join(' ')} className="avg" /><polyline points={scores.map((s, i) => `${x(i)},${y(s.score)}`).join(' ')} className="own" />
      {avg.map(([i, v]) => <circle key={i} cx={x(i)} cy={y(v)} r={3} className="adot" />)}{scores.map((s, i) => <circle key={s.id} cx={x(i)} cy={y(s.score)} r={on === i ? 7 : 5} className="odot" />)}
      {scores.map((s, i) => i % many === 0 && <text key={s.id} x={x(i)} y={H - 12} textAnchor="middle">{+s.date.slice(5, 7)}/{+s.date.slice(8)}</text>)}
    </svg>{avg.length > 0 && <p className="legend"><i className="k1" />我的分數<i className="k2" />平均</p>}</div>
}
