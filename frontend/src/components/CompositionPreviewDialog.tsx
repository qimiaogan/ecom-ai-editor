import "./CompositionPreviewDialog.css";

interface Props {
  url: string | null;
  loading?: boolean;
  exporting?: boolean;
  onClose: () => void;
  onExport: () => void;
}

/** 当前页合成效果预览：只读弹窗，完整显示整页；导出与预览同源，保证一比一。 */
export default function CompositionPreviewDialog({ url, loading = false, exporting = false, onClose, onExport }: Props) {
  return (
    <div className="composition-preview-mask" data-testid="composition-preview-dialog"
         onMouseDown={onClose}>
      <div className="composition-preview-dialog" role="dialog" aria-modal="true"
           aria-label="预览合成效果" onMouseDown={(e) => e.stopPropagation()}>
        <header>
          <strong>预览合成效果</strong>
          <span className="composition-preview-hint">当前页 · 只读预览 · 导出与预览完全一致</span>
          <button data-testid="composition-preview-export" className="btn"
                  disabled={!url || exporting} onClick={onExport}>
            {exporting ? "导出中…" : "导出 PNG"}
          </button>
          <button data-testid="composition-preview-close" aria-label="关闭" onClick={onClose}>×</button>
        </header>
        <div className="composition-preview-body">
          {loading && <p className="composition-preview-loading">正在合成当前页…</p>}
          {!loading && url && (
            <img data-testid="composition-preview-image" src={url} alt="当前页合成效果" />
          )}
          {!loading && !url && <p className="composition-preview-loading">暂无可预览的合成图</p>}
        </div>
      </div>
    </div>
  );
}
