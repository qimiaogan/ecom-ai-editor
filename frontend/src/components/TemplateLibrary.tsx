interface Template {
  id: string;
  name: string;
  prompt: string;
  swatch: string;
  ratio: string;
}

const TEMPLATES: Template[] = [
  { id: "white", name: "白底主图", prompt: "把背景换成纯白影棚，保留商品主体原像素，无阴影无杂物", swatch: "linear-gradient(135deg,#fff 0%,#f2f4f7 100%)", ratio: "1:1" },
  { id: "scene", name: "生活场景", prompt: "把商品放在明亮家居场景的木质台面上，柔和自然光，主体原像素保留", swatch: "linear-gradient(135deg,#e8d9c5 0%,#b98d62 100%)", ratio: "4:5" },
  { id: "studio", name: "影棚渐变", prompt: "换成浅灰蓝渐变影棚背景，柔和顶光，商品主体不变", swatch: "linear-gradient(135deg,#dce9f5 0%,#90a8c4 100%)", ratio: "1:1" },
  { id: "summer", name: "夏日清透", prompt: "换成夏日清新蓝色背景，轻微阳光与通透感，商品主体原样保留", swatch: "linear-gradient(135deg,#bff0ff 0%,#3d9dd6 100%)", ratio: "9:16" },
  { id: "luxury", name: "高级质感", prompt: "换成深色高级质感背景，低调聚光，保留商品细节与原色", swatch: "linear-gradient(135deg,#3b3b46 0%,#121216 100%)", ratio: "3:4" },
  { id: "color", name: "品牌色块", prompt: "把背景换成品牌红色 #C8102E 纯色，商品主体原像素保留", swatch: "linear-gradient(135deg,#f05a5a 0%,#c8102e 100%)", ratio: "1:1" },
];

interface Props {
  onApply?: (prompt: string) => void;
}

/** 左侧模板库瀑布流：点击模板套用 prompt（不触发模型调用，由用户点执行）。 */
export default function TemplateLibrary({ onApply }: Props) {
  return (
    <div className="tpl" data-testid="template-library">
      <div className="tc-group-title">模板库 · 点击套用</div>
      <div className="tpl-grid">
        {TEMPLATES.map((t) => (
          <button key={t.id} className="tpl-card" data-testid={`template-${t.id}`}
                  title={t.prompt} onClick={() => onApply?.(t.prompt)}>
            <span className="tpl-thumb" style={{ background: t.swatch }}>
              <span className="tpl-ratio">{t.ratio}</span>
            </span>
            <span className="tpl-name">{t.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
