import * as THREE from 'three'

export type V3 = [number, number, number]
export const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const lerp = THREE.MathUtils.lerp

/** 關鍵值表（第一欄遞增）→ 平滑內插 */
export function table(rows: number[][]) {
  return (t: number): number[] => {
    if (t <= rows[0][0]) return rows[0].slice(1)
    for (let i = 1; i < rows.length; i++) if (t <= rows[i][0]) {
      const a = rows[i - 1], b = rows[i], k = (t - a[0]) / (b[0] - a[0]), s = k * k * (3 - 2 * k) * 0.5 + k * 0.5
      return a.slice(1).map((x, j) => lerp(x, b[j + 1], s))
    }
    return rows[rows.length - 1].slice(1)
  }
}

type Attr = { color?: (i: number, j: number, p: THREE.Vector3) => THREE.Color; sway?: (i: number, j: number, p: THREE.Vector3) => number }

/** 格點 → 面。closed：每列首尾相接（法線在接縫處平均）；cap：頭尾補面 */
export function grid(rows: THREE.Vector3[][], o: { closed?: boolean; cap?: boolean; flip?: boolean } & Attr = {}) {
  const R = rows.length, C = rows[0].length, W = o.closed ? C + 1 : C
  const pos: number[] = [], uv: number[] = [], col: number[] = [], sw: number[] = [], idx: number[] = []
  const push = (p: THREE.Vector3, u: number, w: number, i: number, j: number) => {
    pos.push(p.x, p.y, p.z); uv.push(u, w)
    const c = o.color?.(i, j, p); col.push(c?.r ?? 1, c?.g ?? 1, c?.b ?? 1); sw.push(o.sway?.(i, j, p) ?? 0)
  }
  for (let i = 0; i < R; i++) for (let j = 0; j < W; j++) push(rows[i][j % C], j / (W - 1), i / (R - 1), i, j % C)
  const tri = (a: number, b: number, c: number) => o.flip ? idx.push(a, c, b) : idx.push(a, b, c)
  for (let i = 0; i < R - 1; i++) for (let j = 0; j < W - 1; j++) {
    const a = i * W + j, b = a + 1, c = a + W, d = c + 1
    tri(a, c, b); tri(b, c, d)
  }
  if (o.cap) for (const i of [0, R - 1]) {
    const m = new THREE.Vector3(); rows[i].forEach(p => m.add(p)); m.divideScalar(C)
    const k = pos.length / 3; push(m, 0.5, i ? 1 : 0, i, 0)
    for (let j = 0; j < W - 1; j++) { const a = i * W + j; i ? tri(a, k, a + 1) : tri(a, a + 1, k) }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute('aColor', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aSway', new THREE.Float32BufferAttribute(sw, 1))
  g.setIndex(idx); g.computeVertexNormals()
  if (o.closed) {
    const n = g.attributes.normal as THREE.BufferAttribute
    for (let i = 0; i < R; i++) {
      const a = i * W, b = a + W - 1
      const s = v(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize()
      n.setXYZ(a, s.x, s.y, s.z); n.setXYZ(b, s.x, s.y, s.z)
    }
  }
  return g
}

/** 水平橢圓環（從正前方開始、往角色左手邊繞） */
export function ring(y: number, rx: number, rz: number, n: number, cx = 0, cz = 0, mod?: (th: number) => number) {
  return Array.from({ length: n }, (_, j) => {
    const th = (j / n) * Math.PI * 2, k = mod?.(th) ?? 1
    return v(cx + Math.sin(th) * rx * k, y, cz + Math.cos(th) * rz * k)
  })
}

export type Node = { p: V3; w: number; h?: number; n?: V3 }
/** 沿曲線的管子／髮束：w＝寬、h＝厚；n＝厚度方向（沒給就自動） */
export function tube(nodes: Node[], o: { seg?: number; around?: number; flat?: boolean; cap?: boolean } & Attr = {}) {
  const seg = o.seg ?? 14, around = o.around ?? 12
  const curve = new THREE.CatmullRomCurve3(nodes.map(n => v(...n.p)), false, 'centripetal')
  const at = table(nodes.map((n, i) => [i, n.w, n.h ?? n.w, ...(n.n ?? [0, 0, 1])]))
  const rows: THREE.Vector3[][] = []
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, [w, h, nx, ny, nz] = at(t * (nodes.length - 1))
    const c = curve.getPoint(t), T = curve.getTangent(t)
    const N = v(nx, ny, nz); N.addScaledVector(T, -N.dot(T))
    if (N.lengthSq() < 1e-6) N.set(1, 0, 0).addScaledVector(T, -T.x)
    N.normalize()
    const B = T.clone().cross(N)
    rows.push(Array.from({ length: around }, (_, j) => {
      const a = (j / around) * Math.PI * 2
      return c.clone().addScaledVector(B, Math.sin(a) * w).addScaledVector(N, Math.cos(a) * h)
    }))
  }
  return grid(rows, { closed: true, cap: o.cap ?? true, flip: true, color: o.color, sway: o.sway })
}

/** 有厚度的布片：格點沿法線擠出 */
export function slab(rows: THREE.Vector3[][], th: number, o: Attr = {}) {
  const base = grid(rows), n = base.attributes.normal, C = rows[0].length
  const loop = rows.map((r, i) => [
    ...r.map((p, j) => p.clone().addScaledVector(v(n.getX(i * C + j), n.getY(i * C + j), n.getZ(i * C + j)), th)),
    ...r.map((p, j) => p.clone().addScaledVector(v(n.getX(i * C + j), n.getY(i * C + j), n.getZ(i * C + j)), -th)).reverse(),
  ])
  return grid(loop, { closed: true, cap: true, ...o })
}

export const spline = (pts: V3[], n: number, closed = false) =>
  new THREE.CatmullRomCurve3(pts.map(p => v(...p)), closed, 'centripetal').getPoints(n)

/** 給 three 內建幾何補上共用屬性 */
export function fin(g: THREE.BufferGeometry, color?: THREE.ColorRepresentation) {
  const n = g.attributes.position.count, c = new THREE.Color(color ?? '#fff')
  g.setAttribute('aColor', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat(), 3))
  g.setAttribute('aSway', new THREE.Float32BufferAttribute(new Array(n).fill(0), 1))
  return g
}
