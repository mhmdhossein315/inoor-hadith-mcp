import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { describe, it } from "node:test";
import { startHttpServer } from "../dist/http.js";
import worker from "../dist/worker.js";

describe("Streamable HTTP Worker entrypoint", () => {
  it("handles GET /health, OPTIONS /mcp, 405 on GET /mcp, and POST /mcp initialize + tools/list", async () => {
    const healthRes = await worker.fetch(new Request("https://example.workers.dev/health"));
    assert.equal(healthRes.status, 200);
    const healthJson = (await healthRes.json()) as { status: string; endpoint: string };
    assert.equal(healthJson.status, "ok");
    assert.equal(healthJson.endpoint, "/mcp");
    assert.equal(healthRes.headers.get("access-control-allow-origin"), "*");

    const optRes = await worker.fetch(new Request("https://example.workers.dev/mcp", { method: "OPTIONS" }));
    assert.equal(optRes.status, 204);

    const getMcpRes = await worker.fetch(new Request("https://example.workers.dev/mcp", { method: "GET" }));
    assert.equal(getMcpRes.status, 405);

    const initRes = await worker.fetch(
      new Request("https://example.workers.dev/mcp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "initialize",
          params: {
            protocolVersion: "2024-11-05",
            capabilities: {},
            clientInfo: { name: "http-test", version: "1.0.0" },
          },
        }),
      })
    );
    assert.equal(initRes.status, 200);
    const initJson = (await initRes.json()) as { result: { serverInfo: { name: string } } };
    assert.equal(initJson.result.serverInfo.name, "inoor-hadith-mcp");

    const listRes = await worker.fetch(
      new Request("https://example.workers.dev/mcp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 2,
          method: "tools/list",
        }),
      })
    );
    assert.equal(listRes.status, 200);
    const listJson = (await listRes.json()) as { result: { tools: Array<{ name: string }> } };
    assert.equal(listJson.result.tools.length, 11);

    const callRes = await worker.fetch(
      new Request("https://example.workers.dev/mcp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 3,
          method: "tools/call",
          params: { name: "get_daily_hadith_and_stats", arguments: {} },
        }),
      })
    );
    assert.equal(callRes.status, 200);
    const callJson = (await callRes.json()) as { result: { isError?: boolean; content: Array<{ text: string }> } };
    assert.ok(!callJson.result.isError);
    assert.ok(callJson.result.content[0].text.includes("تعداد کل احادیث"));
  });
});

describe("Streamable HTTP Node server", () => {
  it("serves /health and POST /mcp over real local HTTP", async () => {
    const srv = await startHttpServer(0, "127.0.0.1");
    const addr = srv.address() as AddressInfo;
    const base = `http://127.0.0.1:${addr.port}`;

    try {
      const h = await fetch(`${base}/health`);
      assert.equal(h.status, 200);

      const listRes = await fetch(`${base}/mcp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
      });
      assert.equal(listRes.status, 200);
      const listJson = (await listRes.json()) as { result: { tools: Array<{ name: string }> } };
      assert.equal(listJson.result.tools.length, 11);
    } finally {
      await new Promise<void>((resolve) => srv.close(() => resolve()));
    }
  });
});
