import { test } from "node:test";
import assert from "node:assert/strict";
import { parseArgs, helpText } from "./visual_check.mjs";

test("默认参数", () => {
  const o = parseArgs([]);
  assert.equal(o.url, "http://127.0.0.1:5173/");
  assert.equal(o.width, 1440);
  assert.equal(o.height, 900);
  assert.equal(o.help, false);
});

test("自定义参数与短标志", () => {
  const o = parseArgs(["--url", "http://example.com/", "--out", "a/b.png", "--width", "375", "--height", "667", "--wait", "300", "--self-test"]);
  assert.equal(o.url, "http://example.com/");
  assert.equal(o.out, "a/b.png");
  assert.equal(o.width, 375);
  assert.equal(o.height, 667);
  assert.equal(o.wait, 300);
  assert.equal(o.selfTest, true);
});

test("非法参数抛错", () => {
  assert.throws(() => parseArgs(["--width", "0"]), /正整数/);
  assert.throws(() => parseArgs(["--unknown"]), /未知参数/);
});

test("--inject-token 可注入鉴权 JWT", () => {
  const o = parseArgs(["--inject-token", "abc.def"]);
  assert.equal(o.injectToken, "abc.def");
});

test("首页与工作台 URL 均可解析", () => {
  assert.equal(parseArgs(["--url", "http://127.0.0.1:5173/"]).url, "http://127.0.0.1:5173/");
  assert.equal(parseArgs(["--url", "http://127.0.0.1:5173/editor"]).url, "http://127.0.0.1:5173/editor");
});

test("帮助文本包含关键选项", () => {
  assert.match(helpText(), /--url/);
  assert.match(helpText(), /--out/);
  assert.match(helpText(), /--inject-token/);
});
