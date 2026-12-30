"""組出引導員「引導員」的模型 → public/guide/kesho.glb

底子是 pixiv VRoid Project 以 CC0 釋出的兩個樣本（下載：https://opengameart.org/content/vroid-studio-cc0-models）
  AvatarSample_E（β Ver AvatarSample_2）：臉、手、腿、袖子、骨架、後髮
  HairSample_Female：瀏海
依人設圖改成深棕中長髮、灰棕眼睛、米色針織袖、深藍襪與樂福鞋；水手領、裙子、外套、書包由 components/hub/guide.ts 建。
用法：python3 scripts/build-guide.py AvatarSample_E.vrm HairSample_Female.vrm
"""
import io, json, struct, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from glb import G

A, B = G(sys.argv[1]), G(sys.argv[2])
S = 1.11                                   # 身高約 1.55 公尺
FLIP = np.array([-1, 1, -1])               # VRM0 面向 −z → 改成面向 +z，角色左手在 +x
HA, HB = A.w[A.id['J_Bip_C_Head']], B.w[B.id['J_Bip_C_Head']]
rnd = np.random.default_rng(7)

# ── 骨架：只留會用到的骨頭 ──
F = ['Thumb', 'Index', 'Middle', 'Ring', 'Little']
KEEP = [f'J_Bip_C_{x}' for x in ('Hips', 'Spine', 'Chest', 'UpperChest', 'Neck', 'Head')] + ['J_Adj_L_FaceEye', 'J_Adj_R_FaceEye'] + \
       [f'J_Bip_{s}_{x}' for s in 'LR' for x in ('Shoulder', 'UpperArm', 'LowerArm', 'Hand', *[f'{f}{i}' for f in F for i in (1, 2, 3)], 'UpperLeg', 'LowerLeg', 'Foot')]
BONE = [A.id[k] for k in KEEP]; IDX = {b: i for i, b in enumerate(BONE)}
def bone(k):
    while k not in IDX: k = A.par[k] if k in A.par else BONE[0]
    return IDX[k]
def short(n): return n.replace('J_Bip_', '').replace('J_Adj_', '')

nodes, views, accs, mats, texs, imgs, blob = [], [], [], [], [], [], bytearray()
def view(raw, target=None):
    while len(blob) % 4: blob.append(0)
    views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(raw), **({'target': target} if target else {})}); blob.extend(raw); return len(views) - 1
def acc(a, typ, ct, target=None, norm=False, mm=False):
    d = {5126: '<f4', 5123: '<u2', 5121: 'u1', 5125: '<u4', 5122: '<i2', 5120: 'i1'}[ct]; a = np.ascontiguousarray(a, d)
    x = {'bufferView': view(a.tobytes(), target), 'componentType': ct, 'count': len(a), 'type': typ}
    if norm: x['normalized'] = True
    if mm: x['min'], x['max'] = a.min(0).tolist(), a.max(0).tolist()
    accs.append(x); return len(accs) - 1
def material(name, im, q=90):
    b = io.BytesIO(); im.save(b, 'WEBP', quality=q, method=6)
    imgs.append({'bufferView': view(b.getvalue()), 'mimeType': 'image/webp'}); texs.append({'source': len(imgs) - 1, 'sampler': 0})
    mats.append({'name': name, 'pbrMetallicRoughness': {'baseColorTexture': {'index': len(texs) - 1}}}); return len(mats) - 1

def smooth(P, I, N=None):
    """同位置的頂點共用法線"""
    _, inv = np.unique((P * 2e5).round().astype(np.int64), axis=0, return_inverse=True); inv = inv.ravel(); T = I.reshape(-1, 3)
    f = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); acc_ = np.zeros((inv.max() + 1, 3))
    for k in range(3): np.add.at(acc_, inv[T[:, k]], f)
    n = acc_[inv]; return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)

