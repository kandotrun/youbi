# youbi (`youbi.2-38.com`)

日本の曜日・和暦（明治〜令和）・月間カレンダー・曜日逆引き・自由文の曜日ミス検算を行う、外部依存ゼロの Cloudflare Workers + Hono REST API ＆ 読み取り専用 Streamable HTTP MCP サーバーです。

LLM が文章中で起こしがちな **「12/14(火)」（実際は月曜）** のような曜日ハルシネーションを、確定的なグレゴリオ暦計算で即座に検出・修正できます。

- 本番 URL: `https://youbi.2-38.com`
- MCP エンドポイント: `https://youbi.2-38.com/mcp`（認証不要・ステートレス・読み取り専用）

## MCP クライアント設定

### Claude Code

```sh
claude mcp add --transport http youbi https://youbi.2-38.com/mcp
```

### Codex CLI

```sh
codex mcp add youbi --url https://youbi.2-38.com/mcp
```

### Gemini CLI

```sh
gemini mcp add --transport http youbi https://youbi.2-38.com/mcp
```

### Orca

```sh
orca bot tools add https://youbi.2-38.com/mcp
```

エージェント向けスキルも [skills/youbi-mcp/SKILL.md](skills/youbi-mcp/SKILL.md) に同梱しています。

## 提供 MCP ツール（すべて読み取り専用・省トークン出力）

MCP ツール応答は LLM の読み取り精度とトークン効率を最適化するため、`structuredContent` の重複を省き、コンパクトなテキスト（週別/月別の `日付+曜日` 表記）または最小化 JSON で返却します（REST `/v1/*` API は完全な JSON スキーマを維持）。

| ツール名 | 概要 |
| --- | --- |
| `get_now_jst` | 現在の JST (`Asia/Tokyo`) 日時・曜日・土日判定・和暦を最小化 JSON で取得 |
| `get_day_info` | 指定日 (`YYYY-MM-DD`) の曜日・和暦・ISO 週番号・土日/うるう年判定を取得 |
| `verify_weekdays` | 日付＋曜日リストや自由文から曜日ミス（例: `12/14(火)` → `12/14(月)`）を検出・修正 |
| `get_month_calendar` | 指定年月の和暦と週別 `日付+曜日`（例: `W1: 1火 2水 3木 4金 5土`）を取得 |
| `get_date_range` | 指定期間（最大 366 日）の月別 `日付+曜日` 一覧をコンパクトテキストで取得 |
| `find_weekday` | 次/前の◯曜日、第 N ◯曜日、月末最終◯曜日、月内の全◯曜日を逆引き |

## REST API エンドポイント

| メソッド | パス | 説明 |
| --- | --- | --- |
| `GET` | `/` | ドキュメント HTML（`Accept: application/json` で API ディレクトリ JSON） |
| `GET` | `/health` | ヘルスチェック (`{ "ok": true, "service": "youbi.2-38.com" }`) |
| `GET` | `/v1/now` | 現在の JST / UTC 時刻と今日の曜日・和暦 |
| `GET` | `/v1/day?date=YYYY-MM-DD` | 指定日の曜日・和暦情報（`date` 省略時は今日 JST） |
| `GET` | `/v1/calendar/:year/:month` | 月間カレンダー JSON（`?format=text` で等幅テキスト表） |
| `GET` | `/v1/range?from=YYYY-MM-DD&to=YYYY-MM-DD` | 期間内の全日付と曜日（最大 366 日） |
| `GET` | `/v1/find` | 曜日逆引き（相対検索 / 第 N 曜日 / 月末最終曜日 / 月内全件） |
| `GET` | `/v1/verify` | クエリ指定で曜日ミス検算（`?text=...` / `?items=...` / `&defaultYear=...`） |
| `POST` | `/v1/verify` | JSON ボディで一括・自由文の曜日ミス検算 |
| `POST` | `/mcp` | Streamable HTTP MCP (JSON-RPC 2.0) |

### `curl` 使用例

```sh
# 現在の JST 日時と曜日・和暦
curl -s 'https://youbi.2-38.com/v1/now'

# 指定日の曜日・和暦
curl -s 'https://youbi.2-38.com/v1/day?date=2026-12-14'

# 自由文の曜日ミスを検算（12/14(火) を誤りとして検出し 12/14(月) を提案）
curl -s -X POST 'https://youbi.2-38.com/v1/verify' \
  -H 'Content-Type: application/json' \
  -d '{"text":"12/14(火)と12/27(日)、あと2027年3月8日（月）に予定あり","defaultYear":2026}'

# 構造化リストの曜日検算
curl -s -X POST 'https://youbi.2-38.com/v1/verify' \
  -H 'Content-Type: application/json' \
  -d '{"items":["2026-12-14(火)",{"date":"2026-12-27","expectedWeekday":"日"}]}'

# 月間カレンダー（テキスト形式）
curl -s 'https://youbi.2-38.com/v1/calendar/2026/12?format=text'

# 曜日逆引き: 2026-12-11 の次の火曜日
curl -s 'https://youbi.2-38.com/v1/find?weekday=%E7%81%AB&from=2026-12-11&direction=next'

# 曜日逆引き: 2026年12月の月末最終金曜日
curl -s 'https://youbi.2-38.com/v1/find?year=2026&month=12&weekday=%E9%87%91&nth=last'
```

## 開発・テスト

```sh
npm ci
npm run typecheck
npm test
npm run dev
```

`main` ブランチへのプッシュで Cloudflare Workers Builds により自動テスト・デプロイされます。
