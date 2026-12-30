import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { canvasTex, outline, shared, toon } from './toon'
import { fin, grid, ring, spline, table, tube, v, type Node, type V3 } from './geo'

// 入口的引導員。臉、手、腿、頭髮與骨架來自 public/guide/kesho.glb（底子是 VRoid Project 的 CC0 樣本，由 scripts/build-guide.py 改成人設圖的樣子）；
// 水手領、紅領巾、針織外套、格紋百褶裙、側背書包在這裡逐件建模，掛在同一副骨架上。
// 單位公尺，腳底 y=0，面向 +z；角色的左手邊是 +x（畫面右側）。
const TORSO_Y = 0.97, UP = 0.206, FORE = 0.199
const NAVY = '#2b3a63', RED = '#c93340', CREAM = '#f6e6c4', SKIN = '#fbe3d3'
type FaceState = { blink: number; gx: number; gy: number; mouth: number; smile: number; brow: number }

type Hand = { at: V3; pole: V3; rot: V3; curl: number; index: number; thumb: number }
export type Pose = { L: Hand; R: Hand; lean: V3; head: V3 }
const REST_L: Hand = { at: [0.075, -0.385, 0.035], pole: [0.25, 0, -1], rot: [0, 0, 0], curl: 0.35, index: 0.25, thumb: 0.2 }
/** 右手握著書包背帶（人設圖的動作） */
const STRAP_R: Hand = { at: [0.012, -0.118, 0.176], pole: [-0.8, -1, -0.2], rot: [-0.35, 0.5, 0.35], curl: 1.35, index: 1.3, thumb: 0.8 }
export const POSES: Record<string, Pose> = {
  idle: { L: REST_L, R: STRAP_R, lean: [0, 0, 0], head: [0, 0, 0.03] },
  present: { L: { at: [0.25, -0.1, 0.21], pole: [0.35, -1, -0.3], rot: [0.3, -1.3, 0.25], curl: 0.22, index: 0.08, thumb: 0.1 }, R: STRAP_R, lean: [0, 0.06, -0.03], head: [0, 0, -0.06] },
  point: { L: { at: [0.3, 0.06, 0.22], pole: [0.4, -1, -0.3], rot: [-0.1, 0.3, 0.1], curl: 1.5, index: 0.02, thumb: 0.6 }, R: STRAP_R, lean: [0.02, 0.1, -0.04], head: [0, 0, -0.04] },
  wave: { L: { at: [0.16, 0.17, 0.1], pole: [1, -0.6, -0.1], rot: [0, 0, 0.12], curl: 0.12, index: 0.05, thumb: 0.05 }, R: STRAP_R, lean: [0, 0, 0.03], head: [0, 0, 0.1] },
  sweep: { L: { at: [-0.03, -0.2, 0.25], pole: [0.7, -1, -0.25], rot: [0.2, -0.3, -1.1], curl: 0.35, index: 0.2, thumb: 0.1 }, R: STRAP_R, lean: [0.03, -0.26, 0.05], head: [0, 0, 0] },
  // 沒事時的小動作
  hair: { L: { at: [0.095, 0.1, 0.05], pole: [1, -0.8, 0], rot: [0, 0.9, 0.12], curl: 0.5, index: 0.3, thumb: 0.3 }, R: STRAP_R, lean: [0, 0.04, 0.03], head: [0.05, 0.1, -0.12] },
  petal: { L: { at: [0.12, -0.09, 0.27], pole: [0.6, -1, -0.2], rot: [1.45, 3.0, 0.1], curl: 0.3, index: 0.18, thumb: 0.2 }, R: STRAP_R, lean: [0.04, 0.05, 0], head: [0.06, 0, 0.08] },
  beckon: { L: { at: [0.17, 0.05, 0.22], pole: [0.8, -1, -0.2], rot: [0.1, 0.1, 0.15], curl: 0.4, index: 0.3, thumb: 0.2 }, R: STRAP_R, lean: [0.05, 0.04, 0], head: [0, 0, 0.12] },
  cheer: { L: { at: [0.13, 0.12, 0.17], pole: [1, -1, 0], rot: [0, 0.6, 0], curl: 1.5, index: 1.5, thumb: 0.8 }, R: { at: [-0.13, 0.12, 0.17], pole: [-1, -1, 0], rot: [0, -0.6, 0], curl: 1.5, index: 1.5, thumb: 0.8 }, lean: [-0.05, 0, 0], head: [-0.06, 0, 0.06] },
}

// ── 頭型：每個高度的 半寬／前深／後深 ──
const plaid = () => canvasTex(512, 512, c => {
  c.fillStyle = '#5b6379'; c.fillRect(0, 0, 512, 512)
  const band = (p: number, w: number, s: string) => { c.fillStyle = s; c.fillRect(p, 0, w, 512); c.fillRect(0, p, 512, w) }
  for (const o of [0, 256]) {
    band(o + 20, 92, 'rgba(45,50,72,.62)'); band(o + 150, 70, 'rgba(126,92,88,.5)')
    band(o + 62, 6, 'rgba(235,205,180,.8)'); band(o + 182, 5, 'rgba(240,222,205,.85)'); band(o + 126, 3, 'rgba(200,90,84,.75)'); band(o + 236, 3, 'rgba(200,90,84,.6)')
  }
})

