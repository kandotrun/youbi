import { Hono } from "hono";
import {
  CalendarError,
  findWeekday,
  getDateRange,
  getDayInfo,
  getMonthCalendar,
  getNowJst,
  verifyCombined,
  type DateRangeResult,
  type DayInfo,
  type FindWeekdayResult,
  type MonthCalendar,
  type VerifyItemInput,
} from "./calendar.js";
import {
  getSkillEntry,
  SKILL_CACHE_SCOPE,
  SKILL_DESCRIPTION,
  SKILL_MD,
  SKILL_MIME_TYPE,
  SKILL_NAME,
  SKILL_TTL_MS,
  SKILL_URI,
} from "./skill.js";

export const SKILLS_EXTENSION_ID = "io.modelcontextprotocol/skills";

export const SUPPORTED_PROTOCOL_VERSIONS = [
  "2024-11-05",
  "2025-03-26",
  "2025-06-18",
] as const;

export const DEFAULT_PROTOCOL_VERSION = "2025-03-26";

const SERVER_INFO = {
  name: "youbi",
  version: "1.0.0",
};

const SERVER_CAPABILITIES = {
  tools: {},
  resources: {},
  extensions: {
    [SKILLS_EXTENSION_ID]: {},
  },
};

const SERVER_INSTRUCTIONS =
  "Read skill://youbi-mcp/SKILL.md for usage; call verify_weekdays before sending text with dates and weekdays.";

