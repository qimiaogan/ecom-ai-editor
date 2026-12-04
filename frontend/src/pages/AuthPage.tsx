import { useState } from "react";
import { useNavigate } from "react-router-dom";
import * as api from "../api/client";
import "../app.css";

export default function AuthPage() {
  const nav = useNavigate();
  const [user, setUser] = useState("demo");
  const [pwd, setPwd] = useState("demo1234");
  const [mode, setMode] = useState<"login" | "register">("login");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      if (mode === "register") {
        await api.register(user, pwd);
      } else {
        await api.login(user, pwd);
      }
      nav("/");
    } catch (e) {
      const raw = e instanceof Error ? e.message : String(e);
      const code = raw.match(/^(\d{3})/)?.[1];
      const friendly = code
        ? (mode === "register"
          ? ({ "403": "注册已关闭", "409": "用户名已存在", "429": "注册过于频繁，请稍后重试", "503": "注册服务暂不可用" }[code] || "注册失败")
          : (code === "401" ? "用户名或密码错误" : "登录失败"))
        : "服务暂不可用";
      setError(`${mode === "register" ? "注册" : "登录"}失败：${friendly}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-page">
      <a className="auth-back" href="/">← 返回首页</a>
      <div className="auth-card">
        <div className="auth-brand"><span className="brand-mark">RB</span><strong>RetouchBench</strong></div>
        <h1>{mode === "register" ? "注册账号" : "登录工作台"}</h1>
        <p className="auth-hint">
          {mode === "register" ? "创建专属账号，作品与素材按用户隔离。" : "演示账号已预填，或注册专属账号。"}
        </p>
        <label>用户名<input value={user} onChange={(e) => setUser(e.target.value)} data-testid="auth-user" /></label>
        <label>密码<input type="password" value={pwd} onChange={(e) => setPwd(e.target.value)} data-testid="auth-pwd" /></label>
        {error && <div className="auth-error" data-testid="auth-error">{error}</div>}
        <button className="btn btn-primary auth-submit" disabled={busy} onClick={() => void submit()}
                data-testid="auth-submit">{busy ? "处理中…" : mode === "register" ? "注册并进入" : "登录"}</button>
        <button className="auth-switch" data-testid="auth-mode" onClick={() => {
          setMode((m) => m === "login" ? "register" : "login");
          setError(null);
        }}>
          {mode === "login" ? "没有账号？注册" : "已有账号？登录"}
        </button>
        <div className="auth-foot">演示环境可用内置 demo 账号，也可注册自己的账号。</div>
      </div>
    </div>
  );
}
