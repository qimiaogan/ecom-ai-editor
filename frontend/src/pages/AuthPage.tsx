import { useState } from "react";
import { useNavigate } from "react-router-dom";
import * as api from "../api/client";
import "../app.css";

export default function AuthPage() {
  const nav = useNavigate();
  const [user, setUser] = useState("demo");
  const [pwd, setPwd] = useState("demo1234");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.login(user, pwd);
      nav("/");
    } catch (e) {
      setError(`登录失败：${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-page">
      <a className="auth-back" href="/">← 返回首页</a>
      <div className="auth-card">
        <div className="auth-brand"><span className="brand-mark">RB</span><strong>RetouchBench</strong></div>
        <h1>登录工作台</h1>
        <p className="auth-hint">演示账号已预填，直接登录即可体验完整流程。</p>
        <label>用户名<input value={user} onChange={(e) => setUser(e.target.value)} data-testid="auth-user" /></label>
        <label>密码<input type="password" value={pwd} onChange={(e) => setPwd(e.target.value)} data-testid="auth-pwd" /></label>
        {error && <div className="auth-error" data-testid="auth-error">{error}</div>}
        <button className="btn btn-primary auth-submit" disabled={busy} onClick={() => void submit()}
                data-testid="auth-submit">{busy ? "登录中…" : "登录"}</button>
        <div className="auth-foot">无需注册 · 演示环境使用内置 demo 账号</div>
      </div>
    </div>
  );
}
