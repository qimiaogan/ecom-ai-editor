"""SAM 接线回归：不 mock rembg 内部函数，验证 rembg 2.0.57 API 兼容。"""
from __future__ import annotations

from PIL import Image

from app.edits import segment


class _FakeEncoder:
    def get_inputs(self):
        return [type("Input", (), {"name": "image"})()]

    def run(self, unused, inputs):
        assert "image" in inputs
        return [inputs["image"][:1]]


class _FakeDecoder:
    def __init__(self):
        self.last = None

    def run(self, unused, inputs):
        self.last = inputs
        import numpy as np

        mask = np.zeros((1, 1, 16, 16), dtype=np.float32)
        mask[0, 0, 4:12, 4:12] = 1.0
        return mask, np.zeros((1, 1), dtype=np.float32), np.zeros((1, 1, 256, 256), dtype=np.float32)


class _FakeSession:
    def __init__(self):
        self.encoder = _FakeEncoder()
        self.decoder = _FakeDecoder()


def test_sam_encode_decode_wiring(monkeypatch) -> None:
    session = _FakeSession()
    img = Image.new("RGB", (32, 32), (10, 20, 30))
    embedding = segment._encode(img, session)
    assert embedding["original_size"] == (32, 32)

    monkeypatch.setattr(segment, "_sam_session", lambda: session)
    mask = segment._sam_decode(embedding, [(16, 16, 1)])
    assert mask.size == (32, 32)
    assert session.decoder.last is not None
    assert session.decoder.last["point_labels"].shape == (1, 2)