def prim(P, N, UV, I, mat, J=None, W=None, morph=None, sway=None):
    u, I = np.unique(I, return_inverse=True); at = {'POSITION': acc(P[u] * FLIP * S, 'VEC3', 5126, 34962, mm=True), 'NORMAL': acc(N[u] * FLIP, 'VEC3', 5126, 34962), 'TEXCOORD_0': acc(UV[u], 'VEC2', 5126, 34962)}
    if J is not None: at['JOINTS_0'] = acc(J[u], 'VEC4', 5121, 34962); at['WEIGHTS_0'] = acc(W[u], 'VEC4', 5126, 34962)
    if sway is not None: at['_SWAY'] = acc(sway[u], 'SCALAR', 5126, 34962)
    p = {'attributes': at, 'indices': acc(I.ravel(), 'SCALAR', 5123, 34963), 'material': mat}
    if morph: p['targets'] = [{'POSITION': acc(m[u] * FLIP * S, 'VEC3', 5126, 34962, mm=True)} for m in morph]
    return p
def read(g, q, skin):
    at = q['attributes']; J = g.acc(at['JOINTS_0']); W = g.acc(at['WEIGHTS_0']).astype('f4'); js = g.j['skins'][skin]['joints']
    J = np.array([bone(k) for k in js], 'u1')[J] if g is A else None
    return g.acc(at['POSITION']).astype('f8'), g.acc(at['NORMAL']).astype('f8'), g.acc(at['TEXCOORD_0']), g.acc(q['indices']).ravel().astype(int), J, W / W.sum(1, keepdims=True)

lum = lambda im: np.asarray(im.convert('RGB'), 'f4') @ [.299, .587, .114] / 255
def ramp(l, stops):
    x = [s[0] for s in stops]; c = np.array([[int(s[1][i:i + 2], 16) for i in (1, 3, 5)] for s in stops])
    return np.stack([np.interp(l, x, c[:, k]) for k in range(3)], -1)
def rgba(rgb, a): return Image.fromarray(np.dstack([rgb, a]).clip(0, 255).astype('u1'))

# ── 臉 ──
face = A.j['meshes'][0]; names = (face['primitives'][0].get('extras') or face['extras'])['targetNames']
want = {'blink': 'EYE_Close', 'smileEye': 'EYE_Joy', 'joy': 'MTH_Joy', 'fun': 'MTH_Fun', 'a': 'MTH_A', 'o': 'MTH_O', 'browUp': 'BRW_Surprised', 'browJoy': 'BRW_Joy'}
ti = [next(i for i, n in enumerate(names) if n.endswith('Fcl_' + v)) for v in want.values()]
fm = {}
for q in face['primitives']:
    n = A.j['materials'][q['material']]['name']; key = next(k for k in ('Mouth', 'EyeWhite', 'Eyeline', 'Eyelash', 'Brow', 'Iris', 'Highlight', 'EyeExtra', 'Face_00') if k in n)
    if key == 'EyeExtra': continue
    if key not in fm:
        im = A.img(q['material']); a = np.asarray(im)[..., 3].astype('f4')
        if key == 'Iris': im = rgba(ramp(lum(im) ** .85, [(0, '#17110f'), (.25, '#2b2224'), (.5, '#4d4141'), (.75, '#7d6a63'), (1, '#c9b5a6')]), a)
        elif key in ('Eyeline', 'Eyelash'): im = rgba(ramp(lum(im), [(0, '#2b1c1e'), (.6, '#4a3030'), (1, '#7a5148')]), a)
        elif key == 'Brow': im = rgba(np.full((*a.shape, 3), [84, 60, 54.]), a)
        if key == 'Face_00':
            b_ = np.asarray(im.convert('RGB'), 'f4'); y = np.linspace(0, 1, len(b_))[:, None, None]; x = np.abs(np.linspace(-1, 1, b_.shape[1]))[None, :, None]
            k = np.clip((.475 - y) / .05, 0, 1) * np.clip((.9 - x) / .2, 0, 1); im = rgba(b_ * (1 - k * np.array([.05, .13, .13])), a)
        im.thumbnail((1024, 1024)); fm[key] = material('face_' + key.lower().replace('_00', ''), im)
def small(p):                               # 嘴巴縮小：以嘴為中心往內收，越遠影響越小（眼睛不動）
    g = np.exp(-(p[:, 0] / .034) ** 2 - ((p[:, 1] - 1.197) / .019) ** 2) * (p[:, 2] < -.03); q = p.copy()
    q[:, 0] *= 1 - .36 * g; q[:, 1] = 1.197 + (p[:, 1] - 1.197) * (1 - .26 * g); return q
