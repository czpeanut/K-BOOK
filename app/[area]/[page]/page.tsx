import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { findSub, MENU } from '@/lib/menu'
import Screen from '@/components/Screen'
type P = { params: Promise<{ area: string; page: string }> }
export const dynamicParams = false
export const generateStaticParams = () => MENU.flatMap(m => m.subs.map(s => { const [, area, page] = s.href.split('/'); return { area, page } }))
export async function generateMetadata({ params }: P): Promise<Metadata> { const { area, page } = await params; return { title: `${findSub(`/${area}/${page}`)?.sub.title ?? ''}｜K-BOOK` } }
export default async function Page({ params }: P) { const { area, page } = await params; const href = `/${area}/${page}`; if (!findSub(href)) notFound(); return <Screen href={href} /> }
