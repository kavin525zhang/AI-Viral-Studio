import json
import re
import subprocess


def run(*args):
    result = subprocess.run(list(map(str, args)), capture_output=True, timeout=360)
    if result.returncode:
        raise ValueError(
            "媒体处理失败，请检查文件格式和编码 "
            + result.stderr.decode(errors="replace")[-250:]
        )
    return result


def ff(*args):
    return run("ffmpeg", "-y", "-nostdin", "-hide_banner", "-loglevel", "error", *args)


def probe(path):
    info = json.loads(
        run(
            "ffprobe",
            "-v",
            "error",
            "-show_streams",
            "-show_format",
            "-of",
            "json",
            path,
        ).stdout
    )
    video = next((s for s in info["streams"] if s["codec_type"] == "video"), None)
    if not video:
        raise ValueError("请上传有效视频")
    return float(info["format"].get("duration", 0)), any(
        s["codec_type"] == "audio" for s in info["streams"]
    )


def extract(path, seconds):
    log = run(
        "ffmpeg",
        "-hide_banner",
        "-i",
        path,
        "-an",
        "-vf",
        "fps=6,scale=240:-2,select='gt(scene,0.26)',showinfo",
        "-f",
        "null",
        "-",
    ).stderr.decode()
    cuts = [0]
    for t in map(float, re.findall(r"pts_time:\s*([\d.]+)", log)):
        if t - cuts[-1] >= 0.8 and seconds - t >= 0.8:
            cuts.append(t)
    # Keep long takes editable and bound the number of model calls.
    if len(cuts) > 24:
        cuts = [cuts[i * len(cuts) // 24] for i in range(24)]
    cuts.append(seconds)
    while len(cuts) <= 24:
        gap, i = max((b - a, i) for i, (a, b) in enumerate(zip(cuts, cuts[1:])))
        if gap <= 5:
            break
        cuts.insert(i + 1, cuts[i] + gap / 2)
    shots = []
    for i, (a, b) in enumerate(zip(cuts, cuts[1:])):
        name = f"ref{i}.jpg"
        ff(
            "-ss",
            (a + b) / 2,
            "-i",
            path,
            "-frames:v",
            1,
            "-vf",
            "scale=720:-2",
            path.parent / name,
        )
        shots.append(dict(start=round(a, 3), duration=round(b - a, 3), ref=name))
    return shots


def fit(ratio):
    w, h = {"9:16": (720, 1280), "16:9": (1280, 720), "1:1": (960, 960)}[ratio]
    return f"scale={w}:{h}:force_original_aspect_ratio=increase,crop={w}:{h},setsar=1"


def render(folder, p):
    shots = p["shots"]
    (folder / "list.txt").write_text("".join(f"file '{s['clip']}'\n" for s in shots))
    args = ["-f", "concat", "-safe", 1, "-i", folder / "list.txt"]
    if p["sound"] and p["audio"]:
        args += [
            "-i",
            folder / p["source"],
            "-map",
            "0:v",
            "-map",
            "1:a:0",
            "-af",
            "apad",
            "-shortest",
            "-c:a",
            "aac",
        ]

    def stamp(t):
        ms = round(t * 1000)
        return f"00:{ms // 60000:02}:{ms // 1000 % 60:02},{ms % 1000:03}"

    lines = []
    for s in shots:
        if s["line"].strip():
            t = s["start"]
            lines.append(
                f"{len(lines) + 1}\n{stamp(t)} --> {stamp(t + s['duration'])}\n{s['line']}\n\n"
            )
    if lines:
        (folder / "script.srt").write_text("".join(lines))
        ff(*args, "-c:v", "copy", folder / "merged.mp4")
        args = [
            "-i",
            folder / "merged.mp4",
            "-i",
            folder / "script.srt",
            "-map",
            "0",
            "-map",
            "1",
            "-c:s",
            "mov_text",
            "-c:a",
            "copy",
            "-disposition:s:0",
            "default",
        ]
    ff(*args, "-c:v", "copy", "-movflags", "+faststart", folder / "final.mp4")
