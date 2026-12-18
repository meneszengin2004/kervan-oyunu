import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { escapeHtml } from "./html.ts";

test("escapeHtml escapes HTML syntax and attribute delimiters", () => {
  const payload = `<script>alert('xss')</script><img src=x onerror="alert(1)"> & more`;
  const escaped = escapeHtml(payload);
  assert.equal(
    escaped,
    "&lt;script&gt;alert(&#39;xss&#39;)&lt;/script&gt;&lt;img src=x onerror=&quot;alert(1)&quot;&gt; &amp; more",
  );
  assert.ok(!escaped.includes("<"));
  assert.ok(!escaped.includes(">"));
  assert.ok(!escaped.includes('"'));
  assert.ok(!escaped.includes("'"));
});

test("escapeHtml handles nullish and primitive values safely", () => {
  assert.equal(escapeHtml(null), "");
  assert.equal(escapeHtml(undefined), "");
  assert.equal(escapeHtml(1229), "1229");
  assert.equal(escapeHtml(false), "false");
});

test("game templates contain no inline HTML event handler attributes", () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
  const gameDir = path.join(root, "src/game");
  const files = fs.readdirSync(gameDir).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts"));
  const inlineHandlerRe = /\bon(click|change|input|submit|keydown|keyup|toggle|blur)\s*=/i;
  for (const file of files) {
    const content = fs.readFileSync(path.join(gameDir, file), "utf8");
    assert.equal(
      inlineHandlerRe.test(content),
      false,
      `${file} should not contain inline HTML event handlers`,
    );
  }
});
