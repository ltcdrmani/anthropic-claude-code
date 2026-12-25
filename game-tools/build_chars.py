"""Builds the game's characters from the CC0 MakeHuman data in the npm package `ara3d-data`.

usage: python3 build_chars.py <ara3d-data/assets> <game/assets/chars> [name ...]
"""
import sys, os, json, gzip, struct, base64
import numpy as np
from PIL import Image, ImageFilter
Image.MAX_IMAGE_PIXELS = None
SRC, OUT = sys.argv[1:3]
ONLY = set(sys.argv[3:])
os.makedirs(OUT, exist_ok=True)
DT = {'Uint8Array': 'u1', 'Uint16Array': '<u2', 'Uint32Array': '<u4', 'Float32Array': '<f4'}

def read(f):
    b = gzip.decompress(open(os.path.join(SRC, f), 'rb').read())
    n = struct.unpack('<I', b[4:8])[0]
    h = json.loads(b[8:8 + n]); o = 8 + n
    return h['meta'], {a['name']: np.frombuffer(b, DT[a['type']], a['length'], o + a['offset']) for a in h['arrays']}

BM, B = read('base.pack')
TM, T = read('targets.pack')
BASE = B['positions'].reshape(-1, 3).astype('f8')
BF = B['faceVerts'].reshape(-1, 4); BFU = B['faceUVs'].reshape(-1, 4); BUV = B['uvs'].reshape(-1, 2)

# ---------- reduced skeleton ----------
SIDE = [('clav', 'clavicle', 'chest'), ('uarm', 'upperarm01', 'clav'), ('larm', 'lowerarm01', 'uarm'), ('hand', 'wrist', 'larm'),
        ('fingA', None, 'hand'), ('fingB', None, 'fingA'), ('thumb', 'finger1-1', 'hand'),
        ('uleg', 'upperleg01', 'hips'), ('lleg', 'lowerleg01', 'uleg'), ('foot', 'foot', 'lleg'), ('toe', 'toe2-1', 'foot')]
BONES = [('hips', 'root', None), ('spine', 'spine04', 'hips'), ('chest', 'spine02', 'spine'), ('neck', 'neck01', 'chest'), ('head', 'head', 'neck'), ('jaw', 'jaw', 'head')]
for s in 'LR':
    for n, src, par in SIDE:
        BONES.append((n + s, src and src + '.' + s, par if par in ('chest', 'hips') else par + s))
BI = {b[0]: i for i, b in enumerate(BONES)}
own = {b[1]: b[0] for b in BONES if b[1]}
for s in 'LR':
    for f in '2345':
        own[f'finger{f}-1.{s}'] = 'fingA' + s; own[f'finger{f}-2.{s}'] = 'fingB' + s
    for t in '1345': own[f'toe{t}-1.{s}'] = 'toe' + s
par = {b['name']: b['parent'] for b in BM['bones']}
def mapped(n):
    while n and n not in own: n = par[n]
    return BI[own.get(n, 'hips')]
MAP = np.array([mapped(b['name']) for b in BM['bones']])
W = np.zeros((len(BASE), len(BONES)))
cnt = np.diff(B['wOff'].astype(int)); vi = np.repeat(np.arange(len(BASE)), cnt)
np.add.at(W, (vi, MAP[B['wBone']]), B['wVal'])
W /= np.maximum(W.sum(1, keepdims=True), 1e-9)

def target(P, name, w):
    o, n, s = TM['targets'][name]
    sl = slice(o, o + n)
    if not n: return                      # the neutral body is the base mesh
    # indices and offsets are both stored as running differences
    d = np.stack([np.cumsum(T[a + 'hi'][sl].astype('u4') << 8 | T[a + 'lo'][sl]).astype('u2').astype('i2') for a in 'xyz'], 1)
    P[np.cumsum(T['idx'][sl].astype('i8'))] += d * s * w

def joint(P, src):
    return P[BM['joints'][src + '____head']].mean(0)

