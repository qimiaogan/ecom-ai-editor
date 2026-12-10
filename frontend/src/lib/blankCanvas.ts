/** 生成空白画布文件（模板中心选模板后直接开新稿）。 */

// 1x1 透明 PNG：canvas 不可用时（老浏览器 / 测试环境）仍能上传通过后端图片校验。
const FALLBACK_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

function decodeBase64Png(): Blob {
  const bin = atob(FALLBACK_PNG_BASE64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: "image/png" });
}

/** 创建 1080×1080 白底 PNG 文件。 */
export async function createBlankCanvasFile(size = 1080): Promise<File> {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  let ctx: CanvasRenderingContext2D | null = null;
  try { ctx = canvas.getContext("2d"); } catch { ctx = null; }
  if (ctx) {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, size, size);
  }
  const blob = await new Promise<Blob | null>((resolve) => {
    let done = false;
    const finish = (b: Blob | null) => { if (!done) { done = true; resolve(b); } };
    setTimeout(() => finish(null), 100); // jsdom 的 toBlob 不回调，兜底
    try {
      if (typeof canvas.toBlob === "function") canvas.toBlob(finish, "image/png");
      else finish(null);
    } catch { finish(null); }
  });
  const finalBlob = blob && blob.size > 0 ? blob : decodeBase64Png();
  return new File([finalBlob], `未命名设计-${Date.now()}.png`, { type: "image/png" });
}
