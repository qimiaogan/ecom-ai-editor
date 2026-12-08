import { useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import * as api from "../api/client";
import "../app.css";

const RATIOS = ["1:1", "4:5", "3:4", "9:16", "16:9"];
const COUNTS = [1, 2, 4, 6];

export default function CreatePage() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [prompt, setPrompt] = useState(params.get("prompt") || "");
  const [ratio, setRatio] = useState("1:1");
  const [count, setCount] = useState(4);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const editorQuery = () => {
    const q = new URLSearchParams();
    for (const key of ["prompt", "tool", "template"]) {
      const value = params.get(key);
      if (value) q.set(key, value);
    }
    return q.toString();
  };
  const editorTarget = () => {
    const q = editorQuery();
    return q ? `/editor?${q}` : "/editor";
  };
  const generateTarget = () => {
    const q = new URLSearchParams();
    q.set("tool", "text_to_image");
    if (prompt.trim()) q.set("prompt", prompt.trim());
    return `/editor?${q.toString()}`;
  };

  const upload = async (file: File) => {
    setError(null);
    try {
      await api.login("demo", "demo1234");
      await api.uploadImage(file);
      nav(editorTarget());
    } catch (e) {
      setError(`上传失败：${e instanceof Error ? e.message : String(e)}`);
    }
  };

  return (
    <div className="app">
      <header className="app-topbar">
        <div className="brand"><span className="brand-mark">RB</span><strong>RetouchBench</strong></div>
        <div className="topbar-actions">
          <button className="btn" onClick={() => nav(editorTarget())} data-testid="create-workbench">工作台</button>
          <span className="toolbar-status">创作</span>
        </div>
      </header>
      <main className="create-page">
        <h1>创作</h1>
        <section className="create-composer">
          <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)}
                    placeholder="描述你想要的画面，例如：白色陶瓷马克杯放在浅木色桌面，晨光从左侧照入…"
                    data-testid="create-prompt" />
          <div className="create-composer-foot">
            <div className="create-option"><label>比例</label>{RATIOS.map((r) => (
              <button key={r} className={r === ratio ? "active" : ""} onClick={() => setRatio(r)}>{r}</button>
            ))}</div>
            <div className="create-option"><label>数量</label>{COUNTS.map((c) => (
              <button key={c} className={c === count ? "active" : ""} onClick={() => setCount(c)}>{c}</button>
            ))}</div>
            <button className="btn btn-primary" onClick={() => nav(generateTarget())} data-testid="create-generate">生成</button>
          </div>
        </section>

        <section className="create-upload">
          <h2>上传已有图片</h2>
          <button className="create-drop" onClick={() => fileRef.current?.click()} data-testid="create-upload">
            拖入图片，或点击选择<br /><small>JPG / PNG / WebP，单张不超过 20 MB</small>
          </button>
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden
                 data-testid="create-file"
                 onChange={(e) => e.target.files && void upload(e.target.files[0])} />
          {error && <div className="auth-error">{error}</div>}
        </section>

        <section className="create-history">
          <h2>历史素材</h2>
          <div className="create-history-empty">还没有素材，先描述画面或上传一张图片。</div>
        </section>
      </main>
    </div>
  );
}
