import * as THREE from 'three'
import { shared } from './toon'

// 數位感的春天：格線地面、像素櫻花樹、落下途中變成方塊的花瓣、把面板送出來的傳送門。
const NOISE = 'float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }'

export function sky() {
  return new THREE.Mesh(new THREE.SphereGeometry(30, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { uTime: shared.uTime },
    vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `uniform float uTime; varying vec3 p; ${NOISE}
      float vn(vec2 q){ vec2 i=floor(q), f=fract(q); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
      void main(){
        float h = p.y;
        vec3 c = mix(vec3(1.,.925,.925), vec3(.80,.905,.965), smoothstep(-.02,.16,h));
        c = mix(c, vec3(.50,.745,.905), smoothstep(.10,.62,h));
        // 像素雲：把座標切成小格再取雜訊
        vec2 q = vec2(atan(p.x,-p.z)*9., h*22.); vec2 g = floor(q*7.)/7.;
        float n = vn(g*vec2(.55,1.)+uTime*.012)*.65 + vn(g*vec2(1.3,2.2))*.35;
        float cl = step(.60, n) * smoothstep(.02,.1,h) * smoothstep(.52,.2,h);
        c = mix(c, vec3(1.), cl*.8);
        gl_FragColor = vec4(c,1.);
      }`,
  }))
}

