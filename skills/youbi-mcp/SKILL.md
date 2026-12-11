---
name: youbi-mcp
description: Verify dates, weekdays, and Japanese eras (和暦) with the youbi MCP server before writing schedules, emails, meeting invitations, deadlines, or calendar prose so weekday hallucinations (e.g. "12/14(火)" when Dec 14 is Monday) never ship.
---

# youbi MCP — 曜日・和暦・カレンダー検算スキル

LLM は暗算で日付から曜日を推測すると頻繁に誤ります（例: 2026年12月14日は月曜なのに `12/14(火)` と書いてしまう）。
**スケジュール・メール・議事録・締切案内・イベント告知など、日付と曜日を含む文章を出力する前に必ず `youbi` MCP ツールで検算してください。**

## 接続先

- Streamable HTTP MCP URL: `https://youbi.2-38.com/mcp`（認証不要・読み取り専用）

## 使い分けガイド

1. **「今日・明日・来週」など相対日付を扱うとき**
   - まず `get_now_jst` を呼び、現在の JST 日付・曜日・和暦を確認する。
2. **特定日の曜日や和暦を調べたいとき**
   - `get_day_info` に `date: "YYYY-MM-DD"` を渡す。
3. **「次の火曜日」「第3金曜日」「月末最終金曜日」などを日付に変換するとき**
   - `find_weekday` を使う（暗算しない）。
   - 例: `{ "weekday": "金", "year": 2026, "month": 12, "nth": "last" }`
   - 例: `{ "weekday": "火", "from": "2026-12-11", "direction": "next" }`
4. **週間・月間スケジュールを作成するとき**
   - `get_date_range` または `get_month_calendar` で確定した日付・曜日一覧を先に取得する。
5. **文章をユーザーへ送る直前の最終チェック（必須）**
   - 作成した下書き全体（または日付＋曜日のリスト）を `verify_weekdays` に渡す。
   - `allValid: false` の場合は `results[].corrected` または `correctedText` に従って必ず修正してから出力する。

## ルール

- 日付と曜日を頭の中で計算しない。1件だけでも `get_day_info` または `verify_weekdays` で確認する。
- 年を省略した表記（例: `12/14(火)`）を検算するときは、対象年が明確なら `default_year` を明示する。
- 存在しない日付（例: `2026-02-29`、`2026-04-31`）や存在しない第5曜日が返った場合は、そのまま書かずにユーザーへ確認・修正する。
