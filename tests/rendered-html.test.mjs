import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

async function render() {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);

  return worker.fetch(
    new Request("http://localhost/", {
      headers: { accept: "text/html" },
    }),
    {
      ASSETS: {
        fetch: async () => new Response("Not found", { status: 404 }),
      },
    },
    {
      waitUntil() {},
      passThroughOnException() {},
    },
  );
}

test("server-renders the complete wheel experience", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  assert.match(html, /<title>Spin the Wheel<\/title>/i);
  assert.match(html, /Add your choices and spin\./);
  assert.match(html, /aria-label="Spin the wheel"/);
  assert.match(html, /Normal/);
  assert.match(html, /Elimination/);
  assert.match(html, /Order/);
  assert.match(html, /Paste list/);
  assert.match(html, /Spin history/);
  assert.match(html, /Private by design\. Choices stay on your device\./);
  assert.doesNotMatch(html, /codex-preview|react-loading-skeleton|Secret Settings/);
});

test("keeps owner variations out of the spectator interface", async () => {
  const [component, css, packageJson] = await Promise.all([
    readFile(new URL("../app/WheelStudio.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
    readFile(new URL("../package.json", import.meta.url), "utf8"),
  ]);

  assert.match(component, /event\.altKey && event\.shiftKey/);
  assert.match(component, /event\.code === "KeyS"/);
  assert.doesNotMatch(component, /event\.key\.toLowerCase\(\) === "s"/);
  assert.match(component, /clickCount\.current >= 5/);
  assert.match(component, /setTimeout\(\(\) => setOwnerOpen\(true\), 1200\)/);
  assert.match(component, /className="sr-only"/);
  assert.match(component, /type RigMode = "random" \| "forced" \| "weighted"/);
  assert.match(css, /\.sr-only\s*\{/);
  assert.match(css, /clip:\s*rect\(0, 0, 0, 0\)/);
  assert.doesNotMatch(packageJson, /react-loading-skeleton/);
});
