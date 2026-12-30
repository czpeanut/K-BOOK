import * as THREE from 'three'
import { MENU } from '@/lib/menu'
import { Guide, loadGuide } from './guide'
import { shared } from './toon'
import { Burst, floor, Gather, petals, sky, tree } from './world'
import { mainCard, mainPlate, subPanel, type Panel } from './cards'
import { v } from './geo'

export type HubEvents = {
  /** 目前選了哪個主選單（null＝主畫面） */
  onSelect: (i: number | null) => void
  /** 滑過哪一塊：主選單 i，或子選單 [i, j]；null＝沒有 */
  onHover: (h: { main: number; sub?: number } | null) => void
  onGo: (href: string) => void
  onReady: () => void
  /** 角色成形、開始打招呼 */
  onStart: () => void
  /** 正在揮手變選項 */
  onBusy: () => void
  /** 對話框要貼在哪裡（畫布像素）：電腦版在頭頂上方，手機版在臉的右邊 */
  onAnchor: (x: number, y: number, side: 'top' | 'right') => void
}

/** 載入角色模型後建立場景 */
export const createHub = async (el: HTMLElement, ev: HubEvents, o: { quick: boolean; still: boolean }) => new HubScene(await loadGuide(), el, ev, o)

export class HubScene {
  private r: THREE.WebGLRenderer; private s = new THREE.Scene(); private cam = new THREE.PerspectiveCamera(30, 1, 0.1, 80)
  private guide: Guide; private floor = floor(); private trees = [tree(7, 1), tree(23, 0.72), tree(41, 0.6)]
  private main: Panel[] = []; private subs: Panel[] = [];
  private sel: number | null = null; private hover: { main: number; sub?: number } | null = null; private focus = false
  private tall = true; private W = 1; private H = 1; private key = ''; private L = { cw: 0.4, x0: 0, cy: 0.9, s: 1, pw: 0.8, ph: 0.17, step: 0.18, top: 0.9, sx: 0.8, sw: 1.4, sh: 0.26 }
  private t = 0; private last = 0; private raf = 0; private jobs: { at: number; f: () => void }[] = []; private leaving = false; private opened = false
  private ptr = new THREE.Vector2(9, 9); private sway = new THREE.Vector2(); private look = v(0, 1, 0); private camPos = v(0, 1, 4); private camGoal = v(0, 1, 4); private lookGoal = v(0, 1, 0)
  private lean = 0; private slow = 0; private ro: ResizeObserver; private grow = 0
  private bursts = [new Burst(), new Burst(), new Burst(), new Burst()]; private gather = new Gather(); private nb = 0; private ghosts: Panel[] = []
  private close = 0; private pullBack = false; private rate = 1; private gestAt = 9; private gestEnd = 0; private gestN = 0; private leafT = 9; private leaf: THREE.Mesh

  constructor(gltf: Awaited<ReturnType<typeof loadGuide>>, private el: HTMLElement, private ev: HubEvents, private o: { quick: boolean; still: boolean }) {
    this.guide = new Guide(gltf)
    const r = this.r = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    r.outputColorSpace = THREE.LinearSRGBColorSpace; r.setPixelRatio(Math.min(devicePixelRatio, 2)); el.append(r.domElement)
    this.s.add(sky(), this.floor, this.guide.root, this.gather.mesh, ...this.bursts.map(b => b.mesh)); if (!o.still) this.s.add(petals())
    const at: [number, number, number][] = [[-2.35, 0, -2.4], [2.9, 0, -4.6], [-4.6, 0, -5.6]]
    this.trees.forEach((t, i) => { t.group.position.set(...at[i]); t.group.rotation.y = i * 2; this.s.add(t.group) })
    { const h = new THREE.Shape(); h.moveTo(0, -0.02); h.bezierCurveTo(0.02, -0.008, 0.016, 0.018, 0.004, 0.02); h.lineTo(0, 0.014); h.lineTo(-0.004, 0.02); h.bezierCurveTo(-0.016, 0.018, -0.02, -0.008, 0, -0.02); this.leaf = new THREE.Mesh(new THREE.ShapeGeometry(h), new THREE.MeshBasicMaterial({ color: '#f59db6', side: THREE.DoubleSide })); this.leaf.visible = false; this.s.add(this.leaf) }
    this.guide.camera = this.cam
    this.ro = new ResizeObserver(() => { if (el.clientWidth && el.clientHeight) this.resize() })   // 換頁移除畫布時尺寸會變 0，不能照這個大小重排
    this.ro.observe(el); this.resize()
    const c = r.domElement
    c.addEventListener('pointermove', this.move); c.addEventListener('pointerleave', this.leave); c.addEventListener('click', this.click)
    this.last = performance.now(); this.raf = requestAnimationFrame(this.frame)
    this.intro()
  }