interface JsonRpcRequest {
  jsonrpc: "2.0";
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

interface JsonRpcSuccessResponse {
  jsonrpc: "2.0";
  id: string | number | null;
  result: unknown;
}

interface JsonRpcErrorResponse {
  jsonrpc: "2.0";
  id: string | number | null;
  error: {
    code: number;
    message: string;
    data?: unknown;
  };
}

type JsonRpcResponse = JsonRpcSuccessResponse | JsonRpcErrorResponse;

const READ_ONLY_ANNOTATIONS = {
  readOnlyHint: true,
  idempotentHint: true,
  openWorldHint: false,
};

export const MCP_TOOLS = [
  {
    name: "get_now_jst",
    description: "Current JST date, time, weekday, era.",
    inputSchema: {
      type: "object",
      properties: {},
    },
    annotations: READ_ONLY_ANNOTATIONS,
  },
  {
    name: "get_day_info",
    description: "Weekday, era (和暦), ISO week, flags.",
    inputSchema: {
      type: "object",
      properties: {
        date: {
          type: "string",
          description: "YYYY-MM-DD (default: today)",
        },
      },
    },
    annotations: READ_ONLY_ANNOTATIONS,
  },
  {
    name: "verify_weekdays",
    description: "Verify weekdays in text or items (e.g. 12/14(火)).",
    inputSchema: {
      type: "object",
      properties: {
        text: { type: "string" },
        items: {
          type: "array",
          items: { oneOf: [{ type: "string" }, { type: "object" }] },
          description: "str or {date,expectedWeekday}",
        },
        default_year: { type: "integer" },
      },
    },
    annotations: READ_ONLY_ANNOTATIONS,
  },
  {
    name: "get_month_calendar",
    description: "Month calendar (day+weekday) & era.",
    inputSchema: {
      type: "object",
      properties: {
        year: { type: "integer" },
        month: { type: "integer" },
      },
      required: ["year", "month"],
    },
    annotations: READ_ONLY_ANNOTATIONS,
  },
  {
    name: "get_date_range",
    description: "Dates & weekdays for YYYY-MM-DD range (<=366d).",
    inputSchema: {
      type: "object",
      properties: {
        from: { type: "string" },
        to: { type: "string" },
      },
      required: ["from", "to"],
    },
    annotations: READ_ONLY_ANNOTATIONS,
  },
  {
    name: "find_weekday",
    description:
      "Find weekday date(s): relative (from,direction) or monthly (year,month,nth?).",
    inputSchema: {
      type: "object",
      properties: {
        weekday: { type: "string", description: "日..土/Sun..Sat/0..6" },
        from: { type: "string", description: "YYYY-MM-DD" },
        direction: { type: "string", enum: ["next", "prev"] },
        include_from: { type: "boolean" },
        year: { type: "integer" },
        month: { type: "integer" },
        nth: {
          oneOf: [{ type: "integer" }, { type: "string" }],
          description: "1..5,-1,last",
        },
      },
      required: ["weekday"],
    },
    annotations: READ_ONLY_ANNOTATIONS,
  },
] as const;

function negotiateProtocolVersion(requested?: unknown): string {
  if (
    typeof requested === "string" &&
    (SUPPORTED_PROTOCOL_VERSIONS as readonly string[]).includes(requested)
  ) {
    return requested;
  }
  return DEFAULT_PROTOCOL_VERSION;
}

function makeError(
  id: string | number | null,
  code: number,
  message: string,
  data?: unknown,
): JsonRpcErrorResponse {
  return {
    jsonrpc: "2.0",
    id,
    error: data !== undefined ? { code, message, data } : { code, message },
  };
}

function makeToolText(text: string) {
  return {
    content: [
      {
        type: "text",
        text,
      },
    ],
    isError: false,
  };
}

function makeToolJson(payload: unknown) {
  return makeToolText(JSON.stringify(payload));
}

function makeToolError(message: string, code = "INVALID_ARGUMENT") {
  return {
    content: [
      {
        type: "text",
        text: JSON.stringify({ error: message, code }),
      },
    ],
    isError: true,
  };
}

export function formatMonthCalendarCompact(cal: MonthCalendar): string {
  const ym = `${String(cal.year).padStart(4, "0")}-${String(cal.month).padStart(2, "0")}`;
  const firstEra = cal.days[0]?.era?.label ?? null;
  const lastEra = cal.days[cal.days.length - 1]?.era?.label ?? null;
  let meta: string;
  if (firstEra && lastEra) {
    meta =
      firstEra === lastEra
        ? `${firstEra} / ${cal.daysInMonth}日`
        : `${firstEra}→${lastEra} / ${cal.daysInMonth}日`;
  } else if (lastEra) {
    const startDay = cal.days.find((d) => d.era !== null)?.day;
    meta =
      startDay !== undefined
        ? `${startDay}日〜${lastEra} / ${cal.daysInMonth}日`
        : `${lastEra} / ${cal.daysInMonth}日`;
  } else {
    meta = `${cal.daysInMonth}日`;
  }

  const lines: string[] = [`${ym} (${meta})`];
  let week: string[] = [];
  let weekNum = 1;

  for (const d of cal.days) {
    if (d.weekdayIndex === 0 && week.length > 0) {
      lines.push(`W${weekNum}: ${week.join(" ")}`);
      week = [];
      weekNum += 1;
    }
    week.push(`${d.day}${d.weekdayJa}`);
  }
  if (week.length > 0) {
    lines.push(`W${weekNum}: ${week.join(" ")}`);
  }

  return lines.join("\n");
}

export function formatDateRangeCompact(range: DateRangeResult): string {
  const lines: string[] = [`${range.from}..${range.to} (${range.count}日)`];

  let currentYm = "";
  let monthTokens: string[] = [];

  const flushMonth = () => {
    if (!currentYm || monthTokens.length === 0) return;
    for (let i = 0; i < monthTokens.length; i += 7) {
      const chunk = monthTokens.slice(i, i + 7).join(" ");
      lines.push(i === 0 ? `${currentYm}: ${chunk}` : `  ${chunk}`);
    }
  };

  for (const d of range.days) {
    const ym = `${String(d.year).padStart(4, "0")}-${String(d.month).padStart(2, "0")}`;
    if (ym !== currentYm) {
      flushMonth();
      currentYm = ym;
      monthTokens = [];
    }
    monthTokens.push(`${d.day}${d.weekdayJa}`);
  }
  flushMonth();

  return lines.join("\n");
}

function compactDaySummary(d: DayInfo) {
  return {
    date: d.date,
    weekdayJa: d.weekdayJa,
    weekdayShort: d.weekdayShort,
    era: d.era?.label ?? null,
  };
}

function formatFindWeekdayCompact(res: FindWeekdayResult) {
  if (res.mode === "relative") {
    return {
      mode: res.mode,
      found: res.found,
      offsetDays: res.offsetDays,
      result: compactDaySummary(res.result),
    };
  }
  if (res.mode === "nth") {
    if (!res.found || !res.result) {
      return {
        mode: res.mode,
        found: false,
        result: null,
        message: res.message,
      };
    }
    return {
      mode: res.mode,
      found: true,
      result: compactDaySummary(res.result),
    };
  }
  const first = res.results[0];
  const last = res.results[res.results.length - 1];
  const firstEra = first?.era?.label ?? null;
  const lastEra = last?.era?.label ?? null;
  const era =
    firstEra && lastEra && firstEra !== lastEra
      ? `${firstEra}→${lastEra}`
      : (lastEra ?? firstEra);
  return {
    mode: res.mode,
    found: res.found,
    weekdayJa: res.query.weekday,
    weekdayShort: first?.weekdayShort ?? null,
    era,
    count: res.count,
    dates: res.results.map((d) => d.date),
  };
}

function requireInt(value: unknown, fieldName: string): number {
  if (typeof value !== "number" || !Number.isInteger(value)) {
    throw new CalendarError(`"${fieldName}" must be an integer.`);
  }
  return value;
}

function requireString(value: unknown, fieldName: string): string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new CalendarError(`"${fieldName}" must be a non-empty string.`);
  }
  return value;
}

