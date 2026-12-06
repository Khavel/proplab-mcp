import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const entryPoint = fileURLToPath(new URL("../dist/index.js", import.meta.url));
const statusTool = "proplab_system_status";
const healthPath = "/api/v1/health";
const freshnessPath = "/api/v1/data/freshness";
const bearer = "fixture-bearer";
const dataKey = "fixture-scoped-data-key";
const publicHealth = { status: "healthy" };
const sourceFreshness = { data: { oddsUpdatedAt: "2026-11-22T16:00:00Z" }, meta: {} };

async function withMcp({ key = "", freshnessCode = 200 } = {}, execute) {
  const requests = [];
  const upstream = createServer((req, res) => {
    const path = new URL(req.url, "http://localhost").pathname;
    requests.push({ path, authorization: req.headers.authorization, dataKey: req.headers["x-api-key"] });
    res.setHeader("Content-Type", "application/json");
    if (path === healthPath) {
      res.end(JSON.stringify(publicHealth));
    } else if (path === freshnessPath && freshnessCode === 307) {
      res.writeHead(307, { Location: "/redirect-target" }).end();
    } else if (path === freshnessPath) {
      res.writeHead(freshnessCode).end(JSON.stringify(sourceFreshness));
    } else if (path === "/api/v1/backtest/summary") {
      res.end(JSON.stringify({ totalPicks: 3 }));
    } else {
      res.writeHead(401).end("{}");
    }
  });
  upstream.listen(0, "127.0.0.1");
  await once(upstream, "listening");
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [entryPoint],
    stderr: "pipe",
    env: {
      PROPLAB_API_URL: `http://127.0.0.1:${upstream.address().port}`,
      PROPLAB_API_KEY: bearer,
      PROPLAB_DATA_API_KEY: key,
    },
  });
  const client = new Client({ name: "npl148-test", version: "1" });
  try {
    await client.connect(transport);
    const callTool = async (name) => {
      const result = await client.callTool({ name, arguments: {} });
      assert.equal(result.isError ?? false, false);
      return JSON.parse(result.content[0].text);
    };
    await execute({ requests, callTool });
  } finally {
    await client.close();
    upstream.closeAllConnections();
    await new Promise((resolve) => upstream.close(resolve));
  }
}

test("without a data key system status only requests public health", async () => {
  await withMcp({}, async ({ callTool, requests }) => {
    const status = await callTool(statusTool);
    assert.deepEqual(status.health, publicHealth);
    assert.deepEqual(status.freshness, { status: "not_configured" });
    assert.deepEqual(requests, [{ path: healthPath, authorization: undefined, dataKey: undefined }]);
  });
});

test("the data key is only used for freshness while backtest keeps its bearer", async () => {
  await withMcp({ key: dataKey }, async ({ callTool, requests }) => {
    const status = await callTool(statusTool);
    assert.deepEqual(status, { health: publicHealth, freshness: sourceFreshness });
    assert.deepEqual(await callTool("proplab_backtest_summary"), { totalPicks: 3 });
    assert.equal(requests.length, 3);
    const byPath = new Map(requests.map((request) => [request.path, request]));
    assert.deepEqual(byPath.get(healthPath), { path: healthPath, authorization: undefined, dataKey: undefined });
    assert.deepEqual(byPath.get(freshnessPath), { path: freshnessPath, authorization: undefined, dataKey });
    assert.deepEqual(byPath.get("/api/v1/backtest/summary"), {
      path: "/api/v1/backtest/summary", authorization: "Bearer fixture-bearer", dataKey: undefined,
    });
  });
});

test("a data authorization error preserves health", async () => {
  await withMcp({ key: dataKey, freshnessCode: 403 }, async ({ callTool, requests }) => {
    const status = await callTool(statusTool);
    assert.deepEqual(status.health, publicHealth);
    assert.match(status.freshness.error, /^API 403/);
    assert.equal(requests.some(({ path }) => path === freshnessPath), true);
  });
});

test("freshness does not follow redirects carrying a data key", async () => {
  await withMcp({ key: dataKey, freshnessCode: 307 }, async ({ callTool, requests }) => {
    const status = await callTool(statusTool);
    assert.deepEqual(status.health, publicHealth);
    assert.equal(typeof status.freshness.error, "string");
    assert.equal(requests.length, 2);
    assert.equal(requests.some(({ path }) => path === freshnessPath), true);
    assert.equal(requests.some(({ path }) => path === "/redirect-target"), false);
  });
});
