"""Renders docs/demo.gif from a real installer run.

Runs the kit installer in an empty temp folder, captures the real output, and draws it as
terminal frames with Pillow. The temp folder path is shown as ~/acme-shop.

Usage: python tools/make-demo-gif.py [--font PATH_TO_MONOSPACE_TTF]
"""

import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CLI = os.path.join(ROOT, "src", "cli.js")

WIDTH, HEIGHT = 1120, 560
PAD = 22
BG, FG, DIM, GREEN, RED, BLUE, YELLOW = "#1e1f29", "#e6e6e6", "#8a8fa3", "#7ee787", "#ff7b72", "#79c0ff", "#e3b341"
FONT_CANDIDATES = [
    "C:/Windows/Fonts/consola.ttf",
    "/System/Library/Fonts/Menlo.ttc",
    "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf",
]


def run(args, cwd, stdin=None):
    r = subprocess.run(args, cwd=cwd, input=stdin, capture_output=True, text=True,
                       env={**os.environ, "CLAUDE_KIT_HOME": os.path.dirname(cwd)})
    return (r.stdout + r.stderr).rstrip("\n")


def capture():
    tmp = tempfile.mkdtemp(prefix="cck-demo-")
    project = os.path.join(tmp, "acme-shop")
    os.makedirs(project)
    with open(os.path.join(project, ".env"), "w") as f:
        f.write("STRIPE_KEY=demo-only\n")
    node = shutil.which("node")
    hook_input = json.dumps({"tool_name": "Read", "tool_input": {"file_path": ".env"}})
    danger_input = json.dumps({"tool_name": "Bash", "tool_input": {"command": "git push --force origin main"}})
    scenes = [
        ("./install.sh --name Acme --stack nextjs",
         run([node, CLI, "--name", "Acme", "--stack", "nextjs"], project)),
        ("ls .claude/agents",
         "  ".join(sorted(os.listdir(os.path.join(project, ".claude", "agents"))))),
        ("# Claude tries to read .env -> the hook blocks it",
         run([node, os.path.join(project, ".claude", "hooks", "protect-secrets.js")], project, hook_input)),
        ("# Claude tries a force push to main -> blocked",
         run([node, os.path.join(project, ".claude", "hooks", "block-dangerous-commands.js")], project, danger_input)),
        ("./install.sh --name Acme --stack nextjs   # run it again",
         run([node, CLI, "--name", "Acme", "--stack", "nextjs"], project)),
    ]
    shutil.rmtree(tmp, ignore_errors=True)
    clean = []
    for cmd, out in scenes:
        out = out.replace(project, "~/acme-shop").replace(project.replace("\\", "/"), "~/acme-shop")
        out = "\n".join(l for l in out.splitlines() if not l.startswith("Private overlay"))
        clean.append((cmd, out))
    return clean


def color_for(line):
    s = line.strip()
    if s.startswith("+ add") or s.startswith("Summary") or s.startswith("Already up to date"):
        return GREEN
    if s.startswith("Blocked by"):
        return RED
    if s.startswith("= same") or s.startswith("Scope:"):
        return DIM
    if s.startswith("~ ") or s.startswith("! "):
        return YELLOW
    return FG


def frame(font, lines, line_h):
    img = Image.new("RGB", (WIDTH, HEIGHT), BG)
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, WIDTH, 30], fill="#2b2d3a")
    for i, c in enumerate(["#ff5f57", "#febc2e", "#28c840"]):
        d.ellipse([14 + i * 20, 10, 26 + i * 20, 22], fill=c)
    d.text((WIDTH // 2 - 90, 7), "Claude Code Kit: install demo", fill=DIM, font=font)
    max_lines = (HEIGHT - 40 - PAD) // line_h
    shown = lines[-max_lines:]
    y = 40
    for kind, text in shown:
        if kind == "cmd":
            d.text((PAD, y), "$ ", fill=BLUE, font=font)
            d.text((PAD + font.getlength("$ "), y), text, fill=DIM if text.startswith("#") else FG, font=font)
        else:
            d.text((PAD, y), text, fill=color_for(text), font=font)
        y += line_h
    return img


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--font")
    ap.add_argument("--out", default=os.path.join(ROOT, "docs", "demo.gif"))
    args = ap.parse_args()
    font_path = args.font or next((f for f in FONT_CANDIDATES if os.path.exists(f)), None)
    if not font_path:
        sys.exit("No monospace font found. Pass --font /path/to/font.ttf")
    font = ImageFont.truetype(font_path, 15)
    line_h = 20

    frames, durations, lines = [], [], []
    for cmd, out in capture():
        typed = ""
        lines.append(("cmd", ""))
        for ch in cmd:  # typing effect, a few characters per frame
            typed += ch
            if len(typed) % 3 == 0 or typed == cmd:
                lines[-1] = ("cmd", typed)
                frames.append(frame(font, lines, line_h))
                durations.append(45)
        durations[-1] = 500
        for l in out.splitlines():
            lines.append(("out", l))
        frames.append(frame(font, lines, line_h))
        durations.append(2600)
        lines.append(("out", ""))
    durations[-1] = 4000
    frames[0].save(args.out, save_all=True, append_images=frames[1:], duration=durations, loop=0, optimize=True)
    print(f"Wrote {args.out} ({len(frames)} frames, {sum(durations) / 1000:.1f} s)")


if __name__ == "__main__":
    main()