fp = []
for q in face['primitives']:
    n = A.j['materials'][q['material']]['name']; key = next((k for k in fm if k in n), None)
    if not key: continue
    P, N, UV, I, J, W = read(A, q, 0); D = [A.acc(q['targets'][t]['POSITION']).astype('f8') for t in ti]; P2 = small(P)
    fp.append(prim(P2, N, UV, I, fm[key], J, W, [small(P + d) - P2 for d in D]))

# ── 身體：衣服遮住的地方不要，只留脖子、手、腿 ──
body = A.j['meshes'][1]['primitives']; bp = []
im = A.img(9).convert('RGB'); a = np.asarray(im).astype('f4').copy(); H, Wd = a.shape[:2]
skinY = {}
sx = [slice(0, int(Wd * .238)), slice(int(Wd * .762), Wd)]
for s in sx:
    top = int(H * .775); w = s.stop - s.start; col = np.array([42, 50, 80.]); xs = np.linspace(-1, 1, w); shade = (1 - .3 * np.abs(xs) ** 3)[None, :, None]
    a[top:, s] = col * shade; a[top:top + int(H * .018), s] = col * 1.25   # 襪口
a[int(H * .46):int(H * .66), int(Wd * .24):int(Wd * .76)] = [240, 196, 178]                                                        # 用不到的區域塗成膚色
skin = material('skin', Image.fromarray(a.clip(0, 255).astype('u1')).resize((1024, 1024), Image.LANCZOS))
for q in body[:4]:
    P, N, UV, I, J, W = read(A, q, 1); T = I.reshape(-1, 3); c = P[T].mean(1); ax = np.abs(c[:, 0])
    keep = (c[:, 1] < .60) & (c[:, 1] > .10) | (c[:, 1] > 1.085) & (ax < .075) & (c[:, 1] < 1.19 + .3) | (ax > .40) | (c[:, 1] > 1.03) & (ax < .06) & (c[:, 2] < -.02)
    if c[:, 1].min() > 1.19: continue       # 頭皮（被頭髮蓋住）另外處理
    T = T[keep]
    if len(T): bp.append(prim(P, N, UV, T.ravel(), skin, J, W))

# ── 袖子：保留原本的布料皺褶，改成米色針織＋羅紋袖口 ──
q = body[4]; P, N, UV, I, J, W = read(A, q, 1); T = I.reshape(-1, 3); uc = UV[T].mean(1)
T = T[((uc[:, 0] < .26) | (uc[:, 0] > .74)) & (uc[:, 1] < .45)]
im = A.img(10); l = lum(im); H, Wd = l.shape; yy, xx = np.mgrid[0:H, 0:Wd] / H
f = np.asarray(Image.fromarray((l * 255).astype('u1')).filter(ImageFilter.GaussianBlur(3)), 'f4') / 255
c = ramp((f - .72) / .26, [(0, '#dcbf90'), (.45, '#efdcb4'), (1, '#fbeecf')])
edge = .372 + .022 * np.cos((np.where(xx > .5, xx - .745, xx) / .255 - .5) * np.pi)       # 袖口上緣
cuff = yy > edge - .012; rib = .5 + .5 * np.sin(xx * Wd * .33)
c = np.where(cuff[..., None], ramp(rib, [(0, '#d3b482'), (1, '#f1deb6')]), c); c[(yy > edge - .016) & (yy < edge - .012)] = [196, 164, 112]
knit = Image.fromarray(c.clip(0, 255).astype('u1')); box = (0, 0, Wd, int(H * .5)); knit = knit.crop(box).resize((1024, 512), Image.LANCZOS)
UV2 = UV.copy(); UV2[:, 1] *= 2
ax = np.abs(P[:, 0]); k = np.clip((ax - .375) / .06, 0, 1); k = (k * k * (3 - 2 * k) * .47)[:, None]; mid = np.array([0, 1.086, .008]); P[:, 1:] += (mid - P)[:, 1:] * k      # 袖口收到手腕
N = smooth(P, T.ravel())
bp.append(prim(P, N, UV2, T.ravel(), material('knit', knit), J, W))