const collarTex = () => canvasTex(512, 128, c => {
  c.fillStyle = NAVY; c.fillRect(0, 0, 512, 128)
  c.fillStyle = '#fbfaf5'; c.fillRect(0, 128 - 104, 512, 5); c.fillRect(0, 128 - 92, 512, 5)
})


type Part = THREE.Mesh | THREE.SkinnedMesh
let file: Promise<ArrayBuffer> | null = null
/** 先下載模型檔（只下載一次） */
export async function preload() {
  file ??= fetch(`${(globalThis as { __KBASE?: string }).__KBASE ?? ''}/guide/kesho.glb`).then(r => { if (!r.ok) throw new Error('模型下載失敗'); return r.arrayBuffer() })
  try { return await file } catch (e) { file = null; throw e }
}
/** 每次進選單都重新解析一份：Guide 會改掉材質與骨架，離開時也會釋放，不能重複使用 */
export const loadGuide = async () => new GLTFLoader().parseAsync(await preload(), '')
type Gltf = Awaited<ReturnType<typeof loadGuide>>

/** 彈簧：有一點過頭再回來，動作才有重量 */
const spring = (x: number, vel: number, goal: number, dt: number, w: number, z: number) => { const a = -w * w * (x - goal) - 2 * z * w * vel, nv = vel + a * dt; return [x + nv * dt, nv] as const }
type Extra = { at: V3; rot: V3; curl: number }
const extra = (): Extra => ({ at: [0, 0, 0], rot: [0, 0, 0], curl: 0 })

/** 腿的 IK：腳踝釘在地上，骨盆怎麼動膝蓋都會自己彎 */
class Leg {
  private b: THREE.Object3D[]; private H: THREE.Vector3; private A: THREE.Vector3; private r1: THREE.Vector3; private r2: THREE.Vector3; private l1: number; private l2: number
  constructor(bone: (n: string) => THREE.Object3D, p: string, private hips0: THREE.Vector3) {
    this.b = ['UpperLeg', 'LowerLeg', 'Foot'].map(n => bone(p + n)); const w = this.b.map(b => b.getWorldPosition(v(0, 0, 0)))
    this.H = w[0].clone().sub(hips0); this.A = w[2]; this.r1 = w[1].clone().sub(w[0]); this.r2 = w[2].clone().sub(w[1]); this.l1 = this.r1.length(); this.l2 = this.r2.length(); this.r1.normalize(); this.r2.normalize()
  }
  /** off：腳離原位多遠；pitch：腳尖上下 */
  update(hip: THREE.Object3D, off: V3, pitch: number) {
    const inv = hip.quaternion.clone().invert(), S = this.H.clone().applyQuaternion(hip.quaternion).add(hip.position)
    const d = this.A.clone().add(v(...off)).sub(S).applyQuaternion(inv), D = Math.min(d.length(), (this.l1 + this.l2) * 0.9995); d.normalize()
    const f = v(0, 0, 1); f.addScaledVector(d, -f.dot(d)).normalize()
    const ca = (this.l1 ** 2 + D * D - this.l2 ** 2) / (2 * this.l1 * D), sa = Math.sqrt(Math.max(0, 1 - ca * ca))
    const E = d.clone().multiplyScalar(this.l1 * ca).addScaledVector(f, this.l1 * sa), W = d.multiplyScalar(D).sub(E).normalize(); E.normalize()
    const qa = new THREE.Quaternion().setFromUnitVectors(this.r1, E), qb = new THREE.Quaternion().setFromUnitVectors(this.r2, W)
    this.b[0].quaternion.copy(qa); this.b[1].quaternion.copy(qa.clone().invert().multiply(qb))
    this.b[2].quaternion.copy(hip.quaternion.clone().multiply(qb).invert()).multiply(new THREE.Quaternion().setFromAxisAngle(v(1, 0, 0), pitch))
  }
}

