import * as THREE from 'three'

// 手繪感卡通材質：兩階明暗＋暗部斜線（呼應原畫的鉛筆排線）＋描邊。
// 整個場景不走色彩管理（顏色就是 sRGB 值），所以畫布貼圖、背景漸層、角色的顏色可以直接對上設計稿。
THREE.ColorManagement.enabled = false

/** 全部材質共用的時間與風（頭髮、裙襬、領巾用頂點屬性 aSway 決定擺動量） */
export const shared = {
  uTime: { value: 0 },
  uWind: { value: new THREE.Vector3(-0.02, 0, -0.004) },
  uLag: { value: new THREE.Vector3() },
  uLight: { value: new THREE.Vector3(0.45, 0.75, 0.62).normalize() },
}

const SWAY = /* glsl */`
  float w = aSway * aSway;
  transformed += w * (uWind * (0.7 + 0.6 * sin(uTime * 1.6 + position.y * 9.0 + position.x * 14.0)) + uLag);
  transformed.z += w * 0.006 * sin(uTime * 2.3 + position.x * 30.0);
`

export type ToonOpts = {
  color?: THREE.ColorRepresentation; map?: THREE.Texture; shade?: THREE.ColorRepresentation
  threshold?: number; hatch?: number; rim?: number; side?: THREE.Side; flat?: boolean; alpha?: boolean; bias?: number
}

export function toon(o: ToonOpts = {}) {
  return new THREE.ShaderMaterial({
    side: o.side ?? THREE.FrontSide, transparent: !!o.alpha, depthWrite: !o.alpha, polygonOffset: !!o.bias, polygonOffsetFactor: o.bias ?? 0, polygonOffsetUnits: (o.bias ?? 0) * 4,
    uniforms: {
      ...shared,
      uColor: { value: new THREE.Color(o.color ?? '#fff') },
      uShade: { value: new THREE.Color(o.shade ?? '#b9a3c4') },
      uMap: { value: o.map ?? null },
      uT: { value: o.threshold ?? 0.12 },
      uHatch: { value: o.hatch ?? 0.1 },
      uRim: { value: o.rim ?? 0.12 },
    },
    defines: { ...(o.map ? { HAS_MAP: '' } : {}), ...(o.flat ? { UNLIT: '' } : {}), ...(o.alpha ? { ALPHA: '' } : {}) },
    vertexShader: /* glsl */`
      attribute vec3 aColor; attribute float aSway;
      uniform float uTime; uniform vec3 uWind; uniform vec3 uLag;
      varying vec3 vN; varying vec3 vV; varying vec2 vUv2; varying vec3 vC;
      #include <common>
      #include <skinning_pars_vertex>
      #include <morphtarget_pars_vertex>
      void main() {
        vec3 transformed = position; vec3 objectNormal = normal;
        #include <morphinstance_vertex>
        #include <morphtarget_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <skinning_vertex>
        ${SWAY}
        vec4 wp = modelMatrix * vec4(transformed, 1.0);
        vN = normalize(mat3(modelMatrix) * objectNormal); vV = normalize(cameraPosition - wp.xyz);
        vUv2 = uv; vC = aColor;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uColor, uShade, uLight; uniform float uT, uHatch, uRim; uniform sampler2D uMap;
      varying vec3 vN; varying vec3 vV; varying vec2 vUv2; varying vec3 vC;
      void main() {
        vec3 base = uColor * vC;
        #ifdef HAS_MAP
          base *= texture2D(uMap, vUv2).rgb;
        #endif
        float al = 1.0;
        #ifdef ALPHA
          al = texture2D(uMap, vUv2).a; if (al < 0.02) discard;
        #endif
        #ifdef UNLIT
          gl_FragColor = vec4(base, al);
        #else
          vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
          float nl = dot(n, uLight);
          float lit = smoothstep(uT - 0.05, uT + 0.05, nl);
          float h = smoothstep(0.35, 0.75, sin((gl_FragCoord.x + gl_FragCoord.y) * 0.95));
          vec3 dark = base * uShade * (1.0 - uHatch * h);
          float rim = pow(1.0 - max(dot(n, vV), 0.0), 3.0) * uRim * smoothstep(-0.2, 0.6, nl);
          gl_FragColor = vec4(mix(dark, base, lit) + rim, 1.0);
        #endif
      }`,
  })
}

export function outline(color: THREE.ColorRepresentation = '#3b2b33', width = 0.0024) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { ...shared, uColor: { value: new THREE.Color(color) }, uW: { value: width } },
    vertexShader: /* glsl */`
      attribute float aSway;
      uniform float uTime, uW; uniform vec3 uWind; uniform vec3 uLag;
      #include <common>
      #include <skinning_pars_vertex>
      #include <morphtarget_pars_vertex>
      void main() {
        vec3 transformed = position; vec3 objectNormal = normal;
        #include <morphinstance_vertex>
        #include <morphtarget_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <skinning_vertex>
        ${SWAY}
        vec4 mv = modelViewMatrix * vec4(transformed, 1.0);
        mv.xyz += normalize(normalMatrix * objectNormal) * uW * clamp(-mv.z / 3.2, 0.45, 1.6);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform vec3 uColor; void main(){ gl_FragColor = vec4(uColor, 1.0); }`,
  })
}

export function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h
  draw(cv.getContext('2d')!)
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; t.generateMipmaps = true
  return t
}
