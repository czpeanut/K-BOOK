'use client'
import Link from 'next/link'
import { lazy, Suspense, useEffect, useState, type ComponentType } from 'react'
import { findSub } from '@/lib/menu'
import { Wait } from './ui'
import Logo from './Logo'
import MusicButton from './MusicButton'
import Wipe, { takeWipe } from './Wipe'

const pages: Record<string, ComponentType> = {
  '/setup/habits': lazy(() => import('./pages/setup').then(m => ({ default: m.Habits }))), '/setup/scores': lazy(() => import('./pages/setup').then(m => ({ default: m.Scores }))), '/setup/exam': lazy(() => import('./pages/setup').then(m => ({ default: m.ExamSetup }))),
  '/insight/stuck': lazy(() => import('./pages/insight').then(m => ({ default: m.StuckPage }))), '/insight/history': lazy(() => import('./pages/insight').then(m => ({ default: m.History }))), '/insight/plan': lazy(() => import('./pages/plan')),
  '/study/practice': lazy(() => import('./pages/study').then(m => ({ default: m.Practice }))), '/study/focus': lazy(() => import('./pages/focus')), '/study/sweep': lazy(() => import('./pages/study').then(m => ({ default: m.Sweep }))),
  '/tools/translate': lazy(() => import('./pages/ai').then(m => ({ default: m.Translate }))), '/tools/calculator': lazy(() => import('./pages/calculator')), '/tools/essay': lazy(() => import('./pages/ai').then(m => ({ default: m.Essay }))), '/tools/buddy': lazy(() => import('./pages/ai').then(m => ({ default: m.Buddy }))),
  '/dojo/kumon': lazy(() => import('./pages/dojo').then(m => ({ default: m.Kumon }))), '/dojo/words': lazy(() => import('./pages/dojo').then(m => ({ default: m.WordGame }))),
}

export default function Screen({ href }: { href: string }) {
  const [on, set] = useState(false), [wipe, setWipe] = useState(false); useEffect(() => { set(true); if (!takeWipe()) return; setWipe(true); const t = setTimeout(() => setWipe(false), 900); return () => clearTimeout(t) }, [])   // 資料都在瀏覽器裡，掛載後才畫
  const { menu, sub } = findSub(href)!, P = pages[href]
  return <div className="screen">{wipe && <Wipe dir="out" />}
    <header className="top"><div className="wrap">
      <Link href="/" className="home"><Logo /><span>回主選單</span></Link>
      <nav aria-label={menu.title}>{menu.subs.map(s => <Link key={s.href} href={s.href} aria-current={s.href === href ? 'page' : undefined}>{s.title}</Link>)}</nav>
      <MusicButton level="page" />
    </div></header>
    <main className="wrap">
      <div className="lead"><div><h1>{sub.title}</h1><p className="say">{sub.desc}</p></div></div>
      {on ? <Suspense fallback={<Wait />}><P /></Suspense> : <Wait />}
    </main>
  </div>
}
