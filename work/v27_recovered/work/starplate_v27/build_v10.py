import numpy as np, cv2, math, os, sys
from PIL import Image

BACKUP = '/tmp/star_edit/backup/'
DIMG = '/workspace/work/slim/assets/www/assets/images/'
DONOR = DIMG + '2346975311.webp'
OUT = '/tmp/star_edit/final10/'
os.makedirs(OUT, exist_ok=True)

GEO = {
    '3168340070': (63.56, 60.71, 43.45),
    '2672359188': (63.56, 60.71, 43.45),
    '1666869563': (69.50, 67.68, 48.19),
}
SHIFT = {'3168340070': 5, '2672359188': 5, '1666869563': 6}


def load(p):
    return np.array(Image.open(p).convert('RGBA'))


def save_webp(arr, name):
    Image.fromarray(arr, 'RGBA').save(f'{OUT}/{name}.png')
    Image.fromarray(arr, 'RGBA').save(
        f'{OUT}/{name}.webp', format='WEBP', lossless=True, quality=100, method=6)


def over_px(fg, bg):
    fa = int(fg[3]) / 255.0
    ba = int(bg[3]) / 255.0
    a = fa + ba * (1 - fa)
    if a <= 1e-6:
        return (0, 0, 0, 0)
    return (
        int(round((int(fg[0]) * fa + int(bg[0]) * ba * (1 - fa)) / a)),
        int(round((int(fg[1]) * fa + int(bg[1]) * ba * (1 - fa)) / a)),
        int(round((int(fg[2]) * fa + int(bg[2]) * ba * (1 - fa)) / a)),
        int(round(a * 255)),
    )


def build_masks(arr):
    """Blue glyph fill + thick white stroke of the title text.

    White is accepted only inside the title ROI and within a small distance
    of a blue glyph, so the silver compass needle / bright gold highlights
    higher up can never be selected.
    """
    H, W = arr.shape[:2]
    R, G, B, A = [arr[..., i].astype(int) for i in range(4)]
    blue = ((A > 128) & (B > 180) & (B - R > 75) & (B - G > 45) & (R < 175)).astype(np.uint8)
    white = ((A > 128) & (R > 190) & (G > 190) & (B > 190)
             & (np.abs(R - G) < 30) & (np.abs(G - B) < 42)).astype(np.uint8)
    bys, bxs = np.where(blue > 0)
    yb0, yb1 = int(bys.min()), int(bys.max())
    xb0, xb1 = int(bxs.min()), int(bxs.max())
    roi = np.zeros((H, W), bool)
    roi[max(0, yb0 - 9):min(H, yb1 + 10), max(0, xb0 - 12):min(W, xb1 + 13)] = True
    # distance from every pixel to nearest blue glyph pixel
    dist = cv2.distanceTransform((1 - blue).astype(np.uint8), cv2.DIST_L2, 5)
    white_near = (white > 0) & (dist <= 9.0) & roi
    keep_raw = ((blue > 0) | white_near).astype(np.uint8)
    # keep only components that actually contain blue glyph strokes; this
    # drops isolated pale highlights of the compass (esp. in disabled frame)
    n, lab = cv2.connectedComponents(keep_raw, 8)
    blue_count = np.bincount(lab[blue > 0].ravel(), minlength=n)
    good = np.zeros(n, bool)
    good[blue_count >= 12] = True
    keep = good[lab]
    # one-pixel dilation absorbs anti-aliased fringe, nothing more
    keep2 = cv2.dilate(keep.astype(np.uint8), np.ones((3, 3), np.uint8), iterations=1).astype(bool)
    return keep, keep2


def compute_silhouette(arr, cx, cy, masked):
    """Per-angle outer alpha radius and soft-edge width, text angles interp."""
    H, W = arr.shape[:2]
    A = arr[..., 3].astype(float)
    R128 = np.full(360, np.nan)
    WID = np.full(360, 2.4)
    for deg in range(360):
        a = math.radians(deg)
        ca, sa = math.cos(a), math.sin(a)
        rs, al = [], []
        for r in np.arange(16, 62, 0.5):
            x = int(round(cx + r * ca))
            y = int(round(cy + r * sa))
            if not (0 <= x < W and 0 <= y < H):
                break
            if masked[y, x]:
                break
            rs.append(r)
            al.append(A[y, x])
        if len(al) < 8:
            continue
        rs = np.array(rs)
        al = np.array(al)
        if al[-1] >= 110:
            continue  # walked into text mask before reaching outer edge
        idx = np.where(al >= 128)[0]
        if len(idx):
            R128[deg] = rs[idx[-1]]
        band = rs[(al > 28) & (al < 228)]
        if len(band) >= 2:
            WID[deg] = float(np.clip(band.max() - band.min(), 1.0, 4.2))
    valid = ~np.isnan(R128)
    ii = np.arange(360)
    R128[:] = np.interp(ii, ii[valid], R128[valid], period=360)
    wv = ~np.isnan(WID)
    WID[:] = np.interp(ii, ii[wv], WID[wv], period=360)
    return R128, WID, None