export function floor() {
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: shared.uTime, uOpen: { value: 40 }, uPulse: { value: 10 }, uPAt: { value: new THREE.Vector2() }, uCenter: { value: new THREE.Vector2() } },
    vertexShader: 'varying vec3 w; void main(){ vec4 p = modelMatrix * vec4(position,1.); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: `uniform float uTime, uPulse, uOpen; uniform vec2 uCenter, uPAt; varying vec3 w; ${NOISE}
      float line(vec2 q, float t){ vec2 d = abs(fract(q-.5)-.5)/fwidth(q); return 1.-min(min(d.x,d.y)/t,1.); }
      void main(){
        vec2 q = w.xz; float r = length(q-uCenter), far = smoothstep(2., 13., length(q));
        vec3 c = mix(vec3(.87,.935,.975), vec3(1.,.925,.925), far);
        vec2 cell = floor(q*2.); float tw = hash(cell); float on = step(.93, tw) * (.5+.5*sin(uTime*1.2+tw*40.));
        c = mix(c, vec3(.98,.76,.81), on*.75*(1.-far));
        c = mix(c, vec3(.42,.55,.75), line(q*2.,1.1)*.32*(1.-far));
        c = mix(c, vec3(.25,.35,.60), line(q*.5,1.4)*.30*(1.-far));
        float ring = smoothstep(.05,.0,abs(length(q-uPAt)-uPulse*2.6))*smoothstep(1.4,.0,uPulse);
        float base = smoothstep(.012,.0,abs(r-.46)) + .6*smoothstep(.008,.0,abs(r-.52))*step(.5,fract(atan(q.y-uCenter.y,q.x-uCenter.x)*4.+uTime*.15));
        c = mix(c, vec3(.79,.2,.25), clamp(ring+base*.75,0.,1.)*.8);
        c *= 1. - .22*smoothstep(.34,.0,r)*smoothstep(1.,2.,uOpen);
        // 開場：世界從腳下一格一格鋪開，前緣的格子先亮再定色
        float cr = length((cell+.5)*.5-uCenter) + tw*.7, e = uOpen - cr;
        c = mix(vec3(.93,.945,.965), mix(vec3(.98,.72,.79), c, smoothstep(.0,1.1,e)), step(0.,e));
        gl_FragColor = vec4(c,1.);
      }`,
  })
  const g = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), m); g.rotation.x = -Math.PI / 2
  return g
}

const voxMat = (tint: boolean) => new THREE.ShaderMaterial({
  uniforms: { ...shared, uGrow: { value: 0 } },
  vertexShader: `uniform float uTime, uGrow; varying vec3 n; varying vec3 c;
    void main(){ n = mat3(modelMatrix)*mat3(instanceMatrix)*normal; c = instanceColor; vec4 o = instanceMatrix*vec4(0.,0.,0.,1.);
      float s = smoothstep(0.,.25, uGrow*1.3 - o.y*.28 - fract(o.x*7.3+o.z*3.1)*.12);
      vec4 p = instanceMatrix*vec4(position*s,1.); ${tint ? 'p.x += .012*sin(uTime*1.4+o.y*5.+o.z*3.);' : ''}
      gl_Position = projectionMatrix*modelViewMatrix*p; }`,
  fragmentShader: 'uniform vec3 uLight; varying vec3 n; varying vec3 c; void main(){ float l = dot(normalize(n),uLight); gl_FragColor = vec4(c*mix(vec3(.80,.74,.88),vec3(1.),smoothstep(.05,.5,l)),1.); }',
})

/** 像素櫻花樹：樹枝遞迴長出，枝端長花團，全部是小方塊 */
export function tree(seed: number, size = 1) {
  let s = seed; const R = () => (s = (s * 16807) % 2147483647) / 2147483647
  const U = 0.062, wood = new Map<string, THREE.Vector3>(), leaf = new Map<string, THREE.Vector3>()
  const put = (m: Map<string, THREE.Vector3>, p: THREE.Vector3) => { const q = p.clone().divideScalar(U).round(); m.set(`${q.x},${q.y},${q.z}`, q.multiplyScalar(U)) }
  const grow = (p: THREE.Vector3, d: THREE.Vector3, len: number, w: number, lv: number) => {
    const n = Math.ceil(len / (U * 0.6))
    for (let i = 0; i < n; i++) {
      p = p.clone().addScaledVector(d, U * 0.6); d.x += (R() - 0.5) * 0.12; d.z += (R() - 0.5) * 0.12; d.normalize()
      for (let a = -w; a <= w; a++) for (let b = -w; b <= w; b++) if (a * a + b * b <= w * w) put(wood, p.clone().add(new THREE.Vector3(a * U, 0, b * U)))
    }
    if (lv === 0) { const r = 0.3 + R() * 0.16; for (let i = 0; i < 150; i++) { const v = new THREE.Vector3(R() - 0.5, (R() - 0.5) * 0.75, R() - 0.5).normalize().multiplyScalar(r * (0.72 + R() * 0.3)); put(leaf, p.clone().add(v)) } return }
    const k = lv === 2 ? 4 : 3
    for (let i = 0; i < k; i++) { const a = (i / k) * 6.28 + R(); grow(p, new THREE.Vector3(Math.cos(a) * 0.95, 0.5 + R() * 0.5, Math.sin(a) * 0.95).normalize(), len * (0.5 + R() * 0.2), Math.max(0, w - 1), lv - 1) }
  }
  grow(new THREE.Vector3(), new THREE.Vector3(0.1, 1, 0).normalize(), 1.0, 1, 2)
  const g = new THREE.Group(), box = new THREE.BoxGeometry(U * 0.94, U * 0.94, U * 0.94)
  const mk = (m: Map<string, THREE.Vector3>, cols: string[], tint: boolean) => {
    const mesh = new THREE.InstancedMesh(box, voxMat(tint), m.size), M = new THREE.Matrix4(); let i = 0
    for (const p of m.values()) { M.makeTranslation(p); mesh.setMatrixAt(i, M); mesh.setColorAt(i++, new THREE.Color(cols[Math.floor(R() * cols.length)])) }
    mesh.frustumCulled = false; g.add(mesh)
  }
  mk(wood, ['#7a5a50', '#6b4c46', '#8a685a'], false); mk(leaf, ['#fbd3dc', '#f7bccb', '#fde6ea', '#f2a5ba', '#fff3f4'], true)
  g.scale.setScalar(size)
  return { group: g, grow: (v: number) => g.children.forEach(c => { ((c as THREE.InstancedMesh).material as THREE.ShaderMaterial).uniforms.uGrow.value = v }) }
}

/** 落花：高處是花瓣形，越低越像方塊 */
export function petals(n = 130) {
  const g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(0.06, 0.06) as unknown as THREE.InstancedBufferGeometry)
  g.instanceCount = n
  g.setAttribute('seed', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: n * 4 }, () => Math.random())), 4))
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { uTime: shared.uTime },
    vertexShader: `attribute vec4 seed; uniform float uTime; varying vec2 u; varying float k; varying float sh;
      mat2 r(float a){ return mat2(cos(a),-sin(a),sin(a),cos(a)); }
      void main(){ u = uv*2.-1.; float t = fract(seed.x + uTime*(.028+.02*seed.y)); float y = 3.2 - t*3.4; k = smoothstep(1.5,.5,y);
        vec3 p = position*(.6+.7*seed.z)*step(0.02,y); float a = uTime*(.8+seed.y)+seed.w*6.28; p.xy = r(a)*p.xy; p.yz = r(a*.7)*p.yz; sh = .9+.1*sin(a);
        p += vec3((seed.y-.5)*7.+sin(uTime*.6+seed.x*20.)*.25 - t*.8, y, (seed.w-.95)*4.4);
        gl_Position = projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader: `varying vec2 u; varying float k; varying float sh; void main(){
      float petal = length(vec2(u.x*1.45, u.y+.1)) - .85 + .5*smoothstep(.5,1.,u.y)*smoothstep(.3,.0,abs(u.x));
      float sq = max(abs(u.x),abs(u.y)) - .52; if (mix(petal, sq, k) > 0.) discard;
      gl_FragColor = vec4(mix(vec3(.985,.80,.85), vec3(.95,.62,.72), k)*sh, 1.); }`,
  }))
  m.frustumCulled = false
  return m
}

