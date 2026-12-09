"""主体分割 / 选区生成。

auto 模式优先用 rembg 的真实主体分割（自动）与 SAM 点选；
模型不可用或强制 corner 时回退中心矩形/圆形启发式（离线可跑）。
"""
from __future__ import annotations

import hashlib
import logging
from collections import OrderedDict
from threading import Lock

import numpy as np
from PIL import Image, ImageDraw

from app.core.config import get_settings

logger = logging.getLogger(__name__)

_CACHE_LIMIT = 4
_lock = Lock()
_embeddings: OrderedDict[str, object] = OrderedDict()
_sam = None
_sam_failed = False
_rembg_sess = None
_rembg_failed = False


def auto_background_mask(img: Image.Image) -> Image.Image:
    """自动背景选区：255=可重绘背景，主体内部 0。"""
    mode = get_settings().matting_provider
    if mode != "corner":
        try:
            return _sam_auto(img)
        except Exception as e:
            if mode == "rembg":
                raise
            logger.debug("rembg 自动分割不可用，回退启发式：%s", e)
    return _corner_background(img)


def point_mask(img: Image.Image, points: list[tuple[int, int, int]]) -> Image.Image:
    """点选生成 mask。points = [(x, y, label)]，label: 1=前景(保留) 0=背景(重绘)。"""
    if not points:
        return Image.new("L", img.size, 0)
    mode = get_settings().matting_provider
    if mode != "corner":
        try:
            return _sam_point_mask(img, points)
        except Exception as e:
            if mode == "rembg":
                raise
            logger.debug("SAM 点选不可用，改用 GrabCut：%s", e)
            try:
                return _grabcut_point_mask(img, points)
            except Exception as ge:
                logger.debug("GrabCut 不可用，回退圆形近似：%s", ge)
    return _corner_points(img, points)


def _corner_background(img: Image.Image) -> Image.Image:
    """降级实现：中心矩形为主体，其余为背景（仅供离线/测试）。"""
    w, h = img.size
    m = np.full((h, w), 255, dtype=np.uint8)
    x0, y0 = int(w * 0.18), int(h * 0.12)
    x1, y1 = int(w * 0.82), int(h * 0.96)
    m[y0:y1, x0:x1] = 0
    return Image.fromarray(m, "L")


def scribble_mask(
    img: Image.Image,
    strokes: list[tuple[int, int, int, int]],
    base: Image.Image | None = None,
) -> Image.Image:
    """笔画种子分割：返回主体 alpha（0=背景，255=主体）。

    strokes = [(x, y, radius, label)]，label=1 前景保留 / 0 背景擦除。
    用 GrabCut 的 GC_INIT_WITH_MASK：笔画圆区作为硬种子 GC_FGD/GC_BGD，
    其余像素按其是否属于 base 初始化为 GC_PR_FGD/GC_PR_BGD，让算法自动推断。
    无笔画时直接用 base（或自动分割）兜底，保证向后兼容。
    """
    if not strokes:
        bg = base if base is not None else auto_background_mask(img)
        return Image.eval(bg.convert("L"), lambda v: 255 - v)
    import cv2

    w, h = img.size
    if base is None:
        base = auto_background_mask(img).convert("L")
    base = base.convert("L").resize((w, h))
    base_arr = np.asarray(base)
    gc = np.where(base_arr >= 128, cv2.GC_PR_BGD, cv2.GC_PR_FGD).astype(np.uint8)
    for x, y, r, label in strokes:
        cx, cy, rr = int(x), int(y), max(1, int(r))
        x0, x1 = max(0, cx - rr), min(w, cx + rr + 1)
        y0, y1 = max(0, cy - rr), min(h, cy + rr + 1)
        if x0 >= x1 or y0 >= y1:
            continue
        seed = cv2.GC_FGD if int(label) == 1 else cv2.GC_BGD
        gc[y0:y1, x0:x1] = seed
    arr = np.asarray(img.convert("RGB"))
    bg_model = np.zeros((1, 65), np.float64)
    fg_model = np.zeros((1, 65), np.float64)
    cv2.grabCut(arr, gc, None, bg_model, fg_model, 4, cv2.GC_INIT_WITH_MASK)
    subject = np.where((gc == cv2.GC_FGD) | (gc == cv2.GC_PR_FGD), 255, 0).astype(np.uint8)
    return Image.fromarray(subject, "L")


def _apply_point_polarity(
    subject: np.ndarray, points: list[tuple[int, int, int]],
) -> Image.Image:
    """把「主体掩码」转成编辑 mask：默认保留主体，背景点落在主体上才反转。

    多点以最后一个点为准（用户最新意图）；SAM 与 GrabCut 共用，避免两路语义分叉。
    """
    x, y, label = points[-1]
    h, w = subject.shape
    clicked_subject = 0 <= x < w and 0 <= y < h and subject[y, x] >= 128
    inside, outside = (255, 0) if (label == 0 and clicked_subject) else (0, 255)
    return Image.fromarray(np.where(subject >= 128, inside, outside).astype(np.uint8), "L")


