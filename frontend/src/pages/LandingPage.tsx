import { Link, useNavigate } from "react-router-dom";
import { useState } from "react";
import "../app.css";

const FEATURES = [
  { title: "一句话生成", desc: "无需上传图片，描述需求即可拿到候选方向，挑中的那张直接进入编辑。" },
  { title: "主体级编辑", desc: "点选画面里的任意物体后再下指令，改动被约束在选区内，不会外溢。" },
  { title: "语义图层", desc: "主体、背景、文字分层，任意物体可独立成层，随时回到上一版重做。" },
  { title: "物料包交付", desc: "卖点标注与 1:1、4:5、9:16 尺寸一次导出，主体不被裁切。" },
];
const EXAMPLES = ["商品主图", "场景氛围图", "模特上身", "促销海报", "多尺寸物料"];

export default function LandingPage() {
  const nav = useNavigate();
  const [prompt, setPrompt] = useState("");
  const start = () => nav(`/create${prompt ? `?prompt=${encodeURIComponent(prompt)}` : ""}`);
  return (
    <div className="landing">
      <header className="landing-nav">
        <div className="landing-logo"><span className="brand-mark">RB</span><strong>RetouchBench</strong></div>
        <div className="landing-nav-right">
          <Link to="/editor">进入工作台</Link>
          <Link to="/auth" className="landing-login">登录 / 演示账号</Link>
        </div>
      </header>

      <section className="landing-hero">
        <div className="landing-eyebrow">面向电商运营与内容创作者</div>
        <h1>一句话，交付<span className="hl">可上架</span>的商品物料</h1>
        <p className="landing-sub">描述需求即可从零生成，也可上传商品图继续编辑。抠图、换背景、局部精修、扩图、图层拆分与多尺寸导出，全部在同一个工作台完成。</p>
        <div className="landing-composer">
          <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)}
                    placeholder="描述你想要的商品图，例：把双肩鞋放到清晨的城市街道，侧逆光，输出 1:1 主图与 9:16 竖版…"
                    data-testid="landing-prompt" />
          <div className="landing-composer-foot">
            <Link to="/create" className="btn" data-testid="landing-upload">上传商品图</Link>
            <span>Enter 发送 · Shift + Enter 换行</span>
            <button className="btn btn-primary" onClick={() => void start()} data-testid="landing-start">进入工作台 →</button>
          </div>
        </div>
        <div className="landing-examples">
          {EXAMPLES.map((x) => <button key={x} onClick={() => setPrompt(x)}>{x}</button>)}
        </div>
        <div className="landing-notes">无需设计经验 · 支持 JPG / PNG / WEBP · 1:1 / 4:5 / 9:16 一次导出</div>
      </section>

      <section className="landing-features">
        <div className="landing-features-kicker">能力</div>
        <h2>不只是生成一张好看的图</h2>
        <p>从候选方向到局部精修，再到分层与多尺寸交付，整条链路都在同一个工作台里完成。</p>
        <div className="landing-feature-grid">
          {FEATURES.map((f, i) => (
            <div className="landing-feature" key={f.title}>
              <span className="landing-feature-num">0{i + 1}</span>
              <strong>{f.title}</strong>
              <p>{f.desc}</p>
            </div>
          ))}
        </div>
      </section>
      <footer className="landing-foot">RetouchBench · 电商 AI 修图工作台</footer>
    </div>
  );
}
