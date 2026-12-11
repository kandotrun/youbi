import { Hono } from "hono";
import {
  CalendarError,
  findWeekday,
  formatMonthCalendarText,
  getDateRange,
  getDayInfo,
  getMonthCalendar,
  getNowJst,
  verifyCombined,
  type VerifyItemInput,
} from "./calendar.js";
import { renderDocsHtml } from "./docs.js";
import { createMcpApp, MCP_TOOLS, SKILLS_EXTENSION_ID } from "./mcp.js";
import { SKILL_MD, SKILL_NAME, SKILL_URI } from "./skill.js";

const IMMUTABLE_CACHE_CONTROL = "public, max-age=86400, s-maxage=86400";
const SKILL_CACHE_CONTROL = "public, max-age=3600, s-maxage=86400";
const NO_STORE_CACHE_CONTROL = "no-store";

const SERVICE_DESCRIPTION =
  "Japanese weekday, Japanese era (和暦), calendar, reverse weekday lookup, and weekday verification API & read-only Streamable HTTP MCP server.";

function parseStrictIntParam(raw: string | undefined, name: string): number {
  if (raw === undefined || !/^-?\d+$/.test(raw.trim())) {
    throw new CalendarError(`Invalid integer parameter "${name}": "${raw ?? ""}".`);
  }
  return Number(raw.trim());
}

function parseBooleanParam(raw: string | undefined, name: string, fallback: boolean): boolean {
  if (raw === undefined || raw === "") return fallback;
  const lower = raw.trim().toLowerCase();
  if (lower === "true" || lower === "1") return true;
  if (lower === "false" || lower === "0") return false;
  throw new CalendarError(`Invalid boolean parameter "${name}": "${raw}". Expected true or false.`);
}