def gold_mask(a, ymax=None):
    R, G, B, A = [a[..., i].astype(int) for i in range(4)]
    m = (A > 200) & (R > 165) & (G > 115) & (B < 150) & (R - B > 45)
    if ymax is not None:
        yy = np.mgrid[0:a.shape[0], 0:a.shape[1]][0]
        m &= yy < ymax
    return m.astype(np.uint8)


def sift_align(tgt, donor, textzone):
    H, W = tgt.shape[:2]
    tg = cv2.cvtColor(tgt, cv2.COLOR_RGBA2GRAY)
    dg = cv2.cvtColor(donor, cv2.COLOR_RGBA2GRAY)
    tmask = ((1 - cv2.dilate(textzone.astype(np.uint8), np.ones((3, 3), np.uint8))) * 255).astype(np.uint8)
    tmask[tgt[..., 3] < 128] = 0
    sift = cv2.SIFT_create(nfeatures=800)
    kp1, des1 = sift.detectAndCompute(dg, None)
    kp2, des2 = sift.detectAndCompute(tg, tmask)
    bf = cv2.BFMatcher()
    matches = bf.knnMatch(des1, des2, k=2)
    good = [m for m, n in matches if m.distance < 0.75 * n.distance]
    src = np.float32([kp1[m.queryIdx].pt for m in good]).reshape(-1, 1, 2)
    dst = np.float32([kp2[m.trainIdx].pt for m in good]).reshape(-1, 1, 2)
    M, inl = cv2.estimateAffinePartial2D(src, dst, method=cv2.RANSAC, ransacReprojThreshold=3.0)
    print('  sift good %d inliers %d scale %.4f rot %.3f'
          % (len(good), 0 if inl is None else int(inl.sum()),
             math.sqrt(M[0, 0] ** 2 + M[0, 1] ** 2),
             math.degrees(math.atan2(M[1, 0], M[0, 0]))))
    gt = gold_mask(tgt, int(H * 0.68))
    gd = gold_mask(donor)
    best = None
    s0 = math.sqrt(M[0, 0] ** 2 + M[0, 1] ** 2)
    rot = math.atan2(M[1, 0], M[0, 0])
    for ds in np.linspace(-0.012, 0.012, 13):
        for dtx in np.linspace(-1.0, 1.0, 9):
            for dty in np.linspace(-1.0, 1.0, 9):
                s = s0 + ds
                Mr = np.array([[s * math.cos(rot), -s * math.sin(rot), M[0, 2] + dtx],
                               [s * math.sin(rot), s * math.cos(rot), M[1, 2] + dty]])
                w = cv2.warpAffine(gd, Mr, (W, H), flags=cv2.INTER_NEAREST)
                inter = float((w & gt).sum())
                union = float((w | gt).sum())
                iou = inter / max(union, 1)
                if best is None or iou > best[0]:
                    best = (iou, Mr)
    print('  gold refined IoU %.4f' % best[0])
    return best[1]


def color_correct(tgt, Dw, fitmask):
    ys, xs = np.where(fitmask)
    td = tgt[ys, xs, :3].astype(np.float32)
    dd = Dw[ys, xs, :3].astype(np.float32)
    out = Dw.copy()
    G, O = [], []
    for c in range(3):
        A = np.vstack([dd[:, c], np.ones(len(dd))]).T
        sol, *_ = np.linalg.lstsq(A, td[:, c], rcond=None)
        g = float(np.clip(sol[0], 0.7, 1.3))
        o = float(np.clip(sol[1], -40, 40))
        G.append(g)
        O.append(o)
        out[..., c] = np.clip(Dw[..., c].astype(np.float32) * g + o, 0, 255).astype(np.uint8)
    pred = np.clip(dd * np.array(G) + np.array(O), 0, 255)
    mad = float(np.abs(td - pred).mean())
    print('  color gains', [round(g, 3) for g in G], 'offs', [round(o, 1) for o in O],
          'mad %.2f n=%d' % (mad, len(xs)))
    return out, G, O