/** 兩段骨 IK：骨架的手臂在 T 字姿勢沿 ±x，動作資料用「手臂垂下」的座標，R0 負責換算 */
class Arm {
  cur: Hand; goal: Hand; add = extra(); private vel = new Float32Array(12); private R0: THREE.Quaternion; private Ri: THREE.Quaternion; private f: THREE.Object3D[][]; private b: THREE.Object3D[]; hand: THREE.Object3D
  constructor(public s: number, bone: (n: string) => THREE.Object3D, start: Hand) {
    const p = s > 0 ? 'L_' : 'R_'
    this.cur = structuredClone(start); this.goal = start
    this.R0 = new THREE.Quaternion().setFromAxisAngle(v(0, 0, 1), -s * Math.PI / 2); this.Ri = this.R0.clone().invert()
    this.b = ['UpperArm', 'LowerArm', 'Hand'].map(n => bone(p + n)); this.hand = this.b[2]
    this.f = ['Index', 'Middle', 'Ring', 'Little', 'Thumb'].map(n => [1, 2, 3].map(i => bone(`${p}${n}${i}`)))
  }
  shoulder() { return this.b[0].getWorldPosition(v(0, 0, 0)) }
  update(dt: number) {
    const c0 = this.cur, g = this.goal, e = this.add, V = this.vel, n = Math.ceil(dt / 0.02), h = dt / n
    for (let s = 0; s < n; s++) {
      let i = 0; const go = (x: number, to: number, w: number, z: number) => { const r = spring(x, V[i], to, h, w, z); V[i++] = r[1]; return r[0] }
      for (const [a, b, w, z] of [[c0.at, g.at, 10.5, 0.7], [c0.pole, g.pole, 9, 1], [c0.rot, g.rot, 9, 0.62]] as const) for (let k = 0; k < 3; k++) a[k] = go(a[k], b[k], w, z)
      c0.curl = go(c0.curl, g.curl, 13, 0.8); c0.index = go(c0.index, g.index, 13, 0.8); c0.thumb = go(c0.thumb, g.thumb, 13, 0.9)
    }
    const c = { at: c0.at.map((x, i) => x + e.at[i]) as V3, pole: c0.pole, rot: c0.rot.map((x, i) => x + e.rot[i]) as V3, curl: Math.max(0, c0.curl + e.curl), index: Math.max(0, c0.index + e.curl), thumb: Math.max(0, c0.thumb) }
    const t = v(...c.at), d = Math.min(t.length(), (UP + FORE) * 0.985); t.normalize()
    const pole = v(...c.pole), X = t.clone().cross(pole).normalize()
    if (X.x < 0 && Math.abs(c.pole[2]) > 0.95) X.negate()
    const perp = pole.addScaledVector(t, -pole.dot(t)).normalize()
    const ca = (UP * UP + d * d - FORE * FORE) / (2 * UP * d), sa = Math.sqrt(Math.max(0, 1 - ca * ca))
    const E = t.clone().multiplyScalar(UP * ca).addScaledVector(perp, UP * sa), W = t.multiplyScalar(d)
    const q = (dir: THREE.Vector3) => { const y = dir.clone().normalize().negate(), x = X.clone().addScaledVector(y, -X.dot(y)).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y))) }
    const qa = q(E).multiply(this.R0), qb = q(W.clone().sub(E)).multiply(this.R0)
    this.b[0].quaternion.copy(qa); this.b[1].quaternion.copy(qa.invert().multiply(qb))
    this.hand.quaternion.copy(this.Ri).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...c.rot))).multiply(this.R0)
    const s = this.s
    this.f.forEach((bs, i) => {
      if (i === 4) { const h = c.thumb; bs[0].rotation.set(0.45 * h, s * 0.35 * h, -s * 0.45 * h); bs[1].rotation.set(0.3 * h, s * 0.45 * h, -s * 0.3 * h); bs[2].rotation.set(0.3 * h, s * 0.4 * h, -s * 0.3 * h); return }
      const x = i ? c.curl * (0.95 + i * 0.03) : c.index, spread = x < 0.4 ? (1.5 - i) * -0.05 * s : 0
      bs[0].rotation.set(0, spread, -s * x * 0.85); bs[1].rotation.z = -s * x * 1.0; bs[2].rotation.z = -s * x * 0.62
    })
  }
}

/** 衣服原本照另一組比例畫，這裡套到骨架的肩寬與身高 */
const fit = (g: THREE.BufferGeometry) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setXYZ(i, p.getX(i) * FIT.x, y > 0.945 ? 0.945 + (y - 0.945) * FIT.y + FIT.dy : y + FIT.dy, p.getZ(i) * FIT.z + FIT.dz) } return g }
const FIT = { x: 0.94, y: 1.06, z: 0.98, dy: 0.012, dz: 0 }

/** 重算法線後把接縫（同位置的頂點）接平 */
function weld(g: THREE.BufferGeometry) {
  const p = g.attributes.position, n = g.attributes.normal, m = new Map<string, number[]>()
  for (let i = 0; i < p.count; i++) { const k = `${Math.round(p.getX(i) * 1e5)},${Math.round(p.getY(i) * 1e5)},${Math.round(p.getZ(i) * 1e5)}`; const l = m.get(k); if (l) l.push(i); else m.set(k, [i]) }
  for (const l of m.values()) if (l.length > 1) { const s = v(0, 0, 0); for (const i of l) s.add(v(n.getX(i), n.getY(i), n.getZ(i))); if (s.lengthSq() < 1e-6) continue; s.normalize(); for (const i of l) n.setXYZ(i, s.x, s.y, s.z) }
}
/** 髮夾位置（相對頭骨）：x, y, z, 傾斜 */
const CLIPS = [[0.108, 0.128, 0.062, 0.3], [0.113, 0.106, 0.058, 0.12]] as const

export class Guide {
  private sc: THREE.Object3D; root = new THREE.Group(); hips = new THREE.Group(); torso = new THREE.Group(); head: THREE.Object3D
  L: Arm; R: Arm
  private fs: FaceState = { blink: 0, gx: 0, gy: 0, mouth: 0, smile: 1, brow: 0 }
  private pose: Pose = POSES.idle; private lean = v(0, 0, 0); private tilt = v(0, 0, 0)
  private look = new THREE.Vector2(); private nextBlink = 1.5; private blinkT = 1; private t = 0
  private laugh = 0; private laughUntil = 0; private lagV = v(0, 0, 0); private prevYaw = 0; private morph: { i: number[]; d: Record<string, number> }[] = []; private eyes: THREE.Object3D[]; private spine: THREE.Object3D; private hipB: THREE.Object3D
  /** 成形到多高（公尺）；9＝完整 */
  appear = { value: 9 }
  private legs: Leg[]; private name = 'idle'; private since = 0; private sw = { wind: 0.3, dur: 0.6, drop: 0 }; private hip0: THREE.Vector3; private hipX = 0; private hipV = 0; private bodyY = 0; private sac = new THREE.Vector2(); private nextSac = 1
  /** 說話到什麼時間（嘴巴動） */
  talkUntil = 0
  /** 看向的世界座標；null＝看鏡頭 */
  target: THREE.Vector3 | null = null
  camera: THREE.Object3D | null = null