export function createApp(): Hono {
  const app = new Hono();

  // Open CORS for browser, curl, and MCP Streamable HTTP clients
  app.use("*", async (c, next) => {
    c.header("Access-Control-Allow-Origin", "*");
    c.header("Access-Control-Allow-Methods", "GET, POST, HEAD, OPTIONS, DELETE");
    c.header(
      "Access-Control-Allow-Headers",
      "Content-Type, Mcp-Session-Id, MCP-Protocol-Version",
    );
    c.header("Access-Control-Expose-Headers", "Mcp-Session-Id, MCP-Protocol-Version");

    if (c.req.method === "OPTIONS") {
      return c.body(null, 204);
    }

    await next();
  });

  app.get("/", (c) => {
    const accept = (c.req.header("Accept") ?? "").toLowerCase();
    const wantsJson =
      accept.includes("application/json") && !accept.includes("text/html");

    if (wantsJson) {
      c.header("Cache-Control", IMMUTABLE_CACHE_CONTROL);
      return c.json({
        service: "youbi.2-38.com",
        name: "youbi",
        description: SERVICE_DESCRIPTION,
        baseUrl: "https://youbi.2-38.com",
        mcp: {
          endpoint: "https://youbi.2-38.com/mcp",
          transport: "streamable-http",
          auth: "none",
          readOnly: true,
          extensions: [SKILLS_EXTENSION_ID],
          skills: [
            {
              name: SKILL_NAME,
              uri: SKILL_URI,
              url: "https://youbi.2-38.com/skill.md",
            },
          ],
          tools: MCP_TOOLS.map((t) => t.name),
        },
        endpoints: [
          { method: "GET", path: "/health", description: "Health check" },
          { method: "GET", path: "/skill.md", description: "Agent skill definition (Markdown)" },
          { method: "GET", path: "/.well-known/mcp.json", description: "MCP & Skills discovery metadata" },
          { method: "GET", path: "/v1/now", description: "Current JST & UTC time with today's day info" },
          { method: "GET", path: "/v1/day", query: ["date?"], description: "Day info & Japanese era (defaults to today JST)" },
          { method: "GET", path: "/v1/calendar/:year/:month", query: ["format?"], description: "Month calendar JSON or plain text grid (?format=text)" },
          { method: "GET", path: "/v1/range", query: ["from", "to"], description: "All dates with weekdays in a range (max 366 days)" },
          { method: "GET", path: "/v1/find", query: ["weekday", "from?", "direction?", "includeFrom?", "year?", "month?", "nth?"], description: "Reverse weekday lookup (next/prev, nth/last, or all in month)" },
          { method: "GET", path: "/v1/verify", query: ["text?", "items?", "defaultYear?"], description: "Verify date+weekday items or scan free text" },
          { method: "POST", path: "/v1/verify", body: "{ items?, text?, defaultYear? }", description: "Batch or free-text weekday verification" },
          { method: "POST", path: "/mcp", description: "Read-only Streamable HTTP MCP JSON-RPC 2.0 endpoint (with SEP-2640 Skills over MCP)" },
        ],
      });
    }

    c.header("Cache-Control", NO_STORE_CACHE_CONTROL);
    return c.html(renderDocsHtml(getNowJst()));
  });

  app.get("/health", (c) => {
    c.header("Cache-Control", NO_STORE_CACHE_CONTROL);
    return c.json({ ok: true, service: "youbi.2-38.com" });
  });

  const serveSkillMarkdown = (c: {
    body: (data: string, status: 200, headers: Record<string, string>) => Response;
  }) => {
    return c.body(SKILL_MD, 200, {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control": SKILL_CACHE_CONTROL,
    });
  };

  app.get("/skill.md", serveSkillMarkdown);
  app.get("/SKILL.md", serveSkillMarkdown);

  app.get("/.well-known/mcp.json", (c) => {
    c.header("Cache-Control", SKILL_CACHE_CONTROL);
    return c.json({
      name: SKILL_NAME,
      description: SERVICE_DESCRIPTION,
      endpoint: "https://youbi.2-38.com/mcp",
      transport: "streamable-http",
      auth: "none",
      readOnly: true,
      extensions: [SKILLS_EXTENSION_ID],
      skills: [
        {
          name: SKILL_NAME,
          uri: SKILL_URI,
          url: "https://youbi.2-38.com/skill.md",
        },
      ],
      repository: "https://github.com/kandotrun/youbi",
      tools: MCP_TOOLS.map((t) => t.name),
    });
  });

  app.get("/v1/now", (c) => {
    c.header("Cache-Control", NO_STORE_CACHE_CONTROL);
    return c.json(getNowJst());
  });

  app.get("/v1/day", (c) => {
    const dateParam = c.req.query("date");
    if (dateParam !== undefined && dateParam !== "") {
      const info = getDayInfo(dateParam);
      c.header("Cache-Control", IMMUTABLE_CACHE_CONTROL);
      return c.json(info);
    }
    c.header("Cache-Control", NO_STORE_CACHE_CONTROL);
    return c.json(getDayInfo(getNowJst().date));
  });

  app.get("/v1/calendar/:year/:month", (c) => {
    const year = parseStrictIntParam(c.req.param("year"), "year");
    const month = parseStrictIntParam(c.req.param("month"), "month");
    const calendar = getMonthCalendar(year, month);
    const format = c.req.query("format")?.trim().toLowerCase();

    c.header("Cache-Control", IMMUTABLE_CACHE_CONTROL);
    if (format === "text") {
      return c.text(formatMonthCalendarText(calendar), 200, {
        "Content-Type": "text/plain; charset=utf-8",
      });
    }
    if (format !== undefined && format !== "" && format !== "json") {
      throw new CalendarError(`Invalid format: "${format}". Expected "json" or "text".`);
    }
    return c.json(calendar);
  });

  app.get("/v1/range", (c) => {
    const from = c.req.query("from");
    const to = c.req.query("to");
    if (!from || !to) {
      throw new CalendarError('Both "from" and "to" query parameters (YYYY-MM-DD) are required.');
    }
    const result = getDateRange(from, to);
    c.header("Cache-Control", IMMUTABLE_CACHE_CONTROL);
    return c.json(result);
  });

  app.get("/v1/find", (c) => {
    const weekday = c.req.query("weekday");
    if (!weekday) {
      throw new CalendarError('Query parameter "weekday" is required.');
    }

    const yearRaw = c.req.query("year");
    const monthRaw = c.req.query("month");
    const fromRaw = c.req.query("from");
    const hasMonthParams = yearRaw !== undefined || monthRaw !== undefined;

    if (hasMonthParams && fromRaw !== undefined) {
      throw new CalendarError('Specify either ("year" and "month") OR "from", not both.');
    }

    if (hasMonthParams) {
      if (yearRaw === undefined || monthRaw === undefined) {
        throw new CalendarError('Both "year" and "month" are required for monthly lookup.');
      }
      const year = parseStrictIntParam(yearRaw, "year");
      const month = parseStrictIntParam(monthRaw, "month");
      const nthRaw = c.req.query("nth");

      let nth: number | "last" | undefined;
      if (nthRaw !== undefined && nthRaw !== "") {
        const trimmed = nthRaw.trim().toLowerCase();
        if (trimmed === "last") {
          nth = "last";
        } else {
          nth = parseStrictIntParam(trimmed, "nth");
        }
      }

      const result =
        nth === undefined
          ? findWeekday({ weekday, year, month })
          : findWeekday({ weekday, year, month, nth });

      c.header("Cache-Control", IMMUTABLE_CACHE_CONTROL);
      if (result.mode === "nth" && !result.found) {
        return c.json(
          {
            error: result.message ?? "Requested weekday occurrence does not exist in this month.",
            ...result,
          },
          404,
        );
      }
      return c.json(result);
    }

    const usesDefaultToday = fromRaw === undefined || fromRaw === "";
    const from = usesDefaultToday ? getNowJst().date : fromRaw;
    const directionRaw = (c.req.query("direction") ?? "next").trim().toLowerCase();
    if (directionRaw !== "next" && directionRaw !== "prev") {
      throw new CalendarError(
        `Invalid direction: "${directionRaw}". Expected "next" or "prev".`,
      );
    }
    const includeFrom = parseBooleanParam(
      c.req.query("includeFrom") ?? c.req.query("include_from"),
      "includeFrom",
      false,
    );

    const result = findWeekday({
      weekday,
      from,
      direction: directionRaw,
      includeFrom,
    });
    c.header(
      "Cache-Control",
      usesDefaultToday ? NO_STORE_CACHE_CONTROL : IMMUTABLE_CACHE_CONTROL,
    );
    return c.json(result);
  });

  app.get("/v1/verify", (c) => {
    const text = c.req.query("text");
    const itemsParams = c.req.queries("items");
    const defaultYearRaw = c.req.query("defaultYear") ?? c.req.query("default_year");

    const items: string[] | undefined =
      itemsParams && itemsParams.length > 0
        ? itemsParams
            .flatMap((chunk) => chunk.split(","))
            .map((s) => s.trim())
            .filter((s) => s.length > 0)
        : undefined;

    const defaultYear =
      defaultYearRaw !== undefined && defaultYearRaw !== ""
        ? parseStrictIntParam(defaultYearRaw, "defaultYear")
        : undefined;

    const result = verifyCombined({
      text,
      items: items && items.length > 0 ? items : undefined,
      defaultYear,
    });

    c.header("Cache-Control", NO_STORE_CACHE_CONTROL);
    return c.json(result);
  });

  app.post("/v1/verify", async (c) => {
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      throw new CalendarError("Invalid JSON request body.", "INVALID_JSON", 400);
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      throw new CalendarError("Request body must be a JSON object.");
    }

    const record = body as Record<string, unknown>;
    const text = record.text;
    const items = record.items;
    const defaultYearRaw = record.defaultYear ?? record.default_year;

    if (text !== undefined && typeof text !== "string") {
      throw new CalendarError('"text" must be a string.');
    }
    if (items !== undefined && !Array.isArray(items)) {
      throw new CalendarError('"items" must be an array.');
    }
    if (
      defaultYearRaw !== undefined &&
      (typeof defaultYearRaw !== "number" || !Number.isInteger(defaultYearRaw))
    ) {
      throw new CalendarError('"defaultYear" must be an integer.');
    }

    const result = verifyCombined({
      text,
      items: items as readonly VerifyItemInput[] | undefined,
      defaultYear: defaultYearRaw,
    });

    c.header("Cache-Control", NO_STORE_CACHE_CONTROL);
    return c.json(result);
  });

  app.route("/mcp", createMcpApp());

  app.notFound((c) => {
    return c.json(
      {
        error: "Not Found",
        path: c.req.path,
      },
      404,
    );
  });

  app.onError((err, c) => {
    if (err instanceof CalendarError) {
      return c.json(
        {
          error: err.message,
          code: err.code,
        },
        err.status as 400 | 404 | 500,
      );
    }
    return c.json(
      {
        error: "Internal Server Error",
      },
      500,
    );
  });

  return app;
}

const app = createApp();

export default app;