def build_radial_profile(arr, cx, cy, Rg):
    """Median RGBA radial profile of the target's own outer ring layers,
    sampled only from angles not covered by title text or the top loop.
    Returns (rgrid float N, prof float32 Nx4)."""
    H, W = arr.shape[:2]
    r_lo, r_hi = Rg - 5.5, Rg + 10.5
    radii = np.arange(r_lo, r_hi + 0.001, 0.25)
    rows = []
    for r in radii:
        vals = []
        for deg in range(360):
            if 14 <= deg <= 166:
                continue  # bottom扇形被标题文字遮挡
            if 232 <= deg <= 298 and r > Rg + 0.5:
                continue  # 左上挂环
            a = math.radians(deg)
            x = int(round(cx + r * math.cos(a)))
            y = int(round(cy + r * math.sin(a)))
            if 0 <= x < W and 0 <= y < H:
                vals.append(arr[y, x])
        if vals:
            rows.append(np.median(np.array(vals), axis=0))
        else:
            rows.append(np.array([0, 0, 0, 0]))
    return radii, np.array(rows, dtype=np.float32)


def sample_profile(rgrid, prof, r):
    """Linear-interpolated RGBA tuple (floats) from a radial profile."""
    return [float(np.interp(r, rgrid, prof[:, c])) for c in range(4)]


