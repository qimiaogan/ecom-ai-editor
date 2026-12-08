import { useState } from "react";
import * as api from "../api/client";
import "./ProviderSettings.css";

const PROVIDERS = [
  { value: "mock", label: "演示模式（无需 Key）" },
  { value: "dashscope", label: "阿里云百炼 DashScope" },
  { value: "flux_fill", label: "FLUX.1 Fill" },
];

export default function ProviderSettings() {
  const initial = api.getProviderConfig();
  const [open, setOpen] = useState(false);
  const [provider, setProvider] = useState(initial.provider || "mock");
  const [apiKey, setApiKey] = useState("");
  const [configured, setConfigured] = useState(Boolean(initial.apiKey || initial.provider === "mock"));

  const save = () => {
    api.setProviderConfig(provider, apiKey);
    setApiKey("");
    setConfigured(Boolean(apiKey.trim()) || provider === "mock");
  };

  const clear = () => {
    api.clearProviderConfig();
    setApiKey("");
    setProvider("mock");
    setConfigured(false);
  };

  return (
    <div className="provider-settings" data-testid="provider-settings">
      <button className="btn" type="button" data-testid="provider-settings-open"
              aria-expanded={open} onClick={() => setOpen((v) => !v)}>模型设置</button>
      <span className="provider-status" data-testid="provider-status">
        {configured ? "已配置 Key（仅本会话）" : "未配置 Key"}
      </span>
      {open && (
        <div className="provider-panel">
          <label>
            服务商
            <select data-testid="provider-name" value={provider}
                    onChange={(e) => setProvider(e.target.value)}>
              {PROVIDERS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
            </select>
          </label>
          <label>
            API Key
            <input data-testid="provider-key" type="password" autoComplete="off"
                   placeholder="sk-...（只保存在本标签页）" value={apiKey}
                   onChange={(e) => setApiKey(e.target.value)} />
          </label>
          <div className="provider-actions">
            <button className="btn btn-primary" type="button" data-testid="provider-save"
                    onClick={save}>保存</button>
            <button className="btn" type="button" data-testid="provider-clear" onClick={clear}>清除</button>
          </div>
        </div>
      )}
    </div>
  );
}
