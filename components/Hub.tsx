'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import type { HubScene } from './hub/scene'
import { MENU } from '@/lib/menu'
import { nextExam, stuckPoints, streak } from '@/lib/analysis'
import Logo from './Logo'
import MusicButton from './MusicButton'
import Wipe, { markWipe } from './Wipe'
import { getState } from '@/lib/store'
import { daysTo } from '@/lib/date'

/** 依學生目前狀況決定開場白和建議先去哪裡 */
function greet(): { say: string; to?: { main: number; label: string } } {
  const s = getState(), hi = s.name ? `${s.name}，` : ''
  if (!s.grade) return { say: '第一次見到，先到「設定」讓我認識你。', to: { main: 0, label: '去設定' } }
  const ex = nextExam(s.exams); if (!ex) return { say: `${hi}還沒設定下次月考。填好日期和範圍，就能抓出重點。`, to: { main: 0, label: '設定月考' } }
  const d = daysTo(ex.date); if (d <= 3) return { say: `${hi}${ex.name}${d ? `剩 ${d} 天` : '就是今天'}！來做最後的考前掃雷。`, to: { main: 2, label: '考前掃雷' } }
  const st = stuckPoints(s).length; if (st) return { say: `${hi}離${ex.name}還有 ${d} 天。目前有 ${st} 個卡點，先處理最上面那個。`, to: { main: 1, label: '看卡點' } }
  const k = streak(s); return { say: `${hi}離${ex.name}還有 ${d} 天。${k > 1 ? `你已經連續學習 ${k} 天了！` : '今天先練一份靶向卷吧。'}`, to: { main: 2, label: '開始學習' } }
}

export default function Hub() {
  const box = useRef<HTMLDivElement>(null), bub = useRef<HTMLDivElement>(null), scene = useRef<HubScene | null>(null), router = useRouter()
  const [sel, setSel] = useState<number | null>(null), [hover, setHover] = useState<{ main: number; sub?: number } | null>(null), [ready, setReady] = useState(false), [on, setOn] = useState(false), [wipe, setWipe] = useState(false), [flat, setFlat] = useState(false), [hi, setHi] = useState<ReturnType<typeof greet>>({ say: '' })

  useEffect(() => {
    if (flat) return
    let dead = false, s: HubScene | null = null, quick = false
    try { quick = !!sessionStorage.getItem('kbook.seen'); sessionStorage.setItem('kbook.seen', '1') } catch { /* 沒有也沒關係 */ }
    setHi(greet()); setReady(false); setOn(false); setSel(null)
    ;(async () => {
      const [hub] = await Promise.all([import('./hub/scene').then(async m => { await m.preload(); return m }).catch(() => null), Promise.race([document.fonts.load('700 40px KDisplay', '設').catch(() => null), new Promise(r => setTimeout(r, 2500))])])
      if (dead || !box.current) return
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches
      if (!hub) return setFlat(true)   // 模型載入失敗：改用一般選單
      try {
        const made = await hub.createHub(box.current, {
          onSelect: setSel, onHover: setHover, onReady: () => setReady(true), onBusy: () => setReady(false), onStart: () => setOn(true),
          onGo: h => { if (still) return router.push(h); setWipe(true); markWipe(); setTimeout(() => router.push(h), 430) },
          onAnchor: (x, y, side) => {
            const b = bub.current, el = box.current; if (!b || !el) return
            const W = el.clientWidth, H = el.clientHeight, w = b.offsetWidth, h = b.offsetHeight; b.dataset.side = side
            if (side === 'right') { const l = x + 16; b.style.maxWidth = `${Math.min(300, W - l - 12)}px`; b.style.transform = `translate(${l}px, ${Math.max(66, y - h / 2)}px)`; return }
            const left = Math.max(H < 520 ? 148 : 12, Math.min(W - w - 12, x - w * 0.3)); b.style.maxWidth = ''; b.style.transform = `translate(${left}px, ${Math.max(H < 520 ? 8 : 64, y - h - (H < 520 ? 10 : 14))}px)`; b.style.setProperty('--tail', `${Math.max(18, Math.min(w - 30, x - left))}px`)
          },
        }, { quick, still })
        if (dead) made.dispose(); else s = scene.current = made
      } catch { setFlat(true) }   // 沒有 WebGL：改用一般選單
    })()
    return () => { dead = true; s?.dispose(); scene.current = null }
  }, [flat, router])

  const back = useCallback(() => scene.current?.select(null), [])
  useEffect(() => { const f = (e: KeyboardEvent) => { if (e.key === 'Escape') back() }; addEventListener('keydown', f); return () => removeEventListener('keydown', f) }, [back])

  if (flat) return <main className="flat"><div className="wrap"><div className="row between"><h1><Logo tag /></h1><span className="row"><MusicButton level="hub" /><button className="btn ghost" onClick={() => setFlat(false)}>開啟 3D 入口</button></span></div>
    <div className="grid2">{MENU.map(m => <section key={m.id} className="card"><h2>{m.title}</h2><p className="note">{m.desc}</p><ul>{m.subs.map(s => <li key={s.href}><Link href={s.href}><b>{s.title}</b><span>{s.desc}</span></Link></li>)}</ul></section>)}</div></div></main>

  const m = sel !== null ? MENU[sel] : null
  const line = hover ? (hover.sub !== undefined && m ? m.subs[hover.sub]?.say : MENU[hover.main].say) : m ? m.say : hi.say
  return <main className="hub">
    <h1 className="sr">讀時光 線上學習平台</h1>
    <div ref={box} className="stage" aria-hidden />
    <div className="hubtop"><Logo tag />{m && <button className="back" onClick={back}>返回主選單</button>}<span className="end"><MusicButton level="hub" /><button onClick={() => setFlat(true)}>一般選單</button></span></div>
    <div ref={bub} className="bubble" data-on={on && !!line} data-ready={ready} aria-live="polite"><p>{line}</p>{!m && !hover && hi.to && ready && <button className="btn red small" onClick={() => scene.current?.select(hi.to!.main)}>{hi.to.label}</button>}</div>
    {/* 鍵盤與報讀軟體用的同步選單：聚焦時 3D 面板會跟著亮起 */}
    <nav className="sr" aria-label="主選單">{(m ? m.subs.map((s, j) => <button key={s.href} onFocus={() => scene.current?.setHover({ main: sel!, sub: j }, true)} onBlur={() => scene.current?.setHover(null)} onClick={() => scene.current?.go(j)}>{s.title}：{s.desc}</button>) : MENU.map((x, i) => <button key={x.id} onFocus={() => scene.current?.setHover({ main: i }, true)} onBlur={() => scene.current?.setHover(null)} onClick={() => scene.current?.select(i)}>{x.title}：{x.desc}</button>))}</nav>
    {wipe && <Wipe dir="in" />}
    {!on && <p className="boot" role="status">正在打開數位空間…</p>}
  </main>
}