# ---------- noise ----------
TAB = np.random.RandomState(99).rand(64, 64, 64).astype('f4').ravel()
def noise(p, seed=0):
    """Trilinear value noise from a 64^3 table. NaN points give 0."""
    shp = p.shape[:-1]; q = p.reshape(-1, 3); q = q.astype('f4') + seed * 7.37
    f = np.floor(q); u = q - f; u = u * u * (3 - 2 * u); i = f.astype('i4')
    x, y, z = [(i[:, k] & 63, (i[:, k] + 1) & 63) for k in range(3)]; ux, uy, uz = u.T
    g = lambda a, b, c: TAB[(a << 12) + (b << 6) + c]
    l = lambda c: (g(x[0], y[0], c) * (1 - ux) + g(x[1], y[0], c) * ux) * (1 - uy) + (g(x[0], y[1], c) * (1 - ux) + g(x[1], y[1], c) * ux) * uy
    return (l(z[0]) * (1 - uz) + l(z[1]) * uz).reshape(shp)
def fbm(p, seed=0, oct=3):
    full = None
    if p.ndim == 3:                       # skip texels no triangle uses
        used = np.abs(p).sum(-1) > 0; full = np.full(p.shape[:2], .5); p = p[used]
    r, a, t = 0, .5, 0
    for k in range(oct): r = r + a * noise(p * 2 ** k, seed + k * 17); t += a; a *= .5
    if full is None: return r / t
    full[used] = r / t; return full
def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, t): return a + (np.asarray(b) - a) * t[..., None]

def bake(tri_uv, tri_p, size):
    """3D position of every texel."""
    M = np.full((size, size, 3), np.nan)
    U = tri_uv * size
    for t, q in zip(U, tri_p):
        x0, y0 = np.floor(t.min(0)).astype(int).clip(0, size - 1); x1, y1 = np.ceil(t.max(0)).astype(int).clip(0, size - 1)
        X, Y = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5)
        a, b, c = t; d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(d) < 1e-9: continue
        l0 = ((b[1] - c[1]) * (X - c[0]) + (c[0] - b[0]) * (Y - c[1])) / d
        l1 = ((c[1] - a[1]) * (X - c[0]) + (a[0] - c[0]) * (Y - c[1])) / d
        l2 = 1 - l0 - l1; m = (l0 >= -.05) & (l1 >= -.05) & (l2 >= -.05)
        yy, xx = np.nonzero(m)
        M[y0 + yy, x0 + xx] = l0[m][:, None] * q[0] + l1[m][:, None] * q[1] + l2[m][:, None] * q[2]
    for _ in range(6):
        bad = np.isnan(M[..., 0])
        for ax, sh in ((0, 1), (0, -1), (1, 1), (1, -1)):
            r = np.roll(M, sh, ax); k = bad & ~np.isnan(r[..., 0]); M[k] = r[k]; bad &= ~k
    return M

def img(name, size):
    return np.asarray(Image.open(os.path.join(SRC, 'textures', name)).convert('RGB').resize((size, size), Image.LANCZOS)) / 255.
def save(name, a, q=86):
    Image.fromarray((np.clip(a, 0, 1) * 255).astype('u1')).save(os.path.join(OUT, name + '.jpg'), quality=q)
def save_mr(name, height, rough, size=512):
    a = np.stack([height, rough, np.zeros_like(rough)], -1)
    Image.fromarray((np.clip(a, 0, 1) * 255).astype('u1')).resize((size, size), Image.LANCZOS).save(os.path.join(OUT, name + '.jpg'), quality=82)
def highpass(l, r=6):
    b = np.asarray(Image.fromarray((l * 255).astype('u1')).filter(ImageFilter.GaussianBlur(r))) / 255.
    return np.clip(.5 + (l - b) * 2.2, 0, 1)

BLOOD = np.array([.19, .012, .01]); DRY = np.array([.13, .02, .015])

