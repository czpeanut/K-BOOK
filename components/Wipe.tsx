'use client'
// 選單 → 功能頁的像素轉場：方塊從選到的面板那邊蓋滿畫面，換頁後再一格格散開
let pending = false
export const markWipe = () => { pending = true }
export const takeWipe = () => { const p = pending; pending = false; return p }
const W = 14, H = 9, TINT = ['#fffaf0', '#fffaf0', '#fffaf0', '#fffaf0', '#fbd3dc', '#263459', '#cfe1f3']
export default function Wipe({ dir }: { dir: 'in' | 'out' }) {
  return <div className="wipe" data-dir={dir} aria-hidden>{Array.from({ length: W * H }, (_, i) => { const x = i % W, y = Math.floor(i / W), n = (Math.sin(i * 127.1) * 43758.5) % 1, d = Math.hypot(x - W * 0.6, (y - H * 0.45) * 1.3) / W; return <i key={i} style={{ background: TINT[Math.floor(Math.abs(n) * TINT.length)], animationDelay: `${Math.round(d * 260 + Math.abs(n) * 70)}ms` }} /> })}</div>
}