  constructor(gltf: Gltf) {
    const line = outline(), thin = outline('#9a5a4c', 0.0013), hairLine = outline('#22171a', 0.0018)
    const sc = gltf.scene, bone = (n: string) => { const b = sc.getObjectByName(n); if (!b) throw new Error(`模型缺少骨頭 ${n}`); return b }
    this.root.add(sc); this.hipB = bone('C_Hips'); this.spine = bone('C_Spine'); this.head = bone('C_Head'); this.eyes = [bone('L_FaceEye'), bone('R_FaceEye')]
    sc.updateMatrixWorld(true); this.sc = sc; this.hip0 = this.hipB.position.clone(); { const w = this.hipB.getWorldPosition(v(0, 0, 0)); this.legs = ['L_', 'R_'].map(p => new Leg(bone, p, w)) }
    // 衣服掛在骨頭上：裙子跟骨盆、上半身跟脊椎
    const hang = (g: THREE.Group, b: THREE.Object3D, y: number) => { const w = b.getWorldPosition(v(0, 0, 0)); g.position.set(-w.x, y - w.y, -w.z); b.add(g) }
    hang(this.hips, this.hipB, 0); hang(this.torso, this.spine, TORSO_Y)

    // ── 模型檔裡的部位 ──
    const parts: Part[] = []; sc.traverse(o => { if ((o as Part).isMesh) parts.push(o as Part) })
    for (const m of parts) {
      const src = m.material as THREE.MeshStandardMaterial, map = src.map!, n = src.name, g = m.geometry, c = g.attributes.position.count
      map.colorSpace = THREE.NoColorSpace; map.anisotropy = 8; map.needsUpdate = true; m.frustumCulled = false
      g.setAttribute('aColor', new THREE.Float32BufferAttribute(new Float32Array(c * 3).fill(1), 3)); g.setAttribute('aSway', g.attributes._sway ?? new THREE.Float32BufferAttribute(new Float32Array(c), 1))
      const edge = (l: THREE.Material) => { const o = m.clone() as Part; o.material = l; o.frustumCulled = false; m.parent!.add(o); if ((m as THREE.SkinnedMesh).isSkinnedMesh) (o as THREE.SkinnedMesh).bind((m as THREE.SkinnedMesh).skeleton, (m as THREE.SkinnedMesh).bindMatrix); return o }
      const track = (o: Part) => { if (o.morphTargetInfluences) this.morph.push({ i: o.morphTargetInfluences, d: o.morphTargetDictionary! }) }
      if (n.startsWith('face_')) {
        const k = n.slice(5), over = ['eyeline', 'eyelash', 'brow', 'highlight', 'iris'].indexOf(k)
        m.material = toon({ map, flat: true, alpha: over >= 0, bias: over >= 0 ? -1 - over * 0.1 : 0, side: over >= 0 ? THREE.DoubleSide : THREE.FrontSide })
        m.renderOrder = over >= 0 ? { iris: 1, highlight: 2, eyeline: 3, eyelash: 4, brow: 5 }[k]! : 0
        track(m); if (k === 'face') track(edge(thin))
      } else if (n === 'hair') { m.material = toon({ map, shade: '#9a8494', threshold: 0.0, hatch: 0.12, rim: 0.16, side: THREE.DoubleSide }); edge(hairLine) }
      else if (n === 'knit') { m.material = toon({ map, shade: '#d9bda2', hatch: 0.1 }); edge(line) }
      else if (n === 'shoe') { m.material = toon({ map, shade: '#8a7a9a', rim: 0.3 }); edge(line) }
      else { m.material = toon({ map, shade: '#f0c9bd', hatch: 0.04, rim: 0.05 }); edge(thin) }
    }
    const hairs = parts.find(p => p.name.startsWith('hair'))!.parent === sc ? sc.children.filter(c => c.name.startsWith('hair')) : [sc.getObjectByName('hair')!]
    for (const h of hairs) this.head.attach(h)

    const add = (p: THREE.Object3D, py: number, g: THREE.BufferGeometry, m: THREE.Material, l: THREE.Material | null = line) => {
      if (p === this.torso || p === this.hips) { fit(g); g.computeVertexNormals(); weld(g) }
      g.translate(0, -py, 0); p.add(new THREE.Mesh(g, m)); if (l) p.add(new THREE.Mesh(g, l))
    }

    // ── 百褶裙 ──
    const P = 22, sr = table([[0, 0.112, 0.088], [0.12, 0.128, 0.104], [0.5, 0.176, 0.152], [1, 0.224, 0.2]])
    const saw = (th: number) => { const f = (th / (Math.PI * 2) * P) % 1; return f < 0.82 ? f / 0.82 : 1 - (f - 0.82) / 0.18 }
    const skirt = grid(Array.from({ length: 15 }, (_, i) => { const t = i / 14, [x, z] = sr(t); return ring(0.985 - t * 0.375, x, z, P * 8, 0, 0, th => 1 - 0.075 * Math.min(1, t * 2.5) * (1 - saw(th))) }), { closed: true, sway: i => (i / 14) * 0.75, color: (i, j) => { const f = (j / 8) % 1; return new THREE.Color().setScalar(f > 0.82 || f < 0.06 ? 0.74 : 1) } })
    const uv = skirt.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 5, uv.getY(i) * 1.6)
    const pl = plaid(); pl.wrapS = pl.wrapT = THREE.RepeatWrapping
    add(this.hips, 0, skirt, toon({ map: pl, side: THREE.DoubleSide, shade: '#a99bbd' }))
    // 裙內深色襯裡
    add(this.hips, 0, grid([ring(0.76, 0.17, 0.145, 24), ring(0.72, 0.12, 0.1, 24), ring(0.7, 0.01, 0.01, 24)], { closed: true }), toon({ color: '#262b45', side: THREE.DoubleSide, flat: true }), null)

