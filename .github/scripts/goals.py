"""Общее для бота итогов и сайта: как достать цели из issues и разобрать их описание."""

import json
import os
import re
import subprocess

GOAL_LABELS = {"цель", "привычка"}
TYPE_LABELS = GOAL_LABELS | {"итоги"}
TASK = re.compile(r"^\s*[-*] \[([ xX])\][ \t]*(.*)$", re.MULTILINE)
SECTION = re.compile(r"^### +(.+?)\s*$", re.MULTILINE)


def run(*cmd: str) -> str:
    return subprocess.run(cmd, check=True, capture_output=True, text=True).stdout


def repo() -> str:
    return os.environ.get("GH_REPO") or run("gh", "repo", "view", "--json", "nameWithOwner", "--jq", ".nameWithOwner").strip()


def owner() -> str:
    """Владелец репо: только его issues считаются целями (в публичный репо может написать кто угодно)."""
    return repo().split("/")[0]


def api(path: str) -> list:
    pages = json.loads(run("gh", "api", "--paginate", "--slurp", f"repos/{{owner}}/{{repo}}/{path}"))
    return [item for page in pages for item in page]


def list_issues(query: str) -> list[dict]:
    return [i for i in api(f"issues?per_page=100&{query}") if "pull_request" not in i]


def is_goal(issue: dict, author: str) -> bool:
    return issue["user"]["login"] == author and bool(GOAL_LABELS & label_names(issue))


def label_names(issue: dict) -> set[str]:
    return {label["name"] for label in issue["labels"]}


def tasks(body: str | None) -> list[dict]:
    """Чекбоксы из описания. Пустые пункты (`- [ ]` без текста) не считаются."""
    return [{"text": text.strip(), "done": mark != " "}
            for mark, text in TASK.findall(body or "") if text.strip()]


def sections(body: str | None) -> dict[str, str]:
    """Поля issue-формы: «### Зачем\\n\\nтекст» → {"Зачем": "текст"}. Пустые поля пропускаются."""
    body = (body or "").replace("\r\n", "\n")
    parts = SECTION.split(body)
    result = {}
    for name, value in zip(parts[1::2], parts[2::2]):
        value = value.strip()
        if value and value != "_No response_":
            result[name.strip()] = value
    return result
