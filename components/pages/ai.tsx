'use client'
import { useEffect, useRef, useState } from 'react'
import { aiReady, askAi } from '@/lib/ai'
import { lookup, POS } from '@/lib/words'
import { unitName, useCatalog } from '@/lib/bank'
import { unitKey } from '@/lib/mastery'
import { update, useStore } from '@/lib/store'
import { Card, Chips, Empty, Field, nameOf, useGo } from '../ui'
import MathText from '../MathText'

/** 目前能不能用 AI：null＝檢查中 */
function useAi() { const [r, set] = useState<boolean | null>(null); useEffect(() => { void aiReady().then(set) }, []); const code = useStore().code; return { ready: r, ok: r === true && !!code } }
function Gate({ ready, what }: { ready: boolean | null; what: string }) {
  const s = useStore(), [v, setV] = useState('')
  if (ready === null || (ready && s.code)) return ready && s.code ? <p className="note">AI 已啟用。<button className="link" onClick={() => update(() => ({ code: '' }))}>更換通行碼</button></p> : null
  if (!ready) return <Card><p><b>AI 還沒開通。</b>管理員設定好金鑰後，{what}就能使用。</p></Card>
  return <Card title="輸入 AI 通行碼"><form className="row" onSubmit={e => { e.preventDefault(); update(() => ({ code: v.trim() })) }}><Field label="通行碼" hint="向老師索取，只要輸入一次"><input type="password" autoComplete="off" value={v} onChange={e => setV(e.target.value)} /></Field><button className="btn navy" disabled={!v.trim()}>啟用</button></form></Card>
}
const speak = (t: string, lang: string) => { if (!('speechSynthesis' in window)) return; speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = lang; u.rate = 0.9; speechSynthesis.speak(u) }

