'use client'
import { useEffect, useRef, useState } from 'react'
import { setDuck } from '@/lib/music'
import { aiReady, askAi } from '@/lib/ai'
import { gloss, lookup, POS } from '@/lib/words'
import { loadShard, useCatalog, useLoad } from '@/lib/bank'
import { unitKey } from '@/lib/mastery'
import { update, useStore } from '@/lib/store'
import { Card, Chips, Empty, Field, nameOf, useGo } from '../ui'
import MathText from '../MathText'

/** 目前能不能用 AI：null＝檢查中 */
function useAi() { const [r, set] = useState<boolean | null>(null); useEffect(() => { void aiReady().then(set) }, []); const code = useStore().code; return { ready: r, ok: r === true && !!code } }
function Gate({ ready, what }: { ready: boolean | null; what: string }) {
  const s = useStore(), [v, setV] = useState('')
  if (ready === null || (ready && s.code)) return ready && s.code ? <p className="note">AI 已啟用。<button className="link" onClick={() => update(() => ({ code: '' }))}>更換通行碼</button></p> : null
  if (!ready) return <Card><p className="note">AI 還沒開通。管理員設定好金鑰後，會多出{what}。</p></Card>
  return <Card title="輸入 AI 通行碼"><form className="row" onSubmit={e => { e.preventDefault(); update(() => ({ code: v.trim() })) }}><Field label="通行碼" hint="向老師索取，只要輸入一次"><input type="password" autoComplete="off" value={v} onChange={e => setV(e.target.value)} /></Field><button className="btn navy" disabled={!v.trim()}>啟用</button></form></Card>
}
const speak = (t: string, lang: string) => { if (!('speechSynthesis' in window)) return; speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = lang; u.rate = 0.9; setDuck(true); u.onend = u.onerror = () => { if (!speechSynthesis.pending) setDuck(false) }; speechSynthesis.speak(u) }

export function Translate() {
  const ai = useAi(), [t, setT] = useState(''), [r, setR] = useState<{ text?: string; error?: string }>({}), [busy, setBusy] = useState(false), zh = /[\u4e00-\u9fff]/.test(t), dict = lookup(t), words = zh ? [] : gloss(t), sent = words.length > 1
  const go = async () => { setBusy(true); setR(await askAi('translate', { text: t, to: zh ? 'en' : 'zh' })); setBusy(false) }
  return <div className="stack"><Card><Field label={t ? (zh ? '中文 → 英文' : '英文 → 中文') : '輸入中文或英文，會自動判斷方向'}><textarea rows={4} maxLength={2000} value={t} onChange={e => { setT(e.target.value); setR({}) }} placeholder="例：environment，或一整句話" /></Field>
    <div className="row"><button className="btn red" disabled={!t.trim() || busy || !ai.ok} onClick={go}>{busy ? '翻譯中…' : '翻譯整段'}</button><button className="btn ghost" disabled={!t.trim()} onClick={() => speak(t, zh ? 'zh-TW' : 'en-US')}>聽發音</button></div></Card>
    {r.text && <Card title="譯文" tone="pink"><MathText block>{r.text}</MathText><button className="btn ghost small" onClick={() => speak(r.text!.split('\n')[0], zh ? 'en-US' : 'zh-TW')}>聽譯文</button></Card>}{r.error && <p className="err" role="alert">{r.error}</p>}
    {dict.length > 0 && <Card title="小字典" note="內建國高中常用字"><ul className="dict">{dict.map(w => <li key={w.w}><button className="link" onClick={() => speak(w.w, 'en-US')} aria-label={`聽 ${w.w} 的發音`}>{w.w}</button><small>{POS[w.p]}</small><span>{w.z}</span></li>)}</ul></Card>}
    {sent && <Card title="逐字對照" note="每個字的意思，不是整句翻譯"><ul className="gloss">{words.map((w, i) => <li key={i} data-no={!w.z}><button onClick={() => speak(w.w, 'en-US')} aria-label={`聽 ${w.w} 的發音`}>{w.w}</button><span>{w.z || '沒收錄'}</span></li>)}</ul></Card>}
    {t.trim() && !sent && !dict.length && !r.text && !ai.ok && <p className="note">內建小字典沒有這個字；整句翻譯需要 AI。</p>}
    <Gate ready={ai.ready} what="整句翻譯" /></div>
}

