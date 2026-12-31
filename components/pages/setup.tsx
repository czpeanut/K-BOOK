'use client'
import Link from 'next/link'
import { useRef, useState } from 'react'
import { bookName, GRADES, inferScope, loadScopes, subjectsOf, useLoad } from '@/lib/bank'
import { exportData, importData, uid, update, useStore, type Exam } from '@/lib/store'
import { portrait, prOf } from '@/lib/analysis'
import { daysTo, md, ymd } from '@/lib/date'
import { unitKey } from '@/lib/mastery'
import { Card, Chips, Danger, Empty, Field, Meter, UnitPicker, Wait } from '../ui'

const LEVEL = [[1, '很弱'], [2, '偏弱'], [3, '普通'], [4, '不錯'], [5, '拿手']] as const

const STEPS = [['基本資料', '/setup/habits'], ['讀書習慣', '/setup/habits'], ['成績或強弱科', '/setup/scores'], ['月考範圍', '/setup/exam']] as const
/** 把側寫濃縮成一句話；沒填的部分就不提 */
const sum = (p: ReturnType<typeof portrait>) => [p.rhythm && `讀書節奏是${p.rhythm}`, p.strong.length > 0 && `${p.strong.join('、')}是強項`, p.weak.length > 0 && `優先補${p.weak.join('、')}`, p.exam && (p.exam.days ? `離${p.exam.name}還有 ${p.exam.days} 天` : `今天就是${p.exam.name}`)].filter(Boolean).join('，')

/** 學習側寫：三個設定頁共用，填多少整理多少 */
function Portrait({ p }: { p: ReturnType<typeof portrait> }) {
  const s = useStore(), n = p.done.filter(Boolean).length, line = sum(p)
  return <aside className="portrait" id="portrait" tabIndex={-1} aria-label="我的學習側寫">
    <div className="collar"><b>我的學習側寫</b><span>{n === 4 ? '已完成' : `${n}／4 完成`}</span></div>
    <div className="who"><div><h2>{s.name || '你的名字'}</h2><p>{s.grade ? GRADES.find(g => g[0] === s.grade)![1] : '年級未設定'}{s.school && `・${s.school.replace('|', ' ')}`}</p>{p.rhythm && <strong>{p.rhythm}</strong>}</div></div>
    <p className="gist">{line ? `${line}。` : '依你填的資料，整理出讀書節奏、強弱科和考試倒數。'}</p>
    {n < 4 && <ul className="steps">{STEPS.map(([t, h], i) => <li key={t} data-on={p.done[i]}>{p.done[i] ? t : <Link href={h}>{t}</Link>}</li>)}</ul>}
    {p.power.some(x => x.v !== null) ? <div className="powers">{p.power.filter(x => x.v !== null).map(x => <div key={x.s}><span>{x.s}</span><Meter v={x.v} label={x.s} /><small>{x.self ? '自評' : x.v}</small></div>)}</div> : <p className="note">填了成績或強弱科，這裡會列出各科強度。</p>}
    {p.careless !== null && <dl><dt>粗心比例</dt><dd>錯題中 {p.careless}%</dd></dl>}
    {n === 4 && <Link className="btn red" href="/study/practice">照這份側寫開始練習</Link>}
  </aside>
}
/** 進度列：填到哪、還差什麼；手機上側寫在表單下面，靠它一鍵跳過去 */
function Two({ children }: { children: React.ReactNode }) {
  const s = useStore(), p = portrait(s, subjectsOf(s.grade || 7)), miss = STEPS.filter((_, i) => !p.done[i]), n = 4 - miss.length
  const show = () => { const e = document.getElementById('portrait'); e?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); e?.focus({ preventScroll: true }) }
  const lack = !p.done[0] && (s.name || s.grade) ? (s.name ? '年級' : '名字') : null
  return <><div className="prog" data-full={n === 4}><p role="status"><b>{n === 4 ? '學習側寫完成了' : `學習側寫 ${n}／4`}</b><span>{n === 4 ? '隨時回來改，內容會跟著更新。' : `還差：${miss.map(m => (m[0] === '基本資料' && lack ? lack : m[0])).join('、')}`}</span></p><button type="button" className="btn small" onClick={show}>看我的側寫</button></div>
    <div className="two"><div className="stack">{children}</div><Portrait p={p} /></div></>
}

