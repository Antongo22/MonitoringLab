"""Run student queries against the live stack and check their observable results."""
import json
import math
from pathlib import Path
import re
import time

from progress import expect
from stack import compose, dashboard, datasource, logs, prom, wait, write_config, CONFIG, request, PROM

PANELS = {"06", "08", "09", "10", "15"}
LOGS = {"11", "12", "14", "15"}


def parse(name, text):
    def unique_fields(pairs):
        obj = {}
        for key, value in pairs:
            expect(key not in obj, f"{name} · поле {key} встречается дважды в одном объекте.")
            obj[key] = value
        return obj
    try:
        return json.loads(text, object_pairs_hook=unique_fields)
    except json.JSONDecodeError as exc:
        raise ValueError(f"{name}, строка {exc.lineno}, столбец {exc.colno} · {exc.msg}") from None


def string(value):
    return isinstance(value, str) and 0 < len(value.strip()) <= 500


def compare(rows, reference):
    def series(data):
        return {tuple(sorted(row["metric"].items())): float(row["value"][1]) for row in data}
    actual, goal = series(rows), series(reference)
    return bool(goal) and actual.keys() == goal.keys() and all(
        math.isclose(actual[key], val, rel_tol=1e-6) for key, val in goal.items())


def tokens(expr):
    """Use the pinned Prometheus parser so comments and strings cannot supply labels."""
    def nodes(tree):
        if isinstance(tree, dict):
            if "type" in tree:
                yield tree
            for value in tree.values():
                yield from nodes(value)
        if isinstance(tree, list):
            for value in tree:
                yield from nodes(value)
    return list(nodes(request(PROM, "/api/v1/parse_query", {"query": expr})["data"]))


def check_source(expr, goal, index):
    # A missing selector can go unnoticed until the second scrape job exists.
    title = f"Выражение {index}"
    actual = tokens(expr)
    required = next(item for item in tokens(goal) if "matchers" in item)
    selected = [item for item in actual if item.get("name") == required["name"] and "matchers" in item]
    expect(selected, f"{title} · сверь имя метрики и тип операции с заданием.")
    for item in selected:
        for label in required["matchers"]:
            key = label["name"]
            if key != "__name__":
                expect(label in item["matchers"], f"{title} · проверь точное условие для метки {key}.")
        if required.get("range"):
            expect(item.get("range") == 30000 and any(t.get("func", {}).get("name") == "rate" for t in actual),
                   f"{title} · нужна скорость счётчика с окном 30 секунд.")


def queries(n, expressions, targets, check):
    expect(all(string(q) for q in expressions), "Введи выражение до 500 символов.")
    if n in {"05", "08", "13", "15"}:
        wait(lambda: len(prom('rate(campus_requests_total{job="portal"}[30s]) > 0')) == 4,
             15, "Дождись двух замеров для каждого маршрута.")
    # Use Prometheus's clock after the first successful scrape, including cold starts.
    at = prom("vector(time())")[0]["value"][0]
    for i, expr in enumerate(expressions):
        print(f"▶ {i+1} · {expr}")
        rows = prom(expr, at)
        if not rows:
            print("   Пустой результат. Проверь имя метрики, метки и окно.")
        for row in rows[:8]:
            labels = ", ".join(f"{k}={v}" for k,v in row["metric"].items() if k != "__name__")
            print("  ", row["metric"].get("__name__", ""), labels or "итого", "→", row["value"][1])
        if len(rows) > 8:
            print("   Всего рядов", len(rows))
        if check:
            goal = targets[i]
            check_source(expr, goal, i+1)
            expect(compare(rows, prom(goal, at)),
                   f"Выражение {i+1} · проверь выбор рядов, группировку и единицы измерения.")