/** 不用 AI 也能做的基本檢查 */
function basics(t: string) {
  const n = t.replace(/\s/g, '').length, ps = t.split(/\n+/).filter(x => x.trim()), sent = t.split(/[。！？]/).filter(x => x.trim()), long = sent.filter(x => x.replace(/\s/g, '').length > 60), out: [boolean, string][] = []
  out.push([n >= 400, `${n} 字${n < 400 ? '，會考作文建議 400 字以上' : ''}`], [ps.length >= 4 && ps.length <= 6, `${ps.length} 段${ps.length < 4 ? '，可以分成起、承、轉、合' : ps.length > 6 ? '，段落偏碎' : ''}`], [!long.length, long.length ? `有 ${long.length} 句超過 60 字，試著斷句：「${long[0].trim().slice(0, 18)}…」` : '句子長度適中'])
  const cnt = new Map<string, number>(); for (const w of ['然後', '因為', '所以', '但是', '我覺得', '非常', '很多', '其實', '就是', '而且']) { const c = t.split(w).length - 1; if (c >= 4) cnt.set(w, c) }
  out.push([!cnt.size, cnt.size ? `重複較多：${[...cnt].map(([w, c]) => `「${w}」${c} 次`).join('、')}` : '沒有過度重複的連接詞'])
  const half = (t.match(/[\u4e00-\u9fff][,.!?;:]/g) ?? []).length; out.push([!half, half ? `有 ${half} 個半形標點，中文要用全形` : '標點都是全形'])
  return out
}
/** 四個向度自評：照描述勾，算出參考級分 */
const RUBRIC: [string, string[]][] = [
  ['立意取材', ['離題或只抄題目', '有寫到題目，例子很少', '切題，但例子普通、不夠深入', '切題，有具體的親身例子', '例子具體又有自己的想法，扣緊題目']],
  ['結構組織', ['沒有分段', '有分段，但前後不連貫', '段落清楚，轉折有點生硬', '段落分明，前後連貫', '首尾呼應，層次一步步推進']],
  ['遣詞造句', ['句子常不通順', '大致能懂，常重複用詞', '通順，用詞普通', '用詞準確，有運用修辭', '用詞精準、句型有變化']],
  ['錯別字與標點', ['錯很多，影響閱讀', '錯不少', '有一些錯', '很少錯', '幾乎沒有錯']],
]
function SelfGrade() {
  const [v, setV] = useState<Record<string, number>>({}), got = RUBRIC.filter(([k]) => v[k]), avg = got.reduce((a, [k]) => a + v[k], 0) / 4, low = [...got].sort((a, b) => v[a[0]] - v[b[0]])[0]
  return <Card title="對照標準自評" note="四項選完會算出參考級分">{RUBRIC.map(([k, l]) => <Field key={k} label={k}><select value={v[k] ?? ''} onChange={e => setV({ ...v, [k]: +e.target.value })}><option value="" disabled>選最像的描述</option>{l.map((d, i) => <option key={i} value={i + 1}>{d}</option>)}</select></Field>)}
    {got.length === 4 && low && <><p className="big">自評約 {Math.min(6, Math.max(1, Math.round(avg * 1.25 - 0.25)))} 級分</p><p>{v[low[0]] < 5 ? <>先改「{low[0]}」，下一個目標是：{low[1][v[low[0]]]}。</> : '四項都很穩，試著限時五十分鐘再寫一篇。'}</p><p className="note">這是自評參考，實際級分以老師為準。</p></>}</Card>
}
const DRAFT = 'kbook.essay'
export function Essay() {
  const ai = useAi(), s = useStore(), [topic, setTopic] = useState(''), [t, setT] = useState(''), [r, setR] = useState<{ text?: string; error?: string }>({}), [busy, setBusy] = useState(false)
  useEffect(() => { try { const d = JSON.parse(localStorage.getItem(DRAFT) ?? '{}'); setTopic(d.topic ?? ''); setT(d.t ?? '') } catch { /* 沒有草稿 */ } }, [])
  const keep = (topic: string, t: string) => { setTopic(topic); setT(t); setR({}); try { localStorage.setItem(DRAFT, JSON.stringify({ topic, t })) } catch { /* 存不了草稿不影響批改 */ } }
  const go = async () => { setBusy(true); setR(await askAi('essay', { topic, text: t, grade: s.grade || 9 })); setBusy(false) }
  return <div className="two"><div className="stack"><Card><Field label="題目"><input value={topic} maxLength={300} onChange={e => keep(e.target.value, t)} placeholder="例：我們這個世代" /></Field><Field label="作文" hint="自動存草稿"><textarea rows={16} maxLength={4000} value={t} onChange={e => keep(topic, e.target.value)} placeholder="把作文貼在這裡，分段請換行" /></Field>
    <button className="btn red" disabled={t.trim().length < 50 || busy || !ai.ok} onClick={go}>{busy ? '批改中，大約半分鐘…' : `用${(s.grade || 9) >= 10 ? '學測國寫' : '會考六級分'}標準批改`}</button></Card>
    {r.error && <p className="err" role="alert">{r.error}</p>}{r.text && <Card title="批改結果" tone="pink"><MathText block>{r.text}</MathText><p className="note">AI 批改僅供參考，級分以老師為準。</p></Card>}</div>
    <div className="stack"><Card title="寫作體檢" note="邊寫邊檢查">{t.trim() ? <ul className="checks">{basics(t).map(([ok, m]) => <li key={m} data-ok={ok}>{m}</li>)}</ul> : <p className="note">開始寫，這裡會檢查字數、段落、長句、重複用詞和標點。</p>}</Card><SelfGrade /><Gate ready={ai.ready} what="AI 詳細批改" /></div></div>
}

