#!/usr/bin/env python3
"""
Route 0（ルート・ゼロ）連載自動公開・スケジュール管理スクリプト
機能:
  1. contents/episodes.json の start_date に基づき、各話の公開日を自動計算
  2. 実行日（JST）時点での「公開済み話数」と「近日公開話数」を判定
  3. assets/data/published_schedule.json を生成（WebサイトのUIに自動連動）
  4. 当日公開エピソードの X (Twitter) 投稿用文面を生成
"""

import json
import os
import sys
from datetime import datetime, timedelta, timezone

# JST タイムゾーン (+09:00)
JST = timezone(timedelta(hours=9))

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CONFIG_PATH = os.path.join(BASE_DIR, "contents", "episodes.json")
OUTPUT_JSON_PATH = os.path.join(BASE_DIR, "assets", "data", "published_schedule.json")
TODAY_POST_PATH = os.path.join(BASE_DIR, "contents", "today_x_post.txt")

os.makedirs(os.path.dirname(OUTPUT_JSON_PATH), exist_ok=True)

def main():
    # 実行日時判定 (引数で任意日付のテストシミュレーション可能: --date 2028-10-15)
    now_jst = datetime.now(JST)
    if len(sys.argv) >= 3 and sys.argv[1] == "--date":
        sim_date_str = sys.argv[2]
        now_jst = datetime.strptime(sim_date_str, "%Y-%m-%d").replace(tzinfo=JST)
        print(f"[Simulation Mode] 判定基準日: {now_jst.strftime('%Y-%m-%d')}")
    else:
        print(f"[Current Mode] 実行日 (JST): {now_jst.strftime('%Y-%m-%d %H:%M:%S')}")

    with open(CONFIG_PATH, "r", encoding="utf-8") as f:
        data = json.load(f)

    start_date_str = data["schedule_config"]["start_date"]
    start_dt = datetime.strptime(start_date_str, "%Y-%m-%d").replace(tzinfo=JST)
    interval = data["schedule_config"].get("interval_days", 1)

    published_list = []
    upcoming_list = []
    today_episode = None

    for ep in data["episodes"]:
        # 公開予定日の計算
        ep_date = start_dt + timedelta(days=ep["relative_day"] * interval)
        ep_date_str = ep_date.strftime("%Y-%m-%d")
        
        is_published = now_jst.date() >= ep_date.date()
        is_today = now_jst.date() == ep_date.date()

        ep_status = {
            "ep": ep["ep"],
            "slug": ep["slug"],
            "title": ep["title"],
            "publish_date": ep_date_str,
            "is_published": is_published,
            "is_new": is_today,
            "scene_image": ep["scene_image"] if is_published else "assets/images/keyvisual.webp",
            "teaser": ep.get("teaser", ""),
            "summary": ep["summary"] if is_published else ep.get("teaser", f"【{ep_date_str} 20:00 解禁予定】"),
            "x_post_draft": ep["x_post_draft"]
        }

        if is_published:
            published_list.append(ep_status)
        else:
            upcoming_list.append(ep_status)

        if is_today:
            today_episode = ep_status

    output_payload = {
        "series_title": data["series_title"],
        "updated_at_jst": now_jst.strftime("%Y-%m-%d %H:%M:%S"),
        "total_episodes": len(data["episodes"]),
        "published_count": len(published_list),
        "start_date": start_date_str,
        "is_series_started": len(published_list) > 0,
        "is_series_completed": len(upcoming_list) == 0,
        "episodes": published_list + upcoming_list
    }

    with open(OUTPUT_JSON_PATH, "w", encoding="utf-8") as f:
        json.dump(output_payload, f, ensure_ascii=False, indent=2)

    print(f"\n公開スケジュールを更新しました: {OUTPUT_JSON_PATH}")
    print(f"・全 {len(data['episodes'])} 話中、公開中: {len(published_list)} 話 / 近日公開: {len(upcoming_list)} 話")

    # X投稿用テキストの出力
    if today_episode:
        post_content = f"{today_episode['x_post_draft']}\n\n▼ 公式Webページで読む\nhttps://route0.ecolifechallenge.com/\n\n（※本日の添付画像: {today_episode['scene_image']}）"
        with open(TODAY_POST_PATH, "w", encoding="utf-8") as f:
            f.write(post_content)
        print(f"\n[本日公開エピソードあり] X用投稿文を書き出しました: {TODAY_POST_PATH}")
        print("-" * 50)
        print(post_content)
        print("-" * 50)
    else:
        if len(published_list) == 0:
            msg = f"連載開始前です。（開始予定日: {start_date_str}）"
        else:
            msg = "本日は新規エピソードの公開日ではありません。"
        with open(TODAY_POST_PATH, "w", encoding="utf-8") as f:
            f.write(msg)
        print(f"\n{msg}")

if __name__ == "__main__":
    main()
