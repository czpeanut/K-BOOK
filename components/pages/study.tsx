'use client'
import { useEffect, useRef, useState } from 'react'
import { loadUnits, subjectsOf, useCatalog } from '@/lib/bank'
import { Run, type Stage } from '@/lib/adaptive'
import { nextExam, report, scopeKeys, stuckPoints } from '@/lib/analysis'
import { byKey, unitKey } from '@/lib/mastery'
import { getState, useStore } from '@/lib/store'
import { daysTo } from '@/lib/date'
import Question, { type BankQ } from '../Question'
import MathText from '../MathText'
import { Card, Chips, Empty, nameOf, skillName, takeGo, UnitPicker, useGo, Wait, Petals } from '../ui'

const STAGE: Record<Stage, [string, string]> = { target: ['靶向卷', '答對就變難，答錯就變簡單，找出你真正的程度'], forge: ['淬鍊', '每個答錯的題型，連對 2 題才算過關'], temper: ['再淬鍊', '混在一起再考一次，難度更高，八成以上才通過'] }
const seen = () => new Set(getState().attempts.slice(-800).map(a => a.q))
const Src = () => { const { data } = useCatalog(); return data ? <p className="cite">題庫：OLE-QS，共 {data.total.toLocaleString()} 題可線上批改的單選題，每題附出處。</p> : null }

/** 選範圍：月考範圍優先，也可以自己挑 */
function Setup({ units, setUnits, start, label, busy, err }: { units: string[]; setUnits: (u: string[]) => void; start: () => void; label: string; busy: boolean; err: string }) {
  const s = useStore(), cat = useCatalog(), ex = nextExam(s.exams), sk = scopeKeys(ex), subs = subjectsOf(s.grade || 7).filter(x => sk.some(k => k.startsWith(x + '|')))
  return <div className="stack">
    {ex && subs.length > 0 && <Card title={`${ex.name}範圍`} note={daysTo(ex.date) ? `還有 ${daysTo(ex.date)} 天` : '就是今天'}><div className="chips">{subs.map(x => { const ks = sk.filter(k => k.startsWith(x + '|')), on = ks.length === units.length && ks.every(k => units.includes(k)); return <button key={x} type="button" aria-pressed={on} onClick={() => setUnits(on ? [] : ks)}>{x}（{ks.length} 單元）</button> })}</div></Card>}
    <Card title="自己選範圍" note={s.grade ? undefined : '還沒設定年級，先顯示國一'}><UnitPicker grade={s.grade || 7} value={units} onChange={setUnits} /></Card>
    <div className="dock"><p>{units.length ? `已選 ${units.length} 個單元：${units.slice(0, 2).map(u => nameOf(cat.data, u)).join('、')}${units.length > 2 ? '…' : ''}` : '選一個範圍就能開始'}</p>{units.length > 0 && <button className="btn ghost small" onClick={() => setUnits([])}>清除</button>}<button className="btn red" disabled={!units.length || busy} onClick={start}>{busy ? '準備題目…' : label}</button></div>
    {err && <p className="err" role="alert">{err}</p>}<Src />
  </div>
}

