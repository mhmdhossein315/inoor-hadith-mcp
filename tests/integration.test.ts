import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import path from "node:path";
import { describe, it } from "node:test";
import { InoorHadithClient } from "../dist/client.js";

describe("InoorHadithClient live API", () => {
  const client = new InoorHadithClient({ timeoutMs: 20_000 });

  it("fetches statistics and daily hadith", async () => {
    const [stats, daily] = await Promise.all([client.getStatistics(), client.getDailyHadith()]);
    assert.ok(stats.countHadith > 300_000);
    assert.ok(stats.countBook >= 190);
    assert.ok(daily && daily.hadithId > 0);
  });

  it("searches hadiths with bookList and qaelList filters and in translations", async () => {
    const res = await client.searchHadith({
      text: "العلم",
      bookList: [1348],
      qaelList: [{ qaelId: 6, roleId: [2, 3] }],
      pageNumber: 1,
      pageSize: 2,
    });
    assert.ok(res.hadithCount > 0);
    assert.ok(res.resultList.length > 0);

    const trRes = await client.searchHadith({
      text: "نماز",
      searchIn: "translate",
      pageNumber: 1,
      pageSize: 2,
    });
    assert.ok(trRes.translateCount > 0);
    assert.ok(trRes.resultList.length > 0);
  });

  it("fetches full hadith 105049 with translations, explanations, rijal, and TOC", async () => {
    const [hadith, translations, explanations, rijal, toc] = await Promise.all([
      client.getHadithById(105049),
      client.getTranslations(105049),
      client.getExplanations(105049),
      client.getRijal(105049),
      client.getTocBySource(1348),
    ]);
    assert.ok(hadith && hadith.hadithId === 105049);
    assert.ok(translations.length >= 1);
    assert.ok(explanations.length >= 1);
    assert.ok(rijal?.sanadList && rijal.sanadList.length >= 1);
    assert.ok(toc.length >= 1);
  });

  it("fetches autocomplete suggestions", async () => {
    const items = await client.getAutoComplete("طلب العلم", 5);
    assert.ok(items.length >= 1);
  });
});

describe("MCP stdio protocol end-to-end", () => {
  it("lists 11 tools, 3 resources, 2 prompts and executes tools cleanly", async () => {
    const distEntry = path.resolve(import.meta.dirname, "..", "dist", "index.js");
    const child = spawn(process.execPath, [distEntry], {
      stdio: ["pipe", "pipe", "pipe"],
    });

    let stdoutBuffer = "";
    const pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();

    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      stdoutBuffer += chunk;
      const lines = stdoutBuffer.split(/\r?\n/);
      stdoutBuffer = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.trim()) continue;
        const msg = JSON.parse(line) as { id?: number; error?: { message: string }; result?: unknown };
        if (msg.id !== undefined && pending.has(msg.id)) {
          const p = pending.get(msg.id)!;
          pending.delete(msg.id);
          if (msg.error) p.reject(new Error(msg.error.message));
          else p.resolve(msg.result);
        }
      }
    });

    let nextId = 1;
    const rpc = (method: string, params?: unknown) =>
      new Promise<any>((resolve, reject) => {
        const id = nextId++;
        pending.set(id, { resolve, reject });
        child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
      });

    try {
      const initRes = await rpc("initialize", {
        protocolVersion: "2024-11-05",
        capabilities: {},
        clientInfo: { name: "test-client", version: "1.0.0" },
      });
      assert.equal(initRes.serverInfo.name, "inoor-hadith-mcp");

      child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");

      const toolsRes = await rpc("tools/list");
      assert.equal(toolsRes.tools.length, 11);

      const resourcesRes = await rpc("resources/list");
      assert.equal(resourcesRes.resources.length, 3);

      const promptsRes = await rpc("prompts/list");
      assert.equal(promptsRes.prompts.length, 2);

      const dailyRes = await rpc("tools/call", {
        name: "get_daily_hadith_and_stats",
        arguments: {},
      });
      assert.ok(!dailyRes.isError);
      assert.ok(dailyRes.content[0].text.includes("تعداد کل احادیث"));

      const hadithRes = await rpc("tools/call", {
        name: "get_hadith",
        arguments: {
          hadith_id: 105049,
          include_translations: true,
          include_rijal: true,
        },
      });
      assert.ok(!hadithRes.isError);
      const txt: string = hadithRes.content[0].text;
      assert.ok(txt.includes("105049"));
      assert.ok(txt.includes("ترجمه‌ها"));
      assert.ok(txt.includes("بررسی سندی و رجالی"));

      const searchRes = await rpc("tools/call", {
        name: "search_hadith",
        arguments: {
          query: "نساء قريش",
          book: 1348,
          page_size: 3,
        },
      });
      assert.ok(!searchRes.isError);
      const searchTxt: string = searchRes.content[0].text;
      assert.ok(searchTxt.includes("قُرَيْشٍ") || searchTxt.includes("قريش"));
      assert.ok(!searchTxt.includes("- متن: \n"));
    } finally {
      child.kill();
    }
  });
});