def paint_skin(name, spec, M, J, seed):
    S = M.shape[0]; c = img('skin_' + spec['skin'] + '.jpg', S); lum = c @ [.3, .59, .11]
    p = np.nan_to_num(M); hp = highpass(lum); rough = np.full(lum.shape, .56)
    if spec.get('human'): save(name + '_skinh', c); save_mr(name + '_skinh_mr', hp, rough)
    if spec.get('hero'):
        g = ss(.55, .8, fbm(p * 14, seed)) * .22
        c = mix(c, [.16, .12, .09], g); rough += g * .5
        save(name + '_skin', c); save_mr(name + '_skin_mr', hp, rough); return
    boss = spec.get('boss')
    flesh = fbm(p * 11, seed); fine = fbm(p * 60, seed + 3)
    dead = np.array(spec.get('dead', [.55, .60, .49]))
    g = lum[..., None] ** 1.15 * dead * 1.25
    c = c * .24 + g * .76
    c = mix(c, c * [.80, .80, .84], ss(.5, .72, flesh))                 # bruised mottling
    c = mix(c, c * [.95, .84, .52], ss(.55, .75, fbm(p * 7, seed + 9)) * .7)     # jaundiced patches
    vein = 1 - ss(.0, .035, np.abs(fbm(p * 17 + fine[..., None] * .4, seed + 5) - .5))
    vein *= ss(.42, .6, fbm(p * 5, seed + 21))
    c = mix(c, [.13, .10, .17], vein * (.7 if boss else .5))
    c *= (.8 + .4 * fine)[..., None]
    # sunken sockets
    for s in 'LR':
        e = J['eye' + s]; d = np.linalg.norm((p - e) * [1, 1.05, .8], axis=-1)
        c = mix(c, [.12, .10, .10], (1 - ss(.012, .036, d)) * .8)
    # mouth, chin and neck soaked in blood
    m = J['mouth']; q = p - m; down = np.maximum(-q[..., 1], 0)
    r = np.sqrt((q[..., 0] / (1 + down * 1.4)) ** 2 + np.maximum(q[..., 1], 0) ** 2 * 1.6 + (down * .33) ** 2)
    front = ss(-.13, -.02, q[..., 2])
    run = fbm(p * [70, 9, 40], seed + 31)
    bl = (1 - ss(.016, .05, r + (run - .5) * .07)) * front * ss(.3, .5, run + .15)
    # hands and forearms
    for s in 'LR':
        h = J['hand' + s]; d = np.linalg.norm(p - h, axis=-1)
        bl = np.maximum(bl, (1 - ss(.04, .2, d + (run - .5) * .34)) * .9)
    bl = np.maximum(bl, ss(.71, .76, fbm(p * 9, seed + 41)) * .8)
    wound = np.zeros(lum.shape); rng = np.random.RandomState(seed)
    hd = J['head']
    spots = [(hd + [rng.choice([-1, 1]) * .06, .03 + rng.rand() * .07, .06], .034), (J['neck'] + [rng.choice([-1, 1]) * .05, .02, .03], .042)]
    ok = ~np.isnan(M[..., 0]); pts = M[ok]
    for _ in range(26 if boss else 11): spots.append((pts[rng.randint(len(pts))], .02 + rng.rand() * (.07 if boss else .045)))
    for q0, rad in spots:
        d = np.linalg.norm(p - q0, axis=-1) / rad + (fbm(p * 45, seed + 7) - .5) * 1.1
        wound = np.maximum(wound, 1 - ss(.55, .75, d)); bl = np.maximum(bl, (1 - ss(.7, 1.25, d)) * .8)
    fl = (.45 + .75 * fine)[..., None] * [.44, .05, .04]
    fl = mix(fl, [.62, .47, .33], ss(.6, .68, fbm(p * 70, seed + 8)) * .7)     # sinew and fat
    bl *= .5; wound *= 0     # teen level: pale, veined, some dried blood, no open wounds
    c = mix(c, BLOOD * (.65 + .8 * fine)[..., None], np.clip(bl, 0, 1) * .9)
    c = c * (1 - wound[..., None]) + fl * wound[..., None]
    if boss:
        glow = ss(.70, .80, fbm(p * 8, seed + 77)); c = mix(c, [.60, .40, .14], glow * .8)
        save(name + '_glow', (glow[..., None] ** 2) * np.array([.85, .36, .05]) * (.2 + .8 * fine[..., None]))
    rough = .62 - .38 * np.clip(bl, 0, 1) - .3 * wound
    hp = np.clip(hp * .7 + fine * .35 - wound * .35 + vein * .12, 0, 1)
    save(name + '_skin', c); save_mr(name + '_skin_mr', hp, rough)

