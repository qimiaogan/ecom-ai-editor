import { useEffect, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import EditorPage from "./pages/EditorPage";
import HomePage from "./pages/HomePage";
import AuthPage from "./pages/AuthPage";
import CreatePage from "./pages/CreatePage";
import AdminPage from "./pages/AdminPage";
import LibraryPage from "./pages/LibraryPage";
import TrueLayersPage from "./pages/TrueLayersPage";
import SpacePage from "./pages/SpacePage";
import { fetchMe } from "./api/client";
import "./app.css";

/** 管理页守卫：以服务端 admin_set 判定为准，非管理员直接回首页。 */
function AdminGuard() {
  const [state, setState] = useState<"loading" | "allow" | "deny">("loading");
  useEffect(() => {
    let alive = true;
    fetchMe().then((me) => { if (alive) setState(me.is_admin ? "allow" : "deny"); })
             .catch(() => { if (alive) setState("deny"); });
    return () => { alive = false; };
  }, []);
  if (state === "loading") return <div className="admin-guard-loading">校验管理员权限…</div>;
  return state === "allow" ? <AdminPage /> : <Navigate to="/" replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/home" element={<HomePage />} />
        <Route path="/editor" element={<EditorPage />} />
        <Route path="/design" element={<TrueLayersPage />} />
        <Route path="/space" element={<SpacePage />} />
        <Route path="/landing" element={<Navigate to="/" replace />} />
        <Route path="/auth" element={<AuthPage />} />
        <Route path="/create" element={<CreatePage />} />
        <Route path="/admin" element={<AdminGuard />} />
        <Route path="/library/assets" element={<LibraryPage />} />
        <Route path="/library/favorites" element={<LibraryPage />} />
        <Route path="/library/recycle" element={<LibraryPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
