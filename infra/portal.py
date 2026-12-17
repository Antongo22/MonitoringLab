"""Small campus API with repeatable HTTP traffic and real container readings."""
from collections import Counter
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
import json
import resource
import threading
import time
import urllib.request
import urllib.error

counts = Counter()
routes = {
    "/schedule": (503, "database timeout"),
    "/news": (200, "ok"),
    "/rooms": (200, "ok"),
    "/old": (404, "page missing"),
}
log = Path("/events/portal.log")


def metrics():
    # cgroup v2 on Docker Desktop. Fallback to process RSS on older Linux.
    memory = Path("/sys/fs/cgroup/memory.current")
    used = int(memory.read_text()) if memory.exists() else resource.getrusage(0).ru_maxrss * 1024
    rows = ["# TYPE campus_memory_bytes gauge", f'campus_memory_bytes{{container="portal"}} {used}',
            "# TYPE campus_requests_total counter"]
    for path, value in counts.items():
        status, _ = routes[path]
        rows.append(f'campus_requests_total{{path="{path}",status="{status}"}} {value}')
    return "\n".join(rows) + "\n"


class Portal(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        if self.path == "/metrics":
            status, body = 200, metrics()
        else:
            status, body = routes.get(self.path, (404, "unknown"))
            if self.path in routes:
                counts[self.path] += 1
                event = dict(path=self.path, status=status, reason=body,
                             level="error" if status >= 500 else "warn" if status >= 400 else "info",
                             request_id=sum(counts.values()))
                if log.stat().st_size > 2_000_000:
                    log.write_text("")
                with log.open("a") as out:
                    print(json.dumps(event), file=out)
        self.send_response(status)
        self.send_header("Content-Type", "text/plain; version=0.0.4")
        self.end_headers()
        self.wfile.write(body.encode())


def traffic():
    while True:
        for path in ["/news", "/rooms", "/news", "/old", "/schedule"]:
            try:
                with urllib.request.urlopen("http://127.0.0.1:8080" + path, timeout=1) as r:
                    r.read()
            except urllib.error.HTTPError as error:
                error.close()
            except OSError:
                pass
            time.sleep(.5)


server = HTTPServer(("", 8080), Portal)
threading.Thread(target=traffic, daemon=True).start()
server.serve_forever()
