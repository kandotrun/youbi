---
name: youbi-mcp
description: Verify dates, weekdays, and Japanese eras (和暦) with the youbi MCP server before writing schedules, emails, meeting invitations, deadlines, or calendar prose so weekday hallucinations (e.g. "12/14(火)" when Dec 14 is Monday) never ship.
license: MIT
metadata:
  version: "1.0.0"
  author: "Kan Ninomiya / kandotrun"
---

# youbi MCP — 曜日・和暦・カレンダー検算スキル

LLM は暗算で日付から曜日を推測すると頻繁に誤ります（例: 2026年12月14日は月曜なのに `12/14(火)` と書いてしまう）。
**スケジュール・メール・議事録・締切案内・イベント告知など、日付と曜日を含む文章を出力する前に必ず `youbi` MCP ツールで検算してください。**

## 接続先・ディスカバリ

- Streamable HTTP MCP URL: `https://youbi.2-38.com/mcp`（認証不要・ステートレス・読み取り専用・`io.modelcontextprotocol/skills` 対応）
- Skill Markdown URL: `https://youbi.2-38.com/skill.md`
- MCP Discovery JSON: `https://youbi.2-38.com/.well-known/mcp.json`

## ツール使い分けガイド（省トークン応答）

1. **「今日・明日・来週」など相対日付を扱うとき — `get_now_jst`**
   - 現在の JST 日時・曜日・土日判定・和暦を最小化 JSON で取得する。
2. **特定日の曜日や和暦を調べたいとき — `get_day_info`**
   - `date: "YYYY-MM-DD"`（省略時は今日 JST）を渡し、曜日・和暦・ISO 週番号・土日/うるう年判定を最小化 JSON で取得する。
3. **「次の火曜日」「第3金曜日」「月末最終金曜日」「月内の全火曜日」などを日付に変換するとき — `find_weekday`**
   - 暗算せず、相対検索または月内検索で逆引きする。
   - 例（月末最終金曜）: `{ "weekday": "金", "year": 2026, "month": 12, "nth": "last" }`
   - 例（次の火曜）: `{ "weekday": "火", "from": "2026-12-11", "direction": "next" }`
   - 例（月内の全火曜）: `{ "weekday": "火", "year": 2026, "month": 12 }`
4. **月間・週間スケジュールを作成するとき — `get_month_calendar` / `get_date_range`**
   - `get_month_calendar` は和暦と週別コンパクト表記（例: `W1: 1火 2水 3木 4金 5土`）を返す。
   - `get_date_range` は指定期間（最大 366 日）の月別 `日付+曜日` 一覧をコンパクトテキストで返す。
5. **文章をユーザーへ送る直前の最終チェック（必須） — `verify_weekdays`**
   - 作成した下書き全体（`text`）または日付＋曜日リスト（`items`）を `verify_weekdays` に渡す。
   - `allValid: false` の場合は `results[].corrected` または `correctedText` に従って必ず修正してから出力する（`allValid: true` のときは冗長な `correctedText` は省略される）。

## ルール

- 日付と曜日を頭の中で計算しない。1件だけでも `get_day_info` または `verify_weekdays` で確認する。
- 年を省略した表記（例: `12/14(火)`）を検算するときは、対象年が明確なら `default_year` を明示する。
- 存在しない日付（例: `2026-02-29`、`2026-04-31`）や存在しない第5曜日が返った場合は、そのまま書かずにユーザーへ確認・修正する。
