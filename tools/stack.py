"""Local Docker Compose lifecycle and HTTP clients for the lab."""
import base64
import json
import os
from pathlib import Path
import secrets
import subprocess
import time
from urllib.parse import urlencode
from urllib.request import build_opener, ProxyHandler, Request
from urllib.error import HTTPError

from progress import expect

PROM = "http://127.0.0.1:19098"
GRAF = "http://127.0.0.1:13008"
LOKI = "http://127.0.0.1:13108"
CONFIG = Path(".state/config")
PASSWORD = Path(".state/password")
http = build_opener(ProxyHandler({}))


def prepare():
    CONFIG.mkdir(exist_ok=True, parents=True)
    if not PASSWORD.exists():
        with PASSWORD.open("x") as f:
            os.chmod(PASSWORD, 0o600)
            f.write(secrets.token_hex(24))
    if not (CONFIG / "alerts.json").exists():
        write_config("alerts.json", {"groups": []})


def write_config(name, data):
    tmp = CONFIG / (name + ".tmp")
    tmp.write_text(json.dumps(data))
    tmp.replace(CONFIG / name)


def compose(*args, capture=False):
    prepare()
    try:
        proc = subprocess.run(["docker", "compose", *args], text=True,
                              env=dict(os.environ, LAB_PASSWORD=PASSWORD.read_text().strip()),
                              stdout=subprocess.PIPE if capture else None, timeout=165)
    except FileNotFoundError:
        raise ValueError("Установи Docker с Compose и запусти Docker Desktop или Docker Engine.") from None
    expect(proc.returncode == 0, "Проверь docker version, docker compose version и сообщения выше. Образы можно скачать через ./lab pull.")
    return proc.stdout


def request(base, path, params=None, payload=None, method=None):
    url = base + path + ("?" + urlencode(params) if params else "")
    req = Request(url, method=method)
    if base == GRAF:
        auth = base64.b64encode(("admin:" + PASSWORD.read_text().strip()).encode()).decode()
        req.add_header("Authorization", "Basic " + auth)
    if payload is not None:
        req.add_header("Content-Type", "application/json")
        req.data = json.dumps(payload).encode()
    try:
        with http.open(req, timeout=8) as response:
            data = response.read(2_000_001)
            expect(len(data) <= 2_000_000, "Слишком много данных. Сузь выборку.")
            return json.loads(data)
    except HTTPError as exc:
        with exc:
            body = exc.read(800).decode(errors="replace")
        raise ValueError(f"{base} · HTTP {exc.code} · {body}") from None


def wait(fn, seconds, hint):
    deadline = time.monotonic() + seconds
    reason = ""
    while time.monotonic() < deadline:
        try:
            if value := fn():
                return value
        except (OSError, ValueError) as exc:
            reason = str(exc)
        time.sleep(1)
    raise ValueError(hint + (" · " + reason if reason else ""))


def prom(expr, at=None):
    params = {"query": expr, "limit": 150}
    if at is not None:
        params["time"] = at
    data = request(PROM, "/api/v1/query", params)["data"]
    expect(data["resultType"] == "vector", "Нужно одно число на ряд. Если получилась история, вычисли скорость за окно через rate.")
    return data["result"]


def logs(expr, end):
    rows = request(LOKI, "/loki/api/v1/query_range",
                   {"query": expr, "limit": 40, "start": end - 30_000_000_000, "end": end})["data"]
    expect(rows["resultType"] == "streams", "Нужны строки журнала, без подсчёта.")
    return sorted(((stamp, line, stream["stream"]) for stream in rows["result"]
                   for stamp, line, *_ in stream["values"]), reverse=True)


def up(force=False):
    active = set(compose("ps", "--status", "running", "--services", capture=True).split())
    if force or not {"prometheus", "grafana", "portal", "loki", "alloy", "node"} <= active:
        print("▶ Запускаю лабораторию. При первой загрузке образов понадобится интернет.")
        compose("up", "-d")
    wait(lambda: len(prom('up{job=~"portal|node"} == 1')) == 2 and
         len(prom('campus_requests_total{job="portal"}')) == 4 and
         request(GRAF, "/api/health")["database"] == "ok",
         60, "Стенд ещё не готов. Проверь ./lab doctor")
    print("✓ Prometheus", PROM, "· Grafana", GRAF)


def dashboard(n, panels):
    uid = "lab-" + n
    data = {"uid": uid, "title": "MonitoringLab · " + n, "schemaVersion": 40,
            "refresh": "5s", "time": {"from": "now-5m", "to": "now"}, "panels": []}
    for i, p in enumerate(panels):
        data["panels"].append({
            "id": i+1, "type": p["type"], "title": p["title"],
            "datasource": {"type": "prometheus", "uid": "prom"},
            "gridPos": {"x": 0, "y": i*9, "w": 24, "h": 9},
            "fieldConfig": {"defaults": {"unit": p["unit"]}, "overrides": []},
            "targets": [{"refId": "A", "expr": p["expr"], "range": True}],
        })
    request(GRAF, "/api/dashboards/db", payload={"dashboard": data, "overwrite": True})
    saved = request(GRAF, "/api/dashboards/uid/" + uid)["dashboard"]
    expect(len(saved["panels"]) == len(panels), "Проверь количество сохранённых панелей.")
    print("▶ Графики", GRAF + "/d/" + uid + "/campus")


def datasource(data, plan=False):
    expect(data.keys() == {"type", "url", "access"}, "В источнике нужны только type, url и access.")
    expect(data.get("type") == "prometheus" and data.get("access") == "proxy",
           "Выбери тип prometheus и серверный доступ proxy.")
    expect(data.get("url") == "http://prometheus:9090", "Проверь DNS-имя сервиса и внутренний порт в Compose.")
    if plan:
        return
    source = {"name": "Campus", "uid": "campus", "type": data["type"],
              "url": data["url"], "access": data["access"], "jsonData": {"timeInterval": "2s"}}
    path = "/api/datasources"
    exists = any(item["uid"] == "campus" for item in request(GRAF, path))
    request(GRAF, path + "/uid/campus" if exists else path, payload=source, method="PUT" if exists else "POST")
    rows = request(GRAF, path + "/proxy/uid/campus/api/v1/query", {"query": 'up{job="portal"}'})["data"]["result"]
    expect(rows and rows[0]["value"][1] == "1", "Нет ответа портала через источник Campus.")
    print("✓ Campus → Prometheus → portal · up = 1")