function executeTool(name: string, args: Record<string, unknown>) {
  switch (name) {
    case "get_now_jst": {
      const now = getNowJst();
      return makeToolJson({
        jst: now.jst,
        date: now.date,
        weekdayJa: now.weekdayJa,
        weekdayShort: now.weekdayShort,
        isWeekend: now.isWeekend,
        era: now.era?.label ?? null,
      });
    }

    case "get_day_info": {
      const dateArg = args.date;
      let info: DayInfo;
      if (dateArg === undefined || dateArg === null || dateArg === "") {
        info = getDayInfo(getNowJst().date);
      } else if (typeof dateArg !== "string") {
        throw new CalendarError('"date" must be a string in YYYY-MM-DD format.');
      } else {
        info = getDayInfo(dateArg);
      }
      return makeToolJson({
        date: info.date,
        weekdayJa: info.weekdayJa,
        weekdayShort: info.weekdayShort,
        isWeekend: info.isWeekend,
        era: info.era?.label ?? null,
        isoWeek: info.isoWeek,
        isLeapYear: info.isLeapYear,
      });
    }

    case "verify_weekdays": {
      const text = args.text;
      const items = args.items;
      const defaultYearRaw = args.default_year ?? args.defaultYear;

      if (text !== undefined && typeof text !== "string") {
        throw new CalendarError('"text" must be a string.');
      }
      if (items !== undefined && !Array.isArray(items)) {
        throw new CalendarError('"items" must be an array.');
      }
      if (defaultYearRaw !== undefined && (typeof defaultYearRaw !== "number" || !Number.isInteger(defaultYearRaw))) {
        throw new CalendarError('"default_year" must be an integer.');
      }

      const result = verifyCombined({
        text,
        items: items as readonly VerifyItemInput[] | undefined,
        defaultYear: defaultYearRaw,
      });
      const compact: Record<string, unknown> = {
        allValid: result.allValid,
        checkedCount: result.checkedCount,
        invalidCount: result.invalidCount,
        results: result.results.map((r) => {
          const entry: Record<string, unknown> = {
            match: r.match,
            date: r.date,
            expected: r.expectedWeekday,
            actual: r.actualWeekdayJa,
            valid: r.valid,
            corrected: r.corrected,
          };
          if (r.error !== undefined) {
            entry.error = r.error;
          }
          return entry;
        }),
      };
      if (result.correctedText !== undefined && !result.allValid) {
        compact.correctedText = result.correctedText;
      }
      return makeToolJson(compact);
    }

    case "get_month_calendar": {
      const year = requireInt(args.year, "year");
      const month = requireInt(args.month, "month");
      return makeToolText(formatMonthCalendarCompact(getMonthCalendar(year, month)));
    }

    case "get_date_range": {
      const from = requireString(args.from, "from");
      const to = requireString(args.to, "to");
      return makeToolText(formatDateRangeCompact(getDateRange(from, to)));
    }

    case "find_weekday": {
      const weekday = args.weekday;
      if (typeof weekday !== "string" && typeof weekday !== "number") {
        throw new CalendarError('"weekday" must be a string or integer (0..6).');
      }

      const hasYearOrMonth = args.year !== undefined || args.month !== undefined;
      const hasFrom = args.from !== undefined;

      if (hasYearOrMonth && hasFrom) {
        throw new CalendarError(
          'Specify either ("year" and "month") OR "from", not both.',
        );
      }

      if (hasYearOrMonth) {
        const year = requireInt(args.year, "year");
        const month = requireInt(args.month, "month");
        const nthRaw = args.nth;

        if (nthRaw === undefined) {
          return makeToolJson(
            formatFindWeekdayCompact(findWeekday({ weekday, year, month })),
          );
        }
        if (nthRaw === "last" || (typeof nthRaw === "number" && Number.isInteger(nthRaw))) {
          return makeToolJson(
            formatFindWeekdayCompact(findWeekday({ weekday, year, month, nth: nthRaw })),
          );
        }
        throw new CalendarError('"nth" must be an integer (1..5, -1) or "last".');
      }

      const from =
        args.from !== undefined ? requireString(args.from, "from") : getNowJst().date;
      const directionRaw = args.direction ?? "next";
      if (directionRaw !== "next" && directionRaw !== "prev") {
        throw new CalendarError('"direction" must be "next" or "prev".');
      }
      const includeFromRaw = args.include_from ?? args.includeFrom ?? false;
      if (typeof includeFromRaw !== "boolean") {
        throw new CalendarError('"include_from" must be a boolean.');
      }

      return makeToolJson(
        formatFindWeekdayCompact(
          findWeekday({
            weekday,
            from,
            direction: directionRaw,
            includeFrom: includeFromRaw,
          }),
        ),
      );
    }

    default:
      return null;
  }
}

