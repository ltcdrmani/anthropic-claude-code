"""Tileable colour + normal maps. usage: build_tex.py <ez-tree package dir> <game/assets/tex>"""
import sys, os, numpy as np
from PIL import Image
EZ, OUT = sys.argv[1:3]; os.makedirs(OUT, exist_ok=True); N = 512
Y, X = np.mgrid[0:N, 0:N] / N
def n(seed, a=1.6, lo=1, hi=256, sx=1, sy=1):
    r = np.random.RandomState(seed); f = np.fft.fft2(r.randn(N, N)); fy, fx = np.meshgrid(np.fft.fftfreq(N) * N * sy, np.fft.fftfreq(N) * N * sx, indexing='ij')
    k = np.hypot(fx, fy); w = np.where((k >= lo) & (k <= hi), np.maximum(k, 1) ** -a, 0); v = np.fft.ifft2(f * w).real; v = v / v.std(); return np.clip(.5 + v / 5, 0, 1)
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def mix(a, b, t): return np.asarray(a) * (1 - t[..., None]) + np.asarray(b) * t[..., None]
def flat(c): return np.ones((N, N, 3)) * c
def save(name, c, h, s=3., q=84):
    Image.fromarray((np.clip(c, 0, 1) * 255).astype('u1')).save(f'{OUT}/{name}.jpg', quality=q)
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * s * 8; dy = (np.roll(h, 1, 0) - np.roll(h, -1, 0)) * s * 8; v = np.stack([-dx, -dy, np.ones_like(h)], -1); v /= np.linalg.norm(v, axis=-1, keepdims=True)
    Image.fromarray(((v * .5 + .5) * 255).astype('u1')).save(f'{OUT}/{name}_n.jpg', quality=84)
