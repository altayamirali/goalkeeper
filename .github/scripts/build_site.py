#!/usr/bin/env python3
"""Собирает сайт: копирует site/ в _site/ и кладёт рядом data.json с целями из issues.

Запускается GitHub Action'ом при каждом изменении цели. Локально:
    GH_REPO=altayamirali/goalkeeper python3 .github/scripts/build_site.py
    python3 -m http.server -d _site
"""

import datetime as dt
import json
import re
import shutil
from pathlib import Path

from goals import TYPE_LABELS, api, is_goal, label_names, list_issues, owner, repo, sections, tasks

YEAR = 2027  # год, на который цели; в следующем году поменять здесь
NOTES_LIMIT = 30  # сколько последних записей журнала показывать у цели
ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "_site"


def notes(issue: dict, author: str) -> list[dict]:
    """Журнал цели — комментарии владельца, от старых к новым."""
    if not issue["comments"]:
        return []
    comments = api(f"issues/{issue['number']}/comments?per_page=100")
    return [{"date": c["created_at"], "text": c["body"].strip()}
            for c in comments if c["user"]["login"] == author][-NOTES_LIMIT:]


def goal(issue: dict, author: str) -> dict:
    fields = sections(issue["body"])
    state = issue["state"] if issue["state"] == "open" else (
        "completed" if issue["state_reason"] == "completed" else "not_planned")
    return {
        "number": issue["number"],
        "title": re.sub(r"^(🎯|🔁)\s*", "", issue["title"]),
        "type": "habit" if "привычка" in label_names(issue) else "goal",
        "state": state,
        "url": issue["html_url"],
        "areas": [{"name": label["name"], "color": label["color"]}
                  for label in issue["labels"] if label["name"] not in TYPE_LABELS],
        "milestone": (issue["milestone"] or {}).get("title"),
        "why": fields.get("Зачем"),
        "done_when": fields.get("Как пойму, что сделал"),
        "rule": fields.get("Правило"),
        "deadline": fields.get("Дедлайн"),
        "steps": tasks(issue["body"]),
        "notes": notes(issue, author),
        "created_at": issue["created_at"],
        "closed_at": issue["closed_at"],
    }


def main() -> None:
    author = owner()
    issues = list_issues("state=all")
    data = {
        "year": YEAR,
        "repo": repo(),
        "generated_at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
        "goals": [goal(i, author) for i in issues if is_goal(i, author)],
        "reviews": [{"title": i["title"], "url": i["html_url"], "state": i["state"], "created_at": i["created_at"]}
                    for i in issues if "итоги" in label_names(i)],
    }

    shutil.rmtree(OUT, ignore_errors=True)
    shutil.copytree(ROOT / "site", OUT)
    (OUT / "data.json").write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"_site/ готов: {len(data['goals'])} целей, {len(data['reviews'])} итогов")


if __name__ == "__main__":
    main()
