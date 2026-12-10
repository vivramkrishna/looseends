"""Splice marked ranges of a recorded clip into a shorter clip, keeping its events (zoom targets) in step.

Usage: python3 edit/splice.py <src-clip> <out-clip> <from:to> [<from:to> ...]
  Points are seconds or markers as in shot lists: name[#n][+/-sec] (marker name or event kind).
  Example: python3 edit/splice.py strip-history strip-short Inspect-1:saved+2 history-1:end
Writes public/clips/<out-clip>.mp4 and .json. A shot list then uses {"clip": "<out-clip>"} like any clip.
"""
import json
import re
import subprocess
import sys
from pathlib import Path

CLIPS = Path(__file__).resolve().parent.parent / "public/clips"


def point(p: str, log: dict) -> float:
    if p == "start":
        return 0.0
    if p == "end":
        return log["duration"]
    try:
        return float(p)
    except ValueError:
        pass
    m = re.fullmatch(r"([A-Za-z][\w-]*?)(?:#(\d+))?([+-]\d+(?:\.\d+)?)?", p)
    if not m:
        raise SystemExit(f"bad point {p}")
    name, nth, off = m.groups()
    hits = [e for e in log["events"] if (e.get("name") if e["kind"] == "marker" else e["kind"]) == name or e.get("label") == name]
    idx = int(nth or 1) - 1
    if idx >= len(hits):
        raise SystemExit(f"no {name}#{idx + 1} in {log['name']}")
    return max(0.0, min(log["duration"], hits[idx]["t"] + float(off or 0)))


def main() -> None:
    if len(sys.argv) < 4:
        raise SystemExit(__doc__)
    src, out, *ranges = sys.argv[1:]
    log = json.loads((CLIPS / f"{src}.json").read_text())
    segs = []
    for r in ranges:
        a, b = r.split(":", 1)
        segs.append((point(a, log), point(b, log)))
    events, t0 = [], 0.0
    for a, b in segs:
        events += [{**e, "t": round(e["t"] - a + t0, 3)} for e in log["events"] if a <= e["t"] <= b]
        t0 += b - a
    # One seeked input per range: reusing [0:v] for every range makes ffmpeg buffer 4K frames for the later ranges.
    inputs = [x for a, b in segs for x in ("-ss", f"{a:.3f}", "-t", f"{b - a:.3f}", "-i", str(CLIPS / f"{src}.mp4"))]
    graph = "".join(f"[{i}:v]setpts=PTS-STARTPTS[v{i}];" for i in range(len(segs))) + "".join(f"[v{i}]" for i in range(len(segs))) + f"concat=n={len(segs)}:v=1:a=0[v]"
    subprocess.run(["ffmpeg", "-v", "error", "-y", *inputs, "-filter_complex", graph, "-map", "[v]",
                    "-c:v", "libx264", "-crf", "18", "-preset", "fast", "-threads", "4", "-pix_fmt", "yuv420p", "-r", "30", str(CLIPS / f"{out}.mp4")], check=True)
    (CLIPS / f"{out}.json").write_text(json.dumps({**log, "name": out, "duration": round(t0, 3), "events": events, "splicedFrom": src, "ranges": segs}, indent=1))
    print(f"{out}: {t0:.1f}s from {src} ({', '.join(f'{a:.1f}-{b:.1f}' for a, b in segs)})")


if __name__ == "__main__":
    main()