def discover(n, data, goal, check, plan):
    expect(isinstance(data, list) and len(data) == 1 and isinstance(data[0], dict),
           "Нужна одна группа целей в массиве.")
    item = data[0]
    expect(item.keys() == {"labels", "targets"} and item["targets"] in (["portal:8080"], ["node:9100"]),
           "Укажи targets с одним адресом из Compose и labels.")
    role = item["labels"]
    expect(isinstance(role, dict) and role.keys() == {"role"} and role["role"] in
           ("demo", goal[0]["labels"]["role"]), "Проверь метку role для этого урока.")
    if plan:
        return
    address = item["targets"][0]
    name = "targets-" + n + ".json"
    write_config(name, data)
    print("▶ Prometheus читает", name)
    def scraped():
        rows = prom('up{job="practice",instance="'+address+'",role="'+role["role"]+'"} == 1')
        return rows and rows[0]
    row = wait(scraped, 18, "Проверь адрес цели и доступность экспортёра.")
    print("✓", row["metric"], "→ 1")
    if check:
        expect(data == goal, "Цель доступна. Сверь её адрес и роль с заданием.")


def check_logs(n, expr, goal, check):
    expect(string(expr), "Ожидается запрос LogQL до 500 символов.")
    print("▶ Loki ·", expr)
    def ready():
        events = logs('{job="portal"}', time.time_ns())
        # Alloy buffers events. Freeze both queries at the newest entry already
        # ingested, so a newly delivered batch cannot change the comparison.
        if {200,404,503} <= {json.loads(line)["status"] for _,line,_ in events}:
            return int(events[0][0]) + 1
    end = wait(ready, 50, "Пока нет событий. Проверь ./lab doctor и повтори запуск.")
    rows = logs(expr, end)
    print("   За последние 30 с, до 40 событий ·", len(rows))
    for _, line, _ in rows[:5]:
        print("  ", line)
    if check:
        reference = logs(goal, end)
        expect(reference and [(t,s) for t,s,_ in rows] == [(t,s) for t,s,_ in reference],
               "Сравни список кодов и метки. Выборка должна включать все нужные события и только их.")
        stream, sep, pipeline = expr.partition("}")
        expect(sep and re.search(r'\bjob\s*=\s*"portal"', stream),
               "Выбери поток portal по точной метке job внутри скобок.")
        if n == "11":
            expect(re.search(r'\benv\s*=\s*"lab"', stream),
                   "Явно укажи метку среды внутри фигурных скобок.")
        else:
            expect(all("status" in labels and "path" in labels for _,_,labels in rows),
                   "Извлеки поля из JSON до фильтрации.")
            key = "level" if n == "14" else "status"
            expect(re.search(r'\|\s*json\b.*\|\s*'+key+r'\s*=', pipeline, re.S),
                   f"После разбора JSON отфильтруй поле {key}.")
            if n == "15":
                expect(re.search(r'\|\s*status\s*=~', pipeline),
                       "Для двух вариантов кода используй сравнение по шаблону.")


def test_rule():
    # Separate 404 and 503 in time. Their rates can coincide on the live portal.
    write_config("test-rule.json", {
        "rule_files": ["/lab/candidate.json"],
        "evaluation_interval": "2s",
        "tests": [{
            "interval": "2s",
            "input_series": [
                {"series": 'campus_requests_total{job="portal",status="404",path="/old"}',
                 "values": "0+4x50"},
                {"series": 'campus_requests_total{job="portal",status="503",path="/schedule"}',
                 "values": "0+0x20 1+1x5 6+0x24"},
                {"series": 'campus_requests_total{job="practice",status="503",path="/schedule"}',
                 "values": "0+2x50"},
            ],
            "alert_rule_test": [
                {"eval_time": when, "alertname": "ScheduleErrors", "exp_alerts": expected}
                for when, expected in (("30s", []), ("44s", []),
                    ("50s", [{"exp_labels": {"severity": "warning"}}]), ("90s", []))
            ],
        }],
    })
    try:
        compose("exec", "-T", "prometheus", "promtool", "test", "rules", "/lab/test-rule.json", capture=True)
    except ValueError:
        raise ValueError("Правило должно реагировать только на рост 503 у portal и затихать после восстановления.") from None
    print("✓ Проверены 404 без 503, выдержка, сбой и восстановление")


