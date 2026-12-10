import { useEffect, useState } from "react";
import * as api from "../api/client";
import "./TemplateActions.css";

export function TemplateFavorite({ templateId, className = "" }: {
  templateId: string; className?: string;
}) {
  const [fav, setFav] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.listFavorites()
      .then((r) => setFav((r.items || []).some(
        (f) => f.target_type === "template" && f.target_id === templateId)))
      .catch(() => setFav(false));
  }, [templateId]);

  const toggle = async () => {
    if (busy) return;
    setBusy(true);
    const next = !fav;
    try {
      if (next) await api.addFavorite("template", templateId);
      else await api.removeFavorite("template", templateId);
      setFav(next);
    } catch { /* 失败保持原状态 */ }
    finally { setBusy(false); }
  };

  return (
    <button type="button" className={`tf-fav ${fav ? "faved" : ""} ${className}`}
            data-testid={`tf-fav-${templateId}`} aria-pressed={fav ? "true" : "false"}
            title={fav ? "取消收藏" : "收藏模板"} onClick={(e) => { e.stopPropagation(); void toggle(); }}>
      {fav ? "★" : "☆"}
    </button>
  );
}

export function TemplateShare({ templateId, className = "" }: {
  templateId: string; className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const link = `${window.location.origin}/template/${encodeURIComponent(templateId)}`;

  const copy = async () => {
    try {
      await navigator.clipboard?.writeText(link);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch { /* 浏览器不支持时用户可手动复制输入框 */ }
  };

  return (
    <>
      <button type="button" className={`tf-share ${className}`}
              data-testid={`tf-share-${templateId}`} title="分享模板"
              onClick={(e) => { e.stopPropagation(); setOpen(true); }}>分享</button>
      {open && (
        <div className="tf-share-mask" data-testid="tf-share-dialog"
             onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
          <div className="tf-share-dialog">
            <div className="tf-share-head">
              <h3>分享模板</h3>
              <button data-testid="tf-share-close" onClick={() => setOpen(false)}>×</button>
            </div>
            <p>复制链接，发给同事或好友即可打开这个模板。</p>
            <input data-testid="tf-share-link" readOnly value={link} onFocus={(e) => e.target.select()} />
            <button className="tf-share-copy" data-testid="tf-share-copy" onClick={() => void copy()}>
              {copied ? "已复制" : "复制链接"}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