    // ── 上衣 ──
    const body = table([[0.945, 0.118, 0.094, 0], [0.97, 0.115, 0.09, 0], [1.02, 0.11, 0.084, 0.002], [1.07, 0.118, 0.09, 0.005], [1.12, 0.128, 0.09, 0.004], [1.16, 0.134, 0.078, 0], [1.185, 0.12, 0.066, -0.003], [1.205, 0.082, 0.056, -0.006], [1.225, 0.046, 0.044, -0.006]])
    const rowsY = (a: number, b: number, n: number, off: number) => Array.from({ length: n + 1 }, (_, i) => { const y = a + (b - a) * i / n, [x, z, cz] = body(y); return ring(y, x + off, z + off, 40, 0, cz) })
    add(this.torso, TORSO_Y, grid(rowsY(1.225, 0.945, 26, 0), { closed: true, cap: true, color: (_, __, p) => new THREE.Color(p.y > 1.155 ? SKIN : '#fffefb') }), toon({ shade: '#cfd3e6' }), null)
    // 領口露出的皮膚
    const chest = Array.from({ length: 9 }, (_, i) => { const y = 1.214 - i * 0.0095, w = 0.05 * (1 - i / 9.5); return Array.from({ length: 9 }, (_, j) => { const x = (j / 4 - 1) * w, [rx, rz, cz] = body(y); return v(x, y, cz + (rz + 0.003) * Math.sqrt(Math.max(0, 1 - (x / rx) ** 2))) }) })
    add(this.torso, TORSO_Y, grid(chest), toon({ color: SKIN, shade: '#efc3b6', hatch: 0.04 }), null)

    // ── 針織外套（前開） ──
    const knit = toon({ color: CREAM, shade: '#d3b69c', hatch: 0.14 })
    const coatR = table([[0.79, 0.192, 0.17, 0.8], [0.83, 0.182, 0.158, 0.78], [0.9, 0.162, 0.137, 0.76], [0.96, 0.143, 0.117, 0.75], [1.0, 0.135, 0.109, 0.74], [1.08, 0.136, 0.108, 0.74], [1.14, 0.144, 0.1, 0.62], [1.175, 0.138, 0.084, 0.6], [1.2, 0.104, 0.07, 0.75], [1.215, 0.07, 0.06, 1]])
    const coat = Array.from({ length: 35 }, (_, i) => {
      const y = 1.215 - i * 0.0125, [rx, rz, op] = coatR(y), N = 36, pts: THREE.Vector3[] = []
      const at = (k: number, off: number) => { const th = op + (Math.PI * 2 - op * 2) * k; const flare = 1 + 0.05 * Math.max(0, (1 - y) / 0.2) * Math.max(0, Math.cos(th)); return v(Math.sin(th) * (rx + off) * flare, y, Math.cos(th) * (rz + off) * flare) }
      for (let j = 0; j <= N; j++) pts.push(at(j / N, 0.004))
      for (let j = N; j >= 0; j--) pts.push(at(j / N, -0.006))
      return pts
    })
    const trim = new THREE.Color('#ecd6ab'), rib = new THREE.Color('#dcc296'), one = new THREE.Color('#fff')
    add(this.torso, TORSO_Y, grid(coat, { closed: true, cap: true, sway: i => Math.max(0, (i - 16) / 18) * 0.55, color: (i, j) => i > 30 ? (j % 2 ? rib : trim) : (j % 37 < 2 || j % 37 > 34) ? trim : one }), knit)
    for (let i = 0; i < 4; i++) {
      const y = 1.03 - i * 0.062, [rx, rz, op] = coatR(y), th = op + 0.07
      const b = fin(new THREE.CylinderGeometry(0.0085, 0.0085, 0.005, 16)); b.rotateX(Math.PI / 2); b.rotateY(th); b.translate(Math.sin(th) * (rx + 0.009), y, Math.cos(th) * (rz + 0.009))
      add(this.torso, TORSO_Y, b, toon({ color: '#c08c55' }))
    }