# ── 樂福鞋 ──
q = body[5]; P, N, UV, I, J, W = read(A, q, 1); l = lum(A.img(11)); c = ramp(np.clip(l * 2, 0, 1), [(0, '#38211c'), (.5, '#5d372b'), (1, '#8a5a45')])
sh = Image.fromarray(np.full((512, 512, 3), [92, 56, 44], 'u1')); d = ImageDraw.Draw(sh); d.polygon([(168, 230), (344, 230), (330, 285), (182, 285)], fill='#6f4636'); d.rectangle((228, 246, 284, 262), fill='#3a221c'); d.arc((130, 260, 382, 470), 190, 350, fill='#3f261f', width=7)
sh = Image.blend(sh.filter(ImageFilter.GaussianBlur(1)), Image.fromarray(c.astype('u1')).filter(ImageFilter.GaussianBlur(26)), .35)
bp.append(prim(P, N, UV, I, material('shoe', sh), J, W))

# ── 頭髮 ──
def hair_tex():
    l = np.asarray(A.img(13).convert('L').resize((512, 1024)), 'f4') / 255; y = np.linspace(0, 1, 1024)[:, None]; l = l / np.maximum(.2, np.asarray(Image.fromarray(l.mean(1, keepdims=True).repeat(512, 1).astype('f4'))))
    v = np.clip((l - .72) / .5, 0, 1); rgb = ramp(v * .75 + .2 * (1 - y), [(0, '#2a1c1d'), (.35, '#46312d'), (.7, '#5e4540'), (1, '#7d6058')])
    st = .5 + .5 * np.sin(np.arange(512) * .21) * np.sin(np.arange(512) * .083 + 1); band = np.exp(-((y - .30 - .03 * st) / (.022 + .035 * st)) ** 2)   # 光圈：下緣參差
    return Image.fromarray((rgb + band[..., None] * np.array([92, 78, 68]) * (.35 + .65 * st)[None, :, None]).clip(0, 255).astype('u1'))
hm = material('hair', hair_tex(), 88)
P_, N_, U_, I_, S_ = [], [], [], [], []; base = 0
C = np.array([0, .10, .015])                 # 頭的中心（相對頭骨）
def add(p, uv, i, sway):
    global base
    n = smooth(p, i); r = (p - C) / [1, 1.15, 1]; r /= np.linalg.norm(r, axis=1, keepdims=True); n = n * .55 + r * .75; n /= np.linalg.norm(n, axis=1, keepdims=True)   # 法線往球面靠，明暗才乾淨
    P_.append(p); N_.append(n); U_.append(uv); I_.append(i + base); S_.append(sway); base += len(p)
def lock(g, h, q, f):
    P, _, UV, I, _, _ = (g.acc(q['attributes']['POSITION']).astype('f8'), 0, g.acc(q['attributes']['TEXCOORD_0']), g.acc(q['indices']).ravel().astype(int), 0, 0); u, I = np.unique(I, return_inverse=True)
    p = P[u] - h; uv = UV[u]; p, sw = f(p); add(p, uv, I.ravel(), sw)
hp = A.j['meshes'][2]['primitives']
for k in [*range(0, 38), 49, *range(72, 78)]:
    front = k in (33, 34, 35, 36, 37, 49, 72, 73, 74, 75, 76, 77)
    L = (.085 if front else .12) + rnd.uniform(-.025, .03); w0 = rnd.uniform(.6, 1.3)
    def f(p, L=L, w0=w0):
        t = np.clip((.075 - p[:, 1]) / .095, 0, 1); tt = t * t * (3 - 2 * t); q = p.copy(); low = p[p[:, 1] < np.quantile(p[:, 1], .3)].mean(0); d = np.array([low[0], low[2] - .01]); d /= np.linalg.norm(d)   # 整束用同一個方向，髮束才不會被扯皺
        q[:, 1] -= tt * L; out = tt * (.004 if front else .012); side = max(0, d[0])                          # 角色右側（翻轉前的 +x）的髮尾往外飄
        q[:, 0] += d[0] * out + tt * tt * (.008 + .045 * side * w0); q[:, 2] += d[1] * out; q[:, 1] += tt * tt * .02 * side * w0
        return q, tt * .9
    lock(A, HA, hp[k], f)
