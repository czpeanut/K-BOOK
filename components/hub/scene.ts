import * as THREE from 'three'
import { MENU } from '@/lib/menu'
import { Guide, loadGuide } from './guide'
import { shared } from './toon'
import { floor, petals, Portal, sky, tree } from './world'
import { mainPanel, subPanel, type Panel } from './cards'
import { v } from './geo'

export type HubEvents = {
  /** 目前選了哪個主選單（null＝主畫面） */
  onSelect: (i: number | null) => void
  /** 滑過哪一塊：主選單 i，或子選單 [i, j]；null＝沒有 */
  onHover: (h: { main: number; sub?: number } | null) => void
  onGo: (href: string) => void
  onReady: () => void
  /** 對話框要貼在哪裡（畫布像素） */
  onAnchor: (x: number, y: number) => void
}

/** 載入角色模型後建立場景 */
export const createHub = async (el: HTMLElement, ev: HubEvents, o: { quick: boolean; still: boolean }) => new HubScene(await loadGuide(), el, ev, o)

export class HubScene {
  private r: THREE.WebGLRenderer; private s = new THREE.Scene(); private cam = new THREE.PerspectiveCamera(30, 1, 0.1, 80)
  private guide: Guide; private portal = new Portal(); private floor = floor(); private trees = [tree(7, 1), tree(23, 0.72), tree(41, 0.6)]
  private main: Panel[] = []; private subs: Panel[] = []; private threads: THREE.Line[] = []; private threadA = 0; private threadGoal = 0; private pulled: Panel[] = []
  private sel: number | null = null; private hover: { main: number; sub?: number } | null = null; private focus = false
  private tall = true; private W = 1; private H = 1; private viewW = 3; private plateScale = 1
  private t = 0; private last = 0; private raf = 0; private jobs: { at: number; f: () => void }[] = []; private leaving = false; private opened = false
  private ptr = new THREE.Vector2(9, 9); private sway = new THREE.Vector2(); private look = v(0, 1, 0); private camPos = v(0, 1, 4); private camGoal = v(0, 1, 4); private lookGoal = v(0, 1, 0)
  private slow = 0; private ro: ResizeObserver; private grow = 0

