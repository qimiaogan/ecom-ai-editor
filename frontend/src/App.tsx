import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import EditorPage from "./pages/EditorPage";
import LandingPage from "./pages/LandingPage";
import AuthPage from "./pages/AuthPage";
import CreatePage from "./pages/CreatePage";
import "./app.css";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/landing" element={<LandingPage />} />
        <Route path="/auth" element={<AuthPage />} />
        <Route path="/create" element={<CreatePage />} />
        <Route path="/" element={<EditorPage />} />
        <Route path="*" element={<Navigate to="/landing" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
