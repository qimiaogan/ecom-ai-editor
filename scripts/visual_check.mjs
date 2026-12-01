/**
 * 真机视觉验证：用 Chrome CDP 打开页面，检查真实渲染 DOM / 尺寸 / 控制台错误并截图。
 * 用法：node scripts/visual_check.mjs --url http://127.0.0.1:5173/ --out docs/evidence/home.png
 * 需要 Node >= 22（内置 WebSocket）；Windows 可用 scripts/visual-check.ps1 自动选 Node。
 */
import { spawn } from "node:child_process";
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

export function parseArgs(argv) {
  const opts = { url: "http://127.0.0.1:5173/", out: join("docs", "evidence", "visual-check.png"), width: 1440, height: 900, wait: 7000, help: false, selfTest: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--help" || a === "-h") opts.help = true;
    else if (a === "--self-test") opts.selfTest = true;
    else if (["--url", "--out", "--width", "--height", "--wait"].includes(a)) {
      const v = argv[++i];
      if (!v) throw new Error(`${a} 缺少取值`);
      const key = a.slice(2).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      if (["width", "height", "wait"].includes(key)) {
        const n = Number(v);
        if (!Number.isInteger(n) || n <= 0) throw new Error(`${a} 必须是正整数`);
        opts[key] = n;
      } else opts[key] = v;
    } else throw new Error(`未知参数：${a}`);
  }
  return opts;
}

export function helpText() {
  return [
    "用法：node scripts/visual_check.mjs [选项]",
    "  --url URL        目标页面（默认 http://127.0.0.1:5173/）",
    "  --out PATH       截图输出路径（默认 docs/evidence/visual-check.png）",
    "  --width N        视口宽度（默认 1440）",
    "  --height N       视口高度（默认 900）",
    "  --wait MS        渲染等待毫秒（默认 7000）",
    "  --self-test      仅校验参数解析与运行环境，不启动浏览器",
    "  --help           显示本帮助",
    "退出码 0 = 通过；1 = 渲染/控制台断言失败或环境错误。",
  ].join("\n");
}

async function verify(opts) {
  if (typeof WebSocket === "undefined") throw new Error("需要 Node >= 22（内置 WebSocket）");
  const chrome = process.env.CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
  const port = 9333;
  const profile = join(process.env.TEMP || "/tmp", "ecom-visual-check");
  const proc = spawn(chrome, [
    "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
    `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "about:blank",
  ], { stdio: "ignore" });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let target;
  for (let i = 0; i < 40; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      target = list.find((t) => t.type === "page");
      if (target) break;
    } catch {}
    await sleep(250);
  }
  if (!target) { proc.kill(); throw new Error("Chrome CDP 未就绪"); }

  const ws = new WebSocket(target.webSocketDebuggerUrl);
  const pending = new Map();
  const errors = [];
  let seq = 0;
  const send = (method, params = {}) => new Promise((resolve) => {
    const id = ++seq;
    pending.set(id, resolve);
    ws.send(JSON.stringify({ id, method, params }));
  });
  const isFavicon = (url = "") => url.includes("favicon.ico");

  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg.result); pending.delete(msg.id); }
    if (msg.method === "Runtime.exceptionThrown") errors.push("JS 异常：" + (msg.params.exceptionDetails?.text || ""));
    if (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error")
      errors.push("console.error：" + msg.params.args.map((a) => a.value ?? a.description ?? "").join(" "));
    if (msg.method === "Log.entryAdded" && msg.params.entry.level === "error" && !isFavicon(msg.params.entry.url))
      errors.push("log：" + msg.params.entry.text);
    if (msg.method === "Network.responseReceived" && msg.params.response.status >= 400 && !isFavicon(msg.params.response.url))
      errors.push(`HTTP ${msg.params.response.status}：${msg.params.response.url}`);
  };
  await new Promise((r) => (ws.onopen = r));
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Log.enable");
  await send("Network.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: opts.width, height: opts.height, deviceScaleFactor: 1, mobile: false });
  // 清理上次验证留下的旧 token（服务端密钥/套餐版本变更后会造成 401 假失败）
  await send("Storage.clearDataForOrigin", {
    origin: new URL(opts.url).origin,
    storageTypes: "local_storage",
  });
  await send("Page.navigate", { url: opts.url });
  await sleep(opts.wait);

  const expr = `JSON.stringify({
    title: document.title,
    rootChildren: document.getElementById('root')?.children.length ?? -1,
    tools: document.querySelectorAll('.tc-tool').length,
    hasBatchPanel: !!document.querySelector('.bc-tools'),
    hasLayerPanel: !!document.querySelector('.lp-list'),
    layerRows: document.querySelectorAll('.lp-row').length,
    text: (document.body.innerText || '').slice(0, 300),
    boxes: [...document.querySelectorAll('.app-header,.app-sider,.tc-tools,.app-content,.lp-list')].map(e => {
      const r = e.getBoundingClientRect();
      return { cls: String(e.className), w: Math.round(r.width), h: Math.round(r.height) };
    })
  })`;
  const evaluated = await send("Runtime.evaluate", { expression: expr, returnByValue: true });
  const render = JSON.parse(evaluated.result.value);
  const shot = await send("Page.captureScreenshot", { format: "png", fromSurface: true });
  mkdirSync(dirname(opts.out), { recursive: true });
  if (shot?.data) writeFileSync(opts.out, Buffer.from(shot.data, "base64"));

  const content = render.boxes.find(b => b.cls === 'app-content');
  // 窄屏（<=800）单列布局，内容区应接近满宽；宽屏双列布局允许侧栏占位。
  const layoutOk = content && (opts.width > 800 || content.w >= opts.width - 24);
  const pass = render.rootChildren > 0 && render.tools > 0 && render.hasBatchPanel
    && render.hasLayerPanel && render.layerRows >= 1 && layoutOk && errors.length === 0;
  console.log(JSON.stringify({ pass, render, errors, screenshot: opts.out }, null, 2));
  ws.close();
  proc.kill();
  if (!pass) process.exitCode = 1;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (e) {
    console.error(String(e.message));
    process.exit(2);
  }
  if (opts.help) console.log(helpText());
  else if (opts.selfTest) console.log("self-test OK: " + JSON.stringify(opts));
  else await verify(opts);
}
