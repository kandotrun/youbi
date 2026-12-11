import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import app from "../src/index.js";
import { SKILL_MD } from "../src/skill.js";

describe("REST API endpoints", () => {
  it("sets open CORS headers and handles OPTIONS preflight", async () => {
    const res = await app.request("/v1/now", { method: "OPTIONS" });
    expect(res.status).toBe(204);
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe("*");
    expect(res.headers.get("Access-Control-Allow-Methods")).toContain("POST");
    expect(res.headers.get("Access-Control-Allow-Headers")).toContain("MCP-Protocol-Version");
  });

  it("serves Japanese HTML docs on GET / and JSON directory with Accept: application/json", async () => {
    const htmlRes = await app.request("/");
    expect(htmlRes.status).toBe(200);
    expect(htmlRes.headers.get("Content-Type")).toContain("text/html");
    const html = await htmlRes.text();
    expect(html).toContain("youbi.2-38.com");
    expect(html).toContain("orca bot tools add https://youbi.2-38.com/mcp");
    expect(html).toContain("claude mcp add");
    expect(html).toContain("SEP-2640");
    expect(html).toContain("npx skills add kandotrun/youbi");
    expect(html).toContain("/skill.md");
    expect(html).toContain("/.well-known/mcp.json");
    expect(html).toContain("agent-install-prompt");

    const jsonRes = await app.request("/", {
      headers: { Accept: "application/json" },
    });
    expect(jsonRes.status).toBe(200);
    const dir = (await jsonRes.json()) as {
      service: string;
      mcp: { endpoint: string; tools: string[] };
    };
    expect(dir.service).toBe("youbi.2-38.com");
    expect(dir.mcp.endpoint).toBe("https://youbi.2-38.com/mcp");
    expect(dir.mcp.tools).toHaveLength(6);
  });

  it("GET /health returns ok", async () => {
    const res = await app.request("/health");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, service: "youbi.2-38.com" });
  });

  it("GET /skill.md and GET /SKILL.md serve exact SKILL.md bytes with markdown headers", async () => {
    const diskPath = resolve(process.cwd(), "skills/youbi-mcp/SKILL.md");
    const diskUtf8 = readFileSync(diskPath, "utf8");
    const diskBuf = readFileSync(diskPath);

    expect(SKILL_MD).toBe(diskUtf8);
    expect(Buffer.from(SKILL_MD, "utf8").equals(diskBuf)).toBe(true);

    for (const path of ["/skill.md", "/SKILL.md"]) {
      const res = await app.request(path);
      expect(res.status).toBe(200);
      expect(res.headers.get("Content-Type")).toBe("text/markdown; charset=utf-8");
      expect(res.headers.get("Cache-Control")).toBe("public, max-age=3600, s-maxage=86400");
      const rawBuf = Buffer.from(await res.arrayBuffer());
      expect(rawBuf.equals(diskBuf)).toBe(true);
    }
  });

  it("GET /.well-known/mcp.json returns MCP & Skills discovery metadata", async () => {
    const res = await app.request("/.well-known/mcp.json");
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toContain("application/json");
    expect(res.headers.get("Cache-Control")).toBe("public, max-age=3600, s-maxage=86400");
    const body = await res.json();
    expect(body).toEqual({
      name: "youbi-mcp",
      description:
        "Japanese weekday, Japanese era (和暦), calendar, reverse weekday lookup, and weekday verification API & read-only Streamable HTTP MCP server.",
      endpoint: "https://youbi.2-38.com/mcp",
      transport: "streamable-http",
      auth: "none",
      readOnly: true,
      extensions: ["io.modelcontextprotocol/skills"],
      skills: [
        {
          name: "youbi-mcp",
          uri: "skill://youbi-mcp/SKILL.md",
          url: "https://youbi.2-38.com/skill.md",
        },
      ],
      repository: "https://github.com/kandotrun/youbi",
      tools: [
        "get_now_jst",
        "get_day_info",
        "verify_weekdays",
        "get_month_calendar",
        "get_date_range",
        "find_weekday",
      ],
    });
  });

  it("GET /v1/now returns JST & UTC timestamp with no-store cache", async () => {
    const res = await app.request("/v1/now");
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    const body = (await res.json()) as {
      jst: string;
      utc: string;
      timezone: string;
      weekdayJa: string;
    };
    expect(body.timezone).toBe("Asia/Tokyo");
    expect(body.jst).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+09:00$/);
    expect(body.utc).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
    expect(body.weekdayJa).toMatch(/^[日月火水木金土]$/);
  });

  it("GET /v1/day handles specific date (cached), default today (no-store), and invalid date (400)", async () => {
    const specific = await app.request("/v1/day?date=2019-05-01");
    expect(specific.status).toBe(200);
    expect(specific.headers.get("Cache-Control")).toBe(
      "public, max-age=86400, s-maxage=86400",
    );
    const info = (await specific.json()) as {
      weekdayJa: string;
      era: { label: string };
    };
    expect(info.weekdayJa).toBe("水");
    expect(info.era.label).toBe("令和元年");

    const today = await app.request("/v1/day");
    expect(today.status).toBe(200);
    expect(today.headers.get("Cache-Control")).toBe("no-store");

    const bad = await app.request("/v1/day?date=2026-02-29");
    expect(bad.status).toBe(400);
  });

  it("GET /v1/calendar/:year/:month returns JSON and plain text grid", async () => {
    const jsonRes = await app.request("/v1/calendar/2026/12");
    expect(jsonRes.status).toBe(200);
    const cal = (await jsonRes.json()) as { daysInMonth: number; days: unknown[] };
    expect(cal.daysInMonth).toBe(31);
    expect(cal.days).toHaveLength(31);

    const textRes = await app.request("/v1/calendar/2026/12?format=text");
    expect(textRes.status).toBe(200);
    expect(textRes.headers.get("Content-Type")).toContain("text/plain");
    const grid = await textRes.text();
    expect(grid).toContain("2026年12月 (令和8年)");
    expect(grid).toContain("日 月 火 水 木 金 土");

    const bad = await app.request("/v1/calendar/2026/13");
    expect(bad.status).toBe(400);
  });

  it("GET /v1/range returns range and enforces 366-day max", async () => {
    const res = await app.request("/v1/range?from=2026-12-11&to=2026-12-14");
    expect(res.status).toBe(200);
    const body = (await res.json()) as { count: number; days: Array<{ weekdayJa: string }> };
    expect(body.count).toBe(4);
    expect(body.days.map((d) => d.weekdayJa)).toEqual(["金", "土", "日", "月"]);

    const tooLong = await app.request("/v1/range?from=2025-01-01&to=2026-01-02");
    expect(tooLong.status).toBe(400);
  });

  it("GET /v1/find supports relative, nth, last, all-in-month, and 404 for missing 5th weekday", async () => {
    const rel = await app.request(
      "/v1/find?weekday=%E7%81%AB&from=2026-12-11&direction=next&includeFrom=false",
    );
    expect(rel.status).toBe(200);
    const relBody = (await rel.json()) as { offsetDays: number; result: { date: string } };
    expect(relBody.offsetDays).toBe(4);
    expect(relBody.result.date).toBe("2026-12-15");

    const lastFri = await app.request(
      "/v1/find?year=2026&month=12&weekday=%E9%87%91&nth=last",
    );
    expect(lastFri.status).toBe(200);
    const lastBody = (await lastFri.json()) as { result: { date: string } };
    expect(lastBody.result.date).toBe("2026-12-25");

    const allMon = await app.request("/v1/find?year=2026&month=12&weekday=%E6%9C%88");
    expect(allMon.status).toBe(200);
    const allBody = (await allMon.json()) as { count: number; results: unknown[] };
    expect(allBody.count).toBe(4);

    const missingFifth = await app.request(
      "/v1/find?year=2026&month=12&weekday=%E6%9C%88&nth=5",
    );
    expect(missingFifth.status).toBe(404);
    const missingBody = (await missingFifth.json()) as { found: boolean; result: null; error: string };
    expect(missingBody.found).toBe(false);
    expect(missingBody.result).toBeNull();
    expect(missingBody.error).toContain("第5月曜日");
  });

  it("GET & POST /v1/verify detect wrong weekdays and suggest corrections", async () => {
    const getRes = await app.request(
      "/v1/verify?items=2026-12-14(%E7%81%AB),2026-12-27(%E6%97%A5)",
    );
    expect(getRes.status).toBe(200);
    const getBody = (await getRes.json()) as {
      allValid: boolean;
      invalidCount: number;
      results: Array<{ corrected: string; valid: boolean }>;
    };
    expect(getBody.allValid).toBe(false);
    expect(getBody.invalidCount).toBe(1);
    expect(getBody.results[0]?.corrected).toBe("2026-12-14(月)");
    expect(getBody.results[1]?.valid).toBe(true);

    const postRes = await app.request("/v1/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: "12/14(火)と12/27(日)に予定あり",
        defaultYear: 2026,
      }),
    });
    expect(postRes.status).toBe(200);
    const postBody = (await postRes.json()) as {
      allValid: boolean;
      checkedCount: number;
      invalidCount: number;
      correctedText: string;
    };
    expect(postBody.allValid).toBe(false);
    expect(postBody.checkedCount).toBe(2);
    expect(postBody.invalidCount).toBe(1);
    expect(postBody.correctedText).toBe("12/14(月)と12/27(日)に予定あり");

    const badJson = await app.request("/v1/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{bad json",
    });
    expect(badJson.status).toBe(400);
  });
});
