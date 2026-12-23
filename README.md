# Viral Studio · 爆款复刻工作台

基于 Next.js、FastAPI、FFmpeg 和 DashScope 的本地视频创作工作台。项目、报告、分镜、生成任务和成片保存在 `backend/storage/`。

## 本地启动

需要 Python 3.11+、Node.js 20+ 和支持 H.264 编码的 FFmpeg。

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
test -e .env || cp .env.example .env
uvicorn app.main:app --reload --port 8000
```

在 `backend/.env` 设置 `DASHSCOPE_API_KEY` 后重启后端。默认接口为中国内地。其他地域请配置对应的 `DASHSCOPE_BASE_URL`。如果万相使用独立业务空间地址，在 `DASHSCOPE_GENERATION_URL` 设置以 `/api/v1` 结尾的地址。

在另一终端启动前端。

```bash
cd frontend
npm ci
npm run dev
```

打开 [本地工作台](http://localhost:3000) 或 [API 文档](http://localhost:8000/docs)。当前本地流程使用文件存储，启动无需 Docker。

## 生产流程

1. **导入参考**。上传本地视频。后端提取媒体信息、音频和镜头时间轴，按需生成镜头关键帧。
2. **爆款分析**。Qwen 分析视频钩子、叙事、剪辑节奏和音画。报告可导出，失败后可直接重试。超出 DashScope 内嵌视频大小限制且不超过 6 分钟的素材，会尝试生成保留时间轴的分析副本。
3. **智能复刻**。选择结构复刻、创意改编或元素替换，填写简报并可附人物、商品和场景图片。报告映射到逐镜分镜，包含画面、运镜、台词字幕、声音设计、首帧提示词和视频提示词。
4. **素材生产**。逐镜提交 Wan2.6 文生视频任务，工作台查询状态并保存生成结果。也可以导入外部生成的镜头。万相按提交任务计费。重新打开项目可继续查询未完成的任务。
5. **剪辑交付**。按分镜时长和顺序自动合成，支持 9:16、16:9、1:1。可混入旁白和背景音乐，输出带可切换字幕轨的 MP4。原片、分镜和已导出成片可在项目里重新打开。

当前版本面向本地人机协作。手动选取的镜头、旁白和音乐在合成时一起上传，尚未合成为成片的本地选择不跨页面刷新保留。参考图片供 Qwen 编写分镜，Wan 使用文生视频提示词。首帧图生成、图生视频、自动配音、独立人声分离、逐字 ASR 与云端任务队列可在此基础上扩展。
