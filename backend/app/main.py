import json
import re
from fastapi.responses import FileResponse
import shutil
import uuid
from pathlib import Path
from threading import Lock

from fastapi import FastAPI, BackgroundTasks, UploadFile, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from typing import Literal

from . import media, cloud

root = Path(__file__).resolve().parents[1] / "storage"
root.mkdir(exist_ok=True)
app = FastAPI()
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)
app.mount("/files", StaticFiles(directory=root), name="files")
lock = Lock()


def save(p):
    path = root / p["id"] / "project.json"
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(p, ensure_ascii=False))
    tmp.replace(path)


@app.get("/projects/{pid}")
def read(pid: uuid.UUID):
    path = root / pid.hex / "project.json"
    if not path.exists():
        raise HTTPException(404, "项目不存在")
    return json.loads(path.read_text())


for file in root.glob("*/project.json"):
    item = json.loads(file.read_text())
    if item["busy"]:
        item.update(busy="", error="任务中断，请重试")
        save(item)


@app.get("/projects")
def projects():
    return dict(
        cloud=bool(cloud.KEY),
        items=[
            json.loads(f.read_text())
            for f in sorted(
                root.glob("*/project.json"), key=lambda f: -f.stat().st_mtime
            )
        ],
    )


class Scene(BaseModel):
    visual: str = Field(max_length=2000)
    motion: str = Field(max_length=1000)
    line: str = Field(max_length=500)


class Action(BaseModel):
    stage: int
    op: Literal["next", "chat", "back", "save"]
    message: str = Field("", max_length=3000)
    scenes: list[Scene] = []
    sound: bool = True


def process(p):
    d = root / p["id"]
    src = d / p["source"]
    ai = p["cloud"]
    brief = p["brief"] + str(p["chat"])
    shots = p["shots"]
    assets = [d / a for a in p["assets"]]
    refs = [d / s["ref"] for s in shots]
    if p["stage"] == 0:
        seconds, audio = media.probe(src)
        if not 0.5 <= seconds <= 120:
            raise ValueError("请使用 0.5 至 120 秒的视频")
        shots = media.extract(src, seconds)
        p.update(shots=shots, audio=audio, seconds=round(seconds, 2))
        summary = f"共 {len(shots)} 个剪辑段，平均每段 {seconds / len(shots):.1f} 秒。首段 {shots[0]['duration']} 秒。"
        if ai:
            summary += cloud.ask(
                "按顺序分析参考关键帧的开场钩子、构图、叙事和结尾，给出复刻建议，纯文本200字以内。时间轴"
                + str(shots),
                [d / s["ref"] for s in shots],
            )
        else:
            summary += "根据画面变化切分，长镜头会进一步拆段。请核对关键帧和节奏。"
        p["report"] = summary
    elif p["stage"] == 1:
        if ai:
            board = cloud.storyboard(
                f"前{len(shots)}张为原片各段关键帧，其余是新素材。结合报告{p['report']}、要求{brief}，逐段改编。只返回长度{len(shots)}的JSON数组，每项visual画面及首帧提示、motion运镜动作、line字幕，值均为中文字符串。",
                refs + assets,
            )
        else:
            board = [
                dict(
                    visual=(f"素材 {i % len(assets) + 1}" if assets else "原片画面")
                    + " · "
                    + p["brief"],
                    motion="静帧展示" if assets else "保留原片运动",
                    line="",
                )
                for i in range(len(shots))
            ]
        if len(board) != len(shots):
            raise ValueError("分镜数量不匹配，请重试")
        for s, row in zip(shots, board):
            s.update(Scene.model_validate(row).model_dump())
    elif p["stage"] in (2, 3):
        frames = p["stage"] == 2
        for i, s in enumerate(shots):
            p["busy"] = f"生成{'关键帧' if frames else '视频'} {i + 1} / {len(shots)}"
            save(p)
            fit = media.fit(p["ratio"])
            frame = d / f"frame{i}.jpg"
            asset = assets[i % len(assets)] if assets else None
            if frames:
                if ai:
                    raw = d / f"raw{i}.png"
                    if not raw.exists():
                        cloud.edit(
                            "参考图一构图，按要求重绘，若有图二则使用其主体。不要文字。"
                            + brief
                            + s["visual"],
                            [refs[i]] + ([asset] if asset else []),
                            raw,
                        )
                else:
                    raw = asset or refs[i]
                media.ff("-i", raw, "-vf", fit, "-frames:v", 1, frame)
                s["frame"] = frame.name
            else:
                clip = d / f"clip{i}.mp4"
                if ai:
                    raw = d / f"wan{i}.mp4"
                    cloud.animate(
                        s["visual"] + " " + s["motion"], frame, d / f"task{i}.txt", raw
                    )
                    args = ["-i", raw]
                elif asset:
                    args = ["-loop", 1, "-i", frame]
                else:
                    args = ["-ss", s["start"], "-i", src]
                media.ff(
                    *args,
                    "-an",
                    "-vf",
                    fit + ",fps=30,tpad=stop_mode=clone:stop_duration=120",
                    "-t",
                    s["duration"],
                    "-c:v",
                    "libx264",
                    "-preset",
                    "veryfast",
                    "-pix_fmt",
                    "yuv420p",
                    clip,
                )
                s["clip"] = clip.name
    elif p["stage"] == 4:
        media.render(d, p)
    p["stage"] += 1
    p["chat"].append(
        [
            "agent",
            [
                "",
                "拉片完成。确认节奏后，我会按镜头编写剧本。",
                "分镜已准备好，可以直接编辑画面、运镜和字幕。",
                "请对照原片检查新关键帧。",
                "请逐镜预览，确认后即可合成。",
                "成片已就绪，可以预览或下载。",
            ][p["stage"]],
        ]
    )


