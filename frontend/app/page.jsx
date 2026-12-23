"use client";
import { useEffect, useRef, useState } from "react";
import {
  Button,
  Input,
  ConfigProvider,
  Modal,
  Drawer,
  Switch,
  Segmented,
  Select,
  Alert,
  Spin,
  Tag,
  Progress,
} from "antd";
import {
  PlusOutlined,
  ArrowUpOutlined,
  ArrowRightOutlined,
  QuestionCircleOutlined,
  FolderOpenOutlined,
  AppstoreOutlined,
  CloseOutlined,
  PictureOutlined,
  VideoCameraOutlined,
  EditOutlined,
  DownloadOutlined,
  CheckOutlined,
  HistoryOutlined,
  RobotOutlined,
  BulbOutlined,
} from "@ant-design/icons";
import { Spark, Reel } from "./art";

const api = "http://127.0.0.1:8000";
const stages = [
  "导入素材",
  "拉片分析",
  "剧本分镜",
  "关键帧生成",
  "分镜视频",
  "合成导出",
];
const actions = [
  "开始拉片分析",
  "确认并生成分镜",
  "确认并生成关键帧",
  "确认并生成视频",
  "合成视频",
  "下载成片",
];
async function request(url = "", data) {
  const r = await fetch(
    api + "/projects" + url,
    data
      ? {
          method: "POST",
          ...(data instanceof FormData
            ? { body: data }
            : {
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(data),
              }),
        }
      : {},
  );
  const json = await r.json();
  if (!r.ok)
    throw Error(
      typeof json.detail === "string" ? json.detail : "请求失败，请检查输入",
    );
  return json;
}
function Preview({ file, video = false }) {
  const [url, set] = useState("");
  useEffect(() => {
    const u = URL.createObjectURL(file);
    set(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  return video ? (
    <video src={url} controls />
  ) : (
    <img src={url} alt={file.name} />
  );
}
function Ratio({ value }) {
  return (
    <span className="ratio">
      <i
        style={{
          aspectRatio: value.replace(":", "/"),
          height: value === "16:9" ? 10 : 15,
        }}
      />
      {value}
    </span>
  );
}
export default function Page() {
  const [p, set] = useState(null),
    [video, setVideo] = useState(),
    [pics, setPics] = useState([]),
    [brief, setBrief] = useState(""),
    [ratio, setRatio] = useState("9:16"),
    [ai, setAi] = useState(false);
  const [list, setList] = useState([]),
    [available, setAvailable] = useState(false),
    [panel, setPanel] = useState(""),
    [err, setErr] = useState(""),
    [msg, setMsg] = useState(""),
    [loading, setLoading] = useState(false),
    [local, setLocal] = useState([]),
    [drag, setDrag] = useState(false);
  const chat = useRef(),
    input = useRef(),
    images = useRef();
  const stage = p?.stage || 0,
    busy = loading || !!p?.busy,
    url = api + "/files/" + p?.id + "/",
    history = p?.chat || local;
  function load() {
    return request()
      .then((x) => {
        setList(x.items);
        setAvailable(x.cloud);
      })
      .catch(() => setErr("后端连接失败，请检查 8000 端口"));
  }
  useEffect(() => {
    load();
    const id = location.hash.slice(1);
    if (/^[a-f0-9]{32}$/.test(id))
      request("/" + id)
        .then(set)
        .catch((e) => setErr(e.message));
  }, []);
  useEffect(() => {
    if (!p?.busy) return;
    const timer = setInterval(
      () =>
        request("/" + p.id)
          .then((x) => set((old) => (old?.id === x.id ? x : old)))
          .catch(() => setErr("无法获取进度，正在重试")),
      1500,
    );
    return () => clearInterval(timer);
  }, [p?.id, p?.busy]);
  useEffect(() => {
    chat.current.scrollTop = chat.current.scrollHeight;
  }, [history.length, p?.id]);
  function open(x) {
    set(x);
    location.hash = x?.id || "";
    setPanel("");
    setErr("");
    setMsg("");
    setVideo();
    setPics([]);
    setBrief("");
    setLocal([]);
  }
  async function run(op = "next") {
    setErr("");
    setLoading(true);
    try {
      let x;
      if (!p) {
        if (!video) throw Error("请先上传参考视频");
        const data = new FormData();
        data.append("video", video);
        pics.forEach((pic) => data.append("images", pic));
        data.append("brief", brief);
        data.append("ai", ai);
        data.append("ratio", ratio);
        x = await request("", data);
      } else
        x = await request("/" + p.id, {
          op,
          stage,
          message: msg,
          scenes: stage === 2 ? p.shots : [],
          sound: p.sound,
        });
      set(x);
      location.hash = x.id;
      if (op === "chat") setMsg("");
    } catch (e) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  }
  function send(text) {
    if (!text.trim() || busy) return;
    if (p) return run("chat");
    setBrief((old) => [old, text].filter(Boolean).join("，").slice(0, 1500));
    setLocal([
      ...local,
      ["user", text],
      [
        "agent",
        "已加入创作要求。" +
          (!video
            ? "请上传参考视频，我会先拆解镜头和节奏。"
            : "可以继续补充细节，或开始拉片分析。"),
      ],
    ]);
    setMsg("");
  }
  function choose(f) {
    setDrag(false);
    if (!f) return;
    if (!/\.(mp4|mov|webm|m4v)$/i.test(f.name) || f.size > 524288000)
      return setErr("请选择 500 MB 以内的 MP4、MOV、WebM 或 M4V 文件");
    setErr("");
    setVideo(f);
  }
  function next() {
    if ((p?.cloud || (!p && ai)) && stage < 4)
      Modal.confirm({
        title:
          stage === 3
            ? "生成 " + p.shots.length + " 个收费视频任务？"
            : "确认调用云端模型？",
        content: "相关素材和创作要求将发送至阿里云百炼，按服务商标准计费。",
        okText: "确认继续",
        cancelText: "取消",
        onOk: () => run(),
      });
    else run();
  }
  return (
    <ConfigProvider
      theme={{
        token: {
          colorPrimary: "#1677ff",
          borderRadius: 8,
          fontFamily: "inherit",
          controlHeight: 36,
        },
      }}
    >
      <header>
        <div className="brand">
          <b>
            <span />
          </b>
          Viral Studio
        </div>
        <nav>
          <button className="active" onClick={() => p && setPanel("new")}>
            <AppstoreOutlined />
            创作工作台
          </button>
          <button
            onClick={() => {
              load();
              setPanel("library");
            }}
          >
            <FolderOpenOutlined />
            项目库
          </button>
        </nav>
        <div className="spacer" />
        <Button
          type="text"
          icon={<QuestionCircleOutlined />}
          onClick={() => setPanel("help")}
        >
          使用指南
        </Button>
        <div className="avatar">K</div>
      </header>
      <main>
        <div className="title">
          <h1>爆款复刻</h1>
          <span>{p ? p.name : "从参考视频到全新创作"}</span>
          <div className="spacer" />
          <Button icon={<PlusOutlined />} onClick={() => setPanel("new")}>
            新建项目
          </Button>
        </div>
        <section className="steps">
          {stages.map((s, i) => (
            <div
              key={s}
              className={stage === i ? "current" : stage > i ? "done" : ""}
            >
              <b>{stage > i ? <CheckOutlined /> : i + 1}</b>
              {s}
              {i < 5 && <i />}
            </div>
          ))}
        </section>
        <div className="grid">
          <section className="workspace">
            <div className="content">
              {!p ? (
                <>
                  <h3>
                    <VideoCameraOutlined />
                    参考视频 <em>*</em>
                  </h3>
                  <input
                    hidden
                    ref={input}
                    type="file"
                    accept=".mov,.mp4,.m4v,.webm"
                    onChange={(e) => {
                      choose(e.target.files[0]);
                      e.target.value = "";
                    }}
                  />
                  {!video ? (
                    <button
                      className={"drop " + (drag ? "drag" : "")}
                      onClick={() => input.current.click()}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDrag(true);
                      }}
                      onDragLeave={() => setDrag(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        choose(e.dataTransfer.files[0]);
                      }}
                    >
                      <Reel />
                      <strong>
                        <span>点击上传</span> 或拖拽视频到此处
                      </strong>
                      <small>
                        支持 MP4、MOV、WebM、M4V 格式，最大 500 MB，最长 2 分钟
                      </small>
                    </button>
                  ) : (
                    <div className="preview">
                      <Preview file={video} video />
                      <Button onClick={() => setVideo()} icon={<CloseOutlined />}>
                        {video.name.slice(0, 24)}
                      </Button>
                    </div>
                  )}
                  <h3>
                    <PictureOutlined />
                    创作素材 <small>选填</small>
                  </h3>
                  <div className="assets">
                    {pics.map((f, i) => (
                      <button
                        key={i}
                        onClick={() => setPics(pics.filter((_, j) => j !== i))}
                      >
                        <Preview file={f} />
                        <CloseOutlined />
                      </button>
                    ))}
                    {pics.length < 6 && (
                      <button onClick={() => images.current.click()}>
                        <PlusOutlined />
                        上传图片
                      </button>
                    )}
                    <input
                      hidden
                      type="file"
                      multiple
                      accept="image/png,image/jpeg,image/webp"
                      ref={images}
                      onChange={(e) => {
                        setPics([...pics, ...e.target.files].slice(0, 6));
                        e.target.value = "";
                      }}
                    />
                    {!pics.length && (
                      <small>
                        上传商品、人物或场景图片
                        <br />
                        支持 JPG、PNG、WebP，最多 6 张
                      </small>
                    )}
                  </div>
                  <h3>
                    <EditOutlined />
                    创作要求 <small>选填</small>
                  </h3>
                  <Input.TextArea
                    rows={3}
                    maxLength={1500}
                    showCount
                    value={brief}
                    onChange={(e) => setBrief(e.target.value)}
                    placeholder="描述你的创作想法，例如：保留原片节奏，将主角替换为我的产品，整体风格更清新自然…"
                  />
                  <div className="options">
                    画面比例
                    <Segmented
                      value={ratio}
                      onChange={setRatio}
                      options={["9:16", "16:9", "1:1"].map((value) => ({
                        value,
                        label: <Ratio value={value} />,
                      }))}
                    />
                    <div className="spacer" />
                    <Select
                      value={ai ? "ai" : "local"}
                      onChange={(x) => setAi(x === "ai")}
                      options={[
                        { value: "local", label: "本地剪辑" },
                        {
                          value: "ai",
                          label: available ? "云端生成" : "云端生成（未配置）",
                          disabled: !available,
                        },
                      ]}
                    />
                  </div>
                </>
              ) : (
                <>
                  <h3>
                    {stages[stage]}{" "}
                    <Tag>{p.cloud ? "云端生成" : "本地剪辑"}</Tag>
                    <Tag>{p.ratio}</Tag>
                  </h3>
                  {stage === 0 && <video controls src={url + p.source} />}
                  {p.report && stage < 3 && (
                    <div className="report">{p.report}</div>
                  )}
                  {stage === 5 ? (
                    <video controls src={url + "final.mp4"} />
                  ) : (
                    p.shots.map((s, i) => (
                      <article key={i}>
                        <div>
                          <b>镜头 {String(i + 1).padStart(2, "0")}</b>　
                          <small>
                            {s.start}s · {s.duration}s
                          </small>
                        </div>
                        <div className="row">
                          {stage === 4 ? (
                            <video controls src={url + s.clip} />
                          ) : (
                            <img src={url + s.ref} alt="原片" />
                          )}
                          {stage === 3 && (
                            <>
                              <ArrowRightOutlined />
                              <img src={url + s.frame} alt="新关键帧" />
                            </>
                          )}
                          {stage === 2 && (
                            <div className="fields">
                              {["visual", "motion", "line"].map((k, n) => (
                                <label key={k}>
                                  {["画面", "运镜", "字幕"][n]}
                                  <Input.TextArea
                                    disabled={busy}
                                    autoSize
                                    value={s[k]}
                                    onChange={(e) =>
                                      set({
                                        ...p,
                                        shots: p.shots.map((row, j) =>
                                          j === i
                                            ? { ...row, [k]: e.target.value }
                                            : row,
                                        ),
                                      })
                                    }
                                  />
                                </label>
                              ))}
                            </div>
                          )}
                          {stage === 4 && (
                            <div>
                              {s.visual}
                              <p>{s.line}</p>
                            </div>
                          )}
                        </div>
                      </article>
                    ))
                  )}
                  {stage === 4 && p.audio && (
                    <p>
                      <Switch
                        checked={p.sound}
                        onChange={(sound) => set({ ...p, sound })}
                      />{" "}
                      保留参考视频原声
                    </p>
                  )}
                </>
              )}
            </div>
            {busy && (
              <div className="status">
                <Spin size="small" /> {p?.busy || "正在上传并创建项目"}
              </div>
            )}
            {(err || p?.error) && (
              <Alert type="error" title={err || p.error} showIcon />
            )}
            <footer>
              {stage > 1 && (
                <Button disabled={busy} onClick={() => run("back")}>
                  上一步
                </Button>
              )}
              {stage === 2 && (
                <Button disabled={busy} onClick={() => run("save")}>
                  保存分镜
                </Button>
              )}
              <div className="spacer" />
              {stage === 5 ? (
                <Button
                  href={api + "/projects/" + p.id + "/download"}
                  type="primary"
                  icon={<DownloadOutlined />}
                >
                  下载成片
                </Button>
              ) : (
                <Button
                  type="primary"
                  size="large"
                  loading={busy}
                  onClick={next}
                >
                  {p?.error ? "重试" : actions[stage]}
                  <ArrowRightOutlined />
                </Button>
              )}
            </footer>
          </section>
          <section className="assistant">
            <div className="head">
              <b className="spark">
                <Spark />
              </b>
              创作助手 <span>AI</span>
              <div className="spacer" />
              <small>
                <i />
                {(p?.cloud ?? ai) ? "云端模式" : "本地模式"}
              </small>
            </div>
            <div className="messages" ref={chat}>
              <div className="intro">
                <strong>你好，我是你的创作助手 👋</strong>
                <p>
                  上传一条参考视频，我会帮你拆解镜头节奏，逐步完成分镜、关键帧和成片。每一步都由你确认。{!(p?.cloud ?? ai) && "本地模式使用原片或图片静帧，AI 重绘需切换到云端生成。"}
                </p>
              </div>
              {!p && (
                <>
                  <small>
                    <BulbOutlined /> 试试这些创作方向
                  </small>
                  {[
                    "保留原片的剪辑节奏",
                    "用我的商品替换原片主体",
                    "改编成小红书种草风格",
                  ].map((t) => (
                    <button className="prompt" key={t} onClick={() => send(t)}>
                      {t}
                      <ArrowRightOutlined />
                    </button>
                  ))}
                </>
              )}
              {p?.brief && <div className="user">{p.brief}</div>}
              {history.map(([role, text], i) => (
                <div className={role} key={i}>
                  {text}
                </div>
              ))}
            </div>
            <div className="compose">
              <Input.TextArea
                variant="borderless"
                placeholder={
                  stage === 2
                    ? "例如：第1镜字幕改为新品上市"
                    : "输入你的想法或调整要求…"
                }
                autoSize={{ minRows: 2, maxRows: 5 }}
                value={msg}
                onChange={(e) => setMsg(e.target.value)}
                onPressEnter={(e) => {
                  if (!e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    send(msg);
                  }
                }}
              />
              <div>
                <small>Shift + Enter 换行</small>
                <Button
                  type="primary"
                  shape="circle"
                  disabled={busy || !msg.trim()}
                  icon={<ArrowUpOutlined />}
                  onClick={() => send(msg)}
                />
              </div>
            </div>
          </section>
        </div>
      </main>
      <Drawer open={panel === "library"} title="项目库" onClose={() => setPanel("")}>
        {!list.length && "暂无项目"}
        {list.map((x) => (
          <button className="project" key={x.id} onClick={() => open(x)}>
            {x.name}
            <small>{x.busy || stages[x.stage]}</small>
          </button>
        ))}
      </Drawer>
      <Modal
        open={panel === "help"}
        title="使用指南"
        onCancel={() => setPanel("")}
        footer={null}
      >
        <p>上传有权使用的参考视频，按步骤确认。项目创建后自动进入项目库。</p>
        <p>
          本地剪辑沿用原片，上传图片后按镜头循环展示静帧。可编辑字幕。语义分析、画面重绘与图生视频需要在
          backend/.env 配置 DASHSCOPE_API_KEY
          并重启后端，使用云端生成会产生费用。
        </p>
        <p>
          云端每镜生成 5
          秒，再按原段时长裁切或定格补齐。需要调整时返回对应步骤，重新生成会再次计费。
        </p>
      </Modal>
      <Modal
        open={panel === "new"}
        title="新建项目"
        okText="新建"
        cancelText="取消"
        onCancel={() => setPanel("")}
        onOk={() => open(null)}
      >
        未提交的内容会清空，已创建的项目可在项目库中打开。
      </Modal>
    </ConfigProvider>
  );
}