export function Habits() {
  const s = useStore(), h = s.habits, sc = useLoad(loadScopes), set = (x: Partial<typeof h>) => update(o => ({ habits: { ...o.habits, ...x, set: true } }))
  const file = useRef<HTMLInputElement>(null), [msg, setMsg] = useState('')
  const PRE = [[15, 5, 10, 4, '短衝 15／5'], [25, 5, 15, 4, '經典 25／5'], [50, 10, 20, 3, '長跑 50／10']] as const
  const cyc = Array.from({ length: h.rounds }, (_, i) => [h.focus, i === h.rounds - 1 ? h.long : h.brk]).flat()
  return <Two>
    <Card title="基本資料"><div className="row">
      <Field label="名字"><input value={s.name} maxLength={12} placeholder="想被怎麼稱呼" onChange={e => update(() => ({ name: e.target.value }))} /></Field>
      <Field label="年級"><select value={s.grade} onChange={e => update(() => ({ grade: +e.target.value }))}><option value={0}>請選擇</option>{GRADES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></Field>
      {s.grade < 10 && <Field label="學校" hint="用來推算歷屆月考範圍；找不到可以不選"><select value={s.school} onChange={e => update(() => ({ school: e.target.value }))}><option value="">不在清單上</option>{Object.entries(Object.groupBy(Object.keys(sc.data?.schools ?? {}), k => k.split('|')[0])).map(([c, l]) => <optgroup key={c} label={c}>{l!.map(k => <option key={k} value={k}>{k.split('|')[1]}</option>)}</optgroup>)}</select></Field>}
    </div></Card>
    <Card title="番茄鐘週期" note={`一輪共 ${cyc.reduce((a, b) => a + b, 0)} 分鐘`}>
      <Chips label="快速設定" items={PRE.map((p, i) => [i, p[4]] as const)} value={PRE.findIndex(p => p[0] === h.focus && p[1] === h.brk && p[2] === h.long && p[3] === h.rounds)} onPick={i => { const p = PRE[i]; set({ focus: p[0], brk: p[1], long: p[2], rounds: p[3] }) }} />
      <div className="cycle" aria-hidden>{cyc.map((m, i) => <i key={i} data-b={i % 2} style={{ flexGrow: m }}>{m}</i>)}</div>
      <div className="row">
        {([['focus', '專注（分）', 10, 90, 5], ['brk', '短休息（分）', 3, 20, 1], ['long', '長休息（分）', 5, 40, 5], ['rounds', '幾顆番茄後長休', 2, 6, 1]] as const).map(([k, t, a, b, st]) => <Field key={k} label={`${t}：${h[k]}`}><input type="range" min={a} max={b} step={st} value={h[k]} onChange={e => set({ [k]: +e.target.value })} /></Field>)}
      </div></Card>
    <Card title="什麼時候讀">
      <div className="row"><Field label="開始時間"><input type="time" value={h.start} onChange={e => e.target.value && set({ start: e.target.value })} /></Field><Field label={`每天最多 ${h.daily} 分鐘`}><input type="range" min={30} max={300} step={15} value={h.daily} onChange={e => set({ daily: +e.target.value })} /></Field></div>
      <p className="label">讀書日</p><div className="chips days">{'一二三四五六日'.split('').map((d, i) => <button key={d} type="button" aria-pressed={h.days[i]} onClick={() => set({ days: h.days.map((x, j) => (j === i ? !x : x)) })}>{d}</button>)}</div>
      {!h.set && <button className="btn red" onClick={() => set({})}>就用這個設定</button>}
    </Card>
    <Card title="資料備份" note="紀錄只存在這台裝置的瀏覽器">
      <p>換裝置或清除瀏覽器前，先把備份存起來。</p>
      <div className="row"><button className="btn navy small" onClick={() => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([exportData()], { type: 'application/json' })); a.download = `讀時光-${ymd(Date.now())}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000) }}>下載備份檔</button>
        <button className="btn ghost small" onClick={() => navigator.clipboard.writeText(exportData()).then(() => setMsg('已複製備份內容'), () => setMsg('瀏覽器不允許複製'))}>複製備份內容</button>
        <button className="btn ghost small" onClick={() => file.current?.click()}>匯入備份檔</button><input ref={file} type="file" accept="application/json" hidden onChange={async e => { const f = e.target.files?.[0]; if (f) setMsg(importData(await f.text()) ? '匯入完成' : '這個檔案不是讀時光的備份'); e.target.value = '' }} /></div>
      {msg && <p role="status" className="note">{msg}</p>}
    </Card>
  </Two>
}

const num = (v: FormDataEntryValue | null) => (v === null || v === '' ? undefined : Number(v))
export function Scores() {
  const s = useStore(), subs = subjectsOf(s.grade || 7), [err, setErr] = useState('')
  const add = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget), score = num(f.get('score')), sd = num(f.get('sd')), avg = num(f.get('avg'))
    if (score === undefined || !f.get('date')) return setErr('請填日期和分數')
    if (sd !== undefined && avg === undefined) return setErr('填了標準差，也要填平均才能估 PR')
    setErr(''); update(o => ({ scores: [...o.scores, { id: uid(), exam: String(f.get('exam')).trim() || '月考', date: String(f.get('date')), s: String(f.get('s')), score, avg, sd, pr: num(f.get('pr')) }] }))
    for (const n of ['score', 'avg', 'sd', 'pr']) (e.currentTarget.elements.namedItem(n) as HTMLInputElement).value = ''
    ;(e.currentTarget.elements.namedItem('score') as HTMLInputElement).focus()
  }
  const list = [...s.scores].sort((a, b) => b.date.localeCompare(a.date))
  return <Two>
    <Card title="強科與弱科" note="先憑感覺填，之後會用你的作答紀錄修正"><div className="levels">{subs.map(x => <div key={x}><span>{x}</span><Chips label={`${x}程度`} items={LEVEL} value={s.level[x] ?? null} onPick={v => update(o => ({ level: { ...o.level, [x]: v } }))} /></div>)}</div></Card>
    <Card title="登錄月考成績"><form onSubmit={add}><div className="row">
      <Field label="考試名稱"><input name="exam" defaultValue={list[0]?.exam ?? '第一次月考'} maxLength={20} /></Field><Field label="日期"><input name="date" type="date" defaultValue={list[0]?.date ?? ymd(Date.now())} required /></Field>
      <Field label="科目"><select name="s">{subs.map(x => <option key={x}>{x}</option>)}</select></Field><Field label="分數"><input name="score" type="number" min={0} max={100} step="0.5" inputMode="decimal" required /></Field></div>
      <div className="row"><Field label="班／校平均（選填）"><input name="avg" type="number" min={0} max={100} step="0.1" inputMode="decimal" /></Field><Field label="標準差（選填）"><input name="sd" type="number" min={0.1} max={50} step="0.1" inputMode="decimal" /></Field><Field label="成績單上的 PR（選填）"><input name="pr" type="number" min={1} max={99} inputMode="numeric" /></Field></div>
      {err && <p className="err" role="alert">{err}</p>}<button className="btn red">加入這科</button></form></Card>
    <Card title="已登錄" note={list.length ? `${list.length} 筆，會用在學情分析` : undefined}>{list.length ? <div className="scroll"><table><thead><tr><th>考試</th><th>科目</th><th>分數</th><th>平均</th><th>PR</th><th /></tr></thead><tbody>{list.map(x => { const p = prOf(x); return <tr key={x.id}><td>{x.exam}<small>{md(x.date)}</small></td><td>{x.s}</td><td className="n">{x.score}</td><td className="n">{x.avg ?? '—'}</td><td className="n">{p ? `${p.pr}${p.est ? '（估）' : ''}` : '—'}</td><td><Danger onYes={() => update(o => ({ scores: o.scores.filter(y => y.id !== x.id) }))}>刪除</Danger></td></tr> })}</tbody></table></div> : <Empty>還沒有成績。從最近一次月考開始填。</Empty>}</Card>
  </Two>
}

// 國中常見的月考時間，只用來預填（各校不同，學生要自己改）
const TYPICAL: Record<string, [number, number]> = { '1-1': [10, 14], '1-2': [12, 1], '1-3': [1, 18], '2-1': [3, 28], '2-2': [5, 14], '2-3': [6, 27] }
function guess() {
  const now = new Date(), y = now.getFullYear()
  return Object.entries(TYPICAL).flatMap(([k, [m, d]]) => [y, y + 1].map(yy => ({ k, date: ymd(new Date(yy, m - 1, d)) }))).filter(x => x.date >= ymd(now)).sort((a, b) => a.date.localeCompare(b.date))[0]
}
export function ExamSetup() {
  const s = useStore(), sc = useLoad(loadScopes), [open, setOpen] = useState<string | null>(s.exams.at(-1)?.id ?? null), [sub, setSub] = useState('數學'), [msg, setMsg] = useState('')
  const g = s.grade || 7, subs = subjectsOf(g), exams = [...s.exams].sort((a, b) => a.date.localeCompare(b.date))
  const edit = (id: string, x: Partial<Exam>) => update(o => ({ exams: o.exams.map(e => (e.id === id ? { ...e, ...x } : e)) }))
  const add = () => { const { k, date } = guess(), [sem, seq] = k.split('-').map(Number), id = uid(); update(o => ({ exams: [...o.exams, { id, name: `${sem === 1 ? '上' : '下'}學期第 ${seq} 次月考`, date, sem, seq, scope: {} }] })); setOpen(id) }
  const infer = (e: Exam) => {
    if (!sc.data) return; const scope = { ...e.scope }; let from = ''
    for (const x of subs) { const r = inferScope(sc.data, s.school, x, g, e.sem, e.seq); if (r) { scope[x] = r.units.map(u => unitKey(x, `${g}-${e.sem}`, u)); from = r.from } }
    edit(e.id, { scope }); setMsg(from ? `已依${from}帶入 ${Object.keys(scope).length} 科，請對照老師公布的範圍調整。` : '這個年級沒有歷屆範圍資料，請自己勾選。')
  }
  return <Two>
    {!s.grade && <p className="err">還沒設定年級，先到「讀書習慣」填基本資料，範圍才會對。</p>}
    {exams.map(e => { const d = daysTo(e.date), n = Object.values(e.scope).flat().length; return <Card key={e.id} title={e.name} note={d >= 0 ? (d ? `還有 ${d} 天` : '今天') : '已結束'}>
      {open !== e.id ? <div className="row between"><p>{md(e.date)}・{n ? `${Object.values(e.scope).filter(x => x.length).length} 科 ${n} 個單元` : '範圍未設定'}</p><button className="btn navy small" onClick={() => { setOpen(e.id); setMsg('') }}>編輯</button></div> : <>
        <div className="row"><Field label="名稱"><input value={e.name} maxLength={20} onChange={x => edit(e.id, { name: x.target.value })} /></Field><Field label="日期"><input type="date" value={e.date} onChange={x => x.target.value && edit(e.id, { date: x.target.value })} /></Field>
          <Field label="學期"><select value={e.sem} onChange={x => edit(e.id, { sem: +x.target.value })}><option value={1}>上學期</option><option value={2}>下學期</option></select></Field><Field label="第幾次"><select value={e.seq} onChange={x => edit(e.id, { seq: +x.target.value })}>{[1, 2, 3].map(i => <option key={i} value={i}>第 {i} 次</option>)}</select></Field></div>
        {g <= 9 && <div className="infer"><p>{s.school ? `依${s.school.split('|')[1]}和全台歷屆考卷推算${bookName(`${g}-${e.sem}`)}第 ${e.seq} 次的範圍` : `依全台歷屆考卷推算${bookName(`${g}-${e.sem}`)}第 ${e.seq} 次的範圍`}</p><button className="btn red small" disabled={!sc.data} onClick={() => infer(e)}>一鍵帶入範圍</button></div>}
        {sc.err && <Wait err={sc.err} />}{msg && <p role="status" className="note">{msg}</p>}
        <Chips label="科目" items={subs.map(x => [x, `${x}${e.scope[x]?.length ? ` ${e.scope[x].length}` : ''}`] as const)} value={sub} onPick={setSub} />
        <UnitPicker key={sub + e.id + (e.scope[sub]?.[0] ?? '')} grade={g} subject={sub} lock value={e.scope[sub] ?? []} onChange={v => edit(e.id, { scope: { ...e.scope, [sub]: v } })} />
        <div className="row between"><Danger onYes={() => update(o => ({ exams: o.exams.filter(x => x.id !== e.id) }))}>刪除這場考試</Danger><button className="btn navy small" onClick={() => setOpen(null)}>完成</button></div></>}
    </Card> })}
    {!exams.length && <Card><Empty action={<button className="btn red" onClick={add}>新增月考</button>}>還沒有考試。新增之後，練習、掃雷和讀書計畫都會照這個範圍走。</Empty></Card>}
    {exams.length > 0 && <button className="btn ghost" onClick={add}>再新增一場</button>}
  </Two>
}
