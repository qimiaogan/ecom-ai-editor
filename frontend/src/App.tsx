import { useCallback, useEffect, useRef, useState } from "react";
import BeforeAfterSlider from "./components/BeforeAfterSlider";
import ToolConsole from "./components/ToolConsole";
import BatchConsole from "./components/BatchConsole";
import * as api from "./api/client";
import type { UploadedImage } from "./types";
import "./app.css";

export default function App() {
  // 图库：上传追加，缩略图条选 active（单图工具 + 画布用）
  const [images, setImages] = useState<UploadedImage[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [resultId, setResultId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const notify = useCallback((m: string) => {
    setToast(m);
    setTimeout(() => setToast(null), 2500);
  }, []);

  // 启动时用演示账号自动登录（本地开发；生产改为正式登录页）
  useEffect(() => {
    if (localStorage.getItem("token")) {
      setAuthReady(true);
      return;
    }
    api
      .login("demo", "demo1234")
      .catch(() => notify("自动登录失败，请检查后端"))
      .finally(() => setAuthReady(true));
  }, [notify]);

  const onUpload = useCallback(
    async (f: File) => {
      const url = URL.createObjectURL(f);
      const id = await api.uploadImage(f);
      setImages((prev) => [...prev, { id, url }]);
      setActiveId(id);
      setResultId(null);
      notify("上传成功");
    },
    [notify]
  );

  const activeUrl = images.find((i) => i.id === activeId)?.url || null;

  return (
    <div className="app">
      <header className="app-header">电商 AI 修图工作台</header>

      <div className="app-body">
        <aside className="app-sider">
          <div className="panel">
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => e.target.files && onUpload(e.target.files[0])}
            />
            <button className="btn" onClick={() => fileRef.current?.click()}>
              上传图片
            </button>
          </div>

          {/* 图库缩略图条：选 active（单图工具控制台 + 画布使用） */}
          <div className="gallery">
            {images.length === 0 && <div className="tc-empty">上传图片后出现在此，可多选批量</div>}
            {images.map((im) => (
              <button
                key={im.id}
                className={`thumb ${im.id === activeId ? "active" : ""}`}
                onClick={() => {
                  setActiveId(im.id);
                  setResultId(null);
                }}
                title={im.id}
              >
                <img src={im.url} alt="" />
              </button>
            ))}
          </div>

          {authReady && (
            <>
              <ToolConsole imageId={activeId} imageUrl={activeUrl} onResult={setResultId} />
              <BatchConsole images={images} />
            </>
          )}
        </aside>

        <main className="app-content">
          {/* @s3 画布显示结果图：修前/修后对比 */}
          <BeforeAfterSlider beforeUrl={activeUrl} afterUrl={resultId ? api.resultUrl(resultId) : null} />
        </main>
      </div>

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