def _grabcut_point_mask(img: Image.Image, points: list[tuple[int, int, int]]) -> Image.Image:
    """无 SAM 模型时的点选兜底：按前景/背景种子跑 GrabCut（无需下载模型）。

    只有前景种子时，在离前景最远的角补一个背景种子；只有背景种子时，
    把画布中心当默认前景。缺任一类种子 GrabCut 都会抛断言。
    """
    import cv2

    arr = np.asarray(img.convert("RGB"))
    h, w = arr.shape[:2]
    gc_mask = np.full((h, w), cv2.GC_PR_FGD, dtype=np.uint8)
    fg_seeds: list[tuple[int, int]] = []
    bg_seeds: list[tuple[int, int]] = []
    for x, y, label in points:
        if 0 <= x < w and 0 <= y < h:
            seeds = fg_seeds if label == 1 else bg_seeds
            seeds.append((x, y))
            gc_mask[y, x] = cv2.GC_FGD if label == 1 else cv2.GC_BGD

    if not fg_seeds:
        fg_seeds = [(w // 2, h // 2)]
        gc_mask[h // 2, w // 2] = cv2.GC_FGD
    if not bg_seeds:
        corners = [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)]
        candidates = sorted(
            corners,
            key=lambda c: min((c[0] - x) ** 2 + (c[1] - y) ** 2 for x, y in fg_seeds),
            reverse=True,
        )
        for bx, by in candidates:
            if gc_mask[by, bx] != cv2.GC_FGD:
                gc_mask[by, bx] = cv2.GC_BGD
                bg_seeds = [(bx, by)]
                break
        if not bg_seeds:
            raise ValueError("GrabCut 缺少背景种子")

    bg_model = np.zeros((1, 65), np.float64)
    fg_model = np.zeros((1, 65), np.float64)
    cv2.grabCut(arr, gc_mask, None, bg_model, fg_model, 3, cv2.GC_INIT_WITH_MASK)
    foreground = ((gc_mask == cv2.GC_FGD) | (gc_mask == cv2.GC_PR_FGD)).astype(np.uint8) * 255
    return _apply_point_polarity(foreground, points)


def _corner_points(img: Image.Image, points: list[tuple[int, int, int]]) -> Image.Image:
    w, h = img.size
    mask = Image.fromarray(np.zeros((h, w), dtype=np.uint8), "L")
    draw = ImageDraw.Draw(mask)
    r = max(16, int(min(w, h) * 0.12))
    for x, y, label in points:
        value = 0 if label == 1 else 255
        draw.ellipse((x - r, y - r, x + r, y + r), fill=value)
    return mask


def _rembg_session():
    global _rembg_sess, _rembg_failed
    with _lock:
        if _rembg_failed:
            raise ConnectionError("rembg 模型加载失败（本次进程不再重试）")
        if _rembg_sess is None:
            from rembg import new_session

            try:
                _rembg_sess = new_session("u2net")
            except Exception:
                _rembg_failed = True  # 避免每个请求都持锁重试模型下载
                raise
        return _rembg_sess


def _rembg_alpha(img: Image.Image) -> Image.Image:
    """rembg u2net 去除背景，返回主体 alpha（0=背景，255=主体）。"""
    import rembg

    out = rembg.remove(img.convert("RGBA"), session=_rembg_session(), alpha_matting=False)
    return out.getchannel("A")


def _sam_auto(img: Image.Image) -> Image.Image:
    """整图 u2net + 左右重叠裁剪并集：补回被整图模型误判为背景的次级主体。

    不做 IS-Net/BiRefNet 权重替换（179MB 下载不可靠）；裁剪复用同一 rembg session，
    成本可控。某次裁剪推理失败只跳过该裁剪，整图结果仍有效。
    """
    # 纯色/近纯色素材：u2net 输出是弱噪声（本例 alpha 中心 71/255），
    # 没有可靠主体边界；显式回退中心启发式，避免把商品区整片当背景重绘。
    arr = np.asarray(img.convert("RGB"))
    if float(arr.reshape(-1, 3).std(axis=0).max()) < 3.0:
        return _corner_background(img)
    whole = np.asarray(_rembg_alpha(img)) >= 128
    if whole.mean() < 0.005:
        return _corner_background(img)
    subject = whole.copy()
    if get_settings().multi_instance_segment and img.width >= 80 and img.height >= 80:
        w, h = img.size
        crops = [(0, 0, int(w * 0.75), h), (int(w * 0.25), 0, w, h)]
        for x0, y0, x1, y1 in crops:
            try:
                crop_alpha = np.asarray(_rembg_alpha(img.crop((x0, y0, x1, y1)))) >= 128
            except Exception as e:
                logger.debug("多实例裁剪分割失败，跳过：%s", e)
                continue
            coverage = float(crop_alpha.mean())
            # 整块被判主体几乎必然是误判；过小碎片也不并入，避免噪点扩散
            if coverage > 0.95 or coverage < 0.005:
                continue
            subject[y0:y1, x0:x1] |= crop_alpha
    return Image.fromarray(np.where(subject, 0, 255).astype(np.uint8), "L")


def _sam_session():
    global _sam, _sam_failed
    with _lock:
        if _sam_failed:
            raise ConnectionError("SAM 模型加载失败（本次进程不再重试）")
        if _sam is None:
            from rembg.session_factory import new_session

            try:
                _sam = new_session("sam", sam_quant=True)
            except Exception:
                _sam_failed = True  # 避免每个请求都卡在模型下载
                raise
        return _sam


def _sam_embedding(img: Image.Image) -> dict:
    """按图像字节哈希缓存 encoder 结果，同一图点选不重复编码。"""
    raw = img.convert("RGB").tobytes()
    key = hashlib.sha256(raw).hexdigest()
    with _lock:
        cached = _embeddings.get(key)
        if cached is not None:
            _embeddings.move_to_end(key)
            return cached

    embedding = _encode(img, _sam_session())
    with _lock:
        _embeddings[key] = embedding
        _embeddings.move_to_end(key)
        while len(_embeddings) > _CACHE_LIMIT:
            _embeddings.popitem(last=False)
    return embedding


def _encode(source: Image.Image, session) -> dict:
    """对齐 rembg 2.0.57 SamSession.predict 的 encoder 预处理。"""
    import cv2
    import numpy as np

    input_size = (684, 1024)
    cv_image = np.array(source.convert("RGB"))
    original_size = cv_image.shape[:2]
    scale = min(input_size[1] / cv_image.shape[1], input_size[0] / cv_image.shape[0])
    transform = np.array([[scale, 0, 0], [0, scale, 0], [0, 0, 1]])
    warped = cv2.warpAffine(cv_image, transform[:2], (input_size[1], input_size[0]))
    name = session.encoder.get_inputs()[0].name
    embedding = session.encoder.run(None, {name: warped.astype(np.float32)})[0]
    return {
        "image_embedding": embedding,
        "original_size": original_size,
        "transform_matrix": transform,
        "input_size": input_size,
    }


def _sam_decode(embedding: dict, points: list[tuple[int, int, int]]) -> Image.Image:
    """对齐 rembg 2.0.57 SamSession.predict 的 decoder 接线。"""
    import numpy as np
    from rembg.sessions.sam import apply_coords, get_input_points, transform_masks

    input_size = embedding["input_size"]
    transform = embedding["transform_matrix"]
    # get_input_points 需要 dict prompt；坐标保持原始像素（rembg 内部按 input_size 缩放）。
    prompt = [
        {"type": "point", "label": int(label), "data": [int(x), int(y)]}
        for x, y, label in points
    ]
    input_points, input_labels = get_input_points(prompt)
    onnx_coord = np.concatenate([input_points, np.array([[0.0, 0.0]])], axis=0)[None, :, :]
    onnx_label = np.concatenate([input_labels, np.array([-1])], axis=0)[None, :].astype(np.float32)
    onnx_coord = apply_coords(onnx_coord, input_size, 1024).astype(np.float32)
    onnx_coord = np.concatenate(
        [onnx_coord, np.ones((1, onnx_coord.shape[1], 1), dtype=np.float32)], axis=2
    )
    onnx_coord = np.matmul(onnx_coord, transform.T)[:, :, :2].astype(np.float32)
    session = _sam_session()
    masks, _, _ = session.decoder.run(
        None,
        {
            "image_embeddings": embedding["image_embedding"],
            "point_coords": onnx_coord,
            "point_labels": onnx_label,
            "mask_input": np.zeros((1, 1, 256, 256), dtype=np.float32),
            "has_mask_input": np.zeros(1, dtype=np.float32),
            "orig_im_size": np.array(input_size, dtype=np.float32),
        },
    )
    masks = transform_masks(masks, embedding["original_size"], np.linalg.inv(transform))
    packed = np.zeros((masks.shape[2], masks.shape[3]), dtype=np.uint8)
    for item in masks[0]:
        packed[item > 0.0] = 255
    return Image.fromarray(packed, mode="L")


def _sam_point_mask(img: Image.Image, points: list[tuple[int, int, int]]) -> Image.Image:
    """SAM 主体掩码 → 编辑 mask（与 GrabCut 共用极性规则）。"""
    subject = np.asarray(_sam_decode(_sam_embedding(img), points))
    return _apply_point_polarity(subject, points)
