import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import app from "../src/index.js";
import { SKILL_MD } from "../src/skill.js";

async function mcpPost(payload: unknown, headers: Record<string, string> = {}) {
  return app.request("/mcp", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...headers,
    },
    body: JSON.stringify(payload),
  });
}

describe("Streamable HTTP MCP server (/mcp)", () => {
  it("negotiates protocol versions on initialize", async () => {
    for (const version of ["2024-11-05", "2025-03-26", "2025-06-18"]) {
      const res = await mcpPost({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: version,
          capabilities: {},
          clientInfo: { name: "test-client", version: "0.1.0" },
        },
      });
      expect(res.status).toBe(200);
      expect(res.headers.get("MCP-Protocol-Version")).toBe(version);
      const body = (await res.json()) as {
        result: {
          protocolVersion: string;
          serverInfo: { name: string };
          capabilities: {
            tools: Record<string, unknown>;
            resources: Record<string, unknown>;
            extensions: Record<string, unknown>;
          };
          instructions: string;
        };
      };
      expect(body.result.protocolVersion).toBe(version);
      expect(body.result.serverInfo.name).toBe("youbi");
      expect(body.result.capabilities).toEqual({
        tools: {},
        resources: {},
        extensions: {
          "io.modelcontextprotocol/skills": {},
        },
      });
      expect(body.result.instructions).not.toContain("\n");
      expect(body.result.instructions).toContain("skill://youbi-mcp/SKILL.md");
      expect(body.result.instructions).toContain("verify_weekdays");
    }

    const fallback = await mcpPost({
      jsonrpc: "2.0",
      id: 2,
      method: "initialize",
      params: { protocolVersion: "2099-01-01" },
    });
    const fallbackBody = (await fallback.json()) as {
      result: { protocolVersion: string };
    };
    expect(fallbackBody.result.protocolVersion).toBe("2025-03-26");
  });

  it("returns 202 for notifications/initialized and {} for ping", async () => {
    const notif = await mcpPost({
      jsonrpc: "2.0",
      method: "notifications/initialized",
    });
    expect(notif.status).toBe(202);
    expect(await notif.text()).toBe("");

    const ping = await mcpPost({
      jsonrpc: "2.0",
      id: "ping-1",
      method: "ping",
    });
    expect(ping.status).toBe(200);
    expect(await ping.json()).toEqual({
      jsonrpc: "2.0",
      id: "ping-1",
      result: {},
    });
  });

  it("lists all 6 read-only tools on tools/list with compact schema (<= 2100 chars)", async () => {
    const res = await mcpPost({
      jsonrpc: "2.0",
      id: 3,
      method: "tools/list",
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      result: {
        tools: Array<{
          name: string;
          annotations: {
            readOnlyHint: boolean;
            idempotentHint: boolean;
            openWorldHint: boolean;
          };
        }>;
      };
    };
    expect(body.result.tools.map((t) => t.name)).toEqual([
      "get_now_jst",
      "get_day_info",
      "verify_weekdays",
      "get_month_calendar",
      "get_date_range",
      "find_weekday",
    ]);
    for (const tool of body.result.tools) {
      expect(tool.annotations.readOnlyHint).toBe(true);
      expect(tool.annotations.idempotentHint).toBe(true);
      expect(tool.annotations.openWorldHint).toBe(false);
    }
    expect(JSON.stringify(body.result.tools).length).toBeLessThanOrEqual(2100);
  });

  it("executes all 6 tools via tools/call with compact outputs and no structuredContent", async () => {
    type ToolCallResponse = {
      result: {
        isError: boolean;
        content: Array<{ type: string; text: string }>;
        structuredContent?: unknown;
      };
    };

    // 1. get_now_jst
    const nowRes = await mcpPost({
      jsonrpc: "2.0",
      id: 10,
      method: "tools/call",
      params: { name: "get_now_jst", arguments: {} },
    });
    const nowBody = (await nowRes.json()) as ToolCallResponse;
    expect(nowBody.result.isError).toBe(false);
    expect(nowBody.result.structuredContent).toBeUndefined();
    const nowText = nowBody.result.content[0]!.text;
    expect(nowText).not.toContain("\n");
    const nowData = JSON.parse(nowText) as {
      jst: string;
      date: string;
      weekdayJa: string;
      weekdayShort: string;
      isWeekend: boolean;
      era: string | null;
    };
    expect(nowData.jst).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+09:00$/);
    expect(nowData.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(nowData.weekdayJa).toMatch(/^[日月火水木金土]$/);
    expect(nowData.weekdayShort).toMatch(/^(Sun|Mon|Tue|Wed|Thu|Fri|Sat)$/);
    expect(typeof nowData.isWeekend).toBe("boolean");
    expect(Object.keys(nowData)).toEqual([
      "jst",
      "date",
      "weekdayJa",
      "weekdayShort",
      "isWeekend",
      "era",
    ]);

    // 2. get_day_info
    const dayRes = await mcpPost({
      jsonrpc: "2.0",
      id: 11,
      method: "tools/call",
      params: { name: "get_day_info", arguments: { date: "2026-12-14" } },
    });
    const dayBody = (await dayRes.json()) as ToolCallResponse;
    expect(dayBody.result.isError).toBe(false);
    expect(dayBody.result.structuredContent).toBeUndefined();
    const dayText = dayBody.result.content[0]!.text;
    expect(dayText).not.toContain("\n");
    expect(JSON.parse(dayText)).toEqual({
      date: "2026-12-14",
      weekdayJa: "月",
      weekdayShort: "Mon",
      isWeekend: false,
      era: "令和8年",
      isoWeek: 51,
      isLeapYear: false,
    });

    // Era edge cases in get_day_info
    const reiwa1Res = await mcpPost({
      jsonrpc: "2.0",
      id: 111,
      method: "tools/call",
      params: { name: "get_day_info", arguments: { date: "2019-05-01" } },
    });
    const reiwa1Body = (await reiwa1Res.json()) as ToolCallResponse;
    expect(JSON.parse(reiwa1Body.result.content[0]!.text).era).toBe("令和元年");

    const preMeijiRes = await mcpPost({
      jsonrpc: "2.0",
      id: 112,
      method: "tools/call",
      params: { name: "get_day_info", arguments: { date: "1868-10-22" } },
    });
    const preMeijiBody = (await preMeijiRes.json()) as ToolCallResponse;
    expect(JSON.parse(preMeijiBody.result.content[0]!.text).era).toBeNull();

    // 3. verify_weekdays (with wrong weekday)
    const verifyRes = await mcpPost({
      jsonrpc: "2.0",
      id: 12,
      method: "tools/call",
      params: {
        name: "verify_weekdays",
        arguments: {
          text: "12/14(火)に会議、12/27(日)はイベント",
          default_year: 2026,
        },
      },
    });
    const verifyBody = (await verifyRes.json()) as ToolCallResponse;
    expect(verifyBody.result.isError).toBe(false);
    expect(verifyBody.result.structuredContent).toBeUndefined();
    const verifyText = verifyBody.result.content[0]!.text;
    expect(verifyText).not.toContain("\n");
    expect(JSON.parse(verifyText)).toEqual({
      allValid: false,
      checkedCount: 2,
      invalidCount: 1,
      results: [
        {
          match: "12/14(火)",
          date: "2026-12-14",
          expected: "火",
          actual: "月",
          valid: false,
          corrected: "12/14(月)",
        },
        {
          match: "12/27(日)",
          date: "2026-12-27",
          expected: "日",
          actual: "日",
          valid: true,
          corrected: "12/27(日)",
        },
      ],
      correctedText: "12/14(月)に会議、12/27(日)はイベント",
    });

    // verify_weekdays (all valid omits redundant correctedText)
    const verifyValidRes = await mcpPost({
      jsonrpc: "2.0",
      id: 121,
      method: "tools/call",
      params: {
        name: "verify_weekdays",
        arguments: {
          text: "12/14(月)に会議",
          default_year: 2026,
        },
      },
    });
    const verifyValidBody = (await verifyValidRes.json()) as ToolCallResponse;
    const verifyValidData = JSON.parse(verifyValidBody.result.content[0]!.text);
    expect(verifyValidData.allValid).toBe(true);
    expect(verifyValidData.correctedText).toBeUndefined();

    // verify_weekdays (invalid calendar date retains error field)
    const verifyErrRes = await mcpPost({
      jsonrpc: "2.0",
      id: 122,
      method: "tools/call",
      params: {
        name: "verify_weekdays",
        arguments: { items: ["2026-02-29(日)"] },
      },
    });
    const verifyErrBody = (await verifyErrRes.json()) as ToolCallResponse;
    const verifyErrData = JSON.parse(verifyErrBody.result.content[0]!.text);
    expect(verifyErrData.allValid).toBe(false);
    expect(verifyErrData.results[0].error).toContain("Invalid calendar date");

    // 4. get_month_calendar
    const calRes = await mcpPost({
      jsonrpc: "2.0",
      id: 13,
      method: "tools/call",
      params: { name: "get_month_calendar", arguments: { year: 2026, month: 12 } },
    });
    const calBody = (await calRes.json()) as ToolCallResponse;
    expect(calBody.result.isError).toBe(false);
    expect(calBody.result.structuredContent).toBeUndefined();
    const calText = calBody.result.content[0]!.text;
    expect(calText).toBe(
      [
        "2026-12 (令和8年 / 31日)",
        "W1: 1火 2水 3木 4金 5土",
        "W2: 6日 7月 8火 9水 10木 11金 12土",
        "W3: 13日 14月 15火 16水 17木 18金 19土",
        "W4: 20日 21月 22火 23水 24木 25金 26土",
        "W5: 27日 28月 29火 30水 31木",
      ].join("\n"),
    );
    expect(calText.length).toBeLessThan(300);

    // Month starting on Sunday (2026-02) and era transition month (1989-01)
    const febRes = await mcpPost({
      jsonrpc: "2.0",
      id: 131,
      method: "tools/call",
      params: { name: "get_month_calendar", arguments: { year: 2026, month: 2 } },
    });
    const febText = ((await febRes.json()) as ToolCallResponse).result.content[0]!.text;
    expect(febText).toContain("2026-02 (令和8年 / 28日)\nW1: 1日 2月");
    expect(febText).toContain("W4: 22日 23月 24火 25水 26木 27金 28土");

    const transRes = await mcpPost({
      jsonrpc: "2.0",
      id: 132,
      method: "tools/call",
      params: { name: "get_month_calendar", arguments: { year: 1989, month: 1 } },
    });
    const transText = ((await transRes.json()) as ToolCallResponse).result.content[0]!.text;
    expect(transText.startsWith("1989-01 (昭和64年→平成元年 / 31日)")).toBe(true);

    const preEraCalRes = await mcpPost({
      jsonrpc: "2.0",
      id: 133,
      method: "tools/call",
      params: { name: "get_month_calendar", arguments: { year: 1868, month: 10 } },
    });
    const preEraCalText = ((await preEraCalRes.json()) as ToolCallResponse).result.content[0]!.text;
    expect(preEraCalText.startsWith("1868-10 (23日〜明治元年 / 31日)")).toBe(true);

    // 5. get_date_range (short & 90-day range)
    const rangeRes = await mcpPost({
      jsonrpc: "2.0",
      id: 14,
      method: "tools/call",
      params: {
        name: "get_date_range",
        arguments: { from: "2026-12-11", to: "2026-12-13" },
      },
    });
    const rangeBody = (await rangeRes.json()) as ToolCallResponse;
    expect(rangeBody.result.isError).toBe(false);
    expect(rangeBody.result.structuredContent).toBeUndefined();
    expect(rangeBody.result.content[0]!.text).toBe(
      "2026-12-11..2026-12-13 (3日)\n2026-12: 11金 12土 13日",
    );

    const range90Res = await mcpPost({
      jsonrpc: "2.0",
      id: 141,
      method: "tools/call",
      params: {
        name: "get_date_range",
        arguments: { from: "2026-12-01", to: "2027-02-28" },
      },
    });
    const range90Text = ((await range90Res.json()) as ToolCallResponse).result.content[0]!.text;
    expect(range90Text).toContain("2026-12-01..2027-02-28 (90日)");
    expect(range90Text).toContain("2026-12: 1火 2水 3木 4金 5土 6日 7月");
    expect(range90Text).toContain("2027-01: 1金 2土 3日 4月 5火 6水 7木");
    expect(range90Text).toContain("2027-02: 1月 2火 3水 4木 5金 6土 7日");
    expect(range90Text.length).toBeLessThan(1200);

    // 6. find_weekday (nth, relative, month_all, not found)
    const findRes = await mcpPost({
      jsonrpc: "2.0",
      id: 15,
      method: "tools/call",
      params: {
        name: "find_weekday",
        arguments: { year: 2026, month: 12, weekday: "金", nth: "last" },
      },
    });
    const findBody = (await findRes.json()) as ToolCallResponse;
    expect(findBody.result.isError).toBe(false);
    expect(findBody.result.structuredContent).toBeUndefined();
    expect(findBody.result.content[0]!.text).not.toContain("\n");
    expect(JSON.parse(findBody.result.content[0]!.text)).toEqual({
      mode: "nth",
      found: true,
      result: {
        date: "2026-12-25",
        weekdayJa: "金",
        weekdayShort: "Fri",
        era: "令和8年",
      },
    });

    const findRelRes = await mcpPost({
      jsonrpc: "2.0",
      id: 151,
      method: "tools/call",
      params: {
        name: "find_weekday",
        arguments: { weekday: "火", from: "2026-12-11", direction: "next" },
      },
    });
    const findRelData = JSON.parse(
      ((await findRelRes.json()) as ToolCallResponse).result.content[0]!.text,
    );
    expect(findRelData).toEqual({
      mode: "relative",
      found: true,
      offsetDays: 4,
      result: {
        date: "2026-12-15",
        weekdayJa: "火",
        weekdayShort: "Tue",
        era: "令和8年",
      },
    });

    const findAllRes = await mcpPost({
      jsonrpc: "2.0",
      id: 152,
      method: "tools/call",
      params: {
        name: "find_weekday",
        arguments: { year: 2026, month: 12, weekday: "火" },
      },
    });
    const findAllData = JSON.parse(
      ((await findAllRes.json()) as ToolCallResponse).result.content[0]!.text,
    );
    expect(findAllData).toEqual({
      mode: "month_all",
      found: true,
      weekdayJa: "火",
      weekdayShort: "Tue",
      era: "令和8年",
      count: 5,
      dates: [
        "2026-12-01",
        "2026-12-08",
        "2026-12-15",
        "2026-12-22",
        "2026-12-29",
      ],
    });

    const findMissingRes = await mcpPost({
      jsonrpc: "2.0",
      id: 153,
      method: "tools/call",
      params: {
        name: "find_weekday",
        arguments: { year: 2026, month: 12, weekday: "月", nth: 5 },
      },
    });
    const findMissingData = JSON.parse(
      ((await findMissingRes.json()) as ToolCallResponse).result.content[0]!.text,
    );
    expect(findMissingData.found).toBe(false);
    expect(findMissingData.result).toBeNull();
    expect(findMissingData.message).toContain("第5月曜日");
  });

  it("handles tool validation errors and JSON-RPC / HTTP method errors properly", async () => {
    const invalidDate = await mcpPost({
      jsonrpc: "2.0",
      id: 20,
      method: "tools/call",
      params: { name: "get_day_info", arguments: { date: "2026-02-29" } },
    });
    const invalidDateBody = (await invalidDate.json()) as {
      result: { isError: boolean; content: Array<{ text: string }>; structuredContent?: unknown };
    };
    expect(invalidDateBody.result.isError).toBe(true);
    expect(invalidDateBody.result.structuredContent).toBeUndefined();
    expect(invalidDateBody.result.content[0]!.text).not.toContain("\n");

    const unknownTool = await mcpPost({
      jsonrpc: "2.0",
      id: 21,
      method: "tools/call",
      params: { name: "does_not_exist", arguments: {} },
    });
    const unknownToolBody = (await unknownTool.json()) as {
      error: { code: number };
    };
    expect(unknownToolBody.error.code).toBe(-32602);

    const unknownMethod = await mcpPost({
      jsonrpc: "2.0",
      id: 22,
      method: "prompts/list",
    });
    const unknownMethodBody = (await unknownMethod.json()) as {
      error: { code: number };
    };
    expect(unknownMethodBody.error.code).toBe(-32601);

    const parseError = await app.request("/mcp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{broken",
    });
    expect(parseError.status).toBe(400);
    const parseBody = (await parseError.json()) as { error: { code: number } };
    expect(parseBody.error.code).toBe(-32700);

    const getRes = await app.request("/mcp", { method: "GET" });
    expect(getRes.status).toBe(405);

    const delRes = await app.request("/mcp", { method: "DELETE" });
    expect(delRes.status).toBe(405);
  });

  it("supports SEP-2640 Skills over MCP (server/discover, skills/list, skills/get, resources/list, resources/read)", async () => {
    const diskSkill = readFileSync(resolve(process.cwd(), "skills/youbi-mcp/SKILL.md"), "utf8");
    expect(SKILL_MD).toBe(diskSkill);

    // 1. server/discover
    const discoverRes = await mcpPost({
      jsonrpc: "2.0",
      id: 30,
      method: "server/discover",
    });
    expect(discoverRes.status).toBe(200);
    const discoverBody = (await discoverRes.json()) as {
      result: {
        supportedVersions: string[];
        capabilities: Record<string, unknown>;
        instructions: string;
        ttlMs: number;
        cacheScope: string;
      };
    };
    expect(discoverBody.result.supportedVersions).toEqual([
      "2024-11-05",
      "2025-03-26",
      "2025-06-18",
    ]);
    expect(discoverBody.result.capabilities).toEqual({
      tools: {},
      resources: {},
      extensions: {
        "io.modelcontextprotocol/skills": {},
      },
    });
    expect(discoverBody.result.instructions).toContain("skill://youbi-mcp/SKILL.md");
    expect(discoverBody.result.ttlMs).toBe(3600000);
    expect(discoverBody.result.cacheScope).toBe("public");

    // 2. skills/list
    const skillsListRes = await mcpPost({
      jsonrpc: "2.0",
      id: 31,
      method: "skills/list",
    });
    expect(skillsListRes.status).toBe(200);
    const skillsListBody = (await skillsListRes.json()) as {
      result: {
        resultType: string;
        skills: Array<{
          uri: string;
          frontmatter: {
            name: string;
            description: string;
            license: string;
            metadata: { version: string; author: string };
          };
          resources: Array<{ uri: string; digest: string; size: number }>;
        }>;
        ttlMs: number;
        cacheScope: string;
      };
    };
    expect(skillsListBody.result.resultType).toBe("complete");
    expect(skillsListBody.result.ttlMs).toBe(3600000);
    expect(skillsListBody.result.cacheScope).toBe("public");
    expect(skillsListBody.result.skills).toHaveLength(1);

    const listedSkill = skillsListBody.result.skills[0]!;
    expect(listedSkill.uri).toBe("skill://youbi-mcp/SKILL.md");
    expect(listedSkill.frontmatter).toEqual({
      name: "youbi-mcp",
      description:
        'Verify dates, weekdays, and Japanese eras (和暦) with the youbi MCP server before writing schedules, emails, meeting invitations, deadlines, or calendar prose so weekday hallucinations (e.g. "12/14(火)" when Dec 14 is Monday) never ship.',
      license: "MIT",
      metadata: {
        version: "1.0.0",
        author: "Kan Ninomiya / kandotrun",
      },
    });
    expect(listedSkill.resources).toHaveLength(1);
    const skillResource = listedSkill.resources[0]!;
    expect(skillResource.uri).toBe("skill://youbi-mcp/SKILL.md");
    expect(skillResource.digest).toMatch(/^sha256:[0-9a-f]{64}$/);

    // 3. skills/get (hit & -32002 miss)
    const skillsGetHit = await mcpPost({
      jsonrpc: "2.0",
      id: 32,
      method: "skills/get",
      params: { uri: "skill://youbi-mcp/SKILL.md" },
    });
    expect(skillsGetHit.status).toBe(200);
    const skillsGetHitBody = (await skillsGetHit.json()) as {
      result: {
        resultType: string;
        skill: unknown;
        ttlMs: number;
        cacheScope: string;
      };
    };
    expect(skillsGetHitBody.result).toEqual({
      resultType: "complete",
      skill: listedSkill,
      ttlMs: 3600000,
      cacheScope: "public",
    });

    const skillsGetMiss = await mcpPost({
      jsonrpc: "2.0",
      id: 33,
      method: "skills/get",
      params: { uri: "skill://unknown/SKILL.md" },
    });
    expect(skillsGetMiss.status).toBe(200);
    const skillsGetMissBody = (await skillsGetMiss.json()) as {
      error: { code: number; data: { uri: string } };
    };
    expect(skillsGetMissBody.error.code).toBe(-32002);
    expect(skillsGetMissBody.error.data).toEqual({ uri: "skill://unknown/SKILL.md" });

    // 4. resources/list
    const resListRes = await mcpPost({
      jsonrpc: "2.0",
      id: 34,
      method: "resources/list",
    });
    expect(resListRes.status).toBe(200);
    const resListBody = (await resListRes.json()) as {
      result: {
        resources: Array<{
          uri: string;
          name: string;
          description: string;
          mimeType: string;
        }>;
        ttlMs: number;
        cacheScope: string;
      };
    };
    expect(resListBody.result).toEqual({
      resources: [
        {
          uri: "skill://youbi-mcp/SKILL.md",
          name: "youbi-mcp",
          description: listedSkill.frontmatter.description,
          mimeType: "text/markdown",
        },
      ],
      ttlMs: 3600000,
      cacheScope: "public",
    });

    // 5. resources/read (hit & -32002 miss) + SHA-256 & byteLength verification
    const resReadHit = await mcpPost({
      jsonrpc: "2.0",
      id: 35,
      method: "resources/read",
      params: { uri: "skill://youbi-mcp/SKILL.md" },
    });
    expect(resReadHit.status).toBe(200);
    const resReadHitBody = (await resReadHit.json()) as {
      result: {
        contents: Array<{ uri: string; mimeType: string; text: string }>;
        ttlMs: number;
        cacheScope: string;
      };
    };
    expect(resReadHitBody.result.ttlMs).toBe(3600000);
    expect(resReadHitBody.result.cacheScope).toBe("public");
    expect(resReadHitBody.result.contents).toEqual([
      {
        uri: "skill://youbi-mcp/SKILL.md",
        mimeType: "text/markdown",
        text: diskSkill,
      },
    ]);

    const readBytes = Buffer.from(resReadHitBody.result.contents[0]!.text, "utf8");
    const expectedDigest = `sha256:${createHash("sha256").update(readBytes).digest("hex")}`;
    expect(skillResource.digest).toBe(expectedDigest);
    expect(skillResource.size).toBe(readBytes.byteLength);

    const resReadMiss = await mcpPost({
      jsonrpc: "2.0",
      id: 36,
      method: "resources/read",
      params: { uri: "skill://missing/SKILL.md" },
    });
    expect(resReadMiss.status).toBe(200);
    const resReadMissBody = (await resReadMiss.json()) as {
      error: { code: number; data: { uri: string } };
    };
    expect(resReadMissBody.error.code).toBe(-32002);
    expect(resReadMissBody.error.data).toEqual({ uri: "skill://missing/SKILL.md" });
  });
});
