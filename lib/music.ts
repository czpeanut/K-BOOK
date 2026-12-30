// 背景音樂播放。曲子是自己寫的，樂譜在 scripts/song.ts，改完跑 npm run music 重新產生音檔。
const KEY = 'kbook.music', SRC = '/music/theme.mp3', LEVEL = { hub: 0.8, page: 0.38 }
let ctx: AudioContext | null = null, gain: GainNode | null = null, el: HTMLAudioElement | null = null
let level: keyof typeof LEVEL = 'hub', duck = false, on = false, nap = 0
const subs = new Set<() => void>(), tell = () => subs.forEach(f => f())
export const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }
export const playing = () => on
/** 使用者有沒有關掉過（預設開） */
export const wanted = () => { try { return localStorage.getItem(KEY) !== '0' } catch { return true } }
const keep = (v: boolean) => { try { localStorage.setItem(KEY, v ? '1' : '0') } catch { /* 記不住就下次再問 */ } }
/** 淡入淡出到現在該有的音量 */
const vol = () => { if (ctx && gain) gain.gain.setTargetAtTime(on && !document.hidden ? LEVEL[level] * (duck ? 0.15 : 1) : 0, ctx.currentTime, on && !document.hidden ? 0.35 : 0.12) }
const wake = () => { clearTimeout(nap); void ctx?.resume(); vol(); el?.play().catch(() => { on = false; tell() }) }   // 放不出來就當成沒開，使用者可以再按一次
const sleep = () => { vol(); clearTimeout(nap); nap = window.setTimeout(() => { el?.pause(); void ctx?.suspend() }, 600) }

/** 一定要在點擊或按鍵的當下呼叫，瀏覽器才准出聲 */
export function start() {
  if (on || typeof AudioContext === 'undefined') return
  if (!ctx) {
    ctx = new AudioContext(); gain = ctx.createGain(); gain.gain.value = 0
    el = new Audio(SRC); el.loop = true; ctx.createMediaElementSource(el).connect(gain).connect(ctx.destination)
    document.addEventListener('visibilitychange', () => { if (!on) return; if (document.hidden) sleep(); else wake() })   // 切走就停，回來接著播
  }
  on = true; keep(true); wake(); tell()
}
export function stop() { on = false; keep(false); sleep(); tell() }
export function setLevel(l: keyof typeof LEVEL) { level = l; if (on) vol() }
/** 唸單字時先壓低音樂 */
export function setDuck(d: boolean) { duck = d; if (on) vol() }