async function handleJsonRpcMessage(
  msg: unknown,
): Promise<{ response: JsonRpcResponse | null; protocolVersion?: string }> {
  if (!msg || typeof msg !== "object" || Array.isArray(msg)) {
    return { response: makeError(null, -32600, "Invalid Request: expected a JSON-RPC 2.0 object.") };
  }

  const req = msg as Partial<JsonRpcRequest>;
  const id = req.id !== undefined ? req.id : null;
  const isNotification = !("id" in req) || req.id === undefined;

  if (req.jsonrpc !== "2.0" || typeof req.method !== "string") {
    return {
      response: makeError(id, -32600, 'Invalid Request: "jsonrpc" must be "2.0" and "method" must be a string.'),
    };
  }

  const params =
    req.params && typeof req.params === "object" && !Array.isArray(req.params)
      ? req.params
      : {};

  // Notifications require no JSON-RPC body (HTTP 202 Accepted)
  if (isNotification || req.method === "notifications/initialized" || req.method.startsWith("notifications/")) {
    return { response: null };
  }

  switch (req.method) {
    case "initialize": {
      const protocolVersion = negotiateProtocolVersion(params.protocolVersion);
      return {
        protocolVersion,
        response: {
          jsonrpc: "2.0",
          id,
          result: {
            protocolVersion,
            capabilities: SERVER_CAPABILITIES,
            serverInfo: SERVER_INFO,
            instructions: SERVER_INSTRUCTIONS,
          },
        },
      };
    }

    case "server/discover": {
      return {
        response: {
          jsonrpc: "2.0",
          id,
          result: {
            supportedVersions: [...SUPPORTED_PROTOCOL_VERSIONS],
            capabilities: SERVER_CAPABILITIES,
            instructions: SERVER_INSTRUCTIONS,
            ttlMs: SKILL_TTL_MS,
            cacheScope: SKILL_CACHE_SCOPE,
          },
        },
      };
    }

    case "ping": {
      return {
        response: {
          jsonrpc: "2.0",
          id,
          result: {},
        },
      };
    }

    case "skills/list": {
      const skill = await getSkillEntry();
      return {
        response: {
          jsonrpc: "2.0",
          id,
          result: {
            resultType: "complete",
            skills: [skill],
            ttlMs: SKILL_TTL_MS,
            cacheScope: SKILL_CACHE_SCOPE,
          },
        },
      };
    }

    case "skills/get": {
      const uri = params.uri;
      if (typeof uri !== "string" || uri.trim() === "") {
        return {
          response: makeError(id, -32602, 'Invalid params: "uri" must be a non-empty string.'),
        };
      }
      if (uri !== SKILL_URI) {
        return {
          response: makeError(id, -32002, `Skill not found: "${uri}".`, { uri }),
        };
      }
      const skill = await getSkillEntry();
      return {
        response: {
          jsonrpc: "2.0",
          id,
          result: {
            resultType: "complete",
            skill,
            ttlMs: SKILL_TTL_MS,
            cacheScope: SKILL_CACHE_SCOPE,
          },
        },
      };
    }

    case "resources/list": {
      return {
        response: {
          jsonrpc: "2.0",
          id,
          result: {
            resources: [
              {
                uri: SKILL_URI,
                name: SKILL_NAME,
                description: SKILL_DESCRIPTION,
                mimeType: SKILL_MIME_TYPE,
              },
            ],
            ttlMs: SKILL_TTL_MS,
            cacheScope: SKILL_CACHE_SCOPE,
          },
        },
      };
    }

    case "resources/read": {
      const uri = params.uri;
      if (typeof uri !== "string" || uri.trim() === "") {
        return {
          response: makeError(id, -32602, 'Invalid params: "uri" must be a non-empty string.'),
        };
      }
      if (uri !== SKILL_URI) {
        return {
          response: makeError(id, -32002, `Resource not found: "${uri}".`, { uri }),
        };
      }
      return {
        response: {
          jsonrpc: "2.0",
          id,
          result: {
            contents: [
              {
                uri: SKILL_URI,
                mimeType: SKILL_MIME_TYPE,
                text: SKILL_MD,
              },
            ],
            ttlMs: SKILL_TTL_MS,
            cacheScope: SKILL_CACHE_SCOPE,
          },
        },
      };
    }

    case "tools/list": {
      return {
        response: {
          jsonrpc: "2.0",
          id,
          result: {
            tools: MCP_TOOLS,
          },
        },
      };
    }

    case "tools/call": {
      const toolName = params.name;
      if (typeof toolName !== "string" || toolName.trim() === "") {
        return {
          response: makeError(id, -32602, 'Invalid params: "name" must be a non-empty string.'),
        };
      }
      const rawArgs = params.arguments ?? {};
      if (typeof rawArgs !== "object" || rawArgs === null || Array.isArray(rawArgs)) {
        return {
          response: makeError(id, -32602, 'Invalid params: "arguments" must be an object.'),
        };
      }

      try {
        const result = executeTool(toolName, rawArgs as Record<string, unknown>);
        if (result === null) {
          return {
            response: makeError(id, -32602, `Unknown tool: "${toolName}".`),
          };
        }
        return {
          response: {
            jsonrpc: "2.0",
            id,
            result,
          },
        };
      } catch (err) {
        if (err instanceof CalendarError) {
          return {
            response: {
              jsonrpc: "2.0",
              id,
              result: makeToolError(err.message, err.code),
            },
          };
        }
        const message = err instanceof Error ? err.message : "Internal tool error";
        return {
          response: {
            jsonrpc: "2.0",
            id,
            result: makeToolError(message, "INTERNAL_ERROR"),
          },
        };
      }
    }

    default:
      return {
        response: makeError(id, -32601, `Method not found: "${req.method}".`),
      };
  }
}

