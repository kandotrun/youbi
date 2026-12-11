import { Hono } from "hono";
import {
  CalendarError,
  findWeekday,
  getDateRange,
  getDayInfo,
  getMonthCalendar,
  getNowJst,
  verifyCombined,
  type VerifyItemInput,
} from "./calendar.js";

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

const SERVER_INSTRUCTIONS =
  "Read-only Japanese weekday, Japanese era (和暦), calendar, reverse weekday lookup, and weekday verification tools. Use verify_weekdays or get_day_info before outputting dates with weekdays so you never hallucinate a weekday.";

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
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
};

export const MCP_TOOLS = [
  {
    name: "get_now_jst",
    title: "Get Current Date & Time in JST",
    description:
      "Get today's exact date, time, weekday (Japanese & English), ISO week, and Japanese era (和暦) in Asia/Tokyo (JST, UTC+9).",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
    annotations: READ_ONLY_ANNOTATIONS,
  },
  {
    name: "get_day_info",
    title: "Get Day Info & Japanese Era",
    description:
      "Get exact weekday (日..土 / Sun..Sat), Japanese era (和暦: 明治〜令和), ISO week number, day of year, leap year flag, and weekend flag for a YYYY-MM-DD Gregorian date (defaults to today in JST).",
    inputSchema: {
      type: "object",
      properties: {
        date: {
          type: "string",
          description: "ISO 8601 date in YYYY-MM-DD format (e.g. '2026-12-14'). Defaults to today in JST.",
        },
      },
      additionalProperties: false,
    },
    annotations: READ_ONLY_ANNOTATIONS,
  },
  {
    name: "verify_weekdays",
    title: "Verify Weekdays in Text or Items",
    description:
      "Verify date+weekday pairs or scan arbitrary Japanese/English text for wrong weekdays (e.g. '12/14(火)' -> '12/14(月)') and return exact corrections. Provide `text`, `items`, or both.",
    inputSchema: {
      type: "object",
      properties: {
        text: {
          type: "string",
          description:
            "Free text containing date+parenthesized-weekday occurrences (e.g. '12/14(火)と12/27(日)に予定あり').",
        },
        items: {
          type: "array",
          description:
            "Array of date+weekday strings (e.g. '2026-12-14(火)', '12/14(火)') or objects { date, expectedWeekday }.",
          items: {
            oneOf: [
              { type: "string" },
              {
                type: "object",
                properties: {
                  date: { type: "string" },
                  expectedWeekday: { type: "string" },
                },
                required: ["date", "expectedWeekday"],
                additionalProperties: false,
              },
            ],
          },
        },
        default_year: {
          type: "integer",
          description:
            "Fallback Gregorian year for dates without an explicit year (e.g. '12/14(火)'). Defaults to current JST year.",
        },
      },
      additionalProperties: false,
    },
    annotations: READ_ONLY_ANNOTATIONS,
  },
  {
    name: "get_month_calendar",
    title: "Get Month Calendar",
    description:
      "Return all dates, weekdays, weekend flags, and Japanese era info for every day in a given Gregorian year and month.",
    inputSchema: {
      type: "object",
      properties: {
        year: {
          type: "integer",
          minimum: 1,
          maximum: 9999,
          description: "4-digit Gregorian year (e.g. 2026).",
        },
        month: {
          type: "integer",
          minimum: 1,
          maximum: 12,
          description: "Month number 1..12.",
        },
      },
      required: ["year", "month"],
      additionalProperties: false,
    },
    annotations: READ_ONLY_ANNOTATIONS,
  },
  {
    name: "get_date_range",
    title: "Get Date Range",
    description:
      "Return all dates and weekdays between `from` and `to` inclusive (maximum 366 days).",
    inputSchema: {
      type: "object",
      properties: {
        from: {
          type: "string",
          description: "Start date in YYYY-MM-DD format.",
        },
        to: {
          type: "string",
          description: "End date in YYYY-MM-DD format (inclusive, max 366 days from `from`).",
        },
      },
      required: ["from", "to"],
      additionalProperties: false,
    },
    annotations: READ_ONLY_ANNOTATIONS,
  },
  {
    name: "find_weekday",
    title: "Find Exact Date(s) by Weekday",
    description:
      "Reverse-calculate exact date(s) from a weekday: next/prev occurrence from a date (`from` + `direction`), Nth or last weekday of a month (`year` + `month` + `nth`), or all occurrences in a month (`year` + `month`).",
    inputSchema: {
      type: "object",
      properties: {
        weekday: {
          type: "string",
          description:
            "Target weekday in Japanese, English, or index (e.g. '火', '火曜日', 'Tue', 'Tuesday', '2').",
        },
        from: {
          type: "string",
          description: "Anchor date in YYYY-MM-DD format for relative next/prev lookup.",
        },
        direction: {
          type: "string",
          enum: ["next", "prev"],
          description: "Direction for relative lookup ('next' or 'prev'). Defaults to 'next'.",
        },
        include_from: {
          type: "boolean",
          description: "Whether `from` itself can match when it is already the target weekday. Defaults to false.",
        },
        year: {
          type: "integer",
          minimum: 1,
          maximum: 9999,
          description: "Gregorian year for monthly lookup.",
        },
        month: {
          type: "integer",
          minimum: 1,
          maximum: 12,
          description: "Month 1..12 for monthly lookup.",
        },
        nth: {
          oneOf: [
            { type: "integer", enum: [1, 2, 3, 4, 5, -1] },
            { type: "string", enum: ["last"] },
          ],
          description:
            "Optional occurrence index in the month: 1..5, -1, or 'last'. Omit to return all occurrences in the month.",
        },
      },
      required: ["weekday"],
      additionalProperties: false,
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

function makeToolSuccess(payload: unknown) {
  return {
    content: [
      {
        type: "text",
        text: JSON.stringify(payload, null, 2),
      },
    ],
    structuredContent: payload,
    isError: false,
  };
}

function makeToolError(message: string, code = "INVALID_ARGUMENT") {
  return {
    content: [
      {
        type: "text",
        text: JSON.stringify({ error: message, code }, null, 2),
      },
    ],
    isError: true,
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
      return makeToolSuccess(getNowJst());
    }

    case "get_day_info": {
      const dateArg = args.date;
      if (dateArg === undefined || dateArg === null || dateArg === "") {
        return makeToolSuccess(getDayInfo(getNowJst().date));
      }
      if (typeof dateArg !== "string") {
        throw new CalendarError('"date" must be a string in YYYY-MM-DD format.');
      }
      return makeToolSuccess(getDayInfo(dateArg));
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
      return makeToolSuccess(result);
    }

    case "get_month_calendar": {
      const year = requireInt(args.year, "year");
      const month = requireInt(args.month, "month");
      return makeToolSuccess(getMonthCalendar(year, month));
    }

    case "get_date_range": {
      const from = requireString(args.from, "from");
      const to = requireString(args.to, "to");
      return makeToolSuccess(getDateRange(from, to));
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
          return makeToolSuccess(findWeekday({ weekday, year, month }));
        }
        if (nthRaw === "last" || (typeof nthRaw === "number" && Number.isInteger(nthRaw))) {
          return makeToolSuccess(findWeekday({ weekday, year, month, nth: nthRaw }));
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

      return makeToolSuccess(
        findWeekday({
          weekday,
          from,
          direction: directionRaw,
          includeFrom: includeFromRaw,
        }),
      );
    }

    default:
      return null;
  }
}

function handleJsonRpcMessage(
  msg: unknown,
): { response: JsonRpcResponse | null; protocolVersion?: string } {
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
            capabilities: {
              tools: {
                listChanged: false,
              },
            },
            serverInfo: SERVER_INFO,
            instructions: SERVER_INSTRUCTIONS,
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
        const outcome = handleJsonRpcMessage(item);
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

    const outcome = handleJsonRpcMessage(body);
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
