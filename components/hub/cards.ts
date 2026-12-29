import * as THREE from 'three'
import { canvasTex, outline, shared, toon } from './toon'
import { fin, grid, v } from './geo'
import type { Menu, SubMenu } from '@/lib/menu'

const FONT = "KDisplay, 'PingFang TC', 'Noto Sans TC', sans-serif", BODY = "'PingFang TC', 'Noto Sans TC', 'Microsoft JhengHei', sans-serif"
const NAVY = '#263459', PAPER = '#fffaf0'
const HASH = 'float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }'

/** 面板材質：uReveal 0→1 由像素方塊拼出來；uHot 為滑過時的亮邊 */
function panelMat(map: THREE.Texture | null, color: string, w: number, h: number) {
  return new THREE.ShaderMaterial({
    uniforms: { uMap: { value: map }, uColor: { value: new THREE.Color(color) }, uReveal: { value: 0 }, uHot: { value: 0 }, uDim: { value: 0 }, uS: { value: new THREE.Vector2(w, h) }, uLight: shared.uLight },
    vertexShader: 'uniform vec2 uS; varying vec2 q; varying vec2 u; varying vec3 n; void main(){ u = uv; q = position.xy + uS*.5; n = normalize(mat3(modelMatrix)*normal); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform sampler2D uMap; uniform vec3 uColor, uLight; uniform vec2 uS; uniform float uReveal, uHot, uDim; varying vec2 q; varying vec2 u; varying vec3 n; ${HASH}
      void main(){ vec2 g = floor(q/.034); float t = hash(g)*.55 + (1.-q.x/uS.x)*.45; if (t > uReveal*1.2) discard;
        vec3 c = ${map ? 'texture2D(uMap,u).rgb' : 'uColor*mix(.78,1.,smoothstep(-.1,.5,dot(n,uLight)))'};
        c = mix(vec3(.98,.76,.81), c, smoothstep(0.,.12,uReveal*1.2-t));
        c = mix(c, c*vec3(1.05,1.03,1.02)+.02, uHot); c = mix(c, vec3(.80,.88,.95), uDim*.45);
        gl_FragColor = vec4(c,1.); }`,
  })
}

function box(w: number, h: number, d: number, r: number) {
  const s = new THREE.Shape(), a = w / 2 - r, b = h / 2 - r
  s.absarc(a, b, r, 0, Math.PI / 2); s.absarc(-a, b, r, Math.PI / 2, Math.PI); s.absarc(-a, -b, r, Math.PI, Math.PI * 1.5); s.absarc(a, -b, r, Math.PI * 1.5, Math.PI * 2)
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 8 }); g.translate(0, 0, -d)
  const f = new THREE.ShapeGeometry(s, 8), p = f.attributes.position, uv = f.attributes.uv
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5)
  f.translate(0, 0, 0.001)
  return [g, f] as const
}

const plaidStrip = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) => {
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.fillStyle = '#5b6379'; c.fillRect(x, y, w, h)
  for (let i = 0; i < w; i += 60) { c.fillStyle = 'rgba(40,46,70,.55)'; c.fillRect(x + i, y, 26, h); c.fillStyle = 'rgba(240,215,195,.7)'; c.fillRect(x + i + 40, y, 2, h) }
  c.fillStyle = 'rgba(40,46,70,.45)'; c.fillRect(x, y + h * 0.35, w, h * 0.3); c.fillStyle = 'rgba(210,100,95,.7)'; c.fillRect(x, y + h * 0.2, w, 2); c.fillStyle = 'rgba(240,215,195,.7)'; c.fillRect(x, y + h * 0.82, w, 2)
  c.restore()
}
/** 太長就在最靠近中間的標點斷行 */
const wrap = (c: CanvasRenderingContext2D, t: string, max: number) => {
  if (c.measureText(t).width <= max) return [t]
  const cuts = [...t].map((ch, i) => ('，、'.includes(ch) ? i + 1 : 0)).filter(Boolean).sort((a, b) => Math.abs(a - t.length / 2) - Math.abs(b - t.length / 2))
  const k = cuts[0] ?? Math.ceil(t.length / 2); return [t.slice(0, k), t.slice(k)]
}

/** 直式主卡：上半是水手領（兩條白線＋紅領結），下半寫標題 */
const cardFace = (m: Menu) => canvasTex(512, 1400, c => {
  c.fillStyle = PAPER; c.fillRect(0, 0, 512, 1400)
  const vee = (dy: number) => { c.beginPath(); c.moveTo(-10, 330 + dy); c.lineTo(256, 640 + dy * 1.25); c.lineTo(522, 330 + dy) }
  c.fillStyle = NAVY; vee(0); c.lineTo(522, -10); c.lineTo(-10, -10); c.fill()
  c.strokeStyle = PAPER; c.lineWidth = 9; for (const d of [-34, -58]) { vee(d); c.stroke() }
  c.fillStyle = '#c93340'
  for (const s of [-1, 1]) { c.beginPath(); c.moveTo(256, 640); c.lineTo(256 + s * 74, 606); c.lineTo(256 + s * 62, 668); c.fill(); c.beginPath(); c.moveTo(256, 646); c.lineTo(256 + s * 52, 742); c.lineTo(256 + s * 14, 762); c.fill() }
  c.beginPath(); c.roundRect(232, 618, 48, 44, 14); c.fill()
  c.textAlign = 'center'; c.fillStyle = NAVY; const n = m.title.length; const fs = n <= 2 ? 118 : n === 3 ? 114 : 102
  c.font = `700 ${fs}px ${FONT}`; c.fillText(m.title, 256, 938)
  c.fillStyle = '#5d6480'; c.font = `500 40px ${BODY}`
  wrap(c, m.desc, 400).forEach((l, i) => c.fillText(l, 256, 1022 + i * 54))
  c.fillStyle = m.color; c.fillRect(206, 1140, 100, 8)
  c.fillStyle = '#5d6480'; c.font = `600 36px ${BODY}`; c.fillText(`${m.subs.length} 個項目`, 256, 1204)
  plaidStrip(c, 0, 1286, 512, 114)
})

/** 橫式面板：子選單，手機版的主選單也用這個 */
const plateFace = (t: string, d: string, color: string, badge?: string) => canvasTex(1360, 288, c => {
  c.fillStyle = PAPER; c.fillRect(0, 0, 1360, 288)
  c.fillStyle = NAVY; c.beginPath(); c.moveTo(0, 0); c.lineTo(212, 0); c.lineTo(268, 144); c.lineTo(212, 288); c.lineTo(0, 288); c.fill()
  c.strokeStyle = PAPER; c.lineWidth = 7; for (const o of [24, 44]) { c.beginPath(); c.moveTo(212 - o, -4); c.lineTo(268 - o, 144); c.lineTo(212 - o, 292); c.stroke() }
  if (badge) { c.fillStyle = PAPER; c.textAlign = 'center'; c.font = `700 92px ${FONT}`; c.fillText(badge, 92, 176) }
  c.textAlign = 'left'; c.fillStyle = NAVY
  let fs = 92; do { c.font = `700 ${fs}px ${FONT}`; fs -= 4 } while (c.measureText(t).width > 930)
  c.fillText(t, 322, 136)
  c.fillStyle = '#5d6480'; let f2 = 48; do { c.font = `500 ${f2}px ${BODY}`; f2 -= 2 } while (c.measureText(d).width > 900)
  c.fillText(d, 324, 220)
  c.fillStyle = color; c.beginPath(); c.moveTo(1262, 106); c.lineTo(1304, 144); c.lineTo(1262, 182); c.lineWidth = 14; c.strokeStyle = color; c.lineJoin = c.lineCap = 'round'; c.stroke()
  plaidStrip(c, 0, 272, 1360, 16)
})

export class Panel {
  g = new THREE.Group(); hit: THREE.Mesh
  pos = v(0, 0, 0); rot = v(0, 0, 0); scale = 1; reveal = 0; dim = 0; hot = 0
  icon?: THREE.Group
  private mats: THREE.ShaderMaterial[]; private line: THREE.Mesh
  constructor(public w: number, public h: number, tex: THREE.Texture, side: string) {
    const [b, f] = box(w, h, 0.035, 0.035)
    this.mats = [panelMat(null, side, w, h), panelMat(tex, '#fff', w, h)]
    this.line = new THREE.Mesh(fin(b.clone()), outline('#1d2745', 0.005)); this.line.visible = false
    this.hit = new THREE.Mesh(b, this.mats[0]); this.g.add(this.hit, new THREE.Mesh(f, this.mats[1]), this.line); this.g.visible = false
  }
  place(p: THREE.Vector3) { this.g.position.copy(p) }
  update(dt: number, t: number) {
    const k = 1 - Math.exp(-dt * 6.5), g = this.g, z = this.hot * 0.1
    g.position.lerp(v(this.pos.x, this.pos.y + this.hot * 0.025 + Math.sin(t * 1.3 + this.pos.x * 4 + this.pos.y * 5) * 0.006, this.pos.z + z), k)
    g.rotation.x += (this.rot.x - g.rotation.x) * k; g.rotation.y += (this.rot.y * (1 - this.hot * 0.6) - g.rotation.y) * k; g.rotation.z += (this.rot.z - g.rotation.z) * k
    g.scale.setScalar(g.scale.x + (this.scale * (1 + this.hot * 0.035) - g.scale.x) * k)
    for (const m of this.mats) { const u = m.uniforms; u.uReveal.value += (this.reveal - u.uReveal.value) * (1 - Math.exp(-dt * 4.2)); u.uHot.value += (this.hot - u.uHot.value) * k; u.uDim.value += (this.dim - u.uDim.value) * k }
    const r = this.mats[0].uniforms.uReveal.value; g.visible = r > 0.02; this.line.visible = r > 0.93
    if (this.icon) { this.icon.rotation.y = Math.sin(t * 0.9 + this.w * 9) * 0.35 + this.hot * Math.sin(t * 3) * 0.4; const s = Math.max(0.0001, Math.min(1, r * 1.4 - 0.4)) * (1 + this.hot * 0.14); this.icon.scale.setScalar(s) }
  }
  dispose() { this.g.traverse(o => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); const m = o.material as THREE.ShaderMaterial; m.uniforms?.uMap?.value?.dispose?.(); m.dispose() } }) }
}

/** 卡片上方浮著的小物件，也是一件件建模的 */
function icon(id: string) {
  const g = new THREE.Group(), l = outline('#2a2536', 0.0035)
  const add = (geo: THREE.BufferGeometry, color: string, x = 0, y = 0, z = 0, r?: [number, number, number]) => { fin(geo); if (r) geo.rotateX(r[0]).rotateY(r[1]).rotateZ(r[2]); geo.translate(x, y, z); g.add(new THREE.Mesh(geo, toon({ color, rim: 0.3 })), new THREE.Mesh(geo, l)) }
  const B = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d), C = (r: number, h: number, n = 20) => new THREE.CylinderGeometry(r, r, h, n), H = Math.PI / 2
  if (id === 'setup') {
    const s = new THREE.Shape(), T = 8
    for (let i = 0; i < T * 4; i++) { const a = (i / (T * 4)) * Math.PI * 2, r = i % 4 < 2 ? 0.095 : 0.072; i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r) }
    const h = new THREE.Path(); h.absarc(0, 0, 0.034, 0, Math.PI * 2, true); s.holes.push(h)
    const e = new THREE.ExtrudeGeometry(s, { depth: 0.032, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2 }); e.translate(0, 0, -0.016); add(e, '#8fb4de')
  } else if (id === 'insight') {
    [['#f3b6c4', 0.06], ['#f1c878', 0.1], ['#8cc7a8', 0.155]].forEach(([c, h], i) => add(B(0.045, h as number, 0.045), c as string, (i - 1) * 0.062, -0.075 + (h as number) / 2))
    add(B(0.21, 0.014, 0.08), '#fff6e6', 0, -0.083)
  } else if (id === 'study') {
    for (const s of [-1, 1]) {
      const rows = (o: number) => Array.from({ length: 2 }, (_, i) => Array.from({ length: 10 }, (_, j) => { const t = j / 9; return v(s * t * 0.115, (i ? -0.075 : 0.075) + o * 0, 0.022 * Math.sin(t * Math.PI * 0.9) + o - t * 0.004) }))
      const top = rows(0.012), bot = rows(-0.012)
      add(grid([bot[0], top[0], top[1], bot[1], bot[0]], { flip: s < 0 }), '#fffdf6')
      const cover = rows(-0.02), c2 = rows(-0.03); add(grid([c2[0], cover[0], cover[1], c2[1], c2[0]].map(r => r.map(p => p.clone().multiply(v(1.07, 1.07, 1)))), { flip: s < 0 }), '#c93340')
    }
    add(B(0.012, 0.09, 0.006), '#f1c878', 0.03, -0.055, 0.04)
  } else if (id === 'tools') {
    add(B(0.13, 0.175, 0.028), '#f1c878'); add(B(0.1, 0.038, 0.01), '#cfe6d6', 0, 0.054, 0.017)
    for (let i = 0; i < 9; i++) add(B(0.024, 0.02, 0.014), i === 8 ? '#c93340' : '#fffaf0', ((i % 3) - 1) * 0.036, 0.012 - Math.floor(i / 3) * 0.033, 0.018)
  } else {
    add(C(0.013, 0.2), '#9aa0b4', 0, 0, 0, [0, 0, H])
    for (const s of [-1, 1]) { add(C(0.062, 0.028, 26), '#a986c4', s * 0.07, 0, 0, [0, 0, H]); add(C(0.044, 0.022, 26), '#c9aede', s * 0.098, 0, 0, [0, 0, H]) }
    g.rotation.z = 0.35
  }
  const w = new THREE.Group(); w.add(g); return w
}

export function mainPanel(m: Menu, tall: boolean) {
  const p = tall ? new Panel(0.4, 1.094, cardFace(m), NAVY) : new Panel(0.8, 0.1694, plateFace(m.title, m.desc, m.color), NAVY)
  p.icon = icon(m.id); p.icon.position.set(tall ? 0 : -0.338, tall ? 0.33 : 0, tall ? 0.11 : 0.06); if (!tall) p.icon.children[0].scale.multiplyScalar(m.id === 'study' ? 0.4 : 0.52)
  p.g.add(p.icon); return p
}
export const subPanel = (s: SubMenu, i: number, color: string, w: number) => new Panel(w, w * 0.2118, plateFace(s.title, s.desc, color, String(i + 1)), NAVY)
