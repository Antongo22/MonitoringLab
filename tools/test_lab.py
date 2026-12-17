"""Integration suite. Uses a disposable checkout, with a separate Compose project and ports."""
import json
from pathlib import Path
import shutil
import subprocess
import tempfile

root = Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as tmp:
    lab = Path(tmp) / "MonitoringLab"
    lab.mkdir()
    for folder in ("tools","starters","solutions","infra","lessons"):
        shutil.copytree(root / folder, lab / folder)
    shutil.copytree(lab / "starters", lab / "work")
    shutil.copy(root / "lab", lab)
    compose = (root / "compose.yaml").read_text().replace("name: monitoringlab", "name: monitoringlab-test")
    stack = lab / "tools/stack.py"
    source = stack.read_text()
    for port in ("19098","13008","13108"):
        compose = compose.replace(port, "2"+port[1:])
        source = source.replace(port, "2"+port[1:])
    stack.write_text(source)
    (lab / "compose.yaml").write_text(compose)

    def cli(*args, ok=True):
        result = subprocess.run(["./lab", *args], cwd=lab, text=True, stdout=subprocess.PIPE,
                                stderr=subprocess.STDOUT, timeout=180)
        assert result.returncode == (0 if ok else 1), (args,result.stdout)
        return result.stdout

    try:
        first = cli("run","1")
        assert "job=node" in first and "job=portal" in first, first
        for i in range(1,16):
            n = str(i).zfill(2)
            work = lab / "work" / n
            def snapshot():
                return {f.name:f.read_bytes() for f in work.iterdir()}
            initial = snapshot()
            assert "✗" in cli("check",n,ok=False)
            cli("demo",n)
            assert snapshot() == initial and not (lab / ".state/checks" / (n+".json")).exists()
            shutil.copytree(lab / "solutions" / n,work,dirs_exist_ok=True)
            if n == "13":
                path = work / "rule.json"
                correct = path.read_text()
                path.write_text(correct.replace("503", "404"))
                assert "✗" in cli("check", n, ok=False)
                path.write_text(correct)
            assert f"{i}/15" in cli("check",n)
            print(n, "starter rejected, demo isolated, solution credited", flush=True)
        assert "15/15" in cli("status")
        f = lab / "work/01/query.promql"
        f.write_text("up{")
        assert "14/15" in cli("status")
        assert "✗" in cli("check","1",ok=False)
        f.write_text('up { job = "portal" }')
        assert "15/15" in cli("check","1")
        print("Progress invalidation, malformed and alternative expressions OK")
    finally:
        cli("down")