  // ── 版面 ──
  /** 兩套版面，都先用螢幕像素規劃，再換算成場景裡的公尺（ppm＝每公尺幾像素） */
  private resize() {
    const W = this.W = this.el.clientWidth || 1, H = this.H = this.el.clientHeight || 1, L = this.L, root = this.guide.root
    this.r.setSize(W, H); this.cam.aspect = W / H; this.cam.updateProjectionMatrix()
    const tall = this.tall = W / H > 1.05, HEAD = 1.54, t15 = Math.tan(Math.PI / 12); let ppm: number, d: number, yc: number
    if (tall) {
      // 電腦：左邊全身引導員，右邊五張直式卡；選了之後，那張卡留在她旁邊，子選單排在右側
      const low = H < 520, top = low ? 84 : 142, base = low ? 0.62 : -0.07   // 橫放的手機高度不夠，只拍上半身
      ppm = Math.min((H - top - 8) / (HEAD - base), W / 2.55); d = H / ppm / 2 / t15; yc = HEAD - (H / 2 - top) / ppm
      const Wm = W / ppm, m = 0.12, man = 0.76, lo = Math.max(base, 0.1), cw = L.cw = Math.min(0.5, (Wm - m * 2 - man) / 5.3, (HEAD - lo - 0.02) / 1.094 * 0.4)
      const total = man + cw * 5.3; L.x0 = -total / 2 + man; L.cy = (HEAD + lo) / 2; L.s = cw / 0.4
      root.position.set(-total / 2 + 0.33, 0, 0); root.rotation.y = 0.24
      const l = L.x0 + cw * 1.06 + 0.07, rr = Math.min(Wm / 2 - m - (low ? 0.08 : 0), total / 2 + 0.06); L.sw = Math.min(1.75, rr - l); L.sx = l + L.sw / 2; L.sh = Math.min(0.27, (HEAD - lo) / (low ? 5 : 4.5), L.sw / 4.4)
      this.camGoal.set(0, yc + 0.06, d); this.lookGoal.set(0, yc, 0)
    } else {
      // 手機：上半是引導員的半身，下半是拇指按得到的五條橫式按鈕；選了之後同一個位置換成「主選單＋子選單」
      const gap = 8, foot = 18, ph = Math.max(54, Math.min(88, (H * 0.53 - foot - gap * 4) / 5)), pw = Math.min(W - 24, 560), top = 82, y0 = H - foot - ph * 5 - gap * 4
      ppm = (y0 - top + 14) / 0.66; d = H / ppm / 2 / t15; yc = HEAD - (H / 2 - top) / ppm
      const z = 0.25, f = (d - z) / d / ppm; L.pw = pw * f; L.ph = ph * f; L.step = (ph + gap) * f; L.top = yc + (H / 2 - y0 - ph / 2) * f
      root.position.set(-0.21 * Math.min(W, 620) / ppm, 0, -0.12); root.rotation.y = 0.14
      this.camGoal.set(0, yc, d); this.lookGoal.set(0, yc, 0)
    }
    this.uni().uCenter.value.set(root.position.x, root.position.z)
    if (!this.opened) { this.camPos.copy(this.camGoal); this.look.copy(this.lookGoal) }
    const key = tall ? `t${(L.sw / L.sh).toFixed(1)}` : `p${(L.pw / L.ph).toFixed(1)}`
    if (key !== this.key) { this.key = key; this.buildMain() }
    this.layout(); if (this.opened) [...this.main, ...this.subs].forEach(p => p.snap())
  }