@app.get("/projects/{pid}/download")
def download(pid: uuid.UUID):
    p = read(pid)
    if p["stage"] != 5:
        raise HTTPException(404, "尚未导出")
    return FileResponse(root / p["id"] / "final.mp4", filename="viral-studio.mp4")


def revise(p, message):
    shots = p["shots"]
    match = re.search(
        r"第\s*(\d+)\s*(?:个)?镜(?:头)?的?字幕(?:改为|改成|设为|[:：])(.+)", message
    )
    if match:
        idx = int(match[1]) - 1
        if not 0 <= idx < len(shots):
            return "没有找到该镜头，请核对编号。"
        shots[idx]["line"] = match[2].strip()[:500]
        return f"已更新镜头 {idx + 1} 的字幕，请检查。"
    if not p["cloud"]:
        return "本地模式支持指令「第1镜字幕改为新品上市」，也可以在左侧手动编辑。画面和运镜描述仅在云端生成模式生效。"
    board = cloud.storyboard(
        "你是导演，根据最后一条用户消息调整分镜，如无需修改则保持原样。只返回与原分镜等长JSON数组，每项为visual、motion、line三个字符串。"
        + str(p),
        [],
    )
    if len(board) != len(shots):
        raise ValueError("分镜数量不匹配，请重试")
    rows = [Scene.model_validate(x).model_dump() for x in board]
    for i, (s, row) in enumerate(zip(shots, rows)):
        if row["visual"] != s["visual"]:
            (root / p["id"] / f"raw{i}.png").unlink(missing_ok=True)
        s.update(row)
    return "分镜已同步，请核对画面、运镜和字幕。"


def work(p, message=""):
    try:
        if message:
            if p["stage"] == 2:
                answer = revise(p, message)
            elif p["cloud"]:
                answer = cloud.ask(
                    "你是短视频导演。根据项目和对话简洁回复最新要求，不声称已执行操作。"
                    + str(p)
                )
            else:
                answer = "已记录。要调整镜头内容，请在剧本分镜中编辑字幕。本地模式按顺序循环展示图片，没有图片时沿用原片。"
            p["chat"].append(["agent", answer])
        else:
            process(p)
    except Exception as exc:
        p["error"] = str(exc)[:500] or "处理失败，请重试"
    finally:
        p["busy"] = ""
        save(p)


@app.post("/projects")
def create(
    tasks: BackgroundTasks,
    video: UploadFile,
    brief: str = Form(""),
    ratio: Literal["9:16", "16:9", "1:1"] = Form("9:16"),
    ai: bool = Form(False),
    images: list[UploadFile] = [],
):
    if ai and not cloud.KEY:
        raise HTTPException(400, "未配置模型密钥")
    if len(images) > 6 or (video.size or 0) > 500 * 1024**2:
        raise HTTPException(400, "最多 6 张图片，视频不超过 500 MB")
    pid = uuid.uuid4().hex
    d = root / pid
    d.mkdir()
    ext = Path(video.filename).suffix.lower()
    if ext not in [".mp4", ".mov", ".webm", ".m4v"]:
        shutil.rmtree(d)
        raise HTTPException(400, "视频格式不支持")
    p = dict(
        id=pid,
        name=Path(video.filename).stem,
        source="video" + ext,
        ratio=ratio,
        brief=brief,
        cloud=ai,
        assets=[],
        shots=[],
        stage=0,
        busy="正在拉片分析",
        error="",
        chat=[],
        sound=True,
    )
    try:
        with (d / p["source"]).open("wb") as stream:
            shutil.copyfileobj(video.file, stream)
        for i, img in enumerate(images):
            name = f"asset{i}.jpg"
            (d / "input").write_bytes(img.file.read())
            media.ff(
                "-i", d / "input", "-vf", "scale=1024:-2", "-frames:v", 1, d / name
            )
            (d / "input").unlink()
            p["assets"].append(name)
    except Exception:
        shutil.rmtree(d)
        raise HTTPException(400, "素材读取失败，请检查文件")
    save(p)
    tasks.add_task(work, p)
    return p


@app.post("/projects/{pid}")
def action(pid: uuid.UUID, a: Action, tasks: BackgroundTasks):
    with lock:
        p = read(pid)
        if p["busy"] or a.stage != p["stage"]:
            raise HTTPException(409, "项目状态已变更，请重新打开")
        p["error"] = ""
        if a.op == "back":
            if p["stage"] <= 1:
                raise HTTPException(400, "请新建项目重新上传")
            p["stage"] -= 1
            if p["stage"] in [2, 3]:
                for pattern in (
                    ["raw*.png", "task*.txt"] if p["stage"] == 2 else ["task*.txt"]
                ):
                    for f in (root / p["id"]).glob(pattern):
                        f.unlink()
        else:
            if p["stage"] == 2 and a.scenes:
                if len(a.scenes) != len(p["shots"]):
                    raise HTTPException(400, "分镜数量不符")
                for i, (s, row) in enumerate(zip(p["shots"], a.scenes)):
                    if s["visual"] != row.visual:
                        (root / p["id"] / f"raw{i}.png").unlink(missing_ok=True)
                    s.update(row.model_dump())
            p["sound"] = a.sound
            if a.op == "chat" and a.message.strip():
                p["chat"].append(["user", a.message])
                p["busy"] = "正在回复"
                tasks.add_task(work, p, a.message)
            elif a.op == "next" and p["stage"] < 5:
                p["busy"] = "正在处理"
                tasks.add_task(work, p)
        save(p)
        return p