def paint_cloth(name, tex, tint, M, J, seed, gore, legs, S, rough0=.88):
    c = img(tex, S); p = np.nan_to_num(M); lum = c @ [.3, .59, .11]; waist = J['hips'][1] + .015
    top = p[..., 1] > waist if legs is not None else np.ones(lum.shape, bool)
    def tone(col, sel):
        k = sel & ~np.isnan(M[..., 0])
        if not k.any() or col is None: return
        md = max(np.median(lum[k]), .03); l = np.clip(lum[k] / md, 0, np.where(p[..., 1][k] < .22, 1.0, 1.4))
        c[k] = np.clip((l[:, None] ** .8) * np.array(col), 0, 1)
    tone(tint, top)
    if legs is not None: tone(legs, ~top)
    weave = fbm(p * 260, seed, 2); c *= (.94 + .12 * weave)[..., None]
    hp = highpass(lum) * .85 + weave * .12; rough = np.full(lum.shape, rough0)
    if gore == 'human': save(name + 'h', c); gore = 1
    fine = fbm(p * 50, seed + 3)
    dirt = ss(.42, .75, fbm(p * 6, seed + 2)) * (.3 if gore == 0 else .75) + ss(.35, .0, p[..., 1]) * .3
    c = mix(c, np.array([.15, .115, .08]) * (.6 + .8 * fine)[..., None], np.clip(dirt, 0, .8))
    if gore:
        run = fbm(p * [38, 6, 38], seed + 31); m = J['mouth']; q = p - m; down = np.maximum(-q[..., 1], 0)
        r = np.sqrt((q[..., 0] / (.5 + down * 1.5)) ** 2 + (down * .28) ** 2)
        bl = (1 - ss(.05, .15, r + (run - .5) * .17)) * ss(-.2, -.05, q[..., 2])
        bl = np.maximum(bl, ss(.60, .67, fbm(p * 5.5, seed + 51) + (fine - .5) * .12) * .95)
        bl = np.maximum(bl, ss(.70, .73, fbm(p * 34, seed + 61)) * .9)
        c = mix(c, (BLOOD if gore == 1 else DRY) * (.6 + .8 * fine)[..., None], bl * .38); rough -= bl * .15
    save(name, c); save_mr(name + '_mr', hp, rough)

b64 = lambda a: base64.b64encode(a.tobytes()).decode()

