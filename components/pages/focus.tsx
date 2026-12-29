'use client'
import { useEffect, useRef, useState } from 'react'
import { useCatalog } from '@/lib/bank'
import { nextExam, scopeKeys } from '@/lib/analysis'
import { getState, update, useStore } from '@/lib/store'
import { clock } from '@/lib/date'
import { Card, Empty, nameOf, takeGo, UnitPicker, useGo } from '../ui'

type Phase = 'focus' | 'brk' | 'long'
const NAME = { focus: '專注', brk: '短休息', long: '長休息' }, SAY = { focus: ['手機放遠一點，我們開始。', '先讀大標題，再看細節。', '讀完一頁，闔上書講一次重點。'], brk: ['站起來走一走，看看遠方。', '喝口水，肩膀放鬆。'], long: ['休息久一點，你值得。'] }

export default function Focus() {
  const s = useStore(), h = s.habits, cat = useCatalog(), go = useGo(), [units, setUnits] = useState<string[]>([]), [ph, setPh] = useState<Phase>('focus'), [n, setN] = useState(0), [left, setLeft] = useState(0), [on, setOn] = useState(false), [live, setLive] = useState(false), [sound, setSound] = useState(true)
  const end = useRef(0), ac = useRef<AudioContext | null>(null), base = (globalThis as { __KBASE?: string }).__KBASE ?? ''
  useEffect(() => { const g = takeGo(); if (g.length) setUnits(g) }, [])
  const len = (p: Phase) => h[p] * 60, ding = () => { if (!sound || !ac.current) return; const c = ac.current; [0, 0.25].forEach((d, i) => { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = i ? 880 : 660; g.gain.setValueAtTime(0.18, c.currentTime + d); g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + d + 0.7); o.connect(g).connect(c.destination); o.start(c.currentTime + d); o.stop(c.currentTime + d + 0.8) }) }
  const log = (min: number) => { if (min >= 1) update(o => ({ sessions: [...o.sessions, { t: Date.now(), s: units[0]?.split('|')[0] ?? '自由', units, min: Math.round(min) }] })) }
  const to = (p: Phase, run: boolean) => { setPh(p); setLeft(len(p)); end.current = Date.now() + len(p) * 1000; setOn(run) }
  const finish = () => { ding(); if (ph === 'focus') { log(h.focus); const k = n + 1; setN(k); to(k % h.rounds === 0 ? 'long' : 'brk', true) } else to('focus', false) }
  const fin = useRef(finish); fin.current = finish
  useEffect(() => { if (!on) return; const f = () => { const r = Math.max(0, Math.round((end.current - Date.now()) / 1000)); setLeft(r); if (!r) fin.current() }; const t = setInterval(f, 250); return () => clearInterval(t) }, [on, ph])
  useEffect(() => { if (!live) return; const t = document.title; document.title = `${clock(left)} ${NAME[ph]}｜K-BOOK`; return () => { document.title = t } }, [left, ph, live])
  const start = () => { ac.current ??= new AudioContext(); setLive(true); setN(0); to('focus', true) }
  const toggle = () => { if (on) setOn(false); else { end.current = Date.now() + left * 1000; setOn(true) } }
  const stop = () => { if (ph === 'focus') log((len('focus') - left) / 60); setOn(false); setLive(false) }
  if (!live) { const sk = scopeKeys(nextExam(s.exams)), subs = [...new Set(sk.map(k => k.split('|')[0]))]; return <div className="stack">
    {subs.length > 0 && <Card title="月考範圍"><div className="chips">{subs.map(x => { const ks = sk.filter(k => k.startsWith(x + '|')); return <button key={x} type="button" aria-pressed={ks.length === units.length && ks.every(k => units.includes(k))} onClick={() => setUnits(ks)}>{x}</button> })}</div></Card>}
    <Card title="這次要讀什麼"><UnitPicker grade={s.grade || 7} value={units} onChange={setUnits} /></Card>
    <div className="dock"><p>{units.length ? `${units.length} 個單元` : '不選也可以，記成自由讀書'}・專注 {h.focus} 分、休息 {h.brk} 分</p><button className="btn red" onClick={start}>開始專注</button></div></div> }
  const pct = 1 - left / len(ph), said = SAY[ph][n % SAY[ph].length], R = 128, today = getState().sessions.filter(x => new Date(x.t).toDateString() === new Date().toDateString())
  return <div className={`focus ${ph}`}>
    <div className="dial"><svg viewBox="0 0 300 300" aria-hidden><circle cx={150} cy={150} r={R} /><circle cx={150} cy={150} r={R} className="p" strokeDasharray={2 * Math.PI * R} strokeDashoffset={2 * Math.PI * R * (1 - pct)} transform="rotate(-90 150 150)" /></svg><div role="timer"><span>{NAME[ph]}</span><b>{clock(left)}</b><span>{on ? '' : pct > 0 ? '已暫停' : '準備好就開始'}</span></div></div>
    <img src={`${base}/guide/${ph === 'focus' ? 'think' : 'cheer'}.webp`} alt="" width={480} height={560} />
    <div className="fside"><p className="say">{said}</p><p className="toms" aria-label={`完成 ${n} 顆番茄`}>{Array.from({ length: h.rounds }, (_, i) => <i key={i} data-on={i < (n % h.rounds || (n && ph === 'long' ? h.rounds : 0))} />)}</p>
      <div className="row"><button className="btn red" onClick={toggle}>{on ? '暫停' : '繼續'}</button><button className="btn ghost" onClick={() => (ph === 'focus' ? stop() : to('focus', true))}>{ph === 'focus' ? '結束' : '跳過休息'}</button><button className="btn ghost" aria-pressed={sound} onClick={() => setSound(!sound)}>{sound ? '提示音：開' : '提示音：關'}</button></div>
      {units.length > 0 && <ul className="dots">{units.slice(0, 8).map(u => <li key={u}>{nameOf(cat.data, u)}</li>)}</ul>}
      <p className="note">今天專注 {today.reduce((a, x) => a + x.min, 0)} 分鐘。</p>{n > 0 && units.length > 0 && <button className="btn navy small" onClick={() => { stop(); go('/study/practice', units) }}>讀完了，來練習這個範圍</button>}</div>
    {!h.set && <Empty action={<button className="link" onClick={() => go('/setup/habits')}>調整番茄鐘</button>}>目前用預設的 25／5。</Empty>}
  </div>
}
