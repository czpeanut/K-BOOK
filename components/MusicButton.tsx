'use client'
import { useEffect, useSyncExternalStore } from 'react'
import { playing, setLevel, start, stop, subscribe, wanted } from '@/lib/music'

/** 音樂開關。瀏覽器規定要先有點擊才能出聲，所以沒關過的人，第一次點畫面時開始播 */
export default function MusicButton({ level }: { level: 'hub' | 'page' }) {
  const on = useSyncExternalStore(subscribe, playing, () => false)
  useEffect(() => setLevel(level), [level])
  useEffect(() => {
    const go = (e: Event) => { if (playing() || !wanted() || (e.target as Element | null)?.closest?.('[data-music]')) return; start() }
    for (const k of ['click', 'keydown']) addEventListener(k, go, true)
    return () => { for (const k of ['click', 'keydown']) removeEventListener(k, go, true) }
  }, [])
  return <button type="button" className="music" data-music aria-pressed={on} aria-label="背景音樂" title={on ? '關閉音樂' : '播放音樂'} onClick={() => (on ? stop() : start())}>
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 18V6l10-2v12" /><circle cx="6.5" cy="18" r="2.5" /><circle cx="16.5" cy="16" r="2.5" />{!on && <path d="M3 3l18 18" />}</svg>
  </button>
}