export function Translate() {
  const ai = useAi(), [t, setT] = useState(''), [r, setR] = useState<{ text?: string; error?: string }>({}), [busy, setBusy] = useState(false), zh = /[\u4e00-\u9fff]/.test(t), dict = lookup(t)
  const go = async () => { setBusy(true); setR(await askAi('translate', { text: t, to: zh ? 'en' : 'zh' })); setBusy(false) }
  return <div className="stack"><Card><Field label={t ? (zh ? '中文 → 英文' : '英文 → 中文') : '輸入中文或英文，會自動判斷方向'}><textarea rows={4} maxLength={2000} value={t} onChange={e => { setT(e.target.value); setR({}) }} placeholder="例：environment，或一整句話" /></Field>
    <div className="row"><button className="btn red" disabled={!t.trim() || busy || !ai.ok} onClick={go}>{busy ? '翻譯中…' : '翻譯整段'}</button><button className="btn ghost" disabled={!t.trim()} onClick={() => speak(t, zh ? 'zh-TW' : 'en-US')}>聽發音</button></div></Card>
    {r.text && <Card title="譯文" tone="pink"><MathText block>{r.text}</MathText><button className="btn ghost small" onClick={() => speak(r.text!.split('\n')[0], zh ? 'en-US' : 'zh-TW')}>聽譯文</button></Card>}{r.error && <p className="err" role="alert">{r.error}</p>}
    {dict.length > 0 && <Card title="小字典" note="內建國高中常用字"><ul className="dict">{dict.map(w => <li key={w.w}><button className="link" onClick={() => speak(w.w, 'en-US')} aria-label={`聽 ${w.w} 的發音`}>{w.w}</button><small>{POS[w.p]}</small><span>{w.z}</span></li>)}</ul></Card>}
    {t.trim() && !dict.length && !r.text && !ai.ok && <p className="note">內建小字典沒有這個字；整句翻譯需要 AI。</p>}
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
const DRAFT = 'kbook.essay'
export function Essay() {
  const ai = useAi(), s = useStore(), [topic, setTopic] = useState(''), [t, setT] = useState(''), [r, setR] = useState<{ text?: string; error?: string }>({}), [busy, setBusy] = useState(false)
  useEffect(() => { try { const d = JSON.parse(localStorage.getItem(DRAFT) ?? '{}'); setTopic(d.topic ?? ''); setT(d.t ?? '') } catch { /* 沒有草稿 */ } }, [])
  const keep = (topic: string, t: string) => { setTopic(topic); setT(t); setR({}); try { localStorage.setItem(DRAFT, JSON.stringify({ topic, t })) } catch { /* 存不了草稿不影響批改 */ } }
  const go = async () => { setBusy(true); setR(await askAi('essay', { topic, text: t, grade: s.grade || 9 })); setBusy(false) }
  return <div className="two"><div className="stack"><Card><Field label="題目"><input value={topic} maxLength={300} onChange={e => keep(e.target.value, t)} placeholder="例：我們這個世代" /></Field><Field label="作文" hint="自動存草稿"><textarea rows={16} maxLength={4000} value={t} onChange={e => keep(topic, e.target.value)} placeholder="把作文貼在這裡，分段請換行" /></Field>
    <button className="btn red" disabled={t.trim().length < 50 || busy || !ai.ok} onClick={go}>{busy ? '批改中，大約半分鐘…' : `用${(s.grade || 9) >= 10 ? '學測國寫' : '會考六級分'}標準批改`}</button></Card>
    {r.error && <p className="err" role="alert">{r.error}</p>}{r.text && <Card title="批改結果" tone="pink"><MathText block>{r.text}</MathText><p className="note">AI 批改僅供參考，級分以老師為準。</p></Card>}</div>
    <div className="stack"><Card title="寫作體檢" note="邊寫邊檢查">{t.trim() ? <ul className="checks">{basics(t).map(([ok, m]) => <li key={m} data-ok={ok}>{m}</li>)}</ul> : <p className="note">開始寫，這裡會檢查字數、段落、長句、重複用詞和標點。</p>}</Card><Gate ready={ai.ready} what="級分與詳細批改" /></div></div>
}

type Msg = { role: 'user' | 'model'; text: string }
export function Buddy() {
  const ai = useAi(), s = useStore(), cat = useCatalog(), go = useGo(), [ms, setMs] = useState<Msg[]>([]), [t, setT] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState(''), end = useRef<HTMLDivElement>(null)
  useEffect(() => { if (ms.length) end.current?.scrollIntoView({ block: 'nearest' }) }, [ms, busy])
  const send = async (text: string) => { const next: Msg[] = [...ms, { role: 'user', text }]; setMs(next); setT(''); setErr(''); setBusy(true); const last = next.slice(-15); const r = await askAi('buddy', { messages: last[0].role === 'model' ? last.slice(1) : last, grade: s.grade }); setBusy(false); if (r.text) setMs([...next, { role: 'model', text: r.text }]); else { setErr(r.error ?? ''); setMs(ms); setT(text) } }
  // 沒有 AI 時：用關鍵字找題庫裡的相關單元
  const [kw, setKw] = useState(''), hit = kw.trim().length >= 1 && cat.data ? Object.entries(cat.data.subjects).flatMap(([x, bs]) => Object.entries(bs).filter(([b]) => !s.grade || (s.grade >= 10) === (b.length === 4)).flatMap(([b, us]) => us.filter(u => (u.t + u.ch).includes(kw.trim()) || u.s.some(k => k.n.includes(kw.trim()))).map(u => ({ key: unitKey(x, b, u.id), x, b, u })))).slice(0, 8) : []
  return <div className="stack">
    {ai.ok && <Card className="chat"><div className="msgs" aria-live="polite">{!ms.length && <Empty>把題目或不懂的地方打出來，我會先陪你找到卡住的那一步。</Empty>}{ms.map((m, i) => <div key={i} data-r={m.role}><MathText block>{m.text}</MathText></div>)}{busy && <div data-r="model"><p>想一下…</p></div>}<div ref={end} /></div>
      {!ms.length && <Chips label="範例" items={[['為什麼負負得正？', '為什麼負負得正？'], ['現在完成式和過去式怎麼分？', '現在完成式怎麼分？'], ['我讀書一直分心怎麼辦？', '一直分心怎麼辦？']] as const} value={null} onPick={send} />}
      <form onSubmit={e => { e.preventDefault(); if (t.trim() && !busy) void send(t.trim()) }}><textarea rows={2} maxLength={3000} aria-label="你的問題" value={t} onChange={e => setT(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form?.requestSubmit() } }} placeholder="輸入問題，Enter 送出" /><button className="btn red" disabled={!t.trim() || busy}>送出</button></form></Card>}
    {err && <p className="err" role="alert">{err}</p>}<Gate ready={ai.ready} what="一對一解惑" />
    <Card title="找相關單元練習"><Field label="關鍵字"><input value={kw} onChange={e => setKw(e.target.value)} placeholder="例：因式分解、光合作用、過去式" /></Field>{hit.length ? <ul className="found">{hit.map(h => <li key={h.key}><span><b>{h.x}</b> {nameOf(cat.data, h.key)}</span><button className="btn ghost small" onClick={() => go('/study/practice', [h.key])}>練這個</button></li>)}</ul> : kw.trim() && <p className="note">找不到相關單元，換個詞試試。</p>}</Card></div>
}
