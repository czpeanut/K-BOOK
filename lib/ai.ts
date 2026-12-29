'use client'
import { getState } from './store'
export type AiReply = { text?: string; error?: string }
/** AI 功能走自己的伺服器（/api/ai），金鑰不會到瀏覽器 */
export async function askAi(kind: 'translate' | 'essay' | 'buddy', body: object): Promise<AiReply> {
  try {
    const r = await fetch('/api/ai', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Kbook-Code': encodeURIComponent(getState().code) }, body: JSON.stringify({ kind, ...body }) })
    const j = await r.json().catch(() => null) as AiReply | null
    return j ?? { error: '這個環境沒有連接 AI 服務' }
  } catch { return { error: '連不上 AI 服務，請檢查網路' } }
}
export const aiReady = () => fetch('/api/ai').then(r => r.json()).then(j => !!j.ready).catch(() => false)
