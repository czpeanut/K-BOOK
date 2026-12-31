import type { Metadata, Viewport } from 'next'
import 'katex/dist/katex.min.css'
import './globals.css'
export const metadata: Metadata = { metadataBase: new URL(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL || 'localhost:3000'}`), title: '讀時光｜線上學習平台', openGraph: { title: '讀時光｜線上學習平台', siteName: '讀時光', locale: 'zh_TW', type: 'website' }, description: '從 3D 入口開始：學情分析、靶向練習、讀書計畫、學習工具與練功房。' }
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#263459' }
export default function Layout({ children }: { children: React.ReactNode }) { return <html lang="zh-Hant-TW"><body>{children}</body></html> }