export function Practice() {
  const st = useStore(), cat = useCatalog(), go = useGo(), [units, setUnits] = useState<string[]>([]), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const run = useRef<Run<BankQ> | null>(null), desc = useRef<Record<string, string>>({}), [, tick] = useState(0), [gate, setGate] = useState<Stage | null>(null), keyOf = useRef(new Map<string, string>())
  useEffect(() => { const g = takeGo(); if (g.length) setUnits(g) }, [])
  const start = async () => {
    setBusy(true); setErr('')
    try {
      const d = await loadUnits(units); if (d.qs.length < 8) throw new Error('這個範圍可線上批改的題目太少，再多選幾個單元。')
      const m = byKey(getState().attempts, a => a.k), lv = units.map(u => { const l = getState().attempts.filter(a => unitKey(a.s, a.b, a.u) === u); return l.length ? byKey(l, () => 'x').get('x')!.eff : 45 }), avg = lv.reduce((a, b) => a + b, 0) / lv.length
      desc.current = d.desc; keyOf.current = new Map(d.qs.map(q => [q.k, unitKey(q.subj, q.b, q.u)]))
      run.current = new Run(d.qs, { mastery: k => m.get(k)?.eff ?? null, seen: seen(), start: avg >= 75 ? 3 : avg < 30 ? 1 : 2 }); setGate('target')
    } catch (e) { setErr((e as Error).message) }
    setBusy(false)
  }
  const r = run.current, nm = (k: string) => skillName(cat.data, keyOf.current.get(k) ?? '', k)
  if (!r) return <Setup {...{ units, setUnits, start, busy, err }} label="開始靶向卷" />
  const steps = <ol className="stages">{(Object.keys(STAGE) as Stage[]).map((x, i) => { const at = ['target', 'forge', 'temper', 'done'].indexOf(r.stage); return <li key={x} data-s={i < at ? 'done' : i === at ? 'now' : ''}><b>{STAGE[x][0]}</b>{i === at && !gate && <span>{Math.min(r.progress.at, r.progress.of)}／{r.progress.of}{x === 'forge' ? ' 題型' : ''}</span>}</li> })}</ol>
  if (r.stage === 'done') {
    const x = r.result, day = report(st, 'day'), wk = report(st, 'week'), stuck = stuckPoints(st).slice(0, 3), top = [...wk.causes].filter(c => c.c !== '未標記').sort((a, b) => b.n - a.n)[0]
    return <div className="stack">{steps}{x.pass && <Petals />}
      <Card tone="navy" title={x.pass ? '通過再淬鍊！' : '這次先到這裡'}><p className="big">{x.pass ? `${r.missed.length ? `${r.missed.length} 個弱點都打通了，` : ''}最高答對難度 ${x.top}。` : x.left.length ? `還有 ${x.left.length} 個題型不穩：${x.left.map(nm).join('、')}` : '題目不足，換個範圍再挑戰。'}</p>
        <div className="stats"><div><span>靶向卷</span><b>{x.target.ok}<i>／{x.target.n}</i></b></div><div><span>淬鍊</span><b>{x.forge.n ? x.forge.ok : '免'}{x.forge.n > 0 && <i>／{x.forge.n}</i>}</b></div><div><span>再淬鍊</span><b>{x.temper.ok}<i>／{x.temper.n}</i></b></div></div></Card>
      <div className="grid2"><Card title="今日報告"><p>今天做了 <b>{day.cur.n}</b> 題，答對率 <b>{day.cur.acc ?? 0}%</b>，學習 <b>{day.cur.min}</b> 分鐘。{day.prev.n > 0 && day.cur.acc !== null && day.prev.acc !== null && `昨天是 ${day.prev.acc}%。`}</p><button className="btn ghost small" onClick={() => go('/insight/history')}>看完整歷程</button></Card>
        <Card title="本週建議"><ul className="dots">{stuck.map(y => <li key={y.skill}>{y.base ? <>先補 <b>{nameOf(cat.data, y.base.key)}</b>，再練 <b>{skillName(cat.data, y.key, y.skill)}</b></> : <>再練一次 <b>{y.s} {skillName(cat.data, y.key, y.skill)}</b>（熟練度 {y.m.eff}）</>}</li>)}{top?.n > 0 && <li>本週最常見的錯因是「{top.c}」，共 {top.n} 題。</li>}{!stuck.length && <li>目前沒有卡點，可以往下一個單元前進。</li>}</ul><button className="btn ghost small" onClick={() => go('/insight/stuck')}>看所有卡點</button></Card></div>
      <div className="row"><button className="btn red" onClick={() => { run.current = null; void start() }}>同範圍再來一份</button><button className="btn ghost" onClick={() => { run.current = null; setUnits([]); tick(n => n + 1) }}>換範圍</button></div></div>
  }
  if (gate) return <div className="stack">{steps}<Card tone="navy" title={STAGE[gate][0]}><p className="big">{STAGE[gate][1]}。</p>
    {gate === 'forge' && <ul className="tips">{r.forge.map(f => <li key={f.k}><b>{nm(f.k)}</b>{desc.current[f.k] && <MathText>{desc.current[f.k]}</MathText>}</li>)}</ul>}
    {gate === 'temper' && !r.missed.length && <p>靶向卷全對，不用淬鍊，直接挑戰最後一關。</p>}
    <button className="btn red" autoFocus onClick={() => setGate(null)}>{gate === 'target' ? '出第一題' : '開始'}</button></Card></div>
  const q = r.now!
  return <div className="stack">{steps}{r.stage === 'forge' && <p className="note">正在淬鍊：{nm(q.k)}（連對 {r.forge.find(f => f.k === q.k)?.streak ?? 0}／2）</p>}
    <Card><Question key={q.i} q={q} mode={r.stage as Stage} desc={desc.current[q.k]} skill={nm(q.k)} onDone={ok => { const was = r.stage; r.answer(ok); r.next(); if (r.stage !== was && r.stage !== 'done') setGate(r.stage); tick(n => n + 1); scrollTo({ top: 0 }) }} /></Card>
    <button className="link" onClick={() => { run.current = null; tick(n => n + 1) }}>結束這次練習（已作答的會保留）</button></div>
}