fine, mid, big = n(1, .4, 20), n(2, 1.2, 4), n(3, 1.5, 2, 60)
crack = lambda s, w=.012: 1 - ss(0, w, np.abs(n(s, 1.9, 2, 200) - .5))
# brick
r = 8; row = np.floor(Y * r); u = (X * 4 + (row % 2) * .5); bx, by = u % 1, Y * r % 1; bid = (np.floor(u) % 4 + row * 7).astype(int); rnd = np.random.RandomState(5).rand(200)[bid]
m = ss(.0, .035, np.minimum(bx, 1 - bx) - .012 + (mid - .5) * .02) * ss(0, .08, np.minimum(by, 1 - by) - .03 + (mid - .5) * .05)
c = mix([.36, .15, .11], [.22, .10, .08], rnd) * (.7 + .6 * fine)[..., None]; c = mix(np.array([.36, .34, .31]) * (.7 + .5 * fine)[..., None], c, m); save('brick', mix(c, [.06, .055, .05], ss(.6, .85, big) * .32), m * .6 + fine * .2 + mid * .2, 2)
# asphalt
c = flat(.115) * (.55 + .9 * fine)[..., None] + (ss(.72, .8, n(9, .3, 60)) * .16)[..., None]; k = crack(12); c = mix(c, [.02, .02, .02], np.maximum(k * .9, ss(.6, .75, big) * .35)); save('asphalt', c, fine * .5 - k * .6 + mid * .2, 2)
# concrete
k = crack(22, .006); c = flat([.40, .39, .37]) * (.72 + .3 * mid + .25 * fine)[..., None]; c = mix(c, [.10, .09, .08], np.clip(ss(.5, .8, n(23, 1.8, 1, 60)) * .6 + k * .8, 0, 1)); save('concrete', c, mid * .5 + fine * .15 - k * .5 - ss(.74, .78, n(24, .9, 14)) * .3, 1.4)
# painted wall
c = flat([.62, .60, .53]) * (.86 + .16 * mid + .1 * fine)[..., None]; st = ss(.62, .95, n(31, 1.5, 1, 90, 1, .22)); chip = ss(.80, .815, n(32, 1.5, 6)); chip = chip * ss(.55, .6, big); c = mix(c, [.40, .35, .27], st * .3); c = mix(c, [.44, .42, .38], chip); save('plaster', c, mid * .3 + fine * .15 - chip * .5, 1.2)
# vinyl floor tiles
t = 4; fx, fy = X * t % 1, Y * t % 1; chk = ((np.floor(X * t) + np.floor(Y * t)) % 2); e = ss(0, .012, np.minimum(np.minimum(fx, 1 - fx), np.minimum(fy, 1 - fy)))
c = mix([.50, .49, .44], [.30, .34, .33], chk) * (.8 + .25 * mid + .2 * fine)[..., None]; c = mix(np.array([.07, .065, .06]), c, e); sc = ss(.60, .66, n(41, .9, 4, 256, .25, 2.)) ; c = mix(c, [.12, .10, .08], np.clip(ss(.55, .85, big) * .3 + sc * .14, 0, 1)); save('vinyl', c, e * .25 + mid * .08, 1.2)
# ceiling tile
fx, fy = X * 2 % 1, Y * 2 % 1; e = ss(.012, .022, np.minimum(np.minimum(fx, 1 - fx), np.minimum(fy, 1 - fy))); pit = ss(.68, .74, n(51, .5, 30)); c = flat([.60, .60, .56]) * (.85 + .2 * fine)[..., None] * (1 - pit * .45)[..., None]; c = mix([.38, .38, .37], c, e); c = mix(c, [.33, .24, .13], ss(.70, .84, big) * .5); save('ceiling', c, e * .4 - pit * .4, 1.2)
# painted metal, scratched
s = ss(.70, .74, n(61, .8, 6, 256, .12, 3)); ru = ss(.86, .92, n(62, 1.5, 4)); c = flat(.74) * (.86 + .2 * mid + .08 * fine)[..., None]; c = mix(c, [.36, .35, .34], s * .3); c = mix(c, np.array([.26, .12, .05]) * (.6 + .8 * fine)[..., None], ru); save('metal', c, mid * .1 - s * .15 - ru * .3 + ru * fine * .5, 1)
c = mix(np.array([.30, .14, .06]) * (.5 + .9 * fine)[..., None], np.array([.13, .08, .06]) * (.6 + .8 * fine)[..., None], ss(.4, .65, mid)); save('rust', c, mid * .6 + fine * .3, 1.6)
# sand with ripples
rp = np.sin((Y * 14 + (n(71, 2, 1, 14) - .5) * 5) * 2 * np.pi) * .5 + .5; c = flat([.60, .50, .36]) * (.68 + .3 * fine + .16 * rp + .14 * mid)[..., None]; c = mix(c, [.22, .18, .13], ss(.74, .80, n(72, .4, 60)) * .6); save('sand', c, rp * .55 + fine * .25 + mid * .2, 1.4)
# rock
rd = 1 - np.abs(n(81, 1.5, 2) - .5) * 4; r2 = 1 - np.abs(n(82, 1.3, 7) - .5) * 4; h = rd * .6 + r2 * .3 + fine * .15; c = mix([.13, .12, .115], [.36, .33, .29], np.clip(h, 0, 1)) * (.7 + .5 * fine)[..., None]; c = mix(c, [.15, .16, .09], ss(.55, .75, big) * .45); save('rock', c, h, 2.4)
# planks / wood grain
pl = 4; pi = np.floor(X * pl); off = np.random.RandomState(8).rand(pl)[pi.astype(int)]; gr = n(91, .9, 3, 256, .9, .06); gr = np.take_along_axis(gr, ((np.arange(N)[:, None] + (off * N).astype(int)) % N), 0); e = ss(0, .02, np.minimum(X * pl % 1, 1 - X * pl % 1))
c = mix([.20, .12, .065], [.50, .34, .20], gr) * (.8 + .4 * off)[..., None] * (.85 + .2 * fine)[..., None]; save('planks', c * (.25 + .75 * e)[..., None], e * .5 + gr * .4, 1.6)
g = n(92, .9, 3, 256, .9, .05).T; save('wood', mix([.30, .18, .10], [.62, .44, .28], g) * (.9 + .15 * fine.T)[..., None], g * .3, .8)
# shingles, corrugated metal
r = 10; row = np.floor(Y * r); u = X * 8 + (row % 2) * .5; by = Y * r % 1; rnd = np.random.RandomState(6).rand(200)[(np.floor(u) % 8 + row * 9).astype(int)]; e = ss(0, .06, np.minimum(u % 1, 1 - u % 1)); c = flat([.17, .16, .16]) * (.6 + .5 * rnd + .5 * fine)[..., None] * (.35 + .65 * e * ss(0, .15, by))[..., None]; save('shingle', c, by * .6 * e + fine * .2, 2)
# leaf litter for the forest floor
for src, dst in (('grass.jpg', 'grass'), ('dirt_color.jpg', 'dirt')): Image.open(f'{EZ}/src/app/public/{src}').convert('RGB').resize((1024, 1024), Image.LANCZOS).save(f'{OUT}/{dst}.jpg', quality=82)
Image.open(f'{EZ}/src/app/public/dirt_normal.jpg').convert('RGB').resize((512, 512)).save(f'{OUT}/dirt_n.jpg', quality=84)
for b in ('pine', 'oak'):
    Image.open(f'{EZ}/src/lib/assets/bark/{b}_color_1k.jpg').convert('RGB').resize((512, 512)).save(f'{OUT}/bark_{b}.jpg', quality=82); Image.open(f'{EZ}/src/lib/assets/bark/{b}_normal_1k.jpg').convert('RGB').resize((512, 512)).save(f'{OUT}/bark_{b}_n.jpg', quality=82)
for l in ('pine', 'oak', 'ash'): Image.open(f'{EZ}/src/lib/assets/leaves/{l}_color.png').convert('RGBA').resize((512, 512), Image.LANCZOS).save(f'{OUT}/leaf_{l}.webp', quality=82)
# water: two octaves of sharp-crested swell
w = 1 - np.abs(n(101, 1.7, 2, 80) - .5) * 3.2; save('water', flat(.5), w * .8 + n(102, 1.2, 10) * .25, 2.2)