    // ── 水手領 ──
    const half = (pts: V3[]) => spline([...pts, ...pts.slice(0, -1).reverse().map(([x, y, z]) => [-x, y, z] as V3)], 64)
    const A = half([[0.004, 1.096, 0.104], [0.026, 1.15, 0.092], [0.046, 1.2, 0.058], [0.053, 1.228, 0.006], [0.04, 1.234, -0.042], [0, 1.234, -0.056]])
    const M = half([[0.011, 1.088, 0.113], [0.056, 1.142, 0.113], [0.09, 1.196, 0.074], [0.112, 1.212, 0], [0.092, 1.18, -0.078], [0, 1.17, -0.094]])
    const B = half([[0.02, 1.078, 0.119], [0.084, 1.122, 0.116], [0.137, 1.168, 0.083], [0.166, 1.18, 0], [0.146, 1.1, -0.104], [0, 1.085, -0.122]])
    const collar = Array.from({ length: 9 }, (_, i) => A.map((a, j) => { const t = i / 8; return new THREE.QuadraticBezierCurve3(a, M[j].clone().multiplyScalar(2).addScaledVector(a, -0.5).addScaledVector(B[j], -0.5), B[j]).getPoint(t) }))
    // 上下兩層，讓描邊與厚度都成立
    const top = grid(collar), n = top.attributes.normal, C = collar[0].length
    for (const [off, flip] of [[0.003, false], [-0.002, true]] as const) {
      const g = grid(collar.map((r, i) => r.map((p, j) => p.clone().addScaledVector(v(n.getX(i * C + j), n.getY(i * C + j), n.getZ(i * C + j)), off))), { flip })
      add(this.torso, TORSO_Y, g, toon({ map: flip ? undefined : collarTex(), color: flip ? NAVY : '#fff', shade: '#8f8bb5', side: THREE.DoubleSide }), flip ? null : line)
    }
    // V 領內的深藍胸襠
    const dick = Array.from({ length: 6 }, (_, i) => { const y = 1.152 - i * 0.0125, w = 0.031 * (1 - i / 5.4); return Array.from({ length: 7 }, (_, j) => v((j / 3 - 1) * w, y, 0.0955 + i * 0.0018 - Math.abs(j / 3 - 1) * 0.004)) })
    add(this.torso, TORSO_Y, grid(dick, { color: i => new THREE.Color(i === 1 ? '#fff' : NAVY) }), toon({ shade: '#8f8bb5' }), null)

    // ── 紅領巾 ──
    const red = toon({ color: RED, shade: '#a0647e' })
    for (const s of [-1, 1]) {
      const f = (...ns: [V3, number, number][]) => ns.map(([p, w, h]) => ({ p: [p[0] * s, p[1], p[2]] as V3, w, h, n: [0.1 * s, 0.2, 1] as V3 }))
      add(this.torso, TORSO_Y, tube(f([[0.09, 1.108, 0.107], 0.006, 0.003], [[0.055, 1.092, 0.122], 0.015, 0.006], [[0.02, 1.076, 0.129], 0.011, 0.007], [[0, 1.072, 0.131], 0.008, 0.006]), { seg: 14 }), red)
      add(this.torso, TORSO_Y, tube(f([[0.002, 1.07, 0.13], 0.007, 0.005], [[0.018, 1.035, 0.13], 0.016, 0.005], [[0.035, 0.985, 0.124], 0.023, 0.004], [[0.04, 0.955, 0.124], 0.013, 0.003], [[0.044, 0.94, 0.124], 0.001, 0.001]), { seg: 18, sway: i => i / 18 * 0.6 }), red)
    }
    const knot = fin(new THREE.SphereGeometry(0.0155, 20, 14)); knot.scale(1, 0.95, 0.75); knot.translate(0, 1.072, 0.134)
    add(this.torso, TORSO_Y, knot, red)

    // ── 書包與背帶 ──
    const strapM = toon({ color: '#9aa0a2', shade: '#9a93b0' })
    const sp: Node[] = ([[-0.114, 1.222, -0.035, -0.3, 1, -0.2], [-0.112, 1.223, 0.03, -0.2, 1, 0.5], [-0.096, 1.172, 0.116, -0.3, 0.5, 1], [-0.066, 1.105, 0.14, -0.1, 0.2, 1], [-0.022, 1.042, 0.146, 0, 0.2, 1], [0.05, 0.965, 0.142, 0.1, 0.1, 1], [0.14, 0.9, 0.148, 0.6, 0.1, 1], [0.222, 0.83, 0.08, 1, 0.1, 0.4]] as number[][]).map(a => ({ p: [a[0], a[1], a[2]], w: 0.0135, h: 0.0028, n: [a[3], a[4], a[5]] }))
    add(this.torso, TORSO_Y, tube(sp, { seg: 48, around: 8 }), strapM)
    add(this.torso, TORSO_Y, tube(([[-0.114, 1.222, -0.035], [-0.085, 1.14, -0.132], [0.05, 0.99, -0.148], [0.222, 0.83, -0.05]] as V3[]).map(p => ({ p, w: 0.0135, h: 0.0028, n: [0.2, 0.2, -1] as V3 })), { seg: 30, around: 8 }), strapM)
    const bag = new THREE.Group(); bag.position.set(0.25, 0.765 - TORSO_Y, 0.015); bag.rotation.set(0.04, 0.12, 0.08); this.torso.add(bag)
    const bx = (w: number, h: number, d: number, r: number) => { const sh = new THREE.Shape(), a = h / 2 - r, b = d / 2 - r; sh.absarc(b, a, r, 0, Math.PI / 2); sh.absarc(-b, a, r, Math.PI / 2, Math.PI); sh.absarc(-b, -a, r, Math.PI, Math.PI * 1.5); sh.absarc(b, -a, r, Math.PI * 1.5, Math.PI * 2); const g = new THREE.ExtrudeGeometry(sh, { depth: w, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 3, curveSegments: 6 }); g.translate(0, 0, -w / 2); g.rotateY(Math.PI / 2); return fin(g) }
    const leather = toon({ color: '#5a4a48', shade: '#8a7a9a', rim: 0.3, hatch: 0.18 }), lite = toon({ color: '#8d8a86' })
    add(bag, 0, bx(0.062, 0.15, 0.2, 0.03), leather)
    const flap = bx(0.07, 0.075, 0.206, 0.024); flap.translate(0, 0.043, 0); add(bag, 0, flap, toon({ color: '#6d5650', shade: '#8a7a9a', rim: 0.3 }))
    for (const z of [-0.055, 0.055]) { const b = bx(0.076, 0.158, 0.014, 0.005); b.translate(0, 0.003, z); add(bag, 0, b, lite) }

