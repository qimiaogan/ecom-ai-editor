import { useState } from "react";
import "./DesignImportDialog.css";

interface Props {
  onImport: (files: File[]) => void;
  onClose: () => void;
}

export default function DesignImportDialog({ onImport, onClose }: Props) {
  const [files, setFiles] = useState<File[]>([]);

  const pick = (list: FileList | null) => {
    const picked = Array.from(list || []).filter((f) => /image\/(png|jpeg|webp)/.test(f.type));
    setFiles(picked);
  };

  return (
    <div className="design-import-mask" data-testid="design-import-dialog" onMouseDown={onClose}>
      <div className="design-import-dialog" role="dialog" aria-modal="true" aria-label="导入设计稿"
           onMouseDown={(e) => e.stopPropagation()}>
        <header>
          <strong>导入设计稿</strong>
          <button data-testid="design-import-close" aria-label="关闭" onClick={onClose}>×</button>
        </header>
        <div className="design-import-body">
          <aside>
            <h4>文件上传须知</h4>
            <p>1. 文件格式及大小限制</p>
            <ul>
              <li>支持 PNG / JPG / WEBP 图片</li>
              <li>单张图片 &lt; 200MB，宽高 &lt; 8000 像素</li>
              <li>PSD/Sketch 请先导出为 PNG 后再导入</li>
            </ul>
            <p>2. 文件整理说明</p>
            <ul>
              <li>每张图片会作为新页面导入</li>
              <li>图片会自动缩放适配画布并居中</li>
              <li>导入后仍可继续添加图层编辑</li>
            </ul>
          </aside>
          <main onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => { e.preventDefault(); pick(e.dataTransfer.files); }}>
            <div className="design-import-drop">
              <span className="design-import-file-icon">IMG</span>
              <p>支持格式：PNG / JPG / WEBP</p>
              <p className="design-import-hint">将文件拖到此区域，或
                <label> 点击上传
                  <input data-testid="design-import-file" type="file" multiple
                         accept="image/png,image/jpeg,image/webp"
                         onChange={(e) => pick(e.target.files)} />
                </label>
              </p>
              {files.length > 0 && <p className="design-import-count">已选择 {files.length} 张</p>}
            </div>
          </main>
        </div>
        <footer>
          <button onClick={onClose}>取消</button>
          <button className="primary" data-testid="design-import-submit" disabled={!files.length}
                  onClick={() => onImport(files)}>完成上传</button>
        </footer>
      </div>
    </div>
  );
}
