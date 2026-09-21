import { useCallback, useEffect, useRef, useState } from "react";
import BeforeAfterSlider from "./components/BeforeAfterSlider";
import ToolConsole from "./components/ToolConsole";
import * as api from "./api/client";
import "./app.css";

export default function App() {
  const [imageId, setImageId] = useState<string | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [resultId, setResultId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const notify = useCallback((m: string) => {
    setToast(m);
    setTimeout(() => setToast(null), 2500);
  }, []);

  // 启动时用演示账号自动登录（本地开发；生产改为正式登录页）
  useEffect(() => {
    if (localStorage.getItem("token")) return;
    api.login("demo", "demo1234").catch(() => notify("自动登录失败，请检查后端"));
  }, [notify]);

  const onUpload = useCallback(
    async (f: File) => {
      const url = URL.createObjectURL(f);
      setImageUrl(url);
      const id = await api.uploadImage(f);
      setImageId(id);
      setResultId(null);
      notify("上传成功");
    },
    [notify]
  );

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
          <ToolConsole imageId={imageId} imageUrl={imageUrl} onResult={setResultId} />
        </aside>

        <main className="app-content">
          {/* @s3 画布显示结果图：修前/修后对比 */}
          <BeforeAfterSlider beforeUrl={imageUrl} afterUrl={resultId ? api.resultUrl(resultId) : null} />
        </main>
      </div>

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