export function createMcpApp(): Hono {
  const mcp = new Hono();

  mcp.post("/", async (c) => {
    const headerVersion = negotiateProtocolVersion(c.req.header("MCP-Protocol-Version"));
    c.header("Cache-Control", "no-store");
    c.header("MCP-Protocol-Version", headerVersion);

    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json(makeError(null, -32700, "Parse error: invalid JSON payload."), 400);
    }

    if (Array.isArray(body)) {
      if (body.length === 0) {
        return c.json(makeError(null, -32600, "Invalid Request: empty JSON-RPC batch."), 400);
      }
      const responses: JsonRpcResponse[] = [];
      for (const item of body) {
        const outcome = await handleJsonRpcMessage(item);
        if (outcome.protocolVersion) {
          c.header("MCP-Protocol-Version", outcome.protocolVersion);
        }
        if (outcome.response !== null) {
          responses.push(outcome.response);
        }
      }
      if (responses.length === 0) {
        return c.body(null, 202);
      }
      return c.json(responses, 200);
    }

    const outcome = await handleJsonRpcMessage(body);
    if (outcome.protocolVersion) {
      c.header("MCP-Protocol-Version", outcome.protocolVersion);
    }
    if (outcome.response === null) {
      return c.body(null, 202);
    }
    return c.json(outcome.response, 200);
  });

  mcp.get("/", (c) => {
    c.header("Allow", "POST, OPTIONS");
    c.header("Cache-Control", "no-store");
    return c.json(
      {
        error: "Method Not Allowed. This is a stateless Streamable HTTP MCP server; send JSON-RPC 2.0 requests via POST /mcp.",
      },
      405,
    );
  });

  mcp.delete("/", (c) => {
    c.header("Allow", "POST, OPTIONS");
    c.header("Cache-Control", "no-store");
    return c.json(
      {
        error: "Method Not Allowed. This MCP server is stateless and does not use sessions.",
      },
      405,
    );
  });

  return mcp;
}
