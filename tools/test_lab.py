"""Integration suite. Uses a disposable checkout, with a separate Compose project and ports."""
import json
import re
import sys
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

    def examples():
        # Load the *test* stack module, which uses the disposable project's ports.
        sys.path.insert(0,str(lab/"tools"))
        from stack import prom, logs, wait
        import time
        wait(lambda: logs('{job="portal"}',time.time_ns()),50,"Нет данных Loki")
        checked = set()
        for lesson in sorted((lab/"lessons").glob("*.md")):
            n = int(lesson.stem)
            cards = re.findall(r"```(promql|logql|alloy|json|bash)\n(.*?)\n```", lesson.read_text(), re.S)
            assert cards, lesson
            for lang, code in cards:
                if (lang, code) in checked:
                    continue
                checked.add((lang, code))
                if lang == "promql":
                    prom(code)  # Some examples deliberately select no rows.
                elif lang == "logql":
                    logs(code, time.time_ns())
                elif lang == "json":
                    value = json.loads(code)
                    for item in value if isinstance(value, list) else [value]:
                        if "expr" in item:
                            prom(item["expr"])
                elif lang == "alloy":
                    assert code in (lab/"infra/config.alloy").read_text()
                else:
                    assert code == "./lab run 1"  # Exercised before the lesson loop.
            blocks = re.findall(r"```text\n(.*?)\n```", lesson.read_text(), re.S)
            mini, _, walk = blocks[:3]
            if n in (1,2,4,5,6,8,10,13):
                assert prom(mini) or n == 13, mini
            if n in (3,9):
                json.loads(mini)
            if n in (11,12,14,15):
                assert logs(mini,time.time_ns()), mini
            if n in (1,2,4,10):
                for expr in walk.splitlines():
                    prom(expr)
            elif n in (3,6,7,8,9,13):
                data=json.loads(walk)
                for obj in data if isinstance(data,list) else [data]:
                    if "expr" in obj:
                        prom(obj["expr"])
            elif n == 5:
                assert prom(walk), walk
            elif n == 11:
                assert walk in (lab/"infra/config.alloy").read_text()
            else:
                assert logs(walk,time.time_ns()), walk
        print(f"Examples from all 15 lessons and {len(checked)} syntax examples checked",flush=True)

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
        examples()

        def incorrect(n, name, old, new, action="check"):
            path = lab / "work" / n / name
            before = path.read_text()
            assert old in before
            path.write_text(before.replace(old,new))
            try:
                result = cli(action,n,ok=False)
                assert "✗" in result and "Traceback" not in result, result
            finally:
                path.write_text(before)

        incorrect("02","node.promql","idle","user")
        incorrect("03","targets.json","portal:8080","portal:8080/metrics","plan")
        incorrect("05","query.promql","30s","10s")
        incorrect("07","source.json","prometheus:9090","localhost:9090","plan")
        incorrect("10","panels.json",r',container=\"portal\"',"")
        incorrect("11","events.logql",',env="lab"','')
        incorrect("12","missing.logql",'status="404"','level="warn"')
        incorrect("14","diagnosis.json","503",'"503"')
        incorrect("15","errors.logql","404|503","404")
        incorrect("15","panels.json","mbytes","gbytes")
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
