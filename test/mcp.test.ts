import { describe, expect, it } from "vitest";
import app from "../src/index.js";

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
        result: { protocolVersion: string; serverInfo: { name: string } };
      };
      expect(body.result.protocolVersion).toBe(version);
      expect(body.result.serverInfo.name).toBe("youbi");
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

  it("lists all 6 read-only tools on tools/list", async () => {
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
  });

  it("executes all 6 tools via tools/call", async () => {
    // 1. get_now_jst
    const nowRes = await mcpPost({
      jsonrpc: "2.0",
      id: 10,
      method: "tools/call",
      params: { name: "get_now_jst", arguments: {} },
    });
    const nowBody = (await nowRes.json()) as {
      result: { isError: boolean; structuredContent: { timezone: string } };
    };
    expect(nowBody.result.isError).toBe(false);
    expect(nowBody.result.structuredContent.timezone).toBe("Asia/Tokyo");

    // 2. get_day_info
    const dayRes = await mcpPost({
      jsonrpc: "2.0",
      id: 11,
      method: "tools/call",
      params: { name: "get_day_info", arguments: { date: "2026-12-14" } },
    });
    const dayBody = (await dayRes.json()) as {
      result: {
        isError: boolean;
        structuredContent: { weekdayJa: string; era: { label: string } };
      };
    };
    expect(dayBody.result.isError).toBe(false);
    expect(dayBody.result.structuredContent.weekdayJa).toBe("月");
    expect(dayBody.result.structuredContent.era.label).toBe("令和8年");

    // 3. verify_weekdays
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
    const verifyBody = (await verifyRes.json()) as {
      result: {
        isError: boolean;
        structuredContent: {
          allValid: boolean;
          invalidCount: number;
          results: Array<{ corrected: string }>;
        };
      };
    };
    expect(verifyBody.result.isError).toBe(false);
    expect(verifyBody.result.structuredContent.allValid).toBe(false);
    expect(verifyBody.result.structuredContent.invalidCount).toBe(1);
    expect(verifyBody.result.structuredContent.results[0]?.corrected).toBe("12/14(月)");

    // 4. get_month_calendar
    const calRes = await mcpPost({
      jsonrpc: "2.0",
      id: 13,
      method: "tools/call",
      params: { name: "get_month_calendar", arguments: { year: 2026, month: 12 } },
    });
    const calBody = (await calRes.json()) as {
      result: { isError: boolean; structuredContent: { daysInMonth: number } };
    };
    expect(calBody.result.isError).toBe(false);
    expect(calBody.result.structuredContent.daysInMonth).toBe(31);

    // 5. get_date_range
    const rangeRes = await mcpPost({
      jsonrpc: "2.0",
      id: 14,
      method: "tools/call",
      params: {
        name: "get_date_range",
        arguments: { from: "2026-12-11", to: "2026-12-13" },
      },
    });
    const rangeBody = (await rangeRes.json()) as {
      result: { isError: boolean; structuredContent: { count: number } };
    };
    expect(rangeBody.result.isError).toBe(false);
    expect(rangeBody.result.structuredContent.count).toBe(3);

    // 6. find_weekday
    const findRes = await mcpPost({
      jsonrpc: "2.0",
      id: 15,
      method: "tools/call",
      params: {
        name: "find_weekday",
        arguments: { year: 2026, month: 12, weekday: "金", nth: "last" },
      },
    });
    const findBody = (await findRes.json()) as {
      result: { isError: boolean; structuredContent: { result: { date: string } } };
    };
    expect(findBody.result.isError).toBe(false);
    expect(findBody.result.structuredContent.result.date).toBe("2026-12-25");
  });

  it("handles tool validation errors and JSON-RPC / HTTP method errors properly", async () => {
    const invalidDate = await mcpPost({
      jsonrpc: "2.0",
      id: 20,
      method: "tools/call",
      params: { name: "get_day_info", arguments: { date: "2026-02-29" } },
    });
    const invalidDateBody = (await invalidDate.json()) as {
      result: { isError: boolean };
    };
    expect(invalidDateBody.result.isError).toBe(true);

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
      method: "resources/list",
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
});
