# Viral Studio · 爆款复刻工作台

本地单用户工作台，使用 Next.js、Ant Design、FastAPI 和 FFmpeg。需 Node.js 22+、Python 3.11+ 及 PATH 中的 ffmpeg、ffprobe，要求支持 libx264。

## 启动

在项目根目录打开两个终端。后端启动命令如下。

```sh
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
test -e .env || cp .env.example .env
uvicorn app.main:app --port 8000
```

前端启动命令如下。

```sh
cd frontend
npm ci
npm run dev
```

打开 [工作台](http://localhost:3000) 或 [接口文档](http://127.0.0.1:8000/docs)。在 backend 下执行 python3 -m unittest -v 可测试本地媒体流程。

## 使用

1. 上传 0.5 至 120 秒、500 MB 以内的参考视频，可添加最多 6 张图片，填写要求或通过对话追加。选择画幅和生成模式。
2. FFmpeg 每秒采样 6 帧检测画面变化，拆分长镜头，最多 24 段，每段取中间帧。云端额外分析关键帧的构图与叙事，不做语音转写。
3. 确认报告，生成并编辑分镜。可在分镜阶段发送「第1镜字幕改为新品上市」。本地仅支持这一类指令和手动字幕，画面与运镜描述仅供记录。云端支持自然语言修改分镜。修改后点击保存分镜或确认继续。
4. 对比新旧关键帧，确认后按顺序生成视频。本地无图时按原片剪辑，有图时按上传顺序循环使用静帧。云端每镜使用原关键帧和按顺序分配的一张素材重绘，再生成 5 秒视频，裁短或定格补齐。画面按所选比例居中裁切。
5. 逐镜预览，选择是否保留参考原声，导出含可选字幕轨的 H.264 MP4。浏览器未显示字幕时请下载后使用支持 mov_text 的播放器。

## 云端和存储

在 backend/.env 中配置 DASHSCOPE_API_KEY，按地域配置兼容接口与生成接口，重启后端并刷新页面。选择云端后，分析、对话及生成会向阿里云百炼发送相关内容并可能计费。请只上传有使用权的素材。使用 [Qwen 视觉模型](https://help.aliyun.com/zh/model-studio/qwen-vl-compatible-with-openai)、[图像编辑](https://help.aliyun.com/en/model-studio/qwen-image-edit-api) 和 [Wan 图生视频](https://help.aliyun.com/en/model-studio/legacy-image-to-video-api-reference/)。实际可用性依账号权限、地域和配额而定。

项目保存在 backend/storage/，通过项目库重新打开。后台任务在单进程内运行，中断后可手动重试，已记录的 Wan 任务会继续查询。返回上一步重新生成可能重新计费。当前没有登录鉴权或租户隔离，仅适合在本机使用，请勿暴露到公网。
