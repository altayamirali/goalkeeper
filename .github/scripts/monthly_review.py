#!/usr/bin/env python3
"""Итоги месяца по целям.

Запускается GitHub Action'ом 1-го числа каждого месяца и подводит итоги прошлого месяца:
  1. считает прогресс по всем открытым целям и привычкам (по чекбоксам в описании);
  2. создаёт issue «Итоги: <месяц>» с таблицей прогресса и вопросами;
  3. сохраняет тот же снимок в history/ГГГГ-ММ.md (заодно этот коммит не даёт GitHub
     отключить расписание в публичном репо через 60 дней без коммитов).

Проверить локально, ничего не создавая:  DRY_RUN=1 python3 .github/scripts/monthly_review.py
"""

import datetime as dt
import os
import subprocess
from pathlib import Path

from goals import is_goal, list_issues, owner, run, tasks

REVIEW_LABEL = "итоги"
MONTHS = ["январь", "февраль", "март", "апрель", "май", "июнь",
          "июль", "август", "сентябрь", "октябрь", "ноябрь", "декабрь"]
DRY_RUN = os.environ.get("DRY_RUN") == "1"


def link(issue: dict) -> str:
    title = issue["title"].replace("|", "\\|")
    return f"[{title}]({issue['html_url']})"


def progress(body: str) -> str:
    steps = tasks(body)
    done, total = sum(s["done"] for s in steps), len(steps)
    if total == 0:
        return "нет шагов"
    filled = done * 10 // total
    return f"{'▓' * filled}{'░' * (10 - filled)} {done * 100 // total}% ({done}/{total})"


def progress_table(issues: list[dict]) -> str:
    if not issues:
        return "_Открытых целей нет._"
    issues = sorted(issues, key=lambda i: ((i["milestone"] or {}).get("title") or "~", i["number"]))
    rows = ["| Цель | Прогресс | Срок |", "|---|---|---|"]
    for i in issues:
        deadline = (i["milestone"] or {}).get("title") or "—"
        rows.append(f"| {link(i)} | {progress(i['body'])} | {deadline} |")
    return "\n".join(rows)


def closed_list(issues: list[dict]) -> str:
    if not issues:
        return "_Пока ничего — и это нормально._"
    lines = []
    for i in sorted(issues, key=lambda i: i["number"]):
        if i["state_reason"] == "completed":
            lines.append(f"- ✅ {link(i)}")
        else:
            lines.append(f"- 🍃 {link(i)} — отпустил, больше не актуально")
    return "\n".join(lines)


def main() -> None:
    today = dt.date.today()
    last_day = today.replace(day=1) - dt.timedelta(days=1)  # последний день прошлого месяца
    first_day = last_day.replace(day=1)
    year, month = last_day.year, last_day.month
    month_name = MONTHS[month - 1]

    if month == 12:
        title = f"🏁 Итоги {year} года"
    elif month % 3 == 0:
        title = f"📝 Итоги: {month_name} {year} и Q{month // 3}"
    else:
        title = f"📝 Итоги: {month_name} {year}"

    me = owner()
    open_goals = [i for i in list_issues("state=open") if is_goal(i, me)]
    closed_goals = [i for i in list_issues(f"state=closed&since={first_day}T00:00:00Z")
                    if is_goal(i, me) and first_day.isoformat() <= i["closed_at"][:10] <= last_day.isoformat()]
    table = progress_table(open_goals)
    closed = closed_list(closed_goals)

    body = f"""Время подвести итоги за **{month_name} {year}**. Отвечай комментарием — так проще с телефона.

## 📊 Где я сейчас

{table}

## 🏆 Закрыто за месяц

{closed}

## ✍️ Вопросы

1. Что сдвинулось за месяц?
2. Что застряло и почему?
3. Что одно самое важное сделать в следующем месяце?
"""
    if month % 3 == 0:
        body += f"""
## 🔄 Пересмотр квартала (Q{month // 3})

- [ ] Цели, которые больше не важны, закрыть как *not planned* — это не провал
- [ ] Незакрытые цели этого квартала перенести в следующий или пересобрать
- [ ] Добавить новые цели, если появились
"""
    if month == 12:
        body += f"""
## 🏁 Итоги {year} года

1. Чем горжусь больше всего?
2. Что не получилось и чему это научило?
3. Что беру с собой в {year + 1}?

- [ ] Создать milestones Q1–Q4 {year + 1} и цели на новый год
"""
    body += """
## ✅ Перед тем как закрыть

- [ ] Пройтись по каждой цели и отметить сделанные шаги
- [ ] Ответить на вопросы комментарием
"""

    snapshot = f"# {title}\n\n_Снимок от {today}_\n\n## Прогресс\n\n{table}\n\n## Закрыто за месяц\n\n{closed}\n"
    snapshot_path = Path("history") / f"{year}-{month:02d}.md"

    if DRY_RUN:
        print(f"=== issue: {title} ===\n{body}\n=== {snapshot_path} ===\n{snapshot}")
        return

    if any(i["title"] == title for i in list_issues(f"state=all&labels={REVIEW_LABEL}")):
        print(f"Issue «{title}» уже есть, пропускаю")
    else:
        run("gh", "api", "repos/{owner}/{repo}/issues", "-f", f"title={title}", "-f", f"body={body}",
            "-f", f"labels[]={REVIEW_LABEL}", "-f", f"assignees[]={me}")

    snapshot_path.parent.mkdir(exist_ok=True)
    snapshot_path.write_text(snapshot, encoding="utf-8")
    run("git", "add", str(snapshot_path))
    if subprocess.run(["git", "diff", "--cached", "--quiet"]).returncode != 0:
        run("git", "-c", "user.name=github-actions[bot]",
            "-c", "user.email=41898282+github-actions[bot]@users.noreply.github.com",
            "commit", "-m", f"Снимок прогресса: {month_name} {year}")
        run("git", "push")


if __name__ == "__main__":
    main()
