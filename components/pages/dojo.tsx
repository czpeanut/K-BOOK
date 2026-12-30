'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { check, LEVELS, sheet, type Sum } from '@/lib/kumon'
import { WORDS, type Word } from '@/lib/words'
import { update, useStore } from '@/lib/store'
import { clock } from '@/lib/date'
import { Card, Chips, Empty, Petals } from '../ui'
import MathText from '../MathText'

export function Kumon() {
  const s = useStore(), [lv, setLv] = useState(Math.min(s.kumon.lv, LEVELS.length - 1)), [sum, setSum] = useState<Sum[]>([]), [i, setI] = useState(0), [inp, setInp] = useState(''), [res, setRes] = useState<{ a: string; ok: boolean }[]>([]), [sec, setSec] = useState(0), t0 = useRef(0), L = LEVELS[lv], playing = sum.length > 0 && i < sum.length
  useEffect(() => { if (!playing) return; const t = setInterval(() => setSec(Math.floor((Date.now() - t0.current) / 1000)), 250); return () => clearInterval(t) }, [playing])
  const start = (n = lv) => { setLv(n); setSum(sheet(n)); setI(0); setRes([]); setInp(''); setSec(0); t0.current = Date.now() }
  const enter = () => {
    if (!inp.trim() || !playing) return
    const r = [...res, { a: inp, ok: check(inp, sum[i].a) }]; setRes(r); setInp(''); setI(i + 1)
    if (i + 1 === sum.length) { const t = Math.round((Date.now() - t0.current) / 1000), ok = r.filter(x => x.ok).length; setSec(t); update(o => ({ kumon: { lv: ok >= 9 && t <= L.sec && lv === o.kumon.lv ? Math.min(LEVELS.length - 1, lv + 1) : o.kumon.lv, logs: [...o.kumon.logs, { t: Date.now(), lv, sec: t, ok, n: 10 }].slice(-500) } })) }
  }
  const press = useRef((k: string) => { void k }); press.current = k => { if (k === '⌫') setInp(inp.slice(0, -1)); else if (k === '✓') enter(); else if (inp.length < 24) setInp(inp + k) }
  useEffect(() => { if (!playing) return; const f = (e: KeyboardEvent) => { if (e.ctrlKey || e.metaKey) return; const k = e.key === 'Enter' ? '✓' : e.key === 'Backspace' ? '⌫' : e.key; if (/^[\d\-+x^/,✓⌫]$/.test(k)) { e.preventDefault(); press.current(k) } }; addEventListener('keydown', f); return () => removeEventListener('keydown', f) }, [playing])
  if (playing) return <Card className="kumon"><div className="row between"><b>第 {lv + 1} 級　{L.name}</b><span className={sec > L.sec ? 'timer hot' : 'timer'}>{clock(sec)}／{clock(L.sec)}</span></div><div className="pips">{sum.map((_, j) => <i key={j} data-s={j < i ? (res[j].ok ? 'ok' : 'no') : j === i ? 'now' : ''} />)}</div>
    <div className="sum"><MathText>{`$${sum[i].q}${sum[i].q.includes('=') ? '' : '='}$`}</MathText></div><output className="typed" aria-live="polite">{inp || <span>{lv === 12 ? '兩個根，用逗號隔開' : '輸入答案'}</span>}</output>
    <div className="pad">{[...'789456123', '0', ...(L.keys ?? ''), '⌫', '✓'].map(k => <button key={k} type="button" data-go={k === '✓'} aria-label={k === '✓' ? '送出' : k === '⌫' ? '刪除' : k} onClick={() => press.current(k)}>{k === '✓' ? '送出' : k}</button>)}</div></Card>
  const ok = res.filter(x => x.ok).length, up = ok >= 9 && sec <= L.sec, done = sum.length > 0
  return <div className="stack">
    {done && up && <Petals />}{done && <Card tone="navy" title={up ? (lv + 1 < LEVELS.length ? `過關！第 ${lv + 2} 級解鎖` : '全部級別完成！') : '再練一張'}><p className="big">答對 {ok}／10，用時 {clock(sec)}。{up ? '又快又準！' : ok < 9 ? '先求全對，再求快。' : `差 ${sec - L.sec} 秒就達標。`}</p>
      {ok < 10 && <ul className="wrong">{sum.map((x, j) => !res[j].ok && <li key={j}><MathText>{`$${x.q}$`}</MathText><span>你寫 {res[j].a}，答案是 <b><MathText>{`$${x.a}$`}</MathText></b></span></li>)}</ul>}
      <div className="row"><button className="btn red" onClick={() => start(up ? Math.min(LEVELS.length - 1, lv + 1) : lv)}>{up && lv + 1 < LEVELS.length ? '挑戰下一級' : '再來一張'}</button></div></Card>}
    <Card title="選擇級別" note="10 題對 9 題，並在標準時間內完成就升級"><ol className="ladder">{LEVELS.map((x, j) => { const best = s.kumon.logs.filter(l => l.lv === j && l.ok >= 9).sort((a, b) => a.sec - b.sec)[0], open = j <= s.kumon.lv; return <li key={x.name} data-s={j < s.kumon.lv ? 'done' : j === s.kumon.lv ? 'now' : 'lock'}><button type="button" disabled={!open} onClick={() => start(j)}><b>{j + 1}</b><span>{x.name}<small>{open ? `標準 ${clock(x.sec)}${best ? `・最佳 ${clock(best.sec)}` : ''}` : '通過前一級解鎖'}</small></span></button></li> })}</ol>
      <p className="note">已經會的可以直接 <button className="link" onClick={() => update(o => ({ kumon: { ...o.kumon, lv: Math.min(LEVELS.length - 1, o.kumon.lv + 1) } }))}>跳到下一級</button>。</p></Card></div>
}

