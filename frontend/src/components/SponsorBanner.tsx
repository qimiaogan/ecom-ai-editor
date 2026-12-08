import "./SponsorBanner.css";

interface Props {
  placement: "home" | "editor";
}

export default function SponsorBanner({ placement }: Props) {
  return (
    <section className={`sponsor-banner sponsor-${placement}`} data-testid="sponsor-banner">
      <img src="/ads/sponsor-workbench.svg" alt="赞助：电商卖家效率工具" />
      <div className="sponsor-copy">
        <span className="sponsor-label">赞助</span>
        <strong>把重复修图交给 RetouchBench</strong>
        <small>免费使用 · 自带模型 Key · 不上传你的 Key</small>
      </div>
    </section>
  );
}
