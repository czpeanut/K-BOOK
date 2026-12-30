// 背景音樂的樂譜與音色。由 scripts/build-music.mjs 算成 public/music/theme.mp3，網站播放的是音檔（手機才不會吃力）。
// D 大調、每分鐘 76 拍、32 小節（A A' B A'），一輪約 100 秒；第二輪換成音樂盒、留白多一點，聽久才不膩。

const N: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
/** 'F#5' → MIDI 音高 */
export const midi = (s: string) => N[s[0]] + (s.includes('#') ? 1 : 0) + 12 * (+s.slice(-1) + 1)
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12)

const CH: Record<string, string> = { Gmaj7: 'G3 B3 D4 F#4', A: 'A3 C#4 E4 A4', 'F#m7': 'F#3 A3 C#4 E4', Bm7: 'B3 D4 F#4 A4', Em7: 'E3 G3 B3 D4', A7: 'A3 C#4 E4 G4', D: 'D3 A3 D4 F#4' }
/** 每小節 [和弦, 旋律]；旋律是「音:幾個八分音符」，- 是休止 */
const A1 = [['Gmaj7', 'F#5:3 E5:1 D5:2 B4:2'], ['A', 'C#5:3 D5:1 E5:4'], ['F#m7', 'A4:2 C#5:2 E5:3 D5:1'], ['Bm7', 'D5:6 -:2'], ['Em7', 'G5:3 F#5:1 E5:2 D5:2'], ['A7', 'E5:2 F#5:1 E5:1 C#5:2 A4:2'], ['D', 'D5:4 F#5:2 A5:2'], ['D', 'F#5:6 -:2']]
const A2 = [...A1.slice(0, 4), ['Em7', 'G5:2 F#5:2 E5:2 B4:2'], ['A7', 'C#5:3 D5:1 E5:2 C#5:2'], ['D', 'D5:6 -:2'], ['D', '-:8']]
const B1 = [['Bm7', '-:2 F#5:2 B5:3 A5:1'], ['F#m7', 'A5:2 F#5:2 C#5:4'], ['Gmaj7', '-:2 D5:2 G5:3 F#5:1'], ['D', 'F#5:2 E5:1 D5:1 A4:4'], ['Em7', '-:2 B4:2 E5:2 G5:2'], ['F#m7', 'F#5:3 E5:1 C#5:4'], ['Gmaj7', 'B4:2 D5:2 G5:2 F#5:2'], ['A7', 'E5:6 -:2']]
export type Bar = { chord: number[]; tune: { at: number; len: number; m: number }[]; sum: number }
export const SONG: Bar[] = [...A1, ...A2, ...B1, ...A2].map(([c, t]) => {
  let at = 0; const tune: Bar['tune'] = []
  for (const x of t.split(' ')) { const [n, l] = x.split(':'); if (n !== '-') tune.push({ at, len: +l, m: midi(n) }); at += +l }
  return { chord: CH[c].split(' ').map(midi), tune, sum: at }
})
const E8 = 60 / 76 / 2
export const BAR = E8 * 8

/** 樂團：接好混響與總音量，回傳「演奏第 n 小節」 */
export function band(ctx: BaseAudioContext, out: AudioNode) {
  const rnd = (n: number) => { const x = Math.sin(n * 91.7) * 43758.5; return x - Math.floor(x) }
  const mix = ctx.createGain(), wet = ctx.createGain(), verb = ctx.createConvolver(), soft = ctx.createBiquadFilter()
  const L = Math.floor(ctx.sampleRate * 2.2), ir = ctx.createBuffer(2, L, ctx.sampleRate)
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let y = 0; for (let i = 0; i < L; i++) { y += ((Math.random() * 2 - 1) - y) * 0.35; d[i] = y * (1 - i / L) ** 3 } }
  verb.buffer = ir; soft.type = 'lowpass'; soft.frequency.value = 5200; wet.gain.value = 0.35
  mix.connect(soft).connect(out); mix.connect(wet).connect(verb).connect(soft)

  const tone = (type: OscillatorType, f: number, t: number, vol: number, atk: number, dur: number, to: AudioNode) => {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = f
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + atk); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    o.connect(g).connect(to); o.start(t); o.stop(t + dur + 0.02); o.onended = () => { o.disconnect(); g.disconnect() }
  }
  const piano = (m: number, t: number, vol: number, dur: number) => { const f = hz(m); tone('sine', f, t, vol, 0.008, dur, mix); tone('triangle', f, t, vol * 0.35, 0.006, dur * 0.6, mix); tone('sine', f * 2, t, vol * 0.18, 0.004, dur * 0.35, mix) }
  const box = (m: number, t: number, vol: number) => { const f = hz(m + 12); tone('sine', f, t, vol * 0.6, 0.003, 1.5, mix); tone('sine', f * 3.01, t, vol * 0.08, 0.002, 0.35, mix) }
  const pad = (m: number, t: number) => { const f = hz(m), o = ctx.createOscillator(), g = ctx.createGain(), p = ctx.createBiquadFilter(); o.type = 'triangle'; o.frequency.value = f; o.detune.value = (m % 5) * 3 - 6; p.type = 'lowpass'; p.frequency.value = 900
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.028, t + 0.9); g.gain.setValueAtTime(0.028, t + BAR - 0.3); g.gain.linearRampToValueAtTime(0, t + BAR + 0.7)
    o.connect(p).connect(g).connect(mix); o.start(t); o.stop(t + BAR + 0.75); o.onended = () => { o.disconnect(); p.disconnect(); g.disconnect() } }

  return (n: number, t: number) => {
    const b = SONG[n % SONG.length], i = n % SONG.length, second = Math.floor(n / SONG.length) % 2 === 1, C = b.chord
    C.forEach(m => pad(m, t))
    const root = C[0] >= 55 ? C[0] - 24 : C[0] - 12; tone('sine', hz(root + 12), t, 0.13, 0.02, E8 * 5, mix); tone('sine', hz(root + 12), t + E8 * 5, 0.07, 0.02, E8 * 3, mix)
    ;[0, 2, 1, 3, 2, 1, 3, 2].forEach((k, j) => { if (second && j % 2 && i % 4 !== 3) return; piano(C[k], t + j * E8 + rnd(n * 8 + j) * 0.012, 0.045 + rnd(n + j * 3) * 0.018 + (j ? 0 : 0.012), 1.5) })
    // 旋律：第二輪前八小節留白，之後交給音樂盒
    if (second && i < 8) return
    b.tune.forEach((x, j) => { const at = t + x.at * E8 + rnd(n * 5 + j) * 0.014, vol = 0.1 + (x.at % 4 ? 0 : 0.02); if (second) box(x.m, at, vol); else piano(x.m, at, vol, Math.max(1, x.len * E8 * 1.5)) })
  }
}