  constructor(gltf: Awaited<ReturnType<typeof loadGuide>>, private el: HTMLElement, private ev: HubEvents, private o: { quick: boolean; still: boolean }) {
    this.guide = new Guide(gltf)
    const r = this.r = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    r.outputColorSpace = THREE.LinearSRGBColorSpace; r.setPixelRatio(Math.min(devicePixelRatio, 2)); el.append(r.domElement)
    this.s.add(sky(), this.floor, this.guide.root, this.portal.g); if (!o.still) this.s.add(petals())
    const at: [number, number, number][] = [[-2.35, 0, -2.4], [2.9, 0, -4.6], [-4.6, 0, -5.6]]
    this.trees.forEach((t, i) => { t.group.position.set(...at[i]); t.group.rotation.y = i * 2; this.s.add(t.group) })
    for (let i = 0; i < 10; i++) {
      const l = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(48), 3)), new THREE.LineBasicMaterial({ color: i % 2 ? '#ffffff' : '#e8607a', transparent: true, opacity: 0 }))
      l.frustumCulled = false; this.threads.push(l); this.s.add(l)
    }
    this.guide.camera = this.cam
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(el); this.resize()
    const c = r.domElement
    c.addEventListener('pointermove', this.move); c.addEventListener('pointerleave', this.leave); c.addEventListener('click', this.click)
    this.last = performance.now(); this.raf = requestAnimationFrame(this.frame)
    this.intro()
  }

  // ── 版面 ──
  private resize() {
    const W = this.W = this.el.clientWidth || 1, H = this.H = this.el.clientHeight || 1, a = W / H
    this.r.setSize(W, H); this.cam.aspect = a; this.cam.updateProjectionMatrix()
    const tall = a > 1.05
    if (tall !== this.tall || !this.main.length) { this.tall = tall; this.buildMain() }
    const t15 = Math.tan(Math.PI / 12), h = tall ? Math.max(2.32, 3.5 / a) : Math.max(1.9, 0.8 / a), d = h / 2 / t15
    this.viewW = h * a
    if (tall) { this.camGoal.set(0.12, 1.0, d); this.lookGoal.set(0.12, 0.945 + (h - 2.32) * 0.12, 0) } else { this.camGoal.set(0, 1.12, d); this.lookGoal.set(0, 0.965, 0) }
    this.plateScale = Math.min(1.25, (this.viewW * 0.92 * (1 - 0.25 / d)) / 0.8)
    this.guide.root.position.set(tall ? -1.06 : -0.17, 0, tall ? 0 : -0.12); this.guide.root.rotation.y = tall ? 0.24 : 0.1
    ;(this.floor.material as THREE.ShaderMaterial).uniforms.uCenter.value.set(this.guide.root.position.x, this.guide.root.position.z)
    this.portal.g.position.set(tall ? -0.22 : 0.27, tall ? 1.12 : 1.0, tall ? -0.25 : -0.1); this.portal.g.rotation.y = tall ? -0.35 : -0.3
    if (!this.opened) { this.camPos.copy(this.camGoal); this.look.copy(this.lookGoal) }
    this.layout()
  }

  private buildMain() {
    const was = this.main.length > 0
    this.main.forEach(p => { this.s.remove(p.g); p.dispose() })
    this.main = MENU.map(m => { const p = mainPanel(m, this.tall); this.s.add(p.g); p.place(v(0, 1, -0.3)); p.g.scale.setScalar(0.2); if (was && this.opened) p.reveal = 1; return p })
    if (this.sel !== null) this.buildSubs(this.sel, true)
  }

  private layout() {
    this.main.forEach((p, i) => {
      if (this.tall) {
        if (this.sel === null) { const x = -0.4 + i * 0.475, k = x - 0.55; p.pos.set(x, 0.95 + 0.035 * Math.cos(k * 1.4), 0.06 + k * k * 0.12); p.rot.set(0, -k * 0.24, 0); p.scale = 1; p.dim = 0 }
        else if (i === this.sel) { p.pos.set(-0.3, 0.97, 0.18); p.rot.set(0, 0.16, 0); p.scale = 1; p.dim = 0 }
        else { const j = i > this.sel ? i - 1 : i; p.pos.set(0.32 + j * 0.26, 0.2, 0.3); p.rot.set(-0.08, 0, 0); p.scale = 0.3; p.dim = 0.55 }
      } else {
        const s = this.plateScale, step = 0.182 * s
        if (this.sel === null) { p.pos.set(0, 0.97 - i * step, 0.25 + i * 0.01); p.rot.set(0, 0, 0); p.scale = s; p.dim = 0; if (this.opened) p.reveal = 1 }
        else { p.pos.set(0, 0.97, i === this.sel ? 0.26 : 0.05); p.scale = s; p.reveal = i === this.sel ? 1 : 0 }
      }
    })
    const m = this.subs.length
    this.subs.forEach((p, j) => {
      if (this.tall) { const step = 0.306, top = 0.98 + (m - 1) * step / 2 + (m === 4 ? 0.1 : 0.06); p.pos.set(0.84 + j * 0.03, top - j * step, 0.2 + j * 0.02); p.rot.set(0, -0.1, 0); p.scale = 1 }
      else { const s = this.plateScale * 0.96; p.pos.set(0.012, 0.97 - (j + 1.1) * 0.182 * this.plateScale, 0.28 + j * 0.01); p.rot.set(0, 0, 0); p.scale = s }
    })
  }

  private buildSubs(i: number, now = false) {
    const m = MENU[i], from = this.main[i].g.position
    this.dropSubs()
    this.subs = m.subs.map((s, j) => { const p = subPanel(s, j, m.color, this.tall ? 1.36 : 0.8); p.place(v(from.x, from.y - (this.tall ? j * 0.1 : 0), from.z - 0.06)); p.g.scale.setScalar(0.25); if (now) p.reveal = 1; this.s.add(p.g); return p })
  }
  private dropSubs() { for (const p of this.subs) { this.s.remove(p.g); p.dispose() } this.subs = []; this.pulled = this.pulled.filter(p => this.main.includes(p)) }

  // ── 演出 ──
  private after(sec: number, f: () => void) { if (this.o.still) f(); else this.jobs.push({ at: this.t + sec, f }) }

  private intro() {
    const g = this.guide, q = this.o.quick, d = q ? 0 : 1.15
    if (!q) g.setPose('wave')
    g.say(q ? 1.6 : 2.4)
    this.after(d, () => { g.setPose('reach'); g.target = this.portal.g.position.clone(); this.portal.goal = 1; (this.floor.material as THREE.ShaderMaterial).uniforms.uPulse.value = 0 })
    this.after(d + 0.6, () => { g.setPose('pull'); this.threadGoal = 1; this.opened = true })
    this.main.forEach((_, i) => {
      const src = this.portal.g.position
      this.after(d + 0.6 + i * 0.14, () => { const p = this.main[i]; p.place(src.clone()); p.reveal = 1; this.pulled.push(p); this.ev.onReady() })
    })
    this.after(d + 1.75, () => { g.setPose('present'); g.target = null; this.portal.goal = 0; this.threadGoal = 0; this.pulled = [] })
    if (this.o.still) { this.opened = true; g.setPose('present'); this.settle() }
  }

  /** 選主選單：抓住卡片，再從卡片裡把子選單一片片拉出來 */
  select(i: number | null) {
    if (this.leaving || i === this.sel) return
    this.jobs = []; this.opened = true; this.main.forEach(p => { p.reveal = 1; p.hot = 0 }); this.portal.goal = 0
    this.sel = i; this.hover = null; this.ev.onSelect(i); const g = this.guide; g.say(2)
    if (i === null) { this.dropSubs(); this.threadGoal = 0; this.pulled = []; this.layout(); g.setPose('present'); g.target = null; if (this.o.still) this.settle(); return }
    this.buildSubs(i); this.layout()
    g.setPose('reach'); g.target = this.main[i].pos.clone(); this.pulled = [this.main[i]]; this.threadGoal = 1
    this.after(0.38, () => { g.setPose('pull') })
    this.subs.forEach((p, j) => this.after(0.44 + j * 0.13, () => { p.reveal = 1; this.pulled.push(p) }))
    this.after(1.35, () => { g.setPose('present'); g.target = null; this.threadGoal = 0; this.pulled = [] })
    if (this.o.still) this.settle()
  }

  go(j: number) {
    if (this.leaving || this.sel === null) return
    const href = MENU[this.sel].subs[j].href, p = this.subs[j]
    this.leaving = true; this.jobs = []
    if (this.o.still) { this.ev.onGo(href); return }
    this.guide.setPose('cheer'); this.guide.target = null; this.guide.mood({ smile: 1 })
    this.main.forEach(m => { m.reveal = 0 }); this.subs.forEach((s, k) => { if (k !== j) s.reveal = 0 })
    p.hot = 0; p.pos.set(this.tall ? 0.12 : 0, 1.0, this.camGoal.z - 1.5); p.rot.set(0, 0, 0)
    this.after(0.62, () => this.ev.onGo(href))
  }

  setHover(h: { main: number; sub?: number } | null, focus = false) {
    if (this.leaving || !this.opened) return
    if (h?.main === this.hover?.main && h?.sub === this.hover?.sub) return
    this.hover = h; this.focus = focus
    this.main.forEach((p, i) => { p.hot = h && h.sub === undefined && h.main === i && i !== this.sel ? 1 : 0; if (this.sel !== null && this.tall && i !== this.sel) p.dim = p.hot ? 0 : 0.55 })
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
    const j = this.subs.findIndex(p => p.hit === hit.object); if (j >= 0) return { main: this.sel!, sub: j }
    return { main: this.main.findIndex(p => p.hit === hit.object) }
  }
  private move = (e: PointerEvent) => { if (e.pointerType !== 'touch') this.setHover(this.pick(e)) }
  private leave = () => { this.ptr.set(0, 0); if (!this.focus) this.setHover(null) }
  private click = (e: MouseEvent) => { if (!this.opened) return; const h = this.pick(e); if (!h) return; if (h.sub !== undefined) this.go(h.sub); else this.select(h.main === this.sel ? null : h.main) }

  // ── 每一格 ──
  private settle() { for (let i = 0; i < 80; i++) this.step(0.05) }

  private step(dt: number) {
    this.t += dt; if (!this.o.still) shared.uTime.value = this.t
    const due = this.jobs.filter(j => j.at <= this.t); if (due.length) { this.jobs = this.jobs.filter(j => j.at > this.t); due.forEach(j => j.f()) }
    this.grow = this.o.quick || this.o.still ? 3 : Math.min(3, this.grow + dt * 0.95); this.trees.forEach(t => t.grow(this.grow))
    ;(this.floor.material as THREE.ShaderMaterial).uniforms.uPulse.value += dt * 0.7
    this.portal.update(dt); this.guide.update(dt)
    for (const p of [...this.main, ...this.subs]) p.update(dt, this.o.still ? 0 : this.t)
    this.threadA += (this.threadGoal - this.threadA) * (1 - Math.exp(-dt * 8))
    const hp = this.guide.handPos(), end = v(0, 0, 0), mid = v(0, 0, 0)
    this.threads.forEach((l, i) => {
      const p = this.pulled[Math.floor(i / 2)], m = l.material as THREE.LineBasicMaterial
      l.visible = !!p && this.threadA > 0.02; if (!l.visible || !p) return
      m.opacity = this.threadA * 0.9
      p.g.localToWorld(end.set(-p.w / 2, (i % 2 ? 0.3 : -0.3) * p.h, 0)); mid.lerpVectors(hp, end, 0.5); mid.y -= 0.05 + 0.03 * Math.sin(this.t * 6 + i)
      const a = l.geometry.attributes.position as THREE.BufferAttribute
      for (let k = 0; k < 16; k++) { const t = k / 15, u = 1 - t; a.setXYZ(k, u * u * hp.x + 2 * u * t * mid.x + t * t * end.x, u * u * hp.y + 2 * u * t * mid.y + t * t * end.y, u * u * hp.z + 2 * u * t * mid.z + t * t * end.z) }
      a.needsUpdate = true
    })
    const k = 1 - Math.exp(-dt * 3); this.sway.lerp(this.ptr.x > 2 || this.o.still ? new THREE.Vector2() : this.ptr, k * 0.7)
    this.camPos.lerp(this.camGoal, k); this.look.lerp(this.lookGoal, k)
    this.cam.position.set(this.camPos.x + this.sway.x * 0.12, this.camPos.y + this.sway.y * 0.05, this.camPos.z); this.cam.lookAt(this.look)
  }

  private frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame)
    const raw = (now - this.last) / 1000; this.last = now
    if (raw > 0.045 && raw < 0.5) { if (++this.slow === 40 && this.r.getPixelRatio() > 1) { this.r.setPixelRatio(1); this.r.setSize(this.W, this.H) } } else this.slow = Math.max(0, this.slow - 1)
    this.step(Math.min(raw, 0.06)); this.r.render(this.s, this.cam)
    const h = this.guide.head.getWorldPosition(v(0, 0, 0)); h.x += this.tall ? -0.02 : 0.15; h.y += this.tall ? 0.31 : 0.22; h.project(this.cam)
    this.ev.onAnchor((h.x + 1) / 2 * this.W, (1 - h.y) / 2 * this.H)
  }

  dispose() {
    cancelAnimationFrame(this.raf); this.ro.disconnect(); this.main.concat(this.subs).forEach(p => p.dispose())
    this.s.traverse(o => { if (o instanceof THREE.Mesh || o instanceof THREE.Line) { o.geometry.dispose(); const m = o.material as THREE.ShaderMaterial; m.uniforms?.uMap?.value?.dispose?.(); m.dispose() } })
    this.r.dispose(); this.r.forceContextLoss(); this.r.domElement.remove()
  }
}
export const preload = loadGuide
