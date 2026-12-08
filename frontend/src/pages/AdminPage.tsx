import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import * as api from "../api/client";
import type { CmsAudit, CmsCampaign, CmsMaterial } from "../api/client";
import "./AdminPage.css";

type Tab = "campaigns" | "materials" | "audit";

const EMPTY_CAMPAIGN = {
  title: "", subtitle: "", cover_asset_id: "", category: "活动运营",
  start_at: 0, end_at: 0, sort_order: 0,
};
const EMPTY_MATERIAL = {
  title: "", category: "商品主图", prompt: "", ratio: "1:1", tag: "",
  cover_asset_id: "", thumb_asset_id: "", sort_order: 0,
};

function datetime(value: number): string {
  if (!value) return "";
  return new Date(value * 1000).toLocaleString("zh-CN", { hour12: false });
}

export default function AdminPage() {
  const [tab, setTab] = useState<Tab>("campaigns");
  const [campaigns, setCampaigns] = useState<CmsCampaign[]>([]);
  const [materials, setMaterials] = useState<CmsMaterial[]>([]);
  const [audits, setAudits] = useState<CmsAudit[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [campaignForm, setCampaignForm] = useState<{ open: boolean; id?: string; data: typeof EMPTY_CAMPAIGN }>({ open: false, data: EMPTY_CAMPAIGN });
  const [materialForm, setMaterialForm] = useState<{ open: boolean; id?: string; data: typeof EMPTY_MATERIAL }>({ open: false, data: EMPTY_MATERIAL });

  const refresh = useCallback(async () => {
    setError(null);
    try {
      const [c, m, a] = await Promise.all([
        api.adminCampaigns(), api.adminMaterials(), api.adminAudit(),
      ]);
      setCampaigns(c.items); setMaterials(m.items); setAudits(a.items);
    } catch (e) {
      setError(String((e as Error)?.message || e));
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true); setError(null);
    try { await fn(); await refresh(); }
    catch (e) { setError(String((e as Error)?.message || e)); }
    finally { setBusy(false); }
  };

  const upload = async (file: File, field: "cover_asset_id" | "thumb_asset_id" | "cover", form: "campaign" | "material") => {
    try {
      const { asset_id } = await api.uploadCmsAsset(file);
      if (form === "campaign") {
        setCampaignForm((f) => ({ ...f, data: { ...f.data, cover_asset_id: asset_id } }));
      } else {
        setMaterialForm((f) => ({ ...f, data: { ...f.data, [field === "cover" ? "cover_asset_id" : field]: asset_id } }));
      }
    } catch (e) { setError(String((e as Error)?.message || e)); }
  };

  return (
    <div className="admin-page">
      <header className="admin-topbar">
        <div className="brand"><span className="brand-mark">RB</span><strong>RetouchBench</strong><span className="admin-tag">管理后台</span></div>
        <div className="admin-top-actions">
          <Link className="btn" to="/">返回首页</Link>
        </div>
      </header>
      <div className="admin-body">
        <aside className="admin-nav">
          <button className={tab === "campaigns" ? "active" : ""} onClick={() => setTab("campaigns")}>营销活动</button>
          <button className={tab === "materials" ? "active" : ""} onClick={() => setTab("materials")}>效果图素材</button>
          <button className={tab === "audit" ? "active" : ""} onClick={() => setTab("audit")}>操作审计</button>
        </aside>
        <main className="admin-main">
          {error && <div className="admin-error" data-testid="admin-error">{error}</div>}
          {busy && <div className="admin-busy">处理中…</div>}

          {tab === "campaigns" && (
            <section data-testid="admin-campaigns">
              <div className="admin-section-head">
                <h2>营销活动</h2>
                <button className="btn btn-primary" onClick={() => setCampaignForm({ open: true, data: { ...EMPTY_CAMPAIGN, start_at: Math.floor(Date.now() / 1000), end_at: Math.floor(Date.now() / 1000) + 86400 * 7 } })}>新建活动</button>
              </div>
              <table className="admin-table">
                <thead><tr><th>标题</th><th>分类</th><th>排期</th><th>状态</th><th>排序</th><th>操作</th></tr></thead>
                <tbody>
                  {campaigns.map((c) => (
                    <tr key={c.id}>
                      <td>{c.title}<small>{c.subtitle}</small></td>
                      <td>{c.category}</td>
                      <td>{datetime(c.start_at)} ~ {datetime(c.end_at)}</td>
                      <td><span className={`admin-status ${c.status}`}>{c.status}</span></td>
                      <td>{c.sort_order}</td>
                      <td className="admin-ops">
                        <button onClick={() => setCampaignForm({ open: true, id: c.id, data: {
                          title: c.title, subtitle: c.subtitle, cover_asset_id: c.cover_asset_id,
                          category: c.category, start_at: c.start_at, end_at: c.end_at, sort_order: c.sort_order,
                        } })}>编辑</button>
                        {c.status !== "published" && <button onClick={() => void run(() => api.setCampaignStatus(c.id, "publish"))}>发布</button>}
                        {c.status !== "archived" && <button onClick={() => void run(() => api.setCampaignStatus(c.id, "archive"))}>下架</button>}
                        <button onClick={() => void run(() => api.setCampaignStatus(c.id, "delete"))}>删除</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {campaignForm.open && (
                <div className="admin-modal">
                  <div className="admin-modal-card">
                    <h3>{campaignForm.id ? "编辑活动" : "新建活动"}</h3>
                    <label>标题<input value={campaignForm.data.title} onChange={(e) => setCampaignForm((f) => ({ ...f, data: { ...f.data, title: e.target.value } }))} /></label>
                    <label>副标题<input value={campaignForm.data.subtitle} onChange={(e) => setCampaignForm((f) => ({ ...f, data: { ...f.data, subtitle: e.target.value } }))} /></label>
                    <label>分类<input value={campaignForm.data.category} onChange={(e) => setCampaignForm((f) => ({ ...f, data: { ...f.data, category: e.target.value } }))} /></label>
                    <label>封面图<input type="file" accept="image/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f, "cover", "campaign"); }} />{campaignForm.data.cover_asset_id && <small>{campaignForm.data.cover_asset_id}</small>}</label>
                    <label>开始<input type="datetime-local" onChange={(e) => setCampaignForm((f) => ({ ...f, data: { ...f.data, start_at: Math.floor(new Date(e.target.value).getTime() / 1000) || 0 } }))} /></label>
                    <label>结束<input type="datetime-local" onChange={(e) => setCampaignForm((f) => ({ ...f, data: { ...f.data, end_at: Math.floor(new Date(e.target.value).getTime() / 1000) || 0 } }))} /></label>
                    <label>排序<input type="number" value={campaignForm.data.sort_order} onChange={(e) => setCampaignForm((f) => ({ ...f, data: { ...f.data, sort_order: Number(e.target.value) } }))} /></label>
                    <div className="admin-modal-actions">
                      <button onClick={() => setCampaignForm({ open: false, data: EMPTY_CAMPAIGN })}>取消</button>
                      <button className="btn btn-primary" disabled={busy} onClick={() => {
                        const d = campaignForm.data;
                        const fn = campaignForm.id
                          ? () => api.updateCampaign(campaignForm.id!, { title: d.title, subtitle: d.subtitle, category: d.category, cover_asset_id: d.cover_asset_id, start_at: d.start_at, end_at: d.end_at, sort_order: d.sort_order })
                          : () => api.createCampaign(d);
                        void run(async () => { await fn(); setCampaignForm({ open: false, data: EMPTY_CAMPAIGN }); });
                      }}>保存</button>
                    </div>
                  </div>
                </div>
              )}
            </section>
          )}

          {tab === "materials" && (
            <section data-testid="admin-materials">
              <div className="admin-section-head">
                <h2>效果图素材</h2>
                <button className="btn btn-primary" onClick={() => setMaterialForm({ open: true, data: { ...EMPTY_MATERIAL } })}>新建素材</button>
              </div>
              <table className="admin-table">
                <thead><tr><th>标题</th><th>分类</th><th>提示词</th><th>状态</th><th>操作</th></tr></thead>
                <tbody>
                  {materials.map((m) => (
                    <tr key={m.id}>
                      <td>{m.title}</td><td>{m.category}</td><td className="admin-prompt">{m.prompt}</td>
                      <td><span className={`admin-status ${m.status}`}>{m.status}</span></td>
                      <td className="admin-ops">
                        <button onClick={() => setMaterialForm({ open: true, id: m.id, data: {
                          title: m.title, category: m.category, prompt: m.prompt, ratio: m.ratio, tag: m.tag,
                          cover_asset_id: m.cover_asset_id, thumb_asset_id: m.thumb_asset_id, sort_order: m.sort_order,
                        } })}>编辑</button>
                        {m.status !== "published" && <button onClick={() => void run(() => api.setMaterialStatus(m.id, "publish"))}>发布</button>}
                        {m.status !== "archived" && <button onClick={() => void run(() => api.setMaterialStatus(m.id, "archive"))}>下架</button>}
                        <button onClick={() => void run(() => api.setMaterialStatus(m.id, "delete"))}>删除</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {materialForm.open && (
                <div className="admin-modal">
                  <div className="admin-modal-card">
                    <h3>{materialForm.id ? "编辑素材" : "新建素材"}</h3>
                    <label>标题<input value={materialForm.data.title} onChange={(e) => setMaterialForm((f) => ({ ...f, data: { ...f.data, title: e.target.value } }))} /></label>
                    <label>分类<input value={materialForm.data.category} onChange={(e) => setMaterialForm((f) => ({ ...f, data: { ...f.data, category: e.target.value } }))} /></label>
                    <label>提示词<textarea value={materialForm.data.prompt} onChange={(e) => setMaterialForm((f) => ({ ...f, data: { ...f.data, prompt: e.target.value } }))} /></label>
                    <label>比例<input value={materialForm.data.ratio} onChange={(e) => setMaterialForm((f) => ({ ...f, data: { ...f.data, ratio: e.target.value } }))} /></label>
                    <label>标签<input value={materialForm.data.tag} onChange={(e) => setMaterialForm((f) => ({ ...f, data: { ...f.data, tag: e.target.value } }))} /></label>
                    <label>大图<input type="file" accept="image/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f, "cover", "material"); }} />{materialForm.data.cover_asset_id && <small>{materialForm.data.cover_asset_id}</small>}</label>
                    <label>缩略图<input type="file" accept="image/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f, "thumb_asset_id", "material"); }} />{materialForm.data.thumb_asset_id && <small>{materialForm.data.thumb_asset_id}</small>}</label>
                    <label>排序<input type="number" value={materialForm.data.sort_order} onChange={(e) => setMaterialForm((f) => ({ ...f, data: { ...f.data, sort_order: Number(e.target.value) } }))} /></label>
                    <div className="admin-modal-actions">
                      <button onClick={() => setMaterialForm({ open: false, data: EMPTY_MATERIAL })}>取消</button>
                      <button className="btn btn-primary" disabled={busy} onClick={() => {
                        const d = materialForm.data;
                        const fn = materialForm.id
                          ? () => api.updateMaterial(materialForm.id!, d)
                          : () => api.createMaterial(d);
                        void run(async () => { await fn(); setMaterialForm({ open: false, data: EMPTY_MATERIAL }); });
                      }}>保存</button>
                    </div>
                  </div>
                </div>
              )}
            </section>
          )}

          {tab === "audit" && (
            <section data-testid="admin-audit">
              <div className="admin-section-head"><h2>操作审计</h2><span>{audits.length} 条</span></div>
              <table className="admin-table">
                <thead><tr><th>时间</th><th>操作人</th><th>动作</th><th>对象</th><th>字段 diff</th></tr></thead>
                <tbody>
                  {audits.map((a) => (
                    <tr key={a.id}>
                      <td>{datetime(a.ts)}</td><td>{a.actor}</td><td>{a.action}</td>
                      <td>{a.target_type} / {a.target_id.slice(0, 8)}</td>
                      <td><code>{JSON.stringify(a.detail)}</code></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