const CUBE = 'mat3 rx(float a){ float c=cos(a), s=sin(a); return mat3(1.,0.,0.,0.,c,s,0.,-s,c)*mat3(c,0.,-s,0.,1.,0.,s,0.,c); }'
const COLS = 'vec3 col(float k){ return k<.35 ? vec3(.98,.76,.81) : k<.55 ? vec3(1.) : k<.72 ? vec3(.79,.2,.25) : k<.88 ? vec3(.36,.5,.72) : vec3(.95,.78,.47); }'
const cubes = (n: number, size: number, uniforms: Record<string, THREE.IUniform>, body: string) => {
  const g = new THREE.InstancedBufferGeometry().copy(new THREE.BoxGeometry(size, size, size) as unknown as THREE.InstancedBufferGeometry); g.instanceCount = n
  g.setAttribute('seed', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: n * 4 }, () => Math.random())), 4))
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms,
    vertexShader: `attribute vec4 seed; varying vec3 c; ${CUBE} ${COLS} ${Object.keys(uniforms).map(k => `uniform float ${k};`).join('')}
      void main(){ vec3 o; float s; float a; ${body} vec3 nn = rx(a)*normal; c = col(seed.w)*(.82+.18*step(.2,nn.y+nn.z*.6)); gl_Position = projectionMatrix*modelViewMatrix*vec4(rx(a)*position*s+o,1.); }`,
    fragmentShader: 'varying vec3 c; void main(){ gl_FragColor = vec4(c,1.); }' }))
  m.frustumCulled = false; m.visible = false; return m
}

/** 方塊噴發：卡片到位、選取、跳躍落地時用 */
export class Burst {
  mesh: THREE.Mesh; private u = { uT: { value: 9 }, uSize: { value: 1 } }
  constructor() { this.mesh = cubes(46, 0.026, this.u, `vec3 d = normalize(seed.xyz-.5)*(.25+.75*seed.w); float e = 1.-exp(-4.2*uT); o = d*uSize*e; o.y += .16*uSize*uT*3. - 1.1*uT*uT*uSize; s = max(0.,1.-uT/(.55+.5*seed.x))*(.5+seed.y); a = seed.z*6.28+uT*7.*(seed.x-.3);`) }
  fire(p: THREE.Vector3, size = 0.5) { this.mesh.position.copy(p); this.u.uT.value = 0; this.u.uSize.value = size; this.mesh.visible = true }
  update(dt: number) { if (!this.mesh.visible) return; this.u.uT.value += dt; if (this.u.uT.value > 1.1) this.mesh.visible = false }
}