  private buildMain() {
    this.main.forEach(p => { this.s.remove(p.g); p.dispose() })
    this.main = MENU.map(m => { const p = this.tall ? mainCard(m) : mainPlate(m, 0.8, 0.8 * this.L.ph / this.L.pw); this.s.add(p.g); if (this.opened) p.reveal = 1; return p })
    if (this.sel !== null) { this.dropSubs(); this.buildSubs(this.sel); this.subs.forEach(p => { p.reveal = 1 }) }
  }

  private layout() {
    const L = this.L, k = this.tall ? 1 : L.pw / 0.8
    this.main.forEach((p, i) => {
      const on = this.sel === null || i === this.sel, slot = this.sel === null ? i : 0; p.dim = 0
      if (!on) { if (this.opened && !p.swarm.active) p.reveal = 0; return }   // 沒選到的留在原地散開
      if (this.tall) { const c = this.sel === null ? i - 2 : 0; p.pos.set(L.x0 + L.cw / 2 + slot * L.cw * 1.06, L.cy, 0.05 + c * c * 0.025); p.rot.set(0, this.sel === null ? -c * 0.075 : 0.1, 0); p.scale = L.s }
      else { p.pos.set(0, L.top - slot * L.step, 0.25); p.rot.set(0, 0, 0); p.scale = k }
      if (this.opened && !p.swarm.active) p.reveal = 1
    })
    const m = this.subs.length
    this.subs.forEach((p, j) => {
      if (this.tall) { p.pos.set(L.sx, L.cy + ((m - 1) / 2 - j) * L.sh * 1.14, 0.12); p.rot.set(0, -0.06, 0); p.scale = 1 }
      else { p.pos.set(0, L.top - (j + 1) * L.step, 0.25); p.rot.set(0, 0, 0); p.scale = k }
    })
  }

  private buildSubs(i: number) {
    const m = MENU[i], L = this.L, [w, h] = this.tall ? [L.sw, L.sh] : [0.8, 0.8 * L.ph / L.pw]
    this.subs = m.subs.map((s, j) => { const p = subPanel(s, j, m.color, w, h); this.s.add(p.g); return p })
  }
  private dropSubs(fade = false) {
    for (const p of this.subs) { if (fade && !this.o.still) { p.scatter(); this.ghosts.push(p) } else { this.s.remove(p.g); p.dispose() } }
    this.subs = []
  }

  // ── 演出 ──
  private after(sec: number, f: () => void) { if (this.o.still) f(); else this.jobs.push({ at: this.t + sec, f }) }

  private uni() { return (this.floor.material as THREE.ShaderMaterial).uniforms }
  private boom(p: THREE.Vector3, size = 0.5) { if (!this.o.still) this.bursts[this.nb++ % this.bursts.length].fire(p, size) }
  private ripple(x: number, z: number) { const u = this.uni(); u.uPAt.value.set(x, z); u.uPulse.value = 0 }

  /** 揮一道弧，方塊從掌心掃過的地方冒出來，依序聚合成 list。回傳全部成形要多久 */
  private conjure(list: Panel[], wind: number, dur: number) {
    const g = this.guide, w0 = wind + dur * 0.3, gap = dur * 0.8 / Math.max(1, list.length), sh = () => g.shoulder()   // 手離開身體前面才開始冒方塊
    g.sweep(wind, dur, this.tall ? 0 : 0.12)
    list.forEach((p, i) => this.after(w0 + i * gap, () => { g.target = p.pos.clone(); p.form(sh()); this.after(0.85, () => this.ripple(p.pos.x, p.pos.z)) }))
    const end = w0 + (list.length - 1) * gap + list[0].swarm.total
    this.after(wind + dur + 0.45, () => { g.setPose('present') }); this.after(end, () => { g.target = null })
    return end
  }