/** 一個單元的觀念重點與一題示範（取自題庫） */
function Lesson({ k }: { k: string }) {
  const [s, b, u] = k.split('|'), { data, err } = useLoad(() => loadShard(s, b), k), [show, setShow] = useState(false), [n, setN] = useState(0)
  if (!data) return <p className="note">{err ?? '整理重點中…'}</p>
  const qs = data.questions.filter(q => q.u === u).sort((a, b) => Number(!!b.e) - Number(!!a.e) || a.d - b.d), ks = [...new Set(qs.map(q => q.k))].filter(x => data.desc[x]).slice(0, 5), q = qs[n % Math.max(1, qs.length)]
  return <div className="lesson">{ks.length > 0 && <><h3>這個單元會考什麼</h3><ul className="dots">{ks.map(x => <li key={x}><MathText>{data.desc[x]}</MathText></li>)}</ul></>}
    {q && <><h3>示範題</h3><MathText block>{q.s}</MathText><ol className="egopts">{q.o.map((o, i) => <li key={i} data-ok={show && i === q.a}><b>{'ABCDE'[i]}</b><MathText>{o}</MathText></li>)}</ol>
      {show && <>{q.e ? <MathText block>{q.e}</MathText> : <p className="note">答案是 {'ABCDE'[q.a]}。這題沒有附詳解。</p>}</>}<div className="row"><button className="btn navy small" onClick={() => setShow(!show)}>{show ? '蓋住答案' : '看答案'}</button><button className="btn ghost small" onClick={() => { setN(n + 1); setShow(false) }}>換一題</button></div><p className="cite">出處：{q.c}</p></>}</div>
}