/** 角色成形：方塊從四周盤旋飛進來，補到身體的那個高度 */
export class Gather {
  mesh: THREE.Mesh; private u = { uA: { value: 0 } }
  constructor() { this.mesh = cubes(240, 0.034, this.u, `float y = seed.x*1.62, k = clamp((uA-y+.62)/.62,0.,1.), i = 1.-k; float th = seed.y*6.28+i*i*3.6, R = mix(.09+.05*seed.z, 1.0+seed.z*.5, i*i); o = vec3(cos(th)*R, y+i*(seed.w-.35)*.7, sin(th)*R*.8); s = sin(3.1416*pow(k,.6))*(.5+.7*seed.z); a = th*2.+i*5.;`) }
  set(a: number) { this.u.uA.value = a; this.mesh.visible = a > -0.6 && a < 1.8 }
}

const CELLS = 'float cell(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }'
/** 成形順序（0→1）：順著揮手方向由左到右，帶一點亂數。面板材質用同一條式子，方塊落定的那一格才亮出畫面 */
export const ORDER = `${CELLS} float order(vec2 q, vec2 s, float c){ return cell(floor(q/c))*.42 + clamp(q.x/s.x,0.,1.)*.58; }`

/** 全息方塊：掌心掃過的扇面上冒出方塊，盤旋後各就各位，拼成一塊面板。倒著播就是散掉 */
export class Swarm {
  mesh: THREE.Mesh; frame: THREE.Mesh; total: number
  private u: Record<string, THREE.IUniform>; private T = 0; private back = false; active = false
  constructor(private w: number, private h: number, public cell: number, map: THREE.Texture, private flow = 0.42, private fly = 0.85) {
    this.total = flow + fly + 0.12
    const nx = Math.ceil(w / cell), ny = Math.ceil(h / cell), n = nx * ny, at = new Float32Array(n * 2)
    for (let i = 0; i < n; i++) { at[i * 2] = ((i % nx) + 0.5) * cell; at[i * 2 + 1] = (Math.floor(i / nx) + 0.5) * cell }
    const g = new THREE.InstancedBufferGeometry().copy(new THREE.BoxGeometry(1, 1, 1) as unknown as THREE.InstancedBufferGeometry); g.instanceCount = n
    g.setAttribute('at', new THREE.InstancedBufferAttribute(at, 2)); g.setAttribute('seed', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: n * 4 }, () => Math.random())), 4))
    this.u = { uT: { value: 0 }, uFlow: { value: flow }, uFly: { value: fly }, uCell: { value: cell }, uS: { value: new THREE.Vector2(w, h) }, uMap: { value: map }, uH: { value: Array.from({ length: 8 }, () => new THREE.Vector3()) }, uSh: { value: new THREE.Vector3() }, uBack: { value: 0 } }
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u,
      vertexShader: `attribute vec2 at; attribute vec4 seed; uniform float uT, uFlow, uFly, uCell, uBack; uniform vec2 uS; uniform sampler2D uMap; uniform vec3 uH[8]; uniform vec3 uSh; varying vec3 c; varying vec2 u; varying float glow; ${ORDER} ${CUBE}
        void main(){
          float o = order(at,uS,uCell), t = uT-o*uFlow, k = clamp(t/uFly,0.,1.), e = smoothstep(.26,1.,k); e = e*e*(2.-e);
          vec3 h = uH[int(min(7.,floor(o*8.)))], r = seed.xyz-.5, d = normalize(normalize(h-uSh+vec3(1e-4))+vec3(.9,.05,.25));
          // 從掌心往外的扇面冒出來，先懸浮一下
          vec3 s0 = h + d*(.05+seed.w*seed.w*.6) + r*vec3(.12,.26,.16) + (r*.10+vec3(0.,.04,0.))*sin(min(k*4.,1.57));
          vec3 to = (modelMatrix*vec4(at-uS*.5,.004,1.)).xyz;
          s0 = mix(s0, to + vec3(r.x*.5,.06+seed.w*.3,-.05-seed.z*.4), uBack);   // 散開：各自往後上方飄走
          float a = seed.x*6.28+k*5., m = sin(3.1416*e);
          vec3 p = mix(s0,to,e) + m*(vec3(cos(a),sin(a*1.3),.6+sin(a))*(.03+.09*seed.y) + vec3(0.,.10,.10));
          float big = mix(.007,.026,seed.z*seed.z*seed.z), born = smoothstep(0.,.16,k), sz = born*(1.+.5*sin(min(k/.2,1.)*3.1416))*mix(big,uCell,smoothstep(.55,1.,e));
          sz *= step(0.,t)*(1.-smoothstep(uFly+.02,uFly+.1,t));
          mat3 R = rx((1.-e)*(a+seed.y*6.));
          vec3 q = R*(position*vec3(1.,1.,mix(1.,.3,e)))*sz; q = mix(q, mat3(modelMatrix)*q, e);
          float hue = fract(seed.x*7.3+seed.w*3.1); vec3 holo = hue<.55 ? vec3(.30,.64,.95) : hue<.78 ? vec3(.18,.32,.62) : hue<.94 ? vec3(.62,.86,1.) : vec3(.97,.62,.72);
          vec3 nn = R*normal; glow = 1.-smoothstep(.6,1.,e); u = uv;
          c = mix(holo*(.86+.2*step(.2,nn.y+nn.z*.6)), texture2D(uMap, at/uS).rgb, smoothstep(.5,.95,e));
          gl_Position = projectionMatrix*viewMatrix*vec4(p+q,1.); }`,
      fragmentShader: 'varying vec3 c; varying vec2 u; varying float glow; void main(){ vec2 e = abs(u-.5); gl_FragColor = vec4(mix(c, vec3(1.), glow*.75*step(.4,max(e.x,e.y))),1.); }' }))
    this.mesh.frustumCulled = false; this.mesh.visible = false
    // 定位框：四個角先亮起來，告訴方塊要去哪裡
    const L = Math.min(w, h) * 0.3, B = 0.006
    const P = new Float32Array(4 * 2 * 18); let i = 0
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const [a, b] of [[L, B], [B, L]]) { const x0 = sx * (w / 2 + 0.012), y0 = sy * (h / 2 + 0.012), x1 = x0 - sx * a, y1 = y0 - sy * b; for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y0], [x1, y1], [x0, y1]]) { P[i++] = x; P[i++] = y; P[i++] = 0.01 } }
    this.frame = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(P, 3)), new THREE.MeshBasicMaterial({ color: '#3f86cf', transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })); this.frame.visible = false
  }
  /** 聚合：sh＝肩膀位置，用來算扇面方向 */
  form(sh: THREE.Vector3) { this.T = 0; this.back = false; this.active = true; this.u.uBack.value = 0; this.u.uSh.value.copy(sh) }
  /** 倒著播：散成方塊飄走 */
  scatter() { this.T = this.total; this.back = true; this.active = true; this.u.uBack.value = 1 }
  /** 回傳面板該亮到哪裡（0→1）；沒在演時回傳 null */
  update(dt: number, hand: THREE.Vector3): number | null {
    if (!this.active) return null
    this.T += this.back ? -dt * 1.9 : dt
    if (!this.back) { const k = Math.floor(this.T / this.flow * 8); for (let i = Math.max(0, k); i < 8; i++) this.u.uH.value[i].copy(hand) }
    this.u.uT.value = this.T; this.mesh.visible = true
    const m = this.frame.material as THREE.MeshBasicMaterial, a = this.back ? 0 : Math.min(1, this.T / 0.18) * Math.max(0, 1 - Math.max(0, this.T - this.fly) / 0.4); m.opacity = a; this.frame.visible = a > 0.01; this.frame.scale.setScalar(1 + 0.25 * Math.max(0, 1 - this.T / 0.25))
    if (this.back ? this.T <= 0 : this.T >= this.total + 0.3) { this.active = false; this.mesh.visible = this.frame.visible = false; return this.back ? 0 : 1 }
    return Math.max(0, Math.min(1, (this.T - this.fly) / this.flow / 1.2))
  }
}
