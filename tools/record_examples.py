"""Record starter runs on a private, temporary Compose stack. Does not read work/."""
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import uuid

root = Path(__file__).resolve().parents[1]


def record():
    with tempfile.TemporaryDirectory() as tmp:
        lab = Path(tmp)
        for folder in ("tools", "starters", "solutions", "infra", "lessons"):
            shutil.copytree(root / folder, lab / folder)
        shutil.copytree(lab / "starters", lab / "work")
        shutil.copy(root / "lab", lab)
        project = "monitoringlab-record-" + uuid.uuid4().hex[:8]
        compose = (root / "compose.yaml").read_text().replace("name: monitoringlab", "name: " + project)
        stack = lab / "tools/stack.py"
        source = stack.read_text()
        for port in ("19098", "13008", "13108"):
            compose = compose.replace(port, "3"+port[1:])
            source = source.replace(port, "3"+port[1:])
        stack.write_text(source)
        (lab / "compose.yaml").write_text(compose)
        samples = []
        try:
            subprocess.run(["./lab", "up"], cwd=lab, check=True, timeout=180)
            for i in range(1, 16):
                key = f"{i:02}"
                result = subprocess.run(["./lab", "run", str(i)], cwd=lab, text=True,
                                        capture_output=True, timeout=120)
                log = (lab / "sandbox" / key / "last.txt").read_text()
                if bool(result.returncode) != (i in (7, 13)):
                    raise RuntimeError(log)
                for port in ("19098", "13008", "13108"):
                    log = log.replace("127.0.0.1:3"+port[1:], "127.0.0.1:"+port)
                samples.append(dict(log=log, files={f.name: f.read_text()
                                    for f in sorted((lab / "starters" / key).iterdir()) if f.is_file()}))
                print(key, len(log), flush=True)
        finally:
            subprocess.run(["./lab", "down"], cwd=lab, check=True, timeout=90)
        return samples


if __name__ == "__main__":
    (root / "web/src/samples.json").write_text(json.dumps(record(), ensure_ascii=False, indent=2)+"\n")
