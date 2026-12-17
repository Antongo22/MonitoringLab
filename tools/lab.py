"""CLI for the editor and terminal."""
import argparse
from contextlib import redirect_stdout
import io
from pathlib import Path
import subprocess
import sys

from engine import execute
from progress import IDS, passed, snapshot, record, expect
from stack import compose, up


class Transcript(io.StringIO):
    def write(self, text):
        sys.__stdout__.write(text)
        return super().write(text)


def run(action, n):
    files = snapshot(n)
    out = Path("sandbox") / n
    out.mkdir(parents=True, exist_ok=True)
    transcript = Transcript()
    try:
        with redirect_stdout(transcript):
            print("▶", {"demo":"Эталон", "plan":"Разбор", "check":"Проверка", "run":"Запуск"}[action], "·", n)
            up()
            execute(n, files, action)
            if action == "check":
                expect(files == snapshot(n), "Файл изменился. Повтори проверку.")
                record(n, files)
                print(f"✓ Урок {n} зачтён · {len(passed())}/15")
            elif action != "plan":
                print("Для зачёта нажми «Проверить» в редакторе своей работы.")
    except Exception as exc:
        transcript.seek(0, 2)
        io.StringIO.write(transcript, "✗ " + str(exc))
        raise
    finally:
        (out / "last.txt").write_text(transcript.getvalue())


def main():
    parser = argparse.ArgumentParser(description="MonitoringLab · ./lab web")
    parser.add_argument("action", choices=["run","plan","demo","check","status","up","down","pull","doctor"])
    parser.add_argument("lesson", nargs="?", type=int, choices=range(1,16))
    args = parser.parse_args()
    if args.action == "status":
        done = passed()
        for n in IDS:
            print("✓" if n in done else "·", Path(f"lessons/{n}.md").read_text().splitlines()[0][2:])
        print(f"Пройдено {len(done)}/15")
    elif args.action == "up":
        up(force=True)
    elif args.action == "down":
        compose("down", "-v")
    elif args.action == "pull":
        compose("pull")
    elif args.action == "doctor":
        compose("ps", "-a")
        compose("logs", "--tail=4", "prometheus", "portal", "loki", "alloy", "grafana")
    elif args.lesson:
        run(args.action, f"{args.lesson:02}")
    else:
        parser.error("Укажи номер урока от 1 до 15.")


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, subprocess.SubprocessError) as exc:
        sys.exit(f"✗ {exc}")
