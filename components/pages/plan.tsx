'use client'
import { useState } from 'react'
import { bookName, findUnit, useCatalog } from '@/lib/bank'
import { nextExam, scopeKeys } from '@/lib/analysis'
import { byKey, unitKey } from '@/lib/mastery'
import { googleLink, makePlan, toIcs, type PlanUnit } from '@/lib/plan'
import { GOOGLE_CLIENT_ID, syncGoogle } from '@/lib/gcal'
import { update, useStore } from '@/lib/store'
import { addDays, daysTo, md, parse, ymd } from '@/lib/date'
import { Card, Chips, Danger, Empty, Field, nameOf, useGo, Wait } from '../ui'

type Kind = 'exam' | 'cap' | 'gsat'
const NAME = { exam: '月考計畫', cap: '會考計畫', gsat: '學測計畫' }
const KIND = { read: '讀書', practice: '練習', sweep: '掃雷', review: '複習' }
const GSAT = ['國文', '英語', '數學', '物理', '化學', '生物', '地科', '歷史', '地理', '公民'], CAP = ['國文', '英語', '數學', '理化', '生物', '地科', '歷史', '地理', '公民']
/** 116 年學測為 1/22–24；會考官方日期尚未確認，用五月第三個週六估計。日期都可以改 */
const guessDate = (k: Kind) => {
  const t = ymd(Date.now()), y = +t.slice(0, 4), third = (yy: number, m: number) => { const d = new Date(yy, m, 1); return ymd(new Date(yy, m, 1 + ((6 - d.getDay() + 7) % 7) + 14)) }
  if (k === 'gsat') return t <= '2027-01-22' ? '2027-01-22' : third(+t.slice(5, 7) >= 2 ? y + 1 : y, 0)
  return third(y, 4) >= t ? third(y, 4) : third(y + 1, 4)
}