def build_one(name, gray=False, M_override=None, save_diag=None):
    arr = load(BACKUP + name + '.webp')
    H, W = arr.shape[:2]
    k = SHIFT[name]
    tcx, tcy, Rg = GEO[name]
    print('build', name, arr.shape, 'k', k, 'geo', GEO[name], 'gray', gray)

    keep, keep2 = build_masks(arr)
    print('  mask keep %d keep2 %d ymin %d' % (
        keep.sum(), keep2.sum(), np.where(keep2.any(axis=1))[0].min()))
    zone = cv2.dilate(keep2.astype(np.uint8), np.ones((5, 5), np.uint8), iterations=2).astype(bool)
    textzone = cv2.dilate(keep2.astype(np.uint8), np.ones((7, 7), np.uint8)).astype(bool)

    donor = load(DONOR)
    M = M_override if M_override is not None else sift_align(arr, donor, textzone)
    s = math.sqrt(M[0, 0] ** 2 + M[0, 1] ** 2)

    Mi = np.linalg.inv(np.vstack([M, [0, 0, 1]]))
    dc = Mi @ np.array([tcx, tcy, 1.0])
    dcx, dcy = float(dc[0]), float(dc[1])
    r_gout = (Rg + 2.1) / s
    r_end = (Rg + 3.3) / s

    dh, dw = donor.shape[:2]
    dyy, dxx = np.mgrid[0:dh, 0:dw]
    dr = np.hypot(dxx - dcx, dyy - dcy)
    body = np.clip((r_end - dr) / max(r_end - r_gout, 0.8), 0, 1)
    dRgb = donor[..., :3].astype(np.float32)
    mx = dRgb.max(axis=2)
    mn = dRgb.min(axis=2)
    sat = mx - mn
    radf = np.clip((dr - (r_gout - 1.2)) / 2.2, 0, 1)
    satf = np.clip((48 - sat) / 22.0, 0, 1)
    valf = np.clip((mn - 118) / 42.0, 0, 1)
    sticker = radf * satf * valf
    keepf = body * (1.0 - 0.97 * sticker)
    donor_m = donor.copy()
    donor_m[..., 3] = (donor[..., 3].astype(np.float32) * keepf).astype(np.uint8)

    Dw0 = cv2.warpAffine(donor_m, M, (W, H), flags=cv2.INTER_LANCZOS4,
                         borderValue=(0, 0, 0, 0))

    yy, xx = np.mgrid[0:H, 0:W]
    rt = np.hypot(xx - tcx, yy - tcy)

    fitmask = ((arr[..., 3] > 200) & (Dw0[..., 3] > 220) & (~textzone)
               & (rt < Rg - 2.4) & (rt > 10))
    if gray:
        ys, xs = np.where(fitmask)
        tY = arr[ys, xs, :3].astype(np.float32).mean(axis=1)
        dY = Dw0[ys, xs, :3].astype(np.float32) @ np.array([0.299, 0.587, 0.114], np.float32)
        g, o = np.linalg.lstsq(np.vstack([dY, np.ones(len(dY))]).T, tY, rcond=None)[0]
        g = float(np.clip(g, 0.55, 1.25))
        o = float(np.clip(o, -45, 45))
        print('  gray fit gain %.3f off %.1f n=%d' % (g, o, len(xs)))
        Y = np.clip(Dw0[..., :3].astype(np.float32)
                    @ np.array([0.299, 0.587, 0.114], np.float32) * g + o, 0, 255)
        Dw = Dw0.copy()
        Dw[..., 0] = Y.astype(np.uint8)
        Dw[..., 1] = Y.astype(np.uint8)
        Dw[..., 2] = Y.astype(np.uint8)
    else:
        Dw, _, _ = color_correct(arr, Dw0, fitmask)

    # target-space sticker guard
    drgb = Dw[..., :3].astype(np.int16)
    dmx = drgb.max(axis=2)
    dmn = drgb.min(axis=2)
    dsat = dmx - dmn
    white_rim = (rt > Rg - 0.4) & (dmn > 202) & (dsat < 17)
    grey_shadow = (rt > Rg + 2.2) & (dmn < 132) & (dsat < 12)
    Dw[white_rim | grey_shadow, 3] = 0

    # Radial gate: the donor's own gold ring is slightly thinner and its
    # outer band mixes the white sticker edge with the brown sidewall.
    # Donor therefore supplies only the inner/mid gold (r <= Rg-2.25) and
    # crossfades out by Rg-0.85; everything outward is rebuilt from the
    # target's own sampled radial profile (gold edge / brown stroke /
    # black shadow core / soft alpha falloff).
    g_rad = np.clip((Rg - 0.85 - rt) / 1.4, 0.0, 1.0)
    Dw[..., 3] = (Dw[..., 3].astype(np.float32) * g_rad).astype(np.uint8)

    blur = cv2.GaussianBlur(Dw[..., :3], (0, 0), 0.9)
    Dw[..., :3] = np.clip(Dw[..., :3].astype(np.float32) * 1.42
                          - blur.astype(np.float32) * 0.42, 0, 255).astype(np.uint8)

    masked = cv2.dilate(keep2.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(bool)
    R128, WID, _ = compute_silhouette(arr, tcx, tcy, masked)
    rgrid, prof = build_radial_profile(arr, tcx, tcy, Rg)

    ymin_text = int(np.where(keep2.any(axis=1))[0].min())
    seam = ymin_text - 6
    FEATH = 3.0
    disc_r = Rg + 1.9

    comp = arr.copy()
    for y in range(seam, H):
        f = float(np.clip((y - seam) / FEATH, 0, 1))
        for x in range(W):
            rad = rt[y, x]
            if zone[y, x]:
                deg = int(round(math.degrees(math.atan2(y - tcy, x - tcx)))) % 360
                rr0 = R128[deg]
                ww = max(WID[deg], 0.8)
                if np.isfinite(rr0):
                    if rad <= rr0 - ww * 0.5:
                        a = 255
                    elif rad >= rr0 + ww * 0.5 + 0.6:
                        a = 0
                    else:
                        a = int(max(0, min(255, (rr0 + ww * 0.5 + 0.6 - rad) / (ww + 0.6) * 255)))
                    if a > 0:
                        if rad >= Rg - 5.5:
                            pv = sample_profile(rgrid, prof, rad)
                            comp[y, x] = (int(np.clip(pv[0], 0, 255)),
                                         int(np.clip(pv[1], 0, 255)),
                                         int(np.clip(pv[2], 0, 255)), a)
                        else:
                            comp[y, x] = (7, 7, 10, a)
                    else:
                        comp[y, x] = (0, 0, 0, 0)
            if f > 0.0 and rad <= disc_r and Dw[y, x, 3] > 8:
                eff = Dw[y, x]
                if f < 1.0:
                    eff = Dw[y, x].copy()
                    eff[3] = int(round(int(eff[3]) * f))
                comp[y, x] = over_px(eff, comp[y, x])

    if save_diag:
        bg = Image.new('RGBA', (W, H), (24, 30, 44, 255))
        Image.alpha_composite(bg, Image.fromarray(comp, 'RGBA')).convert('RGB').save(
            f'{OUT}/diag_{save_diag}_compass.png')

    # text layer: keep original pixels of the title mask verbatim
    text = np.zeros_like(arr)
    text[keep2] = arr[keep2]

    newH = H + k
    canvas = np.zeros((newH, W, 4), np.uint8)
    canvas[:H] = comp
    tys, txs = np.where(text[..., 3] > 0)
    for y, x in zip(tys, txs):
        ty = y + k
        if ty < newH:
            canvas[ty, x] = over_px(text[y, x], canvas[ty, x])

    save_webp(canvas, name)
    print('  saved', name, W, 'x', newH, 'textpx', len(tys), 'seam', seam)
    return canvas, text, M, comp


if __name__ == '__main__':
    which = sys.argv[1] if len(sys.argv) > 1 else 'all'
    M_n = None
    if which in ('normal', 'all'):
        _, _, M_n, _ = build_one('3168340070', save_diag='normal')
    if which in ('hover', 'all'):
        build_one('1666869563', save_diag='hover')
    if which == 'disabled':
        if M_n is None:
            _, _, M_n, _ = build_one('3168340070')
        build_one('2672359188', gray=True, M_override=M_n, save_diag='disabled')
    elif which == 'all':
        build_one('2672359188', gray=True, M_override=M_n, save_diag='disabled')