  /** 完整開場：世界鋪開、方塊凝聚成角色 → 近景揮手 → 鏡頭拉遠 → 揮出五個選項。之後再回到入口用短版 */
  private intro() {
    const g = this.guide, q = this.o.quick, root = g.root.position
    if (this.o.still) { this.opened = true; this.main.forEach(p => { p.reveal = 1; p.snap() }); this.ev.onStart(); this.ev.onReady(); g.setPose('present'); this.settle(); return }
    let d = 0.1
    if (!q) {
      g.appear.value = -0.3; this.close = 1; this.uni().uOpen.value = 0
      this.after(1.45, () => { g.setPose('wave'); g.say(2); this.ev.onStart(); this.boom(v(root.x, 1.0, root.z), 0.75); this.ripple(root.x, root.z) })
      this.after(2.7, () => { this.pullBack = true }); d = 3.4
    } else { this.ev.onStart(); g.say(1.4) }
    this.after(d, () => { const end = this.conjure(this.main, q ? 0.3 : 0.42, q ? 0.6 : 0.8); this.after(end, () => { this.opened = true; this.rate = 1; this.gestAt = this.t + 6; this.ev.onReady() }) })
  }

  /** 選主選單：其他選項散成方塊，再揮一次手，把子選單聚合出來 */
  select(i: number | null) {
    if (this.leaving || i === this.sel) return
    this.jobs = []; this.gestEnd = 0; this.gestAt = this.t + 9; this.opened = true; this.rate = 1; this.main.forEach(p => { p.hot = 0 })
    const was = this.sel; this.sel = i; this.hover = null; this.ev.onSelect(i); const g = this.guide; g.say(2); g.target = null
    if (i === null) {
      this.dropSubs(true); this.layout()
      this.main.forEach((p, k) => { if (k === was) return; if (this.o.still) p.reveal = 1; else p.reveal = 0 })
      if (this.o.still) { g.setPose('present'); this.settle(); return }
      this.ev.onBusy(); const end = this.conjure(this.main.filter((_, k) => k !== was), 0.2, 0.5); this.after(end, () => this.ev.onReady()); return
    }
    this.dropSubs(); this.buildSubs(i)
    const card = this.main[i]
    if (this.o.still) { this.layout(); this.subs.forEach(p => { p.reveal = 1; p.snap() }); this.settle(); return }
    this.main.forEach((p, k) => { if (k !== i) p.scatter() }); this.layout()
    card.shine(); this.boom(card.g.position.clone().add(v(0, 0, 0.1)), 0.5); this.ripple(card.pos.x, card.pos.z); this.ev.onBusy()
    const end = this.conjure(this.subs, 0.26, 0.55); this.after(end, () => this.ev.onReady())
  }

  go(j: number) {
    if (this.leaving || this.sel === null) return
    const href = MENU[this.sel].subs[j].href, p = this.subs[j]
    this.leaving = true; this.jobs = []
    if (this.o.still) { this.ev.onGo(href); return }
    this.guide.setPose('cheer'); this.guide.target = null; this.guide.mood({ smile: 1 })
    ;[...this.main, ...this.subs].forEach(m => { if (m !== p) m.scatter() })
    p.hot = 0; p.pos.set(0, this.lookGoal.y, this.camGoal.z - p.w * p.scale / (0.9 * 2 * Math.tan(Math.PI / 12) * this.W / this.H))   // 飛到眼前，剛好九成寬; p.rot.set(0, 0, 0); p.shine()
    this.boom(p.g.position.clone(), 0.6); this.ripple(this.guide.root.position.x, this.guide.root.position.z)
    this.after(0.8, () => this.ev.onGo(href))
  }

