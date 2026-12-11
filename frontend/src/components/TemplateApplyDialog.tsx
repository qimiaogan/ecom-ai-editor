import "./TemplateApplyDialog.css";

export type TemplateApplyMode = "add_page" | "replace_all";

interface Props {
  templateName: string;
  onCancel: () => void;
  onConfirm: (mode: TemplateApplyMode) => void;
}

export default function TemplateApplyDialog({ templateName, onCancel, onConfirm }: Props) {
  return (
    <div className="tpl-apply-mask" data-testid="tpl-apply-dialog" onMouseDown={onCancel}>
      <div className="tpl-apply-dialog" role="dialog" aria-modal="true" aria-label="使用模板"
           onMouseDown={(e) => e.stopPropagation()}>
        <header>
          <strong>使用模板</strong>
          <button data-testid="tpl-apply-cancel-x" aria-label="关闭" onClick={onCancel}>×</button>
        </header>
        <p>使用该模板将替换当前所有画布，请确认是否替换「{templateName}」</p>
        <footer>
          <button data-testid="tpl-apply-cancel" onClick={onCancel}>取消</button>
          <button data-testid="tpl-apply-add" className="secondary" onClick={() => onConfirm("add_page")}>添加为新页面</button>
          <button data-testid="tpl-apply-replace" className="primary" onClick={() => onConfirm("replace_all")}>覆盖所有页面</button>
        </footer>
      </div>
    </div>
  );
}