def build(name, s):
    rng = np.random.RandomState(s['seed']); g = s['g']; age = s.get('age', 'young'); P = BASE.copy()
    for e, w in s['eth'].items(): target(P, f'macrodetails/{e}-{g}-{age}', w)
    for (m, k), w in s['build'].items(): target(P, f'macrodetails/universal-{g}-{age}-{m}muscle-{k}weight', w)
    if s.get('h'):
        target(P, f'macrodetails/height/{g}-{age}-averagemuscle-averageweight-{"max" if s["h"] > 0 else "min"}height', abs(s['h']))
    for t, w in s.get('t', {}).items():
        for n in ([t.replace('*', x) for x in ('l', 'r')] if '*' in t else [t]): target(P, n, w)
    P *= .1 * s.get('scale', 1); body = np.unique(BF); P[:, 1] -= P[body, 1].min()
    J = {b[0]: joint(P, b[1]) for b in BONES if b[1]}
    for x in 'LR':
        J['fingA' + x] = np.mean([joint(P, f'finger{f}-1.{x}') for f in '2345'], 0)
        J['fingB' + x] = np.mean([joint(P, f'finger{f}-2.{x}') for f in '2345'], 0)
        J['eye' + x] = joint(P, 'eye.' + x)
    if s.get('boss'):                     # swollen right arm, lumps over the shoulders and back
        N = np.zeros_like(P); q = P[BF]; fn = np.cross(q[:, 2] - q[:, 0], q[:, 3] - q[:, 1])
        for k in range(4): np.add.at(N, BF[:, k], fn)
        N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
        w = lambda *n: sum(W[:, BI[k]] for k in n); lump = ss(.45, .8, fbm(P * 6, 5)); small = ss(.5, .75, fbm(P * 16, 6))
        back = ss(.02, -.12, P[:, 2]) * w('chest', 'neck', 'spine', 'clavL', 'clavR', 'uarmL', 'uarmR')
        amt = w('uarmR') * (.05 + .10 * lump) + w('larmR') * (.05 + .12 * lump) + w('handR') * .022 + w('fingAR', 'fingBR', 'thumbR') * .012 + w('clavR') * (.05 + .10 * lump) + back * (.03 + .16 * lump) + w('uarmL', 'larmL') * .06 * lump + w('chest', 'spine') * .03 * lump
        amt += small * .02 * w('uarmR', 'larmR', 'clavR', 'chest', 'spine', 'uarmL'); amt *= 1 - ss(J['hips'][1] + .25, J['hips'][1] + .05, P[:, 1]) * w('hips', 'spine')
        P += N * amt[:, None]
    J['mouth'] = joint(P, 'oris05') * .5 + joint(P, 'oris01') * .5
    dele = np.zeros(len(BASE), bool); meshes = []; seed = s['seed']

    def emit(mat, V, F, FU, UV, w, props):
        N = np.zeros_like(V); q = V[F]; fn = np.cross(q[:, 2] - q[:, 0], q[:, 3] - q[:, 1])
        for k in range(4): np.add.at(N, F[:, k], fn)
        N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
        key = F.astype('i8').ravel() * (len(UV) + 1) + FU.ravel(); u, inv = np.unique(key, return_inverse=True)
        v = u // (len(UV) + 1); t = u % (len(UV) + 1); f = inv.reshape(-1, 4)
        idx = np.concatenate([f[:, [0, 1, 2]], f[:, [0, 2, 3]]]); tri = np.concatenate([idx[:, 0:1] != idx[:, 1:2], idx[:, 1:2] != idx[:, 2:3], idx[:, 0:1] != idx[:, 2:3]], 1).all(1); idx = idx[tri]
        ww = w[v]; o = np.argsort(-ww, 1)[:, :4]; sw = np.take_along_axis(ww, o, 1); sw /= sw.sum(1, keepdims=True)
        sq = np.round(sw * 255).astype(int); sq[:, 0] += 255 - sq.sum(1)
        uv = np.stack([UV[t, 0], 1 - UV[t, 1]], 1)
        meshes.append(dict(mat=mat, n=len(v), pos=b64(np.round(V[v] * 8000).clip(-32767, 32767).astype('<i2')), nor=b64(np.round(N[v] * 127).astype('i1')),
                           uv=b64(np.round(uv.clip(-1, 2) * 16000).astype('<i2')), si=b64(o.astype('u1')), sw=b64(sq.astype('u1')), idx=b64(idx.astype('<u2')), **props))
        return uv[idx], V[v][idx]

    def fit(f, grow=0):
        m, a = read(f); refs = a['refs'].reshape(-1, 3); w = a['weights'].reshape(-1, 3); off = a['offsets'].reshape(-1, 3)
        sc = np.array([abs(P[i, k] - P[j, k]) / d for k, (i, j, d) in enumerate(m['scale'])])
        V = (P[refs] * w[..., None]).sum(1) + off * sc; ww = np.clip((W[refs] * w[..., None]).sum(1), 0, None)
        return m, a, V, ww / ww.sum(1, keepdims=True)

    def proxy(f, mat, props, sel=None, delete=True):
        m, a, V, w = fit(f); F = a['faceVerts'].reshape(-1, 4); FU = a['faceUVs'].reshape(-1, 4)
        if delete: dele[a['deleteVerts'][a['deleteVerts'] < len(dele)]] = True
        if sel is not None: k = sel(V[F].mean(1)); F, FU = F[k], FU[k]
        return emit(mat, V, F, FU, a['uvs'].reshape(-1, 2), w, props)

    size = s.get('size', 1024)
    if s.get('outfit'):
        sel = None
        if s.get('pants'): sel = lambda c: c[:, 1] < J['hips'][1] + .05 * s.get('scale', 1)
        tu, tp = proxy(f"proxies/outfit_{s['outfit']}.pack", 'cloth', dict(tex=name + '_cloth', mr=name + '_cloth_mr', two=1), sel, not s.get('pants'))
        if s.get('pants'):
            _, a = read(f"proxies/outfit_{s['outfit']}.pack"); d = a['deleteVerts']; d = d[d < len(dele)]; dele[d[P[d, 1] < J['hips'][1] - .02]] = True
        t = s['outfit']; suf = '_solid' if s.get('solid', 1) else ''
        paint_cloth(name + '_cloth', f'outfit_{t}{suf}.jpg', s.get('tint'), bake(tu, tp, size), J, seed, s['gore'], s.get('legs'), size)
    if s.get('shoes'):
        proxy(f"proxies/shoes_{s['shoes']}.pack", 'shoes', dict(tex=s['shoes'])); save(s['shoes'], img(f"outfit_{s['shoes']}.jpg", 512))
    def hairy(kind, id, mat, tex, sz):
        proxy(f'proxies/{kind}_{id}.pack', mat, dict(tex=tex, mask=1, two=1), None, False)
        im = Image.open(os.path.join(SRC, 'textures', f'{kind}_{id}.png')).convert('RGBA').resize((sz, sz), Image.LANCZOS)
        a = np.asarray(im) / 255.; c = a[..., :3] * np.array(s.get('hairtint', [1, 1, 1]))
        if kind == 'eyelashes': c = c * .1
        Image.fromarray((np.clip(np.concatenate([c, a[..., 3:]], -1), 0, 1) * 255).astype('u1')).save(os.path.join(OUT, tex + '.webp'), quality=80)
    if s.get('hair'): hairy('hair', s['hair'], 'hair', name + '_hair', 1024 if s.get('hero') else 512)
    if s.get('brow'): hairy('eyebrows', s['brow'], 'brow', name + '_brow', 256)
    proxy('proxies/eyes_high-poly.pack', 'eyes', dict(tex='eye_' + s['eyes']), None, False)
    if s['eyes'] == 'dead':
        c = img('eyes_ice.png', 256); l = c @ [.3, .59, .11]; Y, X = np.mgrid[0:256, 0:256] / 256.
        red = fbm(np.stack([X * 22, Y * 22, X * 0], -1), 4); c = np.clip(l[..., None] * [1.0, .98, .84] * 1.12 + .08, 0, 1); c = mix(c, [.55, .10, .06], ss(.56, .64, red) * .7)
    else: c = img(f"eyes_{s['eyes']}.png", 256)
    save('eye_' + s['eyes'], c, 90)
    proxy('proxies/teeth_teeth_base.pack', 'teeth', dict(tex='teeth' + ('' if s.get('hero') else 'z')), None, False)
    im = Image.open(os.path.join(SRC, 'textures/teeth_teeth_base.png')).convert('RGB').resize((256, 256)); a = np.asarray(im) / 255.
    save('teeth', a); save('teethz', a * [.62, .42, .25])
    keep = ~dele[BF].all(1)
    tu, tp = emit('skin', P, BF[keep], BFU[keep], BUV, W, dict(tex=name + '_skin', mr=name + '_skin_mr', **({'glow': name + '_glow'} if s.get('boss') else {})))
    allF, allU = BF, BFU; tri = np.concatenate([allF[:, [0, 1, 2]], allF[:, [0, 2, 3]]]); tu = np.concatenate([allU[:, [0, 1, 2]], allU[:, [0, 2, 3]]])
    uv = np.stack([BUV[:, 0], 1 - BUV[:, 1]], 1)
    paint_skin(name, s, bake(uv[tu], P[tri], size), J, seed)
    out = dict(name=name, height=float(P[body, 1].max()), bones=[dict(n=b[0], p=BI[b[2]] if b[2] else -1, pos=[round(float(x), 5) for x in J[b[0]]]) for b in BONES],
               mouth=J['mouth'].round(4).tolist(), eyeL=J['eyeL'].round(4).tolist(), eyeR=J['eyeR'].round(4).tolist(), human=bool(s.get('human')), meshes=meshes)
    json.dump(out, open(os.path.join(OUT, name + '.json'), 'w'))
    print(name, 'verts', sum(m['n'] for m in meshes), 'tris', sum(len(m['idx']) * 3 // 4 // 6 for m in meshes), 'height %.2f' % out['height'], flush=True)

avg = {('average', 'average'): 1}; fit_ = {('max', 'average'): .5, ('average', 'average'): .5}; thin = {('min', 'min'): .8, ('average', 'average'): .2}
gaunt = {'cheek/*-cheek-volume-decr': 1, 'cheek/*-cheek-inner-decr': .8, 'cheek/*-cheek-bones-incr': .8, 'head/head-fat-decr': 1, 'neck/neck-scale-horiz-decr': .4,
         'expression/units/caucasian/mouth-upward-retraction': .5, 'expression/units/caucasian/nose-compression': .8, 'expression/units/caucasian/eyebrows-left-down': .9, 'expression/units/caucasian/eyebrows-right-down': .9}
SPECS = {
 'alex': dict(hero=1, seed=1, g='male', eth={'caucasian': 1}, build=fit_, h=.2, skin='young_caucasian_male', outfit='male_casualsuit05', solid=0, gore=0, shoes='shoes01', hair='short02', brow='eyebrow001', eyes='brown'),
 'maya': dict(hero=1, seed=2, g='female', eth={'african': 1}, build=avg, h=.15, skin='young_african_female', outfit='female_casualsuit01', tint=[.42, .10, .09], legs=[.13, .15, .19], gore=0, shoes='shoes02', hair='afro01', brow='eyebrow010', eyes='brown'),
 'jun': dict(hero=1, seed=3, g='male', eth={'asian': 1}, build=avg, h=.35, skin='young_asian_male', outfit='male_casualsuit01', tint=[.20, .25, .19], legs=[.17, .17, .19], gore=0, shoes='shoes04', hair='short04', brow='eyebrow001', eyes='darkbrown'),
 'nora': dict(hero=1, seed=4, g='female', eth={'caucasian': 1}, build={('max', 'average'): .4, ('average', 'average'): .6}, h=.1, skin='young_caucasian_female', outfit='female_casualsuit01', tint=[.13, .17, .25], legs=[.09, .09, .10], gore=0, shoes='shoes01', hair='ponytail01', brow='eyebrow010', eyes='blue'),
 'z1': dict(seed=11, g='male', age='old', eth={'caucasian': 1}, build=thin, t=gaunt, h=.3, skin='old_caucasian_male', outfit='male_casualsuit03', solid=0, gore='human', shoes='shoes01', eyes='dead', human=1),
 'z2': dict(seed=12, g='female', eth={'asian': 1}, build=thin, t=gaunt, h=.45, skin='middleage_asian_female', outfit='female_casualsuit01', tint=[.13, .30, .32], legs=[.17, .21, .28], gore='human', shoes='shoes02', hair='long01', eyes='dead', human=1),
 'z3': dict(seed=13, g='male', eth={'african': 1}, build=avg, t=gaunt, h=.2, skin='middleage_african_male', outfit='male_elegantsuit01', solid=0, gore=1, eyes='dead', dead=[.66, .68, .58]),
 'z4': dict(seed=14, g='female', age='old', eth={'caucasian': 1}, build=avg, t=gaunt, skin='old_caucasian_female', outfit='female_elegantsuit01', solid=0, gore='human', shoes='shoes02', hair='bob02', hairtint=[.55, .54, .52], eyes='dead', human=1, dead=[.62, .62, .56]),
 'z5': dict(seed=15, g='male', eth={'caucasian': 1}, build={('average', 'max'): .9, ('average', 'average'): .1}, t={**gaunt, 'cheek/*-cheek-volume-decr': .2}, skin='middleage_caucasian_male', outfit='male_worksuit01', solid=0, gore=1, shoes='shoes04', hair='short03', eyes='dead', dead=[.50, .58, .44]),
 'boss': dict(boss=1, seed=21, g='male', eth={'african': .5, 'caucasian': .5}, build={('max', 'max'): .75, ('max', 'average'): .25}, h=.8, scale=1.42, pants=1,
              t={**gaunt, 'torso/torso-vshape-incr': 1, 'torso/torso-muscle-dorsi-incr': 1, 'torso/torso-muscle-pectoral-incr': 1, 'armslegs/r-upperarm-scale-horiz-incr': 1, 'armslegs/r-upperarm-scale-depth-incr': 1,
                 'armslegs/r-lowerarm-scale-depth-incr': 1.6, 'armslegs/r-lowerarm-scale-horiz-incr': 1.6, 'armslegs/r-hand-scale-incr': 2.2, 'armslegs/l-hand-scale-incr': 1.2, 'armslegs/r-upperarm-shoulder-muscle-incr': 1.6, 'armslegs/l-upperarm-shoulder-muscle-incr': 1,
                 'neck/neck-scale-horiz-incr': 1, 'neck/neck-scale-depth-incr': 1, 'neck/neck-scale-vert-decr': 1, 'head/head-scale-vert-decr': .6, 'head/head-trans-forward': 1},
              skin='middleage_caucasian_male_bare', outfit='male_casualsuit04', solid=0, legs=[.14, .13, .12], tint=[.14, .13, .12], gore=1, eyes='dead', dead=[.50, .40, .38]),
}
for n, s in SPECS.items():
    if not ONLY or n in ONLY: build(n, s)
