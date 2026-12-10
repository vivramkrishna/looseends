# /// script
# requires-python = ">=3.11,<3.13"
# dependencies = ["kokoro-onnx==0.4.9", "soundfile", "numpy"]
# ///
"""Narration for one video script: one WAV per scene, sentence-timed, plus a JSON manifest for the edit.

Usage: uv run video/voice/tts.py video/scripts/v1-submission.md [--engine kokoro|elevenlabs] [--only id,id]

Reads the scene table (columns id | narration | screen | caption | zoom | sec), synthesises each sentence
separately (so captions get exact timings), joins them with short pauses, and writes
video/public/voice/<video>/<id>.wav and video/public/voice/<video>.json.
Kokoro (local) is the default. ElevenLabs is used only with --engine elevenlabs and a key in
~/.config/plainsight-video/elevenlabs.env (ELEVENLABS_API_KEY=..., optional ELEVENLABS_VOICE_ID=...).
"""
from __future__ import annotations

import argparse
import io
import json
import os
import re
import sys
import urllib.request
from pathlib import Path

import numpy as np
import soundfile as sf

ROOT = Path(__file__).resolve().parents[1]
SR = 24000
KOKORO_DIR = Path.home() / ".cache/plainsight-video/kokoro"
VOICE = os.environ.get("KOKORO_VOICE", "af_heart")
SPEED = float(os.environ.get("KOKORO_SPEED", "0.92"))
SENTENCE_GAP = 0.28  # seconds between sentences
LEAD, TAIL = 0.15, 0.35

# Spoken forms for words the voice gets wrong. Captions keep the written form.
SAY = [
    (r"\bJQL\b", "J Q L"), (r"\bMCP\b", "M C P"), (r"\bLLM\b", "L L M"), (r"\bUI Kit\b", "U I kit"),
    (r"\bJIRA\b", "Jira"), (r"\bREADME\b", "read me"), (r"\bPNG\b", "P N G"),
    (r"\bDOCX\b", "docx"), (r"\bbase64\b", "base sixty-four"), (r"\bJUDGES dot md\b", "judges dot M D"),
    (r"\bTypeScript\b", "TypeScript"), (r"\bXHTML\b", "X H T M L"), (r"\bADF\b", "A D F"), (r"\bSQL\b", "sequel"),
    (r"\bQ4\b", "Q four"), (r"\bINC-(\d+)", r"I N C \1"), (r"\bp\.m\.", "p m"),
]


def scenes(md: Path) -> list[dict]:
    out = []
    for line in md.read_text().splitlines():
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        if len(cells) >= 6 and re.match(r"^v\d-\d+$", cells[0]):
            out.append({"id": cells[0], "narration": cells[1].replace("⟲", "").strip(), "sec": float(cells[5] or 0)})
    return out


def sentences(text: str) -> list[str]:
    parts = re.split(r'(?<=[.!?])["”]?\s+(?=[A-Z"“])', text.strip())
    return [p.strip() for p in parts if p.strip()]


def spoken(text: str) -> str:
    for pat, rep in SAY:
        text = re.sub(pat, rep, text)
    return text.replace("“", '"').replace("”", '"')


class Kokoro:
    def __init__(self) -> None:
        from kokoro_onnx import Kokoro as K
        self.k = K(str(KOKORO_DIR / "kokoro-v1.0.onnx"), str(KOKORO_DIR / "voices-v1.0.bin"))

    def say(self, text: str) -> np.ndarray:
        audio, sr = self.k.create(spoken(text), voice=VOICE, speed=SPEED, lang="en-us")
        assert sr == SR, sr
        return audio.astype(np.float32)


class ElevenLabs:
    def __init__(self) -> None:
        env = Path.home() / ".config/plainsight-video/elevenlabs.env"
        vals = dict(l.split("=", 1) for l in env.read_text().split() if "=" in l)
        self.key = vals["ELEVENLABS_API_KEY"].strip()
        self.voice = vals.get("ELEVENLABS_VOICE_ID", "21m00Tcm4TlvDq8ikWAM").strip()

    def say(self, text: str) -> np.ndarray:
        req = urllib.request.Request(
            f"https://api.elevenlabs.io/v1/text-to-speech/{self.voice}?output_format=pcm_24000",
            data=json.dumps({"text": spoken(text), "model_id": "eleven_multilingual_v2",
                             "voice_settings": {"stability": 0.5, "similarity_boost": 0.75}}).encode(),
            headers={"xi-api-key": self.key, "Content-Type": "application/json"}, method="POST")
        with urllib.request.urlopen(req, timeout=120) as r:
            pcm = np.frombuffer(r.read(), dtype="<i2")
        return (pcm.astype(np.float32) / 32768.0)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("script")
    ap.add_argument("--engine", default="kokoro", choices=["kokoro", "elevenlabs"])
    ap.add_argument("--only", default="")
    a = ap.parse_args()
    md = Path(a.script)
    video = md.stem.split("-")[0]  # v1, v2...
    outdir = ROOT / "public/voice" / video
    outdir.mkdir(parents=True, exist_ok=True)
    manifest_path = ROOT / "public/voice" / f"{video}.json"
    manifest = {s["id"]: s for s in json.loads(manifest_path.read_text())} if manifest_path.exists() else {}
    only = {x for x in a.only.split(",") if x}
    tts = Kokoro() if a.engine == "kokoro" else ElevenLabs()
    for sc in scenes(md):
        if only and sc["id"] not in only:
            continue
        if not sc["narration"]:
            continue
        old = manifest.get(sc["id"])
        if (not only and old and old.get("engine") == a.engine and (ROOT / "public" / old["file"]).exists()
                and [x["text"] for x in old["sentences"]] == list(sentences(sc["narration"]))):
            continue  # unchanged line: keep the take already on disk
        chunks, timing, t = [np.zeros(int(LEAD * SR), np.float32)], [], LEAD
        for i, s in enumerate(sentences(sc["narration"])):
            audio = tts.say(s)
            timing.append({"text": s, "start": round(t, 3), "end": round(t + len(audio) / SR, 3)})
            chunks.append(audio)
            t += len(audio) / SR
            gap = np.zeros(int(SENTENCE_GAP * SR), np.float32)
            chunks.append(gap)
            t += SENTENCE_GAP
        chunks[-1] = np.zeros(int(TAIL * SR), np.float32)
        t = t - SENTENCE_GAP + TAIL
        wav = np.concatenate(chunks)
        sf.write(outdir / f"{sc['id']}.wav", wav, SR)
        manifest[sc["id"]] = {"id": sc["id"], "file": f"voice/{video}/{sc['id']}.wav", "duration": round(len(wav) / SR, 3),
                              "target": sc["sec"], "engine": a.engine, "sentences": timing}
        flag = "  OVER" if len(wav) / SR > sc["sec"] + 1.5 else ""
        print(f"{sc['id']}: {len(wav)/SR:5.1f}s (target {sc['sec']:.0f}){flag}", flush=True)
    ordered = [manifest[k] for k in sorted(manifest, key=lambda k: int(k.split("-")[1]))]
    manifest_path.write_text(json.dumps(ordered, indent=1))
    total = sum(m["duration"] for m in ordered)
    print(f"TOTAL {total/60:.2f} min narration, {len(ordered)} scenes -> {manifest_path}")


if __name__ == "__main__":
    sys.exit(main())