type Msg = { role: 'user' | 'model'; text: string }
export function Buddy() {
  const ai = useAi(), s = useStore(), cat = useCatalog(), go = useGo(), [ms, setMs] = useState<Msg[]>([]), [t, setT] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState(''), end = useRef<HTMLDivElement>(null)
  useEffect(() => { if (ms.length) end.current?.scrollIntoView({ block: 'nearest' }) }, [ms, busy])
  const send = async (text: string) => { const next: Msg[] = [...ms, { role: 'user', text }]; setMs(next); setT(''); setErr(''); setBusy(true); const last = next.slice(-15); const r = await askAi('buddy', { messages: last[0].role === 'model' ? last.slice(1) : last, grade: s.grade }); setBusy(false); if (r.text) setMs([...next, { role: 'model', text: r.text }]); else { setErr(r.error ?? ''); setMs(ms); setT(text) } }
  // 沒有 AI 時：用關鍵字找題庫裡的相關單元
  const [kw, setKw] = useState(''), [open, setOpen] = useState(''), hit = kw.trim().length >= 1 && cat.data ? Object.entries(cat.data.subjects).flatMap(([x, bs]) => Object.entries(bs).filter(([b]) => !s.grade || (s.grade >= 10) === (b.length === 4)).flatMap(([b, us]) => us.filter(u => (u.t + u.ch).includes(kw.trim()) || u.s.some(k => k.n.includes(kw.trim()))).map(u => ({ key: unitKey(x, b, u.id), x, b, u })))).slice(0, 8) : []
  return <div className="stack">
    {ai.ok && <Card className="chat"><div className="msgs" aria-live="polite">{!ms.length && <Empty>把題目或不懂的地方打出來，會先陪你找到卡住的那一步。</Empty>}{ms.map((m, i) => <div key={i} data-r={m.role}><MathText block>{m.text}</MathText></div>)}{busy && <div data-r="model"><p>想一下…</p></div>}<div ref={end} /></div>
      {!ms.length && <Chips label="範例" items={[['為什麼負負得正？', '為什麼負負得正？'], ['現在完成式和過去式怎麼分？', '現在完成式怎麼分？'], ['我讀書一直分心怎麼辦？', '一直分心怎麼辦？']] as const} value={null} onPick={send} />}
      <form onSubmit={e => { e.preventDefault(); if (t.trim() && !busy) void send(t.trim()) }}><textarea rows={2} maxLength={3000} aria-label="你的問題" value={t} onChange={e => setT(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form?.requestSubmit() } }} placeholder="輸入問題，Enter 送出" /><button className="btn red" disabled={!t.trim() || busy}>送出</button></form></Card>}
    {err && <p className="err" role="alert">{err}</p>}<Gate ready={ai.ready} what="一對一解惑" />
    <Card title="哪裡不懂？先找到那個觀念"><Field label="關鍵字"><input value={kw} onChange={e => setKw(e.target.value)} placeholder="例：因式分解、光合作用、過去式" /></Field>{!kw && <Chips label="範例" items={[['因式分解', '因式分解'], ['浮力', '浮力'], ['光合作用', '光合作用'], ['現在完成式', '現在完成式']] as const} value={null} onPick={setKw} />}{hit.length ? <ul className="found">{hit.map(h => <li key={h.key}><span><b>{h.x}</b> {nameOf(cat.data, h.key)}</span><div className="row"><button className="btn navy small" aria-expanded={open === h.key} onClick={() => setOpen(open === h.key ? '' : h.key)}>{open === h.key ? '收起' : '看重點'}</button><button className="btn ghost small" onClick={() => go('/study/practice', [h.key])}>練這個</button></div>{open === h.key && <Lesson k={h.key} />}</li>)}</ul> : kw.trim() && <p className="note">找不到相關單元，換個詞試試。</p>}</Card></div>
}