  setHover(h: { main: number; sub?: number } | null, focus = false) {
    if (this.leaving || !this.opened) return
    if (h?.main === this.hover?.main && h?.sub === this.hover?.sub) return
    this.hover = h; this.focus = focus; this.gestAt = this.t + 7; if (this.gestEnd) this.gestEnd = 0
    { const p = h ? (h.sub !== undefined ? this.subs[h.sub] : this.main[h.main]) : null; if (focus && p) p.tx = p.ty = 0; p?.shine() }
    this.main.forEach((p, i) => { p.hot = h && h.sub === undefined && h.main === i && i !== this.sel ? 1 : 0; })
    this.subs.forEach((p, j) => { p.hot = h?.sub === j ? 1 : 0 })
    if (this.jobs.length === 0) {
      const p = h ? (h.sub !== undefined ? this.subs[h.sub] : this.main[h.main]) : null
      this.guide.setPose(p ? 'point' : 'present'); this.guide.target = p ? p.pos.clone() : null
    }
    if (h) this.guide.say(1.1)
    this.ev.onHover(h); this.r.domElement.style.cursor = h ? 'pointer' : 'default'
    if (this.o.still) this.settle()
  }

  pose(name: string) { this.guide.setPose(name) }

  // ── 輸入 ──
  private pick(e: PointerEvent | MouseEvent) {
    const b = this.r.domElement.getBoundingClientRect(); this.ptr.set(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1)
    const ray = new THREE.Raycaster(); ray.setFromCamera(this.ptr, this.cam)
    const vis = (p: Panel) => p.reveal > 0
    const hit = ray.intersectObjects([...this.main, ...this.subs].filter(vis).map(p => p.hit), false)[0]
    if (!hit) return null
    const pan = [...this.main, ...this.subs].find(p => p.hit === hit.object)!, l = pan.g.worldToLocal(hit.point.clone()); pan.tx = l.x / pan.w; pan.ty = l.y / pan.h
    const j = this.subs.findIndex(p => p.hit === hit.object); if (j >= 0) return { main: this.sel!, sub: j }
    return { main: this.main.findIndex(p => p.hit === hit.object) }
  }
  private move = (e: PointerEvent) => { if (e.pointerType !== 'touch') this.setHover(this.pick(e)) }
  private leave = () => { this.ptr.set(0, 0); if (!this.focus) this.setHover(null) }
  private click = (e: MouseEvent) => { if (!this.opened) { this.rate = 4; return }   // 開場中點一下＝快轉
    const h = this.pick(e); if (!h) return; if (h.sub !== undefined) this.go(h.sub); else this.select(h.main === this.sel ? null : h.main) }

  // ── 每一格 ──
  private settle() { for (let i = 0; i < 80; i++) this.step(0.05) }

  /** 沒人操作時的小動作：撥頭髮、接花瓣、招手 */
  private gestures(dt: number) {
    const g = this.guide
    if (this.opened && !this.leaving && !this.hover && !this.jobs.length && this.t > this.gestAt) {
      const n = (this.tall ? ['petal', 'hair', 'beckon'] : ['petal', 'hair'])[this.gestN++ % (this.tall ? 3 : 2)]; g.setPose(n); this.gestEnd = this.t + 2.7; this.gestAt = this.t + 11
      if (n === 'petal') { this.leafT = 0; g.target = v(0, 0, 0) }
    }
    if (this.gestEnd && this.t > this.gestEnd) { this.gestEnd = 0; g.setPose('present'); g.target = null }
    const l = this.leaf; l.visible = this.leafT < 3.6; if (!l.visible) return
    this.leafT += dt; const T = this.leafT, h = g.handPos().add(v(0, 0.035, 0.01)), f = Math.max(0, 1 - T / 1.5), out = Math.max(0, T - 2.5)
    l.position.set(h.x + Math.sin(T * 3.4) * 0.11 * f - out * 0.9, h.y + 0.55 * f + out * out * 0.5, h.z + 0.05 * f + out * 0.2); l.rotation.set(-1.1 + Math.sin(T * 4) * f + out * 5, Math.cos(T * 3) * f, T * f * 2 + out * 4); l.scale.setScalar(1.5 * Math.max(0, 1 - out * 0.9))
    if (this.gestEnd && !this.hover) g.target = l.position.clone()
  }

