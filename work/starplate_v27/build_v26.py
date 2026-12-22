#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v26：保留 v10 结构/位移，底部补块逐像素材质校准。

不做 Gaussian / bilateral / 邻域平均，避免把红色区域或金三角弄糊。
每个待修像素只与本帧未被文字污染的“同类材质 + 同半径”鲁棒基准比较，
仅在 Lab 亮度/色度明显偏离时做软修正；alpha 与新文字掩码完全保留。
"""
import os
import sys
import numpy as np
import cv2
from PIL import Image

sys.path.insert(0, '/tmp/star_edit')
import build_v10 as B

OUT = '/tmp/star_edit/final26'
os.makedirs(OUT, exist_ok=True)

CFG = {
    '3168340070': dict(k=5, cx=63.56, cy=60.71, Rg=43.45, seam=74, kclasses=16),
    '2672359188': dict(k=5, cx=63.56, cy=60.71, Rg=43.45, seam=74, kclasses=14),
    '1666869563': dict(k=6, cx=69.50, cy=67.68, Rg=48.19, seam=84, kclasses=16),
}


def shifted_text_mask(orig_shape, keep2, k):
    H0, W = orig_shape[:2]
    H = H0 + k
    m = np.zeros((H, W), np.uint8)
    m[k:k + H0] = keep2.astype(np.uint8)
    dil = cv2.dilate(m, np.ones((3, 3), np.uint8), iterations=1).astype(bool)
    return m.astype(bool), dil


def feat_from_lab(lab, r):
    """Lab + 半径的联合特征。半径权重使 KMeans 同时区分材质和环层。"""
    return np.column_stack([
        lab[..., 0].reshape(-1).astype(np.float32) * 0.90,
        (lab[..., 1].reshape(-1).astype(np.float32) - 128.0) * 1.25,
        (lab[..., 2].reshape(-1).astype(np.float32) - 128.0) * 1.25,
        r.reshape(-1).astype(np.float32) * 1.80,
    ])


class MaterialModel:
    def __init__(self, orig, keep2, cfg):
        self.cfg = cfg
        H, W = orig.shape[:2]
        yy, xx = np.mgrid[0:H, 0:W]
        self.r = np.hypot(xx - cfg['cx'], yy - cfg['cy']).astype(np.float32)
        self.lab = cv2.cvtColor(orig[..., :3], cv2.COLOR_RGB2LAB).astype(np.float32)

        text_dil = cv2.dilate(keep2.astype(np.uint8), np.ones((3, 3), np.uint8),
                              iterations=1).astype(bool)
        clean = ((orig[..., 3] > 220) & (~text_dil)
                 & (self.r >= 8.0) & (self.r <= cfg['Rg'] + 4.2))
        self.clean = clean

        x = feat_from_lab(self.lab, self.r)[clean.reshape(-1)]
        k = cfg['kclasses']
        criteria = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 32, 0.18)
        _ret, labels, centers = cv2.kmeans(
            x, k, None, criteria, 6, cv2.KMEANS_PP_CENTERS)
        self.k = k
        self.centers = centers.astype(np.float32)
        self.labels_all = np.full((H, W), -1, np.int32)
        self.labels_all[clean] = labels.ravel()

        # 每个“材质类 × 整数半径箱”的鲁棒 Lab 中位数与离散度。
        self.ref = np.full((k, 80, 3), np.nan, np.float32)
        self.scale = np.full((k, 80, 3), np.nan, np.float32)
        clean_lab = self.lab[clean]
        clean_r = self.r[clean]
        clean_c = labels.ravel()
        for c in range(k):
            cm = clean_c == c
            if not cm.any():
                continue
            for rb in range(80):
                m = cm & (np.floor(clean_r).astype(np.int32) == rb)
                if m.sum() >= 3:
                    vals = clean_lab[m]
                    med = np.median(vals, axis=0)
                    mad = np.median(np.abs(vals - med[None, :]), axis=0)
                    self.ref[c, rb] = med
                    self.scale[c, rb] = np.maximum(1.4826 * mad, [5.0, 4.0, 4.0])
            # 少数半径箱样本不足：沿半径插值/最近邻补齐。
            for ch in range(3):
                col = self.ref[c, :, ch]
                good = np.where(np.isfinite(col))[0]
                if len(good):
                    bad = np.where(~np.isfinite(col))[0]
                    col[bad] = np.interp(bad, good, col[good])
                scol = self.scale[c, :, ch]
                good_s = np.where(np.isfinite(scol))[0]
                if len(good_s):
                    bad_s = np.where(~np.isfinite(scol))[0]
                    scol[bad_s] = np.interp(bad_s, good_s, scol[good_s])
            # 类全局兜底。
            med_all = np.median(clean_lab[cm], axis=0)
            mad_all = np.median(np.abs(clean_lab[cm] - med_all[None, :]), axis=0)
            self.global_ref = getattr(self, 'global_ref', np.zeros((k, 3), np.float32))
            self.global_scale = getattr(self, 'global_scale', np.zeros((k, 3), np.float32))
            self.global_ref[c] = med_all
            self.global_scale[c] = np.maximum(1.4826 * mad_all, [6.0, 4.5, 4.5])

    def _nearest_classes(self, labpx, rpx, count=4):
        f = np.array([
            labpx[0] * 0.90,
            (labpx[1] - 128.0) * 1.25,
            (labpx[2] - 128.0) * 1.25,
            rpx * 1.80,
        ], np.float32)
        d = ((self.centers - f[None, :]) ** 2).sum(axis=1)
        return np.argsort(d)[:count]

    def reference(self, labpx, rpx):
        """在最相近的几个材质类里，选同半径归一化偏差最小的参考。"""
        rb = int(np.clip(np.floor(rpx), 0, 79))
        best = None
        for c in self._nearest_classes(labpx, rpx, 4):
            ref = self.ref[c, rb]
            sc = self.scale[c, rb]
            if not np.isfinite(ref).all():
                ref = self.global_ref[c]
                sc = self.global_scale[c]
            z = np.abs(labpx - ref) / np.maximum(sc, 1e-3)
            score = float(z.max() + 0.18 * z.mean())
            if best is None or score < best[0]:
                best = (score, int(c), ref.copy(), sc.copy())
        return best[1], best[2], best[3]


def calibrate_bottom_red(out_lab, base, orig, keep2, text_dil, rr, theta, yy, cfg, active):
    """底部中央红环专用：从同排左右两侧未污染红环取鲁棒 Lab 基准。

    这是逐像素颜色统计校准，不是邻域滤波。深色描边/阴影会降低收敛强度，
    金色、铜色、蓝色和文字均由颜色门限与 text_dil 排除。
    """
    H0, W0 = orig.shape[:2]
    oy, ox = np.mgrid[0:H0, 0:W0]
    orr = np.hypot(ox - cfg['cx'], oy - cfg['cy'])
    otheta = (np.degrees(np.arctan2(oy - cfg['cy'], ox - cfg['cx'])) + 360.0) % 360.0
    olab = cv2.cvtColor(orig[..., :3], cv2.COLOR_RGB2LAB).astype(np.float32)
    text0 = cv2.dilate(keep2.astype(np.uint8), np.ones((3, 3), np.uint8), iterations=1).astype(bool)

    R, G, B = orig[..., 0], orig[..., 1], orig[..., 2]
    clean_red = (
        (orig[..., 3] > 220) & (~text0)
        & (orr >= 17.0) & (orr <= cfg['Rg'] + 2.0)
        & (R > 110) & (R - G > 35) & (R - B > 25)
        & (olab[..., 1] > 140)
    )

    row_refs = {}
    for y in range(cfg['seam'], min(H0, cfg['seam'] + 19)):
        band = clean_red & (np.abs(oy - y) <= 1) & (
            ((otheta >= 12.0) & (otheta <= 54.0))
            | ((otheta >= 126.0) & (otheta <= 168.0))
        )
        if band.sum() >= 5:
            row_refs[y] = np.median(olab[band], axis=0)
    if not row_refs:
        return 0
    ref_ys = np.array(sorted(row_refs), np.float32)
    ref_mat = np.stack([row_refs[int(y)] for y in ref_ys])

    h, w = out_lab.shape[:2]
    ygrid = np.broadcast_to(np.arange(h)[:, None], (h, w))
    # 仅在底部中央红环扇区工作；左右三角扇区仍交给材质分类，避免误伤金三角。
    target = (
        active
        & (base[..., 3] > 200)
        & (~text_dil)
        & (yy >= cfg['seam'] + 1)
        & (theta >= 54.0) & (theta <= 126.0)
        & (rr >= 17.0) & (rr <= 34.0 * cfg['Rg'] / 43.45 + 3.0)
        & (out_lab[..., 0] < 205.0)
        # 真红环基准约 a=160..172、a-b≈+5..+14；金/铜/棕的 b 更高、a-b 多为负值。
        # 门限收紧到 a>150 且 a-b>0，避免把三角周边的棕金过渡像素拉成红色。
        & (out_lab[..., 1] > 150.0)
        & ((out_lab[..., 1] - out_lab[..., 2]) > 0.0)
        & (base[..., 0].astype(np.int16) - base[..., 1].astype(np.int16) > 24)
    )

    ys, xs = np.where(target)
    changed = 0
    for y, x in zip(ys, xs):
        ref = ref_mat[np.argmin(np.abs(ref_ys - y))]
        old = out_lab[y, x].copy()
        d = old - ref
        dab = float(np.hypot(d[1], d[2]))
        w_chroma = float(np.clip((dab - 5.0) / 12.0, 0.0, 1.0)) * 0.86
        w_light = float(np.clip((abs(d[0]) - 7.0) / 14.0, 0.0, 1.0)) * 0.52

        # 深红描边/暗缝只做很轻的色度统一，不能拉成红块。
        if old[0] < ref[0] - 18.0:
            w_light *= 0.20
            w_chroma *= 0.35

        new = old.copy()
        new[0] += w_light * (ref[0] - old[0])
        new[1] += w_chroma * (ref[1] - old[1])
        new[2] += w_chroma * (ref[2] - old[2])
        if np.max(np.abs(new - old)) >= 0.45:
            out_lab[y, x] = new
            changed += 1
    return changed


def calibrate_disabled_luma(out_lab, model, work):
    """禁用灰帧专用：只对异常亮度做很轻的同类参考收敛，保留灰阶结构。"""
    ys, xs = np.where(work)
    changed = 0
    for y, x in zip(ys, xs):
        old = out_lab[y, x].copy()
        _c, ref, _sc = model.reference(old, float(model.r[y, x]))
        dl = float(old[0] - ref[0])
        w = float(np.clip((abs(dl) - 11.0) / 18.0, 0.0, 1.0)) * 0.38
        # 深描边和亮高光都是结构信息，进一步降低亮度统一强度。
        if old[0] < ref[0] - 16.0:
            w *= 0.20
        elif old[0] > ref[0] + 24.0:
            w *= 0.42
        new_l = old[0] + w * (ref[0] - old[0])
        if abs(new_l - old[0]) >= 0.45:
            out_lab[y, x, 0] = new_l
            changed += 1
    return changed


def build_one(name):
    cfg = CFG[name]
    base = np.array(Image.open(f'/tmp/star_edit/final10/{name}.png').convert('RGBA'))
    orig = B.load(f'/tmp/star_edit/backup/{name}.webp')
    H, W = base.shape[:2]
    H0, W0 = orig.shape[:2]
    k = cfg['k']

    keep, keep2 = B.build_masks(orig)
    text_new, text_dil = shifted_text_mask(orig.shape, keep2, k)

    yy, xx = np.mgrid[0:H, 0:W]
    rr = np.hypot(xx - cfg['cx'], yy - cfg['cy']).astype(np.float32)
    theta = (np.degrees(np.arctan2(yy - cfg['cy'], xx - cfg['cx'])) + 360.0) % 360.0

    repair = np.zeros((H, W), bool)
    repair[:H0] = np.any(base[:H0] != orig, axis=2)

    # 只处理文字下移后露出的底部罗盘月牙；不碰顶部和两侧未改动区域。
    work = (
        repair
        & (base[..., 3] > 200)
        & (~text_dil)
        & (yy >= cfg['seam'])
        & (rr >= 17.0)
        & (rr <= cfg['Rg'] + 3.5)
        & (theta >= 18.0)
        & (theta <= 162.0)
    )

    model = MaterialModel(orig, keep2, cfg)
    lab = cv2.cvtColor(base[..., :3], cv2.COLOR_RGB2LAB).astype(np.float32)
    out_lab = lab.copy()
    chosen_class = np.full((H, W), -1, np.int16)
    n = 0
    changed = 0
    max_de = 0.0
    sum_de = 0.0

    wys, wxs = np.where(work)
    for y, x in zip(wys, wxs):
        old = lab[y, x].copy()
        c, ref, sc = model.reference(old, float(rr[y, x]))
        chosen_class[y, x] = c
        d = old - ref

        # v26 只校准色度 a/b，不移动亮度 L：保留原像素的高光、描边和像素质感，
        # 从根本上避免把深红描边拉亮、把亮金压暗或产生“糊成一片”的感觉。
        dab = float(np.hypot(d[1], d[2]))
        w_chroma = float(np.clip((dab - 8.0) / 14.0, 0.0, 1.0)) * 0.72

        # 低于同类同半径基准很多的像素通常是深色描边/阴影，只允许极轻色度收敛，
        # 不能把结构线统一成红块。
        if old[0] < ref[0] - 14.0:
            w_chroma *= 0.28

        new = old.copy()
        new[1] = old[1] + w_chroma * (ref[1] - old[1])
        new[2] = old[2] + w_chroma * (ref[2] - old[2])

        # 极小残差不做无意义抖动。
        if np.max(np.abs(new - old)) >= 0.45:
            out_lab[y, x] = new
            changed += 1
            de = float(np.linalg.norm(new - old))
            max_de = max(max_de, de)
            sum_de += de
        n += 1

    red_changed = calibrate_bottom_red(
        out_lab, base, orig, keep2, text_dil, rr, theta, yy, cfg, work)
    gray_changed = calibrate_disabled_luma(out_lab, model, work) if name == '2672359188' else 0

    calibrated_rgb = cv2.cvtColor(
        np.clip(out_lab, 0, 255).astype(np.uint8), cv2.COLOR_LAB2RGB)
    out = base.copy()
    apply_mask = work & (np.max(np.abs(out_lab - lab), axis=2) >= 0.45)
    out[apply_mask, :3] = calibrated_rgb[apply_mask]

    # 硬保护校验：新文字掩码内 RGB/A 必须逐字节等于 v10 底稿。
    protected_diff = int(np.any(out[text_new] != base[text_new], axis=1).sum())
    if protected_diff:
        raise RuntimeError(f'{name}: 新文字区域发生 {protected_diff} px 改动')

    actual_diff = int(np.any(out != base, axis=2).sum())
    print(name, out.shape, 'work', n, 'material_px', changed,
          'red_px', red_changed, 'gray_luma_px', gray_changed,
          'changed_px', actual_diff,
          'max_delta_lab %.2f' % max_de,
          'mean_delta_lab %.3f' % (sum_de / max(changed, 1)),
          'text_protected', protected_diff)

    Image.fromarray(out, 'RGBA').save(f'{OUT}/{name}.png')
    Image.fromarray(out, 'RGBA').save(f'{OUT}/{name}.webp', lossless=True,
                                      quality=100, method=6, exact=True)

    debug = {
        'work': work,
        'class': chosen_class,
        'model_clean': model.clean,
        'text_new': text_new,
        'text_dil': text_dil,
    }
    return base, out, debug


def main():
    names = sys.argv[1:] or list(CFG.keys())
    for name in names:
        build_one(name)


if __name__ == '__main__':
    main()
