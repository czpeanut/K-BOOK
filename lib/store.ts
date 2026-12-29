'use client'
import { useSyncExternalStore } from 'react'

// 學員資料存在這台裝置的瀏覽器（localStorage），可匯出／匯入備份檔。
// 之後要跨裝置同步，只要把 load／save 換成 API，頁面不用改。
export type Mode = 'target' | 'forge' | 'temper' | 'sweep'
export type Attempt = { t: number; q: string; k: string; u: string; s: string; b: string; d: number; ok: boolean; ms: number; m: Mode; cause?: string }
export type Exam = { id: string; name: string; date: string; seq: number; sem: number; scope: Record<string, string[]> }
export type Score = { id: string; exam: string; date: string; s: string; score: number; avg?: number; sd?: number; pr?: number }
export type Session = { t: number; s: string; units: string[]; min: number }
export type Block = { id: string; date: string; start: string; min: number; title: string; kind: 'read' | 'practice' | 'sweep' | 'review'; s: string; u?: string; done?: boolean }
export type Habits = { focus: number; brk: number; long: number; rounds: number; daily: number; days: boolean[]; start: string; set: boolean }
export type State = {
  v: 1
  name: string; grade: number; school: string
  habits: Habits; level: Record<string, number>
  exams: Exam[]; scores: Score[]; attempts: Attempt[]; sessions: Session[]
  plans: Partial<Record<'exam' | 'cap' | 'gsat', Block[]>>
  kumon: { lv: number; logs: { t: number; lv: number; sec: number; ok: number; n: number }[] }
  words: { box: Record<string, number>; best: number }
  code: string
}
export const EMPTY: State = {
  v: 1, name: '', grade: 0, school: '',
  habits: { focus: 25, brk: 5, long: 15, rounds: 4, daily: 90, days: [true, true, true, true, true, true, false], start: '19:30', set: false },
  level: {}, exams: [], scores: [], attempts: [], sessions: [], plans: {}, kumon: { lv: 0, logs: [] }, words: { box: {}, best: 0 }, code: '',
}
const KEY = 'kbook.v1'
let state = EMPTY, loaded = false
const subs = new Set<() => void>()

function load() {
  if (loaded || typeof window === 'undefined') return
  loaded = true
  try { const raw = localStorage.getItem(KEY); if (raw) state = merge(JSON.parse(raw)) } catch { /* 無痕模式或資料壞掉：用空白資料 */ }
  window.addEventListener('storage', e => { if (e.key === KEY && e.newValue) { try { state = merge(JSON.parse(e.newValue)); subs.forEach(f => f()) } catch { /* 忽略壞資料 */ } } })
}
const merge = (x: Partial<State>): State => ({ ...EMPTY, ...x, habits: { ...EMPTY.habits, ...x.habits }, kumon: { ...EMPTY.kumon, ...x.kumon }, words: { ...EMPTY.words, ...x.words } })

export const getState = () => { load(); return state }
export function update(f: (s: State) => Partial<State>) {
  load(); state = { ...state, ...f(state) }
  if (state.attempts.length > 6000) state = { ...state, attempts: state.attempts.slice(-6000) }
  try { localStorage.setItem(KEY, JSON.stringify(state)) } catch { /* 存不進去時仍保留在記憶體 */ }
  subs.forEach(f => f())
}
export function useStore() { return useSyncExternalStore(cb => { subs.add(cb); return () => { subs.delete(cb) } }, getState, () => EMPTY) }

export const exportData = () => JSON.stringify(getState())
/** 匯入備份；格式不對就回 false，不動原本資料 */
export function importData(raw: string) {
  try {
    const x = JSON.parse(raw)
    if (x?.v !== 1 || !Array.isArray(x.attempts) || !Array.isArray(x.scores) || !Array.isArray(x.exams)) return false
    update(() => merge(x)); return true
  } catch { return false }
}
export const uid = () => Math.random().toString(36).slice(2, 10)
