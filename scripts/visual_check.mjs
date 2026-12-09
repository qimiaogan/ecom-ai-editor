/**
 * 真机视觉验证：用 Chrome CDP 打开页面，检查真实渲染 DOM / 尺寸 / 控制台错误并截图。
 * 用法：node scripts/visual_check.mjs --url http://127.0.0.1:5173/ --out docs/evidence/home.png
 * 需要 Node >= 22（内置 WebSocket）；Windows 可用 scripts/visual-check.ps1 自动选 Node。
 *
 * 任务 39：选择器与现存工作台 DOM 对齐（app-topbar / tool-rail / workspace / inspector），
 * 增加 Konva Stage、缩放条、模板库的运行时断言；校验真实 getBoundingClientRect 而非仅 HTTP 200。
 */
import { spawn } from "node:child_process";
import { writeFileSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export function parseArgs(argv) {
  const opts = {
    url: "http://127.0.0.1:5173/", out: join("docs", "evidence", "visual-check.png"),
    width: 1440, height: 900, wait: 7000, help: false, selfTest: false, injectToken: "", upload: "", mockAdmin: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--help" || a === "-h") opts.help = true;
    else if (a === "--self-test") opts.selfTest = true;
    else if (a === "--mock-admin") opts.mockAdmin = true;
    else if (["--url", "--out", "--width", "--height", "--wait", "--inject-token", "--upload"].includes(a)) {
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
    "  --inject-token T 在导航前注入 JWT（验证需鉴权路由）",
    "  --upload PATH    导航后向文件输入上传图片（验证 Konva 画布真实渲染）",
    "  --mock-admin     拦截 /auth/me 与 /admin/* 返回 stub（验证管理页 UI 布局，权限链路另由单测覆盖）",
    "  --self-test      仅校验参数解析与运行环境，不启动浏览器",
    "  --help           显示本帮助",
    "退出码 0 = 通过；1 = 渲染/控制台断言失败或环境错误。",
  ].join("\n");
}

async function verify(opts) {
  if (typeof WebSocket === "undefined") throw new Error("需要 Node >= 22（内置 WebSocket）");
  const chrome = process.env.CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
  const port = 9333;
  const profile = join(process.env.TEMP || "/tmp", `ecom-visual-check-${process.pid}`);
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
    } catch { }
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
    if (msg.method === "Fetch.requestPaused" && opts.mockAdmin) {
      const u = msg.params.request.url;
      let body = "{}";
      if (u.includes("/api/auth/me")) body = JSON.stringify({ username: "admin", is_admin: true });
      else if (u.includes("/api/admin/")) body = JSON.stringify({ items: [] });
      void send("Fetch.fulfillRequest", {
        requestId: msg.params.requestId, responseCode: 200,
        responseHeaders: [{ name: "Content-Type", value: "application/json" }],
        body: Buffer.from(body).toString("base64"),
      });
    }
  };
  await new Promise((r) => (ws.onopen = r));
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Log.enable");
  await send("Network.enable");
  await send("Emulation.setDeviceMetricsOverride", {
    width: opts.width, height: opts.height, deviceScaleFactor: 1, mobile: false,
  });
  await send("Storage.clearDataForOrigin", {
    origin: new URL(opts.url).origin, storageTypes: "local_storage",
  });
  if (opts.injectToken) {
    // 必须在目标 origin 的文档创建时注入：about:blank 下写 localStorage 会写到错误 origin。
    await send("Page.addScriptToEvaluateOnNewDocument", {
      source: `try{localStorage.setItem('token', ${JSON.stringify(opts.injectToken)})}catch(e){}`,
    });
  }
  if (opts.mockAdmin) {
    await send("Fetch.enable", { patterns: [
      { urlPattern: "*/api/auth/me", requestStage: "Request" },
      { urlPattern: "*/api/admin/*", requestStage: "Request" },
    ] });
  }
  await send("Page.navigate", { url: opts.url });
  await sleep(opts.wait);
  if (opts.upload) {
    await send("DOM.enable");
    const doc = await send("DOM.getDocument");
    const input = await send("DOM.querySelector", {
      nodeId: doc.root.nodeId, selector: 'input[data-testid="upload-input"]',
    });
    if (!input?.nodeId) throw new Error("页面缺少上传输入框，无法执行 --upload");
    await send("DOM.setFileInputFiles", { files: [resolve(opts.upload)], nodeId: input.nodeId });
    await sleep(Math.min(opts.wait, 3000));
  }

  const expr = `JSON.stringify({
    title: document.title,
    rootChildren: document.getElementById('root')?.children.length ?? -1,
    tools: document.querySelectorAll('.tc-tool').length,
    templates: document.querySelectorAll('.tpl-card').length,
    hasBatchPanel: !!document.querySelector('.bc-tools'),
    hasLayerPanel: !!document.querySelector('.lp-list'),
    layerRows: document.querySelectorAll('.lp-row').length,
    layerEmpty: !!document.querySelector('[data-testid="layer-panel-empty"]'),
    layerThumbs: document.querySelectorAll('.lp-thumb').length,
    konvaCanvas: document.querySelectorAll('.konva-host canvas').length,
    hasZoomBar: !!document.querySelector('.zoom-bar'),
    templateReference: !!document.querySelector('[data-testid="template-reference"]'),
    templateRefLargeImage: (document.querySelector('[data-testid="template-reference"] img')?.getAttribute('src')||'').endsWith('.png'),
    homePage: !!document.querySelector('.home-page'),
    homeStartRetouch: !!document.querySelector('[data-testid="home-start-retouch"]'),
    sponsorBanner: !!document.querySelector('[data-testid="sponsor-banner"]'),
    providerSettings: !!document.querySelector('[data-testid="provider-settings"]'),
    paidText: /套餐|剩余|升级|\bPro\b/.test(document.body.innerText || ''),
    homeNavCount: document.querySelectorAll('[data-testid="home-sidebar"] a').length,
    hasUploadZone: !!document.querySelector('[data-testid="home-upload-zone"]'),
    toolGroups: document.querySelectorAll('.hp-tool-group').length,
    sponsorInFooter: !!document.querySelector('.home-footer [data-testid="sponsor-banner"]'),
    realImageCount: [...document.querySelectorAll('.hp-template-card img')].filter(i => {
      const src = i.getAttribute('src') || '';
      return src.includes('/api/cms/assets/') || (src.includes('/templates-real/thumbs/') && src.endsWith('.webp'));
    }).length,
    toolCards: document.querySelectorAll('.hp-tool-card').length,
    toolTones: [...document.querySelectorAll('.hp-tool-card')].map(c => c.getAttribute('data-tone')),
    toolSubtitles: document.querySelectorAll('.hp-tool-card .hp-tool-subtitle').length,
    navIcons: document.querySelectorAll('[data-testid="home-sidebar"] a .nav-icon').length,
    activeNavIconColor: (() => {
      const el = document.querySelector('[data-testid="home-sidebar"] a.active .nav-icon');
      return el ? getComputedStyle(el).backgroundColor : '';
    })(),
    brandMark: document.querySelector('[data-testid="brand-mark"]')?.getAttribute('src') || '',
    heroVisual: !!document.querySelector('[data-testid="hero-visual"]'),
    templateCards: document.querySelectorAll('.hp-template-card').length,
    firstRowCards: (() => {
      const cards = [...document.querySelectorAll('.hp-template-card')];
      if (!cards.length) return 0;
      const top = Math.round(cards[0].getBoundingClientRect().top);
      return cards.filter(c => Math.abs(Math.round(c.getBoundingClientRect().top) - top) < 4).length;
    })(),
    cardWidth: Math.round(document.querySelector('.hp-template-card')?.getBoundingClientRect().width || 0),
    loadedTemplateImages: [...document.querySelectorAll('.hp-template-card img')].filter(i => i.complete && i.naturalWidth > 0).length,
    hasAuthUser: !!document.querySelector('[data-testid="topbar-user"]'),
    hasAuthLogin: !!document.querySelector('[data-testid="topbar-login"][href="/auth"]'),
    hasAdminEntry: !!document.querySelector('[data-testid="home-admin-entry"]'),
    adminPage: !!document.querySelector('.admin-page'),
    libraryPage: !!document.querySelector('.library-page'),
    libraryNavItems: document.querySelectorAll('.lib-nav a').length,
    libraryErrorVisible: !!document.querySelector('[data-testid="library-error"]'),
    adminTabs: document.querySelectorAll('.admin-nav button').length,
    adminTables: document.querySelectorAll('.admin-table').length,
    adminError: !!document.querySelector('[data-testid="admin-error"]'),
    hasRailTabs: document.querySelectorAll('.rail-tabs [role=tab]').length,
    innerWidth: window.innerWidth,
    scrollWidth: document.documentElement.scrollWidth,
    overflowers: [...document.querySelectorAll('body *')].filter(e => {
      const r = e.getBoundingClientRect();
      return r.right > window.innerWidth + 2 && r.width > 0;
    }).slice(0, 8).map(e => ({ tag: e.tagName, cls: String(e.className).slice(0, 60), right: Math.round(e.getBoundingClientRect().right) })),
    text: (document.body.innerText || '').slice(0, 300),
    boxes: [...document.querySelectorAll('.app-topbar,.tool-rail,.workspace,.inspector,.tc-tools,.canvas-compare,.lp-list,.zoom-bar,.home-main,.hp-template-card,.admin-nav,.admin-main,.admin-table,.lib-nav,.lib-main')].map(e => {
      const r = e.getBoundingClientRect();
      return { cls: String(e.className).split(' ')[0], w: Math.round(r.width), h: Math.round(r.height) };
    })
  })`;
  const evaluated = await send("Runtime.evaluate", { expression: expr, returnByValue: true });
  const render = JSON.parse(evaluated.result.value);
  const shot = await send("Page.captureScreenshot", { format: "png", fromSurface: true });
  mkdirSync(dirname(opts.out), { recursive: true });
  if (shot?.data) writeFileSync(opts.out, Buffer.from(shot.data, "base64"));

  const box = (cls) => render.boxes.find((b) => b.cls === cls);
  const home = render.homePage;
  const admin = render.adminPage;
  const library = render.libraryPage;
  const editor = !home && !admin && !library && (opts.url.includes("editor") || Boolean(opts.upload));
  const hasBox = (cls, minW, minH) => {
    const b = box(cls);
    return !!b && b.w >= minW && b.h >= minH;
  };
  const homeLayoutOk = hasBox("home-main", 300, 150) && hasBox("hp-template-card", 120, 120);
  const editorLayoutOk = hasBox("tool-rail", 120, 100) && hasBox("workspace", 300, 150)
    && hasBox("inspector", 120, 100)
    && (opts.width > 800 || hasBox("workspace", opts.width - 40, 150));
  const adminLayoutOk = hasBox("admin-nav", 120, 100) && hasBox("admin-main", 300, 150);
  const libNavBox = box("lib-nav");
  const libLayoutOk = hasBox("lib-main", 300, 150) && (opts.width > 900
    ? hasBox("lib-nav", 120, 100)
    : hasBox("lib-nav", opts.width - 40, 40) && !!libNavBox && libNavBox.h <= 100);
  const layoutOk = render.scrollWidth <= render.innerWidth + 2
    && (home ? homeLayoutOk : admin ? adminLayoutOk : library ? libLayoutOk : editorLayoutOk);
  const homeOk = render.templateCards >= 12
    && (opts.width < 1440 || render.firstRowCards === 4)
    && render.loadedTemplateImages >= render.firstRowCards
    && render.realImageCount === render.templateCards
    && render.homeNavCount === 5 && render.toolCards === 6 && render.toolGroups === 0
    && render.toolSubtitles === 6 && render.navIcons === 5
    && render.activeNavIconColor === "rgb(22, 100, 255)"
    && new Set(render.toolTones).size === 6
    && render.brandMark === '/icons/brand.svg' && render.heroVisual
    && render.hasUploadZone && render.homeStartRetouch
    && render.sponsorBanner && render.sponsorInFooter;
  const wantsTemplate = opts.url.includes("template=");
  const editorOk = render.tools > 0 && render.hasBatchPanel && render.hasLayerPanel
    && (render.layerRows >= 1 || render.layerEmpty) && render.hasRailTabs
    && render.konvaCanvas > 0 && render.hasZoomBar
    && render.providerSettings && render.sponsorBanner
    && (!wantsTemplate || (render.templateReference && render.templateRefLargeImage));
  const adminOk = render.adminTabs === 3 && render.adminTables >= 1 && !render.adminError;
  const libOk = render.libraryNavItems === 5 && !render.libraryErrorVisible;
  const pass = render.rootChildren > 0 && layoutOk && errors.length === 0
    && !render.paidText
    && (home ? homeOk : admin ? adminOk : library ? libOk : editorOk)
    && (!editor || render.hasAuthUser);

  console.log(JSON.stringify({ pass, editor, render, errors, screenshot: opts.out }, null, 2));
  ws.close();
  proc.kill();
  setTimeout(() => { try { rmSync(profile, { recursive: true, force: true }); } catch { } }, 500).unref();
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
