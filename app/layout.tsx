import type { Metadata, Viewport } from 'next'
import 'katex/dist/katex.min.css'
import './globals.css'
export const metadata: Metadata = { title: 'K-BOOK 線上學習平台', description: '從 3D 入口開始：學情分析、靶向練習、讀書計畫、學習工具與練功房。' }
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#263459' }
export default function Layout({ children }: { children: React.ReactNode }) { return <html lang="zh-Hant-TW"><body>{children}</body></html> }