type Tile = { k: string; key: string; s?: 'ok' | 'mine' }
export function Sweep() {
  const cat = useCatalog(), go = useGo(), [units, setUnits] = useState<string[]>([]), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [tiles, setTiles] = useState<Tile[]>([]), [on, setOn] = useState<number | null>(null)
  const pool = useRef<BankQ[]>([]), desc = useRef<Record<string, string>>({}), q = useRef<BankQ | null>(null)
  useEffect(() => { const g = takeGo(); if (g.length) return setUnits(g); const s = getState(), k = scopeKeys(nextExam(s.exams)), first = k[0]?.split('|')[0]; setUnits(k.filter(x => x.startsWith(first + '|'))) }, [])
  const start = async () => {
    setBusy(true); setErr('')
    try {
      const d = await loadUnits(units), m = byKey(getState().attempts, a => a.k), ks = new Map(d.qs.map(x => [x.k, unitKey(x.subj, x.b, x.u)]))
      if (ks.size < 3) throw new Error('這個範圍的題型太少，再多選幾個單元。')
      // 危險的先埋：已知弱點 → 沒練過 → 很久沒碰；同單元分散
      const risk = [...ks].map(([k, key]) => ({ k, key, r: (m.has(k) ? 100 - m.get(k)!.eff : 58) + Math.random() * 25 })).sort((a, b) => b.r - a.r), cnt = new Map<string, number>()
      const picked = risk.map(x => { const n = cnt.get(x.key) ?? 0; cnt.set(x.key, n + 1); return { ...x, r: x.r - n * 22 } }).sort((a, b) => b.r - a.r).slice(0, Math.min(16, ks.size))
      pool.current = d.qs; desc.current = d.desc; setTiles(picked.sort(() => Math.random() - 0.5).map(({ k, key }) => ({ k, key }))); setOn(null)
    } catch (e) { setErr((e as Error).message) }
    setBusy(false)
  }
  if (!tiles.length) return <Setup {...{ units, setUnits, start, busy, err }} label="開始掃雷" />
  const nm = (t: Tile) => skillName(cat.data, t.key, t.k), ok = tiles.filter(t => t.s === 'ok').length, mine = tiles.filter(t => t.s === 'mine'), end = ok + mine.length === tiles.length
  const open = (i: number) => { const sn = seen(), l = pool.current.filter(x => x.k === tiles[i].k), hard = l.filter(x => !sn.has(x.i)); const c = (hard.length ? hard : l).sort((a, b) => b.d - a.d); q.current = c[Math.floor(Math.random() * Math.min(3, c.length))]; setOn(i) }
  return <div className="stack">
    <Card tone="navy" title={end ? (mine.length ? `還有 ${mine.length} 顆地雷` : '全部拆除！') : '點一格，拆一顆'} note={`拆除 ${ok}・踩到 ${mine.length}・剩 ${tiles.length - ok - mine.length}`}>
      <div className="mines">{tiles.map((t, i) => <button key={t.k} type="button" data-s={t.s} data-now={i === on} disabled={!!t.s || on !== null} onClick={() => open(i)}><b>{t.s === 'ok' ? '✿' : t.s === 'mine' ? '✕' : i + 1}</b><span>{t.s || i === on ? nm(t) : '未探測'}</span></button>)}</div>
      {end && <>{!mine.length && <Petals />}<p className="big">{mine.length ? '這些題型考前一定要再看一次：' : '這個範圍很穩，放心去考吧！'}</p>{mine.length > 0 && <ul className="dots">{mine.map(t => <li key={t.k}><b>{nm(t)}</b>（{nameOf(cat.data, t.key)}）</li>)}</ul>}
        <div className="row">{mine.length > 0 && <button className="btn red" onClick={() => go('/study/practice', [...new Set(mine.map(t => t.key))])}>針對地雷練習</button>}<button className="btn ghost" onClick={start}>重新布雷</button><button className="btn ghost" onClick={() => setTiles([])}>換範圍</button></div></>}
    </Card>
    {on !== null && q.current && <Card><Question key={q.current.i} q={q.current} mode="sweep" limit={90} desc={desc.current[q.current.k]} skill={nm(tiles[on])} nextLabel="回到地雷區" onDone={r => { setTiles(tiles.map((t, i) => (i === on ? { ...t, s: r ? 'ok' : 'mine' } : t))); setOn(null); scrollTo({ top: 0 }) }} /></Card>}
    {!end && on === null && <Chips label="操作" items={[['x', '換範圍']] as const} value={null} onPick={() => setTiles([])} />}
    {!tiles.length && <Empty>選好範圍再開始。</Empty>}
  </div>
}
