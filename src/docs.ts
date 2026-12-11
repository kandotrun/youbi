import type { NowJstInfo } from "./calendar.js";

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function codeBlock(id: string, label: string, code: string): string {
  return `<div class="snippet">
  <div class="snippet-head">
    <span>${escapeHtml(label)}</span>
    <button type="button" class="copy-btn" data-copy-target="${escapeHtml(id)}">コピー</button>
  </div>
  <pre><code id="${escapeHtml(id)}">${escapeHtml(code)}</code></pre>
</div>`;
}

export function renderDocsHtml(now: NowJstInfo): string {
  const eraText = now.era ? `（${now.era.label}）` : "";
  const todayBadge = `${now.year}年${now.month}月${now.day}日(${now.weekdayJa}) ${eraText}・JST`;

  return `<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>youbi.2-38.com — 日本の曜日・和暦・カレンダー・曜日検算 API &amp; MCP</title>
  <style>
    :root {
      color-scheme: light dark;
      --bg: #fafafa;
      --fg: #18181b;
      --muted: #52525b;
      --card: #ffffff;
      --border: #e4e4e7;
      --code-bg: #f4f4f5;
      --accent: #2563eb;
      --accent-soft: #eff6ff;
      --badge-bg: #f4f4f5;
    }
    @media (prefers-color-scheme: dark) {
      :root {
        --bg: #09090b;
        --fg: #f4f4f5;
        --muted: #a1a1aa;
        --card: #18181b;
        --border: #27272a;
        --code-bg: #111113;
        --accent: #60a5fa;
        --accent-soft: #172554;
        --badge-bg: #27272a;
      }
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 2.5rem 1.25rem 4rem;
      background: var(--bg);
      color: var(--fg);
      font-family: -apple-system, BlinkMacSystemFont, "Hiragino Sans", "Hiragino Kaku Gothic ProN", "Noto Sans JP", "Segoe UI", sans-serif;
      line-height: 1.65;
    }
    main {
      max-width: 820px;
      margin: 0 auto;
    }
    header {
      margin-bottom: 2.25rem;
      padding-bottom: 1.5rem;
      border-bottom: 1px solid var(--border);
    }
    .title-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.75rem;
    }
    h1 {
      margin: 0;
      font-size: 1.75rem;
      letter-spacing: -0.02em;
    }
    .badge {
      display: inline-block;
      padding: 0.2rem 0.65rem;
      border-radius: 999px;
      font-size: 0.85rem;
      background: var(--badge-bg);
      border: 1px solid var(--border);
      color: var(--fg);
    }
    .lead {
      margin: 0.75rem 0 0;
      color: var(--muted);
      font-size: 1rem;
    }
    h2 {
      margin: 2.25rem 0 0.85rem;
      font-size: 1.2rem;
      letter-spacing: -0.01em;
    }
    h3 {
      margin: 1.25rem 0 0.5rem;
      font-size: 0.98rem;
    }
    p { margin: 0.5rem 0; }
    .snippet {
      margin: 0.85rem 0;
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 10px;
      overflow: hidden;
    }
    .snippet-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 0.45rem 0.85rem;
      font-size: 0.82rem;
      color: var(--muted);
      border-bottom: 1px solid var(--border);
    }
    .copy-btn {
      appearance: none;
      border: 1px solid var(--border);
      background: var(--bg);
      color: var(--fg);
      border-radius: 6px;
      padding: 0.2rem 0.6rem;
      font-size: 0.78rem;
      cursor: pointer;
    }
    .copy-btn:hover {
      border-color: var(--accent);
      color: var(--accent);
    }
    pre {
      margin: 0;
      padding: 0.85rem 1rem;
      background: var(--code-bg);
      overflow-x: auto;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 0.85rem;
      line-height: 1.5;
    }
    code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 0.88em;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin: 0.75rem 0;
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 10px;
      overflow: hidden;
      font-size: 0.9rem;
    }
    th, td {
      text-align: left;
      padding: 0.6rem 0.8rem;
      border-bottom: 1px solid var(--border);
      vertical-align: top;
    }
    tr:last-child td { border-bottom: none; }
    th {
      color: var(--muted);
      font-weight: 600;
      font-size: 0.82rem;
      background: var(--code-bg);
    }
    .method {
      display: inline-block;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 0.75rem;
      font-weight: 700;
      padding: 0.1rem 0.4rem;
      border-radius: 4px;
      background: var(--accent-soft);
      color: var(--accent);
      margin-right: 0.35rem;
    }
    footer {
      margin-top: 3rem;
      padding-top: 1.25rem;
      border-top: 1px solid var(--border);
      color: var(--muted);
      font-size: 0.85rem;
    }
    a { color: var(--accent); text-decoration: none; }
    a:hover { text-decoration: underline; }
  </style>
</head>
<body>
  <main>
    <header>
      <div class="title-row">
        <h1>youbi.2-38.com</h1>
        <span class="badge">${escapeHtml(todayBadge)}</span>
      </div>
      <p class="lead">
        日本の曜日・和暦（明治〜令和）・月間カレンダー・曜日逆引き・自由文の曜日ミス検算（例: <code>12/14(火)</code> → <code>12/14(月)</code>）を行う、外部依存ゼロの REST API ＆ 読み取り専用 Streamable HTTP MCP サーバーです。
      </p>
    </header>

    <section>
      <h2>MCP サーバー接続設定</h2>
      <p>エンドポイント: <code>https://youbi.2-38.com/mcp</code>（認証不要・ステートレス・読み取り専用・<code>SEP-2640</code> Skills over MCP 対応）</p>
      ${codeBlock("mcp-claude", "Claude Code", "claude mcp add --transport http youbi https://youbi.2-38.com/mcp")}
      ${codeBlock("mcp-codex", "Codex CLI", "codex mcp add youbi --url https://youbi.2-38.com/mcp")}
      ${codeBlock("mcp-gemini", "Gemini CLI", "gemini mcp add --transport http youbi https://youbi.2-38.com/mcp")}
      ${codeBlock("mcp-orca", "Orca", "orca bot tools add https://youbi.2-38.com/mcp")}
    </section>

    <section>
      <h2>Skills over MCP (SEP-2640) &amp; スキル導入</h2>
      <p>
        本サーバーは公式 <strong>Skills over MCP (<code>SEP-2640</code> / <code>io.modelcontextprotocol/skills</code>)</strong> に対応しており、<code>skills/list</code>・<code>skills/get</code>・<code>resources/list</code>・<code>resources/read</code> 経由で <code>skill://youbi-mcp/SKILL.md</code> を直接配信します。
      </p>
      <p>
        HTTP からも <a href="/skill.md"><code>GET /skill.md</code></a>・<a href="/.well-known/mcp.json"><code>GET /.well-known/mcp.json</code></a> で取得できます。
      </p>
      ${codeBlock("skill-cli", "Skills CLI でインストール", "npx skills add kandotrun/youbi")}
      ${codeBlock(
        "agent-install-prompt",
        "AI エージェント用インストールプロンプト（そのまま貼り付け）",
        `日本の日付・曜日・和暦のハルシネーションを防ぐため、youbi MCP サーバーとスキルを環境にセットアップしてください。
- MCP URL (Streamable HTTP・認証不要・読み取り専用・SEP-2640 対応): https://youbi.2-38.com/mcp
- Skill Markdown: https://youbi.2-38.com/skill.md
- MCP Discovery JSON: https://youbi.2-38.com/.well-known/mcp.json
- Skills CLI: npx skills add kandotrun/youbi
導入後、日付と曜日を含む文章を出力する前は必ず verify_weekdays または get_day_info で検算してください。`,
      )}
    </section>

    <section>
      <h2>MCP ツール一覧</h2>
      <table>
        <thead>
          <tr>
            <th>ツール名</th>
            <th>用途</th>
          </tr>
        </thead>
        <tbody>
          <tr><td><code>get_now_jst</code></td><td>現在の JST 日時・曜日・土日判定・和暦を取得</td></tr>
          <tr><td><code>get_day_info</code></td><td>指定日（<code>YYYY-MM-DD</code>）の曜日・和暦・ISO 週番号・土日/うるう年判定を取得</td></tr>
          <tr><td><code>verify_weekdays</code></td><td>自由文や日付リストから「12/14(火)」のような曜日ミスを検出して修正案を返却</td></tr>
          <tr><td><code>get_month_calendar</code></td><td>指定年月の和暦と週別 <code>日付+曜日</code> カレンダーを省トークン形式で取得</td></tr>
          <tr><td><code>get_date_range</code></td><td>指定期間（最大366日）の月別 <code>日付+曜日</code> 一覧を省トークン形式で取得</td></tr>
          <tr><td><code>find_weekday</code></td><td>次/前の◯曜日、第N◯曜日、月末最終◯曜日、月内の全◯曜日を逆引き</td></tr>
        </tbody>
      </table>
    </section>

    <section>
      <h2>REST API エンドポイント</h2>
      <table>
        <thead>
          <tr>
            <th>エンドポイント</th>
            <th>説明</th>
          </tr>
        </thead>
        <tbody>
          <tr><td><span class="method">GET</span><code>/v1/now</code></td><td>現在の JST / UTC 時刻と今日の曜日・和暦</td></tr>
          <tr><td><span class="method">GET</span><code>/v1/day?date=YYYY-MM-DD</code></td><td>指定日（省略時は今日 JST）の曜日・和暦情報</td></tr>
          <tr><td><span class="method">GET</span><code>/v1/calendar/:year/:month</code></td><td>月間カレンダー（<code>?format=text</code> でテキスト表）</td></tr>
          <tr><td><span class="method">GET</span><code>/v1/range?from=...&amp;to=...</code></td><td>期間内の全日付と曜日（最大366日）</td></tr>
          <tr><td><span class="method">GET</span><code>/v1/find</code></td><td>曜日逆引き（<code>from</code>+<code>direction</code> または <code>year</code>+<code>month</code>+<code>nth</code>）</td></tr>
          <tr><td><span class="method">GET</span><span class="method">POST</span><code>/v1/verify</code></td><td>日付＋曜日リストや自由文の曜日ミス検算</td></tr>
          <tr><td><span class="method">POST</span><code>/mcp</code></td><td>Streamable HTTP MCP（JSON-RPC 2.0・SEP-2640 <code>io.modelcontextprotocol/skills</code> 対応）</td></tr>
          <tr><td><span class="method">GET</span><code>/skill.md</code></td><td>エージェント用 <code>SKILL.md</code>（<code>/SKILL.md</code> エイリアスあり）</td></tr>
          <tr><td><span class="method">GET</span><code>/.well-known/mcp.json</code></td><td>MCP・スキルディスカバリ JSON</td></tr>
          <tr><td><span class="method">GET</span><code>/health</code></td><td>ヘルスチェック</td></tr>
        </tbody>
      </table>

      <h3>curl サンプル</h3>
      ${codeBlock(
        "curl-day",
        "指定日の曜日・和暦を取得",
        "curl -s 'https://youbi.2-38.com/v1/day?date=2026-12-14'",
      )}
      ${codeBlock(
        "curl-verify",
        "自由文の曜日ミスを検算（POST /v1/verify）",
        `curl -s -X POST 'https://youbi.2-38.com/v1/verify' \\
  -H 'Content-Type: application/json' \\
  -d '{"text":"12/14(火)と12/27(日)、あと2027年3月8日（月）に予定あり","defaultYear":2026}'`,
      )}
      ${codeBlock(
        "curl-find",
        "月末最終金曜日を逆引き",
        "curl -s 'https://youbi.2-38.com/v1/find?year=2026&month=12&weekday=金&nth=last'",
      )}
      ${codeBlock(
        "curl-cal",
        "月間テキストカレンダーを取得",
        "curl -s 'https://youbi.2-38.com/v1/calendar/2026/12?format=text'",
      )}
    </section>

    <footer>
      JSON ディレクトリ取得: <code>curl -H 'Accept: application/json' https://youbi.2-38.com/</code>
    </footer>
  </main>
  <script>
    document.querySelectorAll('.copy-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-copy-target');
        const el = id ? document.getElementById(id) : null;
        if (!el) return;
        try {
          await navigator.clipboard.writeText(el.textContent || '');
          const orig = btn.textContent;
          btn.textContent = 'コピー済み';
          setTimeout(() => { btn.textContent = orig; }, 1500);
        } catch {
          btn.textContent = '失敗';
        }
      });
    });
  </script>
</body>
</html>`;
}
