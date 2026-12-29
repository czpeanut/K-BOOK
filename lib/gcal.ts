'use client'
import { googleEvent } from './plan'
import type { Block } from './store'
type Token = { access_token?: string; error?: string }
type Gis = { accounts: { oauth2: { initTokenClient: (o: object) => { requestAccessToken: () => void } } } }
export const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? ''
const script = () => new Promise<void>((ok, no) => { if ((window as unknown as { google?: Gis }).google?.accounts) return ok(); const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.onload = () => ok(); s.onerror = () => no(new Error('Google 登入元件載入失敗')); document.head.append(s) })

/** 直接寫進學生的 Google 行事曆；事件 id 固定，重按不會重複新增 */
export async function syncGoogle(blocks: Block[], onStep: (n: number) => void) {
  await script()
  const token = await new Promise<string>((ok, no) => (window as unknown as { google: Gis }).google.accounts.oauth2.initTokenClient({
    client_id: GOOGLE_CLIENT_ID, scope: 'https://www.googleapis.com/auth/calendar.events',
    callback: (t: Token) => (t.access_token ? ok(t.access_token) : no(new Error('沒有取得授權'))), error_callback: () => no(new Error('授權視窗被關閉')),
  }).requestAccessToken())
  const url = 'https://www.googleapis.com/calendar/v3/calendars/primary/events', head = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
  let n = 0
  for (const b of blocks) {
    const ev = googleEvent(b); let r = await fetch(url, { method: 'POST', headers: head, body: JSON.stringify(ev) })
    if (r.status === 409) r = await fetch(`${url}/${ev.id}`, { method: 'PUT', headers: head, body: JSON.stringify(ev) })
    if (!r.ok) throw new Error(`寫入第 ${n + 1} 筆時失敗（${r.status}），前面 ${n} 筆已完成`)
    onStep(++n)
  }
  return n
}