    this.L = new Arm(1, bone, POSES.idle.L); this.R = new Arm(-1, bone, POSES.idle.R)
    this.head.updateWorldMatrix(true, false)
    // 兩支髮夾（角色左側）
    const clip = toon({ color: '#fff6ea', shade: '#c8b6cc', rim: 0.4 })
    for (const [x, y, z, r] of CLIPS) { const g = fin(new THREE.CapsuleGeometry(0.0034, 0.034, 6, 10)); g.rotateZ(Math.PI / 2 + r); g.rotateY(1.0); g.translate(x, y, z); this.head.add(new THREE.Mesh(g, clip), new THREE.Mesh(g, hairLine)) }
    this.root.traverse(o => { const m = (o as THREE.Mesh).material as THREE.ShaderMaterial | undefined; if (m?.uniforms?.uAppear) m.uniforms.uAppear = this.appear })
    this.update(0.016); this.snap()
  }

  setPose(name: keyof typeof POSES) { if (name === 'cheer' && this.pose !== POSES.cheer) this.laughUntil = this.t + 1.4; if (name !== this.name) { this.name = name; this.since = this.t } this.pose = POSES[name]; this.L.goal = this.pose.L; this.R.goal = this.pose.R }
  mood(m: Partial<Pick<FaceState, 'smile' | 'brow'>>) { Object.assign(this.fs, m) }
  say(sec: number) { this.talkUntil = this.t + sec }
  /** 揮開全息畫面：先收到胸前，再攤掌往外掃一道弧。wind＝蓄勢秒數、dur＝掃過秒數、drop＝收尾往下帶多少 */
  sweep(wind: number, dur: number, drop = 0) { this.setPose('sweep'); this.since = this.t; this.sw = { wind, dur, drop } }
  blink() { this.blinkT = 0 }
  snap() { for (let i = 0; i < 60; i++) this.update(0.05, true) }
  /** 左手指尖的世界座標（拉出面板的光絲從這裡出發） */
  shoulder() { return this.L.shoulder() }
  handPos(out = new THREE.Vector3()) { return this.L.hand.localToWorld(out.set(0.08, -0.01, 0.01)) }

  update(dt: number, quiet = false) {
    this.t += dt; const t = this.t, f = this.fs, k = 1 - Math.exp(-dt * 7), age = t - this.since, S = Math.sin
    const p = this.pose, L = this.L.add = extra(), R = this.R.add = extra(), ease = Math.min(1, age * 3)
    // ── 各姿勢自己的動作 ──
    let hx = 0.013 * S(t * 0.62), hy = -0.004 - 0.002 * (1 + S(t * 1.9)), roll = 0, nod = 0, sway = 0, jump = 0, tuck = 0
    if (this.name === 'wave') { const w = S(age * 8.5) * ease; L.rot[2] = -0.42 * w; L.at[0] = 0.028 * w; sway = 0.045 * S(age * 4.25); hx += 0.012 * S(age * 4.25); nod = 0.16 * Math.exp(-((age - 0.35) ** 2) * 30) }
    else if (this.name === 'beckon') { const w = (0.5 - 0.5 * Math.cos(age * 7)) * ease; L.curl = 0.95 * w; L.rot[0] = -0.35 * w; nod = 0.05 * w }
    else if (this.name === 'present') { L.at[0] = 0.02 * S(t * 0.9); L.at[1] = 0.012 * S(t * 1.3); L.rot[2] = 0.08 * S(t * 0.9 + 1) }
    else if (this.name === 'point') { const w = Math.exp(-age * 5) * S(age * 16); L.at[2] = 0.035 * w; L.at[1] = 0.006 * S(t * 2); L.rot[0] = -0.1 * w }
    else if (this.name === 'hair') { const w = S(age * 5) * ease; L.at[1] = -0.022 * w; L.at[2] = 0.012 * w; L.curl = 0.12 * w }
    else if (this.name === 'petal') { L.at[1] = 0.012 * S(t * 1.7) }
    else if (this.name === 'sweep') {
      const { wind, dur, drop } = this.sw, x = Math.max(0, Math.min(1, (age - wind) / dur)), u = x * x * (3 - 2 * x), q = 1 - u, g = this.pose.L
      const arc = (a: number, b: number, c: number) => q * q * a + 2 * u * q * b + u * u * c
      g.at = [arc(-0.03, 0.14, 0.36), arc(-0.2, -0.02, 0.06 - drop), arc(0.25, 0.44, 0.12)]; g.rot = [arc(0.2, -0.1, 0), arc(-0.3, 0.1, 0.5), arc(-1.1, -0.9, -0.75)]; g.curl = arc(0.4, 0.05, 0.12); g.index = g.curl * 0.6
      this.pose.lean = [0.03 + 0.03 * S(u * 3.14), -0.26 + 0.5 * u, 0.05 - 0.11 * u]; hx += -0.018 + 0.04 * u; hy -= 0.008 * S(u * 3.14)
    }
    else if (this.name === 'cheer') {
      // 蹲 → 跳 → 落地緩衝
      const u = (age - 0.13) / 0.4
      if (age < 0.13) hy -= 0.05 * S(age / 0.13 * Math.PI / 2); else if (u < 1) { jump = 0.42 * u * (1 - u); tuck = S(u * Math.PI); hy -= 0.05 * Math.max(0, 1 - u * 5) } else hy -= 0.045 * Math.exp(-(age - 0.53) * 8) * Math.max(0, S((age - 0.53) * 10 + 0.6))
      const up = 0.05 * tuck; L.at[1] = R.at[1] = up; nod = -0.08 * tuck
    }
    // 重心：骨盆左右移，另一側的膝蓋自然放鬆
    { const r = spring(this.hipX, this.hipV, hx, Math.min(dt, 0.05), 8, 0.9); this.hipX = r[0]; this.hipV = r[1] }
    roll = -this.hipX * 1.6
    this.hipB.position.set(this.hip0.x + this.hipX, this.hip0.y + hy - Math.abs(this.hipX) * 0.12, this.hip0.z); this.hipB.rotation.set(0, this.lean.y * 0.25, roll)
    const vy = (jump - this.bodyY) / Math.max(dt, 0.001); this.bodyY = jump; this.sc.position.y = jump
    this.legs.forEach((l, i) => l.update(this.hipB, [0, tuck * (i ? 0.035 : 0.05), -tuck * (i ? 0.02 : 0.06)], tuck * 0.55))
    this.L.update(dt); this.R.update(dt)
    this.lean.lerp(v(...p.lean), k * 0.8); this.tilt.lerp(v(...p.head), k * 0.8)
    const br = Math.sin(t * 1.9)
    this.spine.rotation.set(this.lean.x + br * 0.008 + nod * 0.5, this.lean.y * 0.75, this.lean.z + S(t * 0.8) * 0.008 - roll * 1.5 + sway)
    this.root.updateWorldMatrix(true, false)
    const talk = t < this.talkUntil
    // 視線：頭先轉一部分，剩下交給眼睛
    const from = this.head.getWorldPosition(v(0, 0, 0)); from.y += 0.07
    const to = this.target ?? this.camera?.position ?? v(0, 1.4, 4)
    const d = to.clone().sub(from).applyQuaternion(this.root.getWorldQuaternion(new THREE.Quaternion()).invert()), C = THREE.MathUtils.clamp
    const yaw = C(Math.atan2(d.x, d.z), -0.8, 0.8), pit = C(-Math.atan2(d.y, Math.hypot(d.x, d.z)), -0.35, 0.35)
    this.look.lerp(new THREE.Vector2(yaw, pit), k * 0.75)
    this.head.rotation.set(this.look.y * 0.6 + this.tilt.x + nod + S(t * 1.1) * 0.01 - this.spine.rotation.x * 0.5, this.look.x * 0.62 - this.spine.rotation.y, this.tilt.z + S(t * 0.7) * 0.012 - sway * 0.8 + (talk ? S(t * 3.1) * 0.02 : 0))
    if (t > this.nextSac && !quiet) { const a = (t * 7919) % 6.28; this.sac.set(Math.cos(a) * 0.035, S(a) * 0.02).multiplyScalar(this.target ? 0.3 : 1); this.nextSac = t + 0.5 + ((t * 3571) % 2) }
    const ex = this.sac.y + C((pit - this.look.y * 0.6) * 0.35, -0.08, 0.08), ey = this.sac.x + C((yaw - this.look.x * 0.62) * 0.4, -0.14, 0.14)
    for (const e of this.eyes) e.rotation.set(ex, ey, 0)
    // 眨眼、說話、笑
    if (t > this.nextBlink && !quiet) { this.blinkT = 0; this.nextBlink = t + ((t * 131) % 1 < 0.22 ? 0.28 : 2 + ((t * 7919) % 3)) }
    this.blinkT += dt; f.blink = this.blinkT < 0.07 ? this.blinkT / 0.07 : this.blinkT < 0.12 ? 1 : this.blinkT < 0.2 ? 1 - (this.blinkT - 0.12) / 0.08 : 0
    f.mouth += ((talk ? 0.05 + 0.75 * Math.abs(Math.sin(t * 9.3) * Math.sin(t * 4.1 + 1)) : 0) - f.mouth) * Math.min(1, dt * 18)
    this.laugh += ((t < this.laughUntil ? 1 : 0) - this.laugh) * Math.min(1, dt * 8)
    const w: Record<string, number> = { blink: f.blink, fun: f.smile * 0.5 * (1 - this.laugh) * (1 - f.mouth * 0.5), joy: this.laugh * 0.5, a: f.mouth * 0.6 * (1 - this.laugh * 0.6), browJoy: f.smile * 0.5, browUp: Math.max(0, f.brow) * 0.6, smileEye: 0 }
    for (const m of this.morph) for (const n in w) m.i[m.d[n]] = w[n]
    // 轉頭時頭髮慢半拍
    const vel = (this.head.rotation.y - this.prevYaw) / Math.max(dt, 0.001); this.prevYaw = this.head.rotation.y
    this.lagV.lerp(v(C(-vel * 0.03, -0.05, 0.05), C(-vy * 0.03, -0.04, 0.04), 0), Math.min(1, dt * 6))
    shared.uLag.value.copy(this.lagV)
  }
}