  private step(dt: number) {
    this.t += dt; if (!this.o.still) shared.uTime.value = this.t
    const due = this.jobs.filter(j => j.at <= this.t); if (due.length) { this.jobs = this.jobs.filter(j => j.at > this.t); due.forEach(j => j.f()) }
    this.grow = this.o.quick || this.o.still ? 3 : Math.min(3, this.grow + dt * 0.95); this.trees.forEach(t => t.grow(this.grow))
    ;(this.floor.material as THREE.ShaderMaterial).uniforms.uPulse.value += dt * 0.7
    const U = this.uni(); if (U.uOpen.value < 30) U.uOpen.value += dt * (1.2 + U.uOpen.value * 1.6)
    const A = this.guide.appear; if (A.value < 3) { A.value += dt * (A.value < 1.9 ? 1.45 : 9); this.gather.mesh.position.copy(this.guide.root.position); this.gather.set(A.value) } else this.gather.set(9)
    for (const b of this.bursts) b.update(dt)
    if (this.pullBack) this.close = Math.max(0, this.close - dt / 1.5)
    this.gestures(dt)
    this.guide.update(dt); const hand = this.guide.handPos()
    for (const p of [...this.main, ...this.subs, ...this.ghosts]) p.update(dt, this.o.still ? 0 : this.t, hand)
    if (this.ghosts.length) this.ghosts = this.ghosts.filter(p => { if (p.swarm.active) return true; this.s.remove(p.g); p.dispose(); return false })
    const k = 1 - Math.exp(-dt * 3); this.lean += ((this.sel === null ? 0 : 1) - this.lean) * k; this.sway.lerp(this.ptr.x > 2 || this.o.still ? new THREE.Vector2() : this.ptr, k * 0.7)
    this.camPos.lerp(this.camGoal, k); this.look.lerp(this.lookGoal, k)
    this.cam.position.set(this.camPos.x + this.sway.x * 0.12, this.camPos.y + this.sway.y * 0.05, this.camPos.z - this.lean * 0.05)
    const c = this.close * this.close * (3 - 2 * this.close), at = this.look.clone(); if (c > 0) { const o = this.guide.root.position; this.cam.position.lerp(v(o.x + 0.3 - (1 - this.close) * 0.2, 1.3, o.z + 2.75), c); at.lerp(v(o.x + 0.02, 1.2, o.z), c) }
    this.cam.lookAt(at)
  }

  private frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame)
    const raw = Math.max(0, (now - this.last) / 1000); this.last = now   // 第一格的時間戳可能比建立場景還早
    if (raw > 0.045 && raw < 0.5) { if (++this.slow === 40 && this.r.getPixelRatio() > 1) { this.r.setPixelRatio(1); this.r.setSize(this.W, this.H) } } else this.slow = Math.max(0, this.slow - 1)
    for (let i = 0; i < this.rate; i++) this.step(Math.min(raw, 0.06)); this.r.render(this.s, this.cam)
    const h = this.guide.head.getWorldPosition(v(0, 0, 0)); h.x += this.tall ? -0.02 : 0.15; h.y += this.tall ? 0.25 : 0.06; h.project(this.cam)
    this.ev.onAnchor((h.x + 1) / 2 * this.W, (1 - h.y) / 2 * this.H, this.tall ? 'top' : 'right')
  }

  dispose() {
    cancelAnimationFrame(this.raf); this.ro.disconnect(); this.main.concat(this.subs, this.ghosts).forEach(p => p.dispose())
    this.s.traverse(o => { if (o instanceof THREE.Mesh || o instanceof THREE.Line) { o.geometry.dispose(); const m = o.material as THREE.ShaderMaterial; m.uniforms?.uMap?.value?.dispose?.(); m.dispose() } })
    this.r.dispose(); this.r.forceContextLoss(); this.r.domElement.remove()
  }
}
export { preload } from './guide'
