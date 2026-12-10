import { useState } from "react";
import "./ExportDialog.css";

export interface ExportOptions {
  format: "PNG" | "JPEG";
  scale: number;
  quality: number;
  pageIds: string[];
}

interface Props {
  pages: { id: string; name: string }[];
  onClose: () => void;
  onDownload: (opts: ExportOptions) => void;
}

/** 多页导出弹窗：格式 / 倍数 / 压缩 / 选页 / 分页下载。 */
export default function ExportDialog({ pages, onClose, onDownload }: Props) {
  const [format, setFormat] = useState<"PNG" | "JPEG">("PNG");
  const [scale, setScale] = useState(1);
  const [quality, setQuality] = useState(100);
  const [selected, setSelected] = useState<string[]>(pages.map((p) => p.id));

  const toggle = (id: string) => setSelected((prev) =>
    prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]);

  return (
    <div className="export-backdrop" data-testid="export-dialog">
      <div className="export-modal">
        <div className="export-head">
          <strong>下载</strong>
          <button data-testid="export-close" aria-label="关闭" onClick={onClose}>×</button>
        </div>
        <label className="export-row">
          <span>图片格式</span>
          <select data-testid="export-format" value={format}
                  onChange={(e) => setFormat(e.target.value as "PNG" | "JPEG")}>
            <option value="PNG">PNG（支持透明像素）</option>
            <option value="JPEG">JPEG（文件较小）</option>
          </select>
        </label>
        <label className="export-row">
          <span>导出倍数</span>
          <select data-testid="export-scale" value={scale}
                  onChange={(e) => setScale(Number(e.target.value))}>
            <option value={1}>原图</option>
            <option value={2}>2 倍</option>
            <option value={3}>3 倍</option>
          </select>
        </label>
        <label className="export-row">
          <span>压缩比例</span>
          <select data-testid="export-quality" value={quality}
                  onChange={(e) => setQuality(Number(e.target.value))}>
            <option value={100}>100%（无压缩）</option>
            <option value={90}>90%</option>
            <option value={80}>80%</option>
          </select>
        </label>
        <div className="export-row">
          <span>选择图片</span>
          <div className="export-pages">
            {pages.map((p) => (
              <label key={p.id} data-testid={`export-page-${p.id}`}>
                <input type="checkbox" checked={selected.includes(p.id)}
                       onChange={() => toggle(p.id)} />{p.name}
              </label>
            ))}
            <strong data-testid="export-selected">已选择（{selected.length}张）</strong>
          </div>
        </div>
        <div className="export-row">
          <span>下载方式</span>
          <span>分页下载</span>
        </div>
        <button className="btn btn-primary export-download" data-testid="export-download"
                disabled={selected.length === 0}
                onClick={() => onDownload({ format, scale, quality, pageIds: selected })}>
          下载
        </button>
      </div>
    </div>
  );
}
