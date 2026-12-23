import base64
import json
import os
import time

import httpx
from dotenv import load_dotenv

load_dotenv()
KEY = os.getenv("DASHSCOPE_API_KEY")
API = os.getenv("DASHSCOPE_GENERATION_URL", "https://dashscope.aliyuncs.com/api/v1")
CHAT = os.getenv(
    "DASHSCOPE_BASE_URL", "https://dashscope.aliyuncs.com/compatible-mode/v1"
)


def request(url, body=None, asynchronous=False):
    headers = {"Authorization": f"Bearer {KEY}"}
    if asynchronous:
        headers["X-DashScope-Async"] = "enable"
    response = httpx.request(
        "POST" if body else "GET", url, headers=headers, json=body, timeout=240
    )
    data = response.json()
    if response.is_error or data.get("code"):
        raise ValueError(data.get("message", "模型请求失败"))
    return data


def uri(path):
    return "data:image/jpeg;base64," + base64.b64encode(path.read_bytes()).decode()


def ask(prompt, pictures=()):
    content = [
        {"type": "image_url", "image_url": {"url": uri(pic)}} for pic in pictures
    ]
    content.append({"type": "text", "text": prompt})
    result = request(
        CHAT + "/chat/completions",
        {"model": "qwen3-vl-plus", "messages": [{"role": "user", "content": content}]},
    )
    return result["choices"][0]["message"]["content"]


def storyboard(prompt, pictures):
    answer = ask(prompt, pictures)
    return json.loads(answer[answer.index("[") : answer.rindex("]") + 1])


def edit(prompt, pictures, dest):
    content = [{"image": uri(pic)} for pic in pictures]
    content.append({"text": prompt})
    result = request(
        API + "/services/aigc/multimodal-generation/generation",
        {
            "model": "qwen-image-edit-plus",
            "input": {"messages": [{"role": "user", "content": content}]},
            "parameters": {"n": 1, "watermark": False},
        },
    )
    url = result["output"]["choices"][0]["message"]["content"][0]["image"]
    dest.write_bytes(httpx.get(url, timeout=120).raise_for_status().content)


def animate(prompt, pic, task_file, dest):
    if not task_file.exists():
        result = request(
            API + "/services/aigc/video-generation/video-synthesis",
            {
                "model": "wan2.6-i2v",
                "input": {"prompt": prompt, "img_url": uri(pic)},
                "parameters": {"resolution": "720P", "duration": 5, "audio": False},
            },
            True,
        )
        task_file.write_text(result["output"]["task_id"])
    for _ in range(180):
        time.sleep(5)
        out = request(API + "/tasks/" + task_file.read_text())["output"]
        if out["task_status"] == "SUCCEEDED":
            dest.write_bytes(
                httpx.get(out["video_url"], timeout=180).raise_for_status().content
            )
            return
        if out["task_status"] in ("FAILED", "CANCELED", "UNKNOWN"):
            task_file.unlink()
            raise ValueError(out.get("message", "视频生成失败"))
    raise ValueError("等待超时，重试可继续查询")
