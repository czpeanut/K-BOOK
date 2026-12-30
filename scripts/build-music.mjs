// 把 scripts/song.ts 的曲子算成 public/music/theme.mp3（需要 playwright 的 Chromium 與 ffmpeg）
import { build } from 'esbuild'
import { spawnSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)('playwright')
const SR = 44100, PART = 8, PARTS = 8, TAIL = 4   // 兩輪共 64 小節，分段平行算再疊起來
const js = (await build({ entryPoints: ['scripts/song.ts'], bundle: true, write: false, globalName: 'Song', format: 'iife' })).outputFiles[0].text
const b = await chromium.launch(), seg = Array(PARTS); let BAR = 0
const work = async k => {
  const p = await b.newPage(); await p.addScriptTag({ content: js })
  const r = await p.evaluate(async ([n0, bars, tail, sr]) => {
    const { band, BAR } = Song, c = new OfflineAudioContext(2, Math.ceil((bars * BAR + tail) * sr), sr), play = band(c, c.destination)
    for (let i = 0; i < bars; i++) play(n0 + i, 0.05 + i * BAR)
    const a = await c.startRendering(), out = []
    for (let ch = 0; ch < 2; ch++) { const u = new Uint8Array(a.getChannelData(ch).buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); out.push(btoa(s)) }
    return { BAR, out }
  }, [k * PART, PART, TAIL, SR])
  BAR = r.BAR; seg[k] = r.out.map(s => { const u = Buffer.from(s, 'base64'); return new Float32Array(u.buffer.slice(u.byteOffset, u.byteOffset + u.length)) }); await p.close()
}
for (let k = 0; k < PARTS; k += 4) await Promise.all([0, 1, 2, 3].map(i => work(k + i)))
await b.close()
const len = Math.ceil((PART * PARTS * BAR + TAIL) * SR), mix = new Float32Array(len * 2); let peak = 0
seg.forEach((s, k) => { const at = Math.round(k * PART * BAR * SR); for (let ch = 0; ch < 2; ch++) s[ch].forEach((x, i) => { if (at + i < len) mix[(at + i) * 2 + ch] += x }) })
for (const x of mix) peak = Math.max(peak, Math.abs(x))
for (let i = 0; i < mix.length; i++) mix[i] *= 0.7 / peak
mkdirSync('public/music', { recursive: true })
const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'f32le', '-ar', `${SR}`, '-ac', '2', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '64k', '-map_metadata', '-1', 'public/music/theme.mp3'], { input: Buffer.from(mix.buffer), maxBuffer: 1 << 28 })
if (r.status) throw new Error(String(r.stderr || r.error))
console.log('peak', peak.toFixed(2), 'sec', (len / SR).toFixed(1))