K = np.array([.955, .955, .95])
def turn(p, a, sy=1, sx=1):                  # 繞頭轉一個角度、改長短粗細（髮束自己的中線為準）
    q = p.copy(); m = np.median(q[:, 0]); q[:, 0] = m + (q[:, 0] - m) * sx; q[:, 1] = .205 + (q[:, 1] - .205) * sy; c, s = np.cos(a), np.sin(a); z = q[:, 2] - .01
    q[:, 0], q[:, 2] = q[:, 0] * c - z * s, q[:, 0] * s + z * c + .01; return q
BANG = [(6, 0, .84, .8), (7, 0, .9, 1), (8, 0, .92, 1), (9, 0, .97, 1), (10, 0, .93, 1), (11, 0, .98, 1), (12, 0, .97, 1), (13, 0, .95, 1), (16, 0, .9, 1), (17, 0, .9, 1), (7, .24, .8, .8), (8, -.24, .82, .8), (7, -.16, .88, .7), (8, .14, .9, .7), (13, .3, .92, .9), (12, -.2, .9, .8)]
for k, an, sy, sx in BANG:
    def f(p):
        q = turn(p * K, an, sy, sx); q[:, 1] -= .002; return q, np.clip((.12 - q[:, 1]) / .1, 0, 1) * .25
    lock(B, HB, B.j['meshes'][2]['primitives'][k], f)
q = body[6]; P, N, UV, I, _, _ = read(A, q, 1); u, I = np.unique(I, return_inverse=True); p = P[u] - HA; add(p, np.column_stack([UV[u][:, 0], .55 + .3 * UV[u][:, 1]]), I.ravel(), np.zeros(len(p)))
P = np.concatenate(P_) + HA; hair = prim(P, np.concatenate(N_), np.concatenate(U_), np.concatenate(I_), hm, sway=np.concatenate(S_))

# ── 寫檔 ──
wpos = [A.w[b] * FLIP * S for b in BONE]
for i, b in enumerate(BONE):
    p = A.par.get(b)
    while p is not None and p not in IDX: p = A.par.get(p)
    nodes.append({'name': short(KEEP[i]), 'translation': (wpos[i] - (wpos[IDX[p]] if p is not None else 0)).tolist()})
    if p is not None: nodes[IDX[p]].setdefault('children', []).append(i)
ibm = np.tile(np.eye(4, dtype='f4'), (len(BONE), 1, 1)); ibm[:, 3, :3] = -np.array(wpos)
skn = {'joints': list(range(len(BONE))), 'inverseBindMatrices': acc(ibm.reshape(-1, 16), 'MAT4', 5126), 'skeleton': 0}
n = len(nodes); nodes += [{'name': 'face', 'mesh': 0, 'skin': 0}, {'name': 'body', 'mesh': 1, 'skin': 0}, {'name': 'hair', 'mesh': 2}]
j = {'asset': {'version': '2.0', 'generator': 'K-BOOK build-guide', 'copyright': 'Base: VRoid Project sample models, CC0'}, 'scene': 0, 'scenes': [{'nodes': [0, n, n + 1, n + 2]}], 'nodes': nodes, 'skins': [skn], 'accessors': accs, 'materials': mats, 'textures': texs, 'images': imgs, 'samplers': [{}],
     'meshes': [{'name': 'face', 'primitives': fp, 'extras': {'targetNames': list(want)}}, {'name': 'body', 'primitives': bp}, {'name': 'hair', 'primitives': [hair]}]}
while len(blob) % 4: blob.append(0)
j['bufferViews'] = views; j['buffers'] = [{'byteLength': len(blob)}]; js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
open('public/guide/kesho.glb', 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(blob)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(blob), 0x004E4942) + bytes(blob))
print('kesho.glb', (28 + len(js) + len(blob)) // 1024, 'KB', sum(accs[p['indices']]['count'] // 3 for m in j['meshes'] for p in m['primitives']), 'tri', {short(k): wpos[i].round(3).tolist() for i, k in enumerate(KEEP) if i < 12})