type Fall = { w: Word; x: number; y: number; r: number; id: number }
export function WordGame() {
  const s = useStore(), [l, setL] = useState(s.grade >= 10 ? 3 : s.grade >= 8 ? 2 : 1), [on, setOn] = useState(false), [ask, setAsk] = useState<Word | null>(null), [fall, setFall] = useState<Fall[]>([]), [life, setLife] = useState(5), [score, setScore] = useState(0), [combo, setCombo] = useState(0), [flash, setFlash] = useState<{ w: Word; ok: boolean } | null>(null), [miss, setMiss] = useState<Word[]>([])
  const g = useRef({ y: 0, speed: 0, lock: false, n: 0, life: 5, score: 0, combo: 0 }), list = useMemo(() => WORDS.filter(w => w.l === l), [l]), box = s.words.box, known = list.filter(w => (box[w.w] ?? 0) >= 3).length
  const deal = () => {
    const b = getBox(), r = [...list].sort((a, c) => (b[a.w] ?? 0) - (b[c.w] ?? 0) + (Math.random() - 0.5) * 2.6), w = r[0].w === ask?.w ? r[1] : r[0]
    const others = list.filter(x => x.w !== w.w && x.z !== w.z).sort((a, c) => (c.p === w.p ? 1 : 0) - (a.p === w.p ? 1 : 0) + (Math.random() - 0.5) * 1.6).slice(0, 3)
    const cols = [12, 37, 62, 87].sort(() => Math.random() - 0.5); g.current.y = 0; g.current.lock = false; g.current.n++; setAsk(w); setFlash(null)
    setFall([w, ...others].map((x, i) => ({ w: x, x: cols[i], y: Math.random() * 9, r: Math.random() * 6, id: g.current.n * 10 + i })))
  }
  const getBox = () => box
  const settle = (ok: boolean) => {
    const c = g.current; if (c.lock || !ask) return; c.lock = true
    update(o => ({ words: { ...o.words, box: { ...o.words.box, [ask.w]: ok ? Math.min(5, (o.words.box[ask.w] ?? 0) + 1) : 0 } } })); setFlash({ w: ask, ok })
    if (ok) { c.combo++; c.score += 10 + Math.min(20, c.combo * 2); c.speed = Math.min(24, c.speed + 0.35) } else { c.combo = 0; c.life--; setMiss(m => m.some(x => x.w === ask.w) ? m : [...m, ask]) }
    setCombo(c.combo); setScore(c.score); setLife(c.life)
    setTimeout(() => { if (c.life <= 0) { setOn(false); update(o => ({ words: { ...o.words, best: Math.max(o.words.best, c.score) } })) } else next.current() }, ok ? 420 : 1500)
  }
  const next = useRef(deal); next.current = deal; const st = useRef(settle); st.current = settle
  const start = () => { Object.assign(g.current, { speed: 9 + l, life: 5, score: 0, combo: 0 }); setLife(5); setScore(0); setCombo(0); setMiss([]); setOn(true); deal() }
  useEffect(() => { if (!on) return; let raf = 0, last = performance.now(); const f = (t: number) => { raf = requestAnimationFrame(f); const c = g.current, dt = Math.min(0.1, (t - last) / 1000); last = t; if (c.lock) return; c.y += c.speed * dt; field.current?.style.setProperty('--y', String(c.y)); if (c.y > 74) st.current(false) }; raf = requestAnimationFrame(f); return () => cancelAnimationFrame(raf) }, [on])
  useEffect(() => { if (!on) return; const f = (e: KeyboardEvent) => { const i = '1234'.indexOf(e.key); if (i < 0 || !e.key) return; const x = [...fall].sort((a, b) => a.x - b.x)[i]; if (x) st.current(x.w.w === ask?.w) }; addEventListener('keydown', f); return () => removeEventListener('keydown', f) }, [on, fall, ask])
  const field = useRef<HTMLDivElement>(null)
  if (on && ask) return <div className="wgame"><div className="row between"><span aria-label={`剩 ${life} 次機會`} className="lives">{'✿'.repeat(life)}<i>{'✿'.repeat(5 - life)}</i></span><b>{score} 分</b><span>{combo > 1 ? `連對 ${combo}` : ''}</span></div>
    <div className="target" aria-live="polite"><b>{ask.z}</b></div>
    <div className="garden" ref={field}>{[...fall].sort((a, b) => a.x - b.x).map((f, i) => <button key={f.id} type="button" style={{ left: `${f.x}%`, top: `calc((var(--y, 0) + ${f.y}) * 1%)`, animationDelay: `-${f.r}s` }} data-r={flash ? (f.w.w === flash.w.w ? 'ok' : 'off') : ''} onClick={() => settle(f.w.w === ask.w)}><small>{i + 1}</small>{f.w.w}</button>)}</div>
    <p className="note">點對的英文，或按鍵盤 1 到 4。{flash && !flash.ok && <b>　{flash.w.z} = {flash.w.w}</b>}</p></div>
  return <div className="stack">{miss.length > 0 || score > 0 ? <Card tone="navy" title={`${score} 分${score > 0 && score >= s.words.best ? '，新紀錄！' : ''}`}>{miss.length ? <><p>再記一次這些字：</p><ul className="dict">{miss.map(w => <li key={w.w}><b>{w.w}</b><span>{w.z}</span></li>)}</ul></> : <p>沒有漏掉任何一個字！</p>}</Card> : null}
    <Card title="單字花雨" note={`最高 ${s.words.best} 分`}><Chips label="程度" items={[[1, '國中常用'], [2, '國中進階'], [3, '高中常見']] as const} value={l} onPick={setL} /><p>上面出現中文，花瓣上是英文。落地前點到對的那一片。答錯或漏接會少一朵花，五朵用完就結束。</p><p className="note">這一級 {list.length} 個字，已熟記 {known} 個；答錯的字會更常出現。</p>{list.length ? <button className="btn red" onClick={start}>開始</button> : <Empty>沒有單字</Empty>}</Card></div>
}