export default function Plan() {
  const s = useStore(), go = useGo(), cat = useCatalog(), today = ymd(Date.now()), ex = nextExam(s.exams)
  const [k, setK] = useState<Kind>('exam'), [date, setDate] = useState({ cap: guessDate('cap'), gsat: guessDate('gsat') }), [pick, setPick] = useState<Record<string, string[]>>({ cap: CAP, gsat: GSAT.slice(0, 3) }), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false), [week, setWeek] = useState(0)
  if (!cat.data) return <Wait err={cat.err} />
  const c = cat.data, um = byKey(s.attempts, a => unitKey(a.s, a.b, a.u)), all = s.plans[k] ?? []
  const weak = (key: string, sub: string) => { const m = um.get(key); return m ? 100 - m.eff : s.level[sub] ? 110 - s.level[sub] * 20 : 55 }
  const build = () => {
    const d = k === 'exam' ? ex?.date : date[k]; if (!d) return
    const keys = k === 'exam' ? scopeKeys(ex) : pick[k].flatMap(x => Object.entries(c.subjects[x] ?? {}).filter(([b]) => (k === 'cap' ? +b[0] >= 7 && b.length === 3 : b.length === 4) && +b.split('-')[0] <= Math.max(s.grade || 9, k === 'cap' ? 7 : 10)).flatMap(([b, us]) => {
      // 大考計畫一章排一次：取每章第一個單元代表；國文、社會各版本內容重疊，只用一個版本
      const pub = us.find(u => u.id.includes('/'))?.id.split('/')[0], seen = new Set<string>(); return us.filter(u => !pub || u.id.startsWith(pub + '/')).filter(u => { const h = u.ch || u.t; if (seen.has(h)) return false; seen.add(h); return true }).map(u => unitKey(x, b, u.id)) }))
    const units: PlanUnit[] = keys.map(key => { const [x, b] = key.split('|'), u = findUnit(c, key); return { key, s: x, name: k === 'exam' ? nameOf(c, key) : `${bookName(b)} ${u?.ch || u?.t || ''}`, weak: weak(key, x) } })
    const out = makePlan(units, d, s.habits, today); setWeek(0)
    if (!out.length) return setMsg(daysTo(d, today) <= 0 ? '考試日期已經到了，沒有可以排的日子。' : '考前沒有勾選的讀書日，先到「讀書習慣」調整。')
    setMsg(`排好了 ${out.length} 個時段，到 ${md(out.at(-1)!.date)} 為止。`); update(o => ({ plans: { ...o.plans, [k]: out } }))
  }
  const days = [...new Set(all.map(b => b.date))], w0 = days.length ? addDays(days[0], -((parse(days[0]).getDay() + 6) % 7)) : today, weeks = days.length ? Math.floor(daysTo(days.at(-1)!, w0) / 7) + 1 : 0, view = all.filter(b => b.date >= addDays(w0, week * 7) && b.date < addDays(w0, week * 7 + 7)), done = all.filter(b => b.done).length, future = all.filter(b => b.date >= today && !b.done)
  const act = { read: '/study/focus', practice: '/study/practice', sweep: '/study/sweep', review: '/study/practice' } as const
  const ics = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([toIcs(future, `K-BOOK ${NAME[k]}`)], { type: 'text/calendar' })); a.download = `kbook-${k}.ics`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000) }
  return <div className="stack">
    <Chips label="計畫" items={(Object.keys(NAME) as Kind[]).map(x => [x, NAME[x]] as const)} value={k} onPick={x => { setK(x); setMsg(''); setWeek(0) }} />
    <Card title={all.length ? '重新排計畫' : `排一份${NAME[k]}`}>
      {k === 'exam' ? ex ? scopeKeys(ex).length ? <p><b>{ex.name}</b>・{md(ex.date)}，還有 {daysTo(ex.date)} 天・範圍 {scopeKeys(ex).length} 個單元</p> : <Empty action={<button className="btn navy small" onClick={() => go('/setup/exam')}>去設定範圍</button>}>{ex.name}還沒有範圍。</Empty> : <Empty action={<button className="btn navy small" onClick={() => go('/setup/exam')}>去設定月考</button>}>還沒有下一場月考。</Empty>
        : <><Field label="考試日期" hint={k === 'gsat' ? '116 年學測為 1 月 22 日到 24 日' : '預估日期，請以官方公告為準'}><input type="date" min={today} value={date[k]} onChange={e => e.target.value && setDate({ ...date, [k]: e.target.value })} /></Field><p className="label">科目</p><div className="chips">{(k === 'cap' ? CAP : GSAT).map(x => <button key={x} type="button" aria-pressed={pick[k].includes(x)} onClick={() => setPick({ ...pick, [k]: pick[k].includes(x) ? pick[k].filter(y => y !== x) : [...pick[k], x] })}>{x}</button>)}</div></>}
      <p className="note">每天 {s.habits.start} 開始、最多 {s.habits.daily} 分鐘，每段 {s.habits.focus} 分鐘。弱的單元多排一次，考前兩天留給掃雷。{k !== 'exam' && '一次先排 12 週。'}</p>
      <button className="btn red" disabled={k === 'exam' ? !scopeKeys(ex).length : !pick[k].length} onClick={build}>{all.length ? '重新產生（會取代目前的）' : '產生計畫'}</button>{msg && <p role="status" className="note">{msg}</p>}
    </Card>
    {all.length > 0 && <>
      <Card title="放進 Google 行事曆" note={`${future.length} 個還沒完成的時段`}><div className="row">
        {GOOGLE_CLIENT_ID && <button className="btn navy" disabled={busy || !future.length} onClick={async () => { setBusy(true); try { const n = await syncGoogle(future, i => setMsg(`同步中 ${i}／${future.length}`)); setMsg(`${n} 個時段已寫進你的 Google 行事曆`) } catch (e) { setMsg((e as Error).message) } setBusy(false) }}>直接同步</button>}
        <button className="btn navy" disabled={!future.length} onClick={ics}>下載 .ics 檔</button></div><p className="note">在電腦開啟 <a href="https://calendar.google.com/calendar/r/settings/export" target="_blank" rel="noreferrer">Google 行事曆的匯入頁</a>，選剛下載的檔案就完成；也可以按下面每一段的「加入」。</p></Card>
      <Card title={NAME[k]} note={`完成 ${done}／${all.length}`}>
        <div className="row between week"><button className="btn ghost small" disabled={!week} onClick={() => setWeek(week - 1)}>上一週</button><b>{md(addDays(w0, week * 7))} 到 {md(addDays(w0, week * 7 + 6))}</b><button className="btn ghost small" disabled={week >= weeks - 1} onClick={() => setWeek(week + 1)}>下一週</button></div>
        {[...new Set(view.map(b => b.date))].map(d => <section key={d} className="day" data-now={d === today}><h3>{md(d)}{d === today && '　今天'}</h3><ul>{view.filter(b => b.date === d).map(b => <li key={b.id} data-k={b.kind} data-done={!!b.done}><label className="check"><input type="checkbox" checked={!!b.done} onChange={() => update(o => ({ plans: { ...o.plans, [k]: o.plans[k]!.map(x => (x.id === b.id ? { ...x, done: !x.done } : x)) } }))} /><span><em>{b.start}</em><i>{KIND[b.kind]}</i>{b.title.replace(/^[^：]+：/, '')}</span></label><span className="acts"><button className="link" onClick={() => go(act[b.kind], b.u ? [b.u] : scopeKeys(ex).filter(x => x.startsWith(b.s + '|')))}>開始</button><a href={googleLink(b)} target="_blank" rel="noreferrer">加入</a></span></li>)}</ul></section>)}
        <Danger onYes={() => update(o => ({ plans: { ...o.plans, [k]: undefined } }))}>刪除整份計畫</Danger></Card></>}
  </div>
}