def alert(data, goal, check, plan):
    expect(isinstance(data, dict) and data.keys()==goal.keys() and string(data["expr"]),
           "Для правила нужны alert, expr, for и labels.")
    expr = data["expr"]
    queries("13", [expr], [goal["expr"]], check)
    expect(all(data[key] == goal[key] for key in ("alert", "for", "labels")),
           "Сверь название, выдержку и важность правила.")
    comparison = next((t for t in tokens(expr) if t["type"] != "parenExpr"), {})
    right = comparison.get("rhs", {})
    expect(comparison.get("op") == ">" and not comparison.get("bool") and
           right.get("type") == "numberLiteral" and float(right["val"]) == 0,
           "Сравни общую скорость со строгой границей ноль. Убери модификатор bool.")
    if plan:
        return
    config = {"groups": [{"name": "campus", "rules": [data]}]}
    write_config("candidate.json", config)
    compose("exec", "-T", "prometheus", "promtool", "check", "rules", "/lab/candidate.json")
    if check:
        test_rule()
    previous = (CONFIG / "alerts.json").read_text()
    write_config("alerts.json", config)
    try:
        compose("exec", "-T", "prometheus", "sh", "-c", "kill -HUP 1")
    except Exception:
        write_config("alerts.json", json.loads(previous))
        raise
    print("▶ Ждём выполнения условия в течение 4 секунд")
    def firing():
        rules = request(PROM, "/api/v1/rules")["data"]["groups"]
        return any(r["name"] == data["alert"] and r["state"] == "firing"
                   for group in rules for r in group["rules"])
    wait(firing, 16, "Нет активного алерта. Проверь выражение на вкладке Alerts.")
    print("✓ ScheduleErrors · firing")


def execute(n, files, action):
    check, plan = action == "check", action == "plan"
    user = {Path(key).name: value.decode().strip() for key,value in files.items()}
    def solution(name):
        return Path("solutions", n, name).read_text().strip()
    if action == "demo":
        user = {name: solution(name) for name in user}
    if n in {"01", "02", "05"}:
        name = next(iter(user))
        lines = [line.strip() for line in user[name].splitlines() if line.strip() and not line.lstrip().startswith("#")]
        goals = solution(name).splitlines()
        expect(len(lines) == len(goals), f"Нужно выражений по одному на строку · {len(goals)}")
        queries(n, lines, goals, check)
    if n in {"03","04"}:
        name = "targets.json"
        data = parse(name, user[name])
        discover(n, data, parse(name, solution(name)), check, plan)
    if n == "07":
        data = parse("source.json", user["source.json"])
        expect(isinstance(data, dict), "Нужен JSON-объект источника.")
        datasource(data, plan)
    if n in PANELS:
        name = "panels.json"
        panels, goals = parse(name, user[name]), parse(name, solution(name))
        expect(isinstance(panels, list) and len(panels)==len(goals), f"Панелей должно быть {len(goals)}.")
        for i,p in enumerate(panels):
            expect(isinstance(p, dict) and p.keys()==goals[i].keys() and string(p["title"]) and
                   p["type"] in ("stat","timeseries") and p["unit"] in ("short","reqps","gbytes","mbytes"),
                   f"Панель {i+1} · нужны title, type, expr и unit. Варианты есть в справочнике.")
        queries(n, [p["expr"] for p in panels], [p["expr"] for p in goals], check)
        if check:
            for i, (p, target) in enumerate(zip(panels, goals)):
                expect((p["type"],p["unit"]) == (target["type"], target["unit"]),
                       f"Панель {i+1} · сверь тип и единицу измерения.")
    if n in LOGS:
        name = next(key for key in user if key.endswith(".logql"))
        check_logs(n, user[name], solution(name), check)
    if n == "13":
        alert(parse("rule.json", user["rule.json"]), parse("rule.json", solution("rule.json")), check, plan)
    if n == "14":
        data = parse("diagnosis.json", user["diagnosis.json"])
        expect(isinstance(data, dict) and data.keys() == {"path", "status", "reason"}
               and type(data["status"]) is int and string(data["path"]) and string(data["reason"]),
               "В diagnosis.json нужны строки path и reason и целое число status без кавычек.")
        if check:
            expect(data == parse("diagnosis.json", solution("diagnosis.json")),
                   "Сверь путь, числовой статус и причину с полями события.")
    if n in PANELS and not plan:
        dashboard(n, panels)
    if plan:
        print("✓ Разбор завершён без изменения настроек стенда.")
