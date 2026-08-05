# 私有学习陪伴 Agent（Learning Companion）

> **Track 2 — Development & Local Deployment of Private AI Agents**
> 完全离线的本地学习 Agent：上传资料 → 抽取记忆卡片 → 费曼式复习对话 → 遗忘曲线间隔复习。

## 核心特性
- 🔒 **全离线**：对话、抽取、embedding 全部走本地模型，无任何云端 API 调用
- 🧠 **双模型架构**：
  - **32B AWQ（批处理层）**：后台全文抽取卡片，质量优先
  - **14B AWQ（对话层）**：费曼复习对话，速度优先（26 tok/s）
- 🗂️ **记忆卡片系统**：Skill / Card / ReviewSession 三表模型 + 生长值 + 遗忘衰减
- 🌱 **花园视图**：技能生长可视化，衰退提醒
- 🛡️ **结构化对话边界**：防止开放聊天漂移，2 次重讲上限 + 人工 override 逃生口

---

## 环境要求

| 组件 | 要求 |
|---|---|
| GPU | AMD Radeon gfx1100（RDNA3），**48 GB VRAM** |
| ROCm | 7.2.x（rock 模块已加载） |
| Python | 3.12（/opt/venv，含 ROCm torch + vLLM） |
| vLLM | 0.16.1（ROCm 构建） |

## 模型来源与量化

所有模型通过 `hf-mirror.com`（HF 镜像）下载：

```bash
export HF_ENDPOINT=https://hf-mirror.com

# 对话层 14B（AWQ 4bit，~9.5GB 权重）
/opt/venv/bin/python -m huggingface_hub.commands.huggingface_cli download \
  Qwen/Qwen2.5-14B-Instruct-AWQ --local-dir /persistent/models/Qwen2.5-14B-Instruct-AWQ

# 批处理层 32B（AWQ 4bit，~19GB 权重）
/opt/venv/bin/python -m huggingface_hub.commands.huggingface_cli download \
  Qwen/Qwen2.5-32B-Instruct-AWQ --local-dir /persistent/models/Qwen2.5-32B-Instruct-AWQ

# 嵌入模型（RAG 用）
/opt/venv/bin/python -m huggingface_hub.commands.huggingface_cli download \
  BAAI/bge-base-en-v1.5 --local-dir /persistent/models/bge-base-en-v1.5
```

## 一键启动 vLLM（顺序启动，重要！）

```bash
# 1. 对话层 14B（:8000）—— 必须先启动并等待就绪
bash scripts/start_vllm.sh \
  /persistent/models/Qwen2.5-14B-Instruct-AWQ Qwen2.5-14B-AWQ \
  8000 0.3 8192

# 2. 批处理层 32B（:8001）—— 等 8000 就绪后再启动
bash scripts/start_vllm.sh \
  /persistent/models/Qwen2.5-32B-Instruct-AWQ Qwen2.5-32B-AWQ \
  8001 0.5 4096

# 健康检查
curl http://127.0.0.1:8000/v1/models   # 14B 对话层
curl http://127.0.0.1:8001/v1/models   # 32B 批处理层
```

> ⚠️ 必须顺序启动，并发启动会导致 14B 被误加载为 fp16（27.7GB）而失败。
> 显存分配：14B util=0.3 + 32B util=0.5，总占 ~42GB / 48GB。

## 环境变量

| 变量 | 默认值 | 说明 |
|---|---|---|
| `FT_DIALOGUE_URL` | `http://127.0.0.1:8000/v1` | 对话层（14B）OpenAI 兼容端点 |
| `FT_BATCH_URL` | `http://127.0.0.1:8001/v1` | 批处理层（32B）OpenAI 兼容端点 |
| `FT_DIALOGUE_MODEL` | `Qwen2.5-14B-AWQ` | 对话层模型名 |
| `FT_BATCH_MODEL` | `Qwen2.5-32B-AWQ` | 批处理层模型名 |
| `FT_DATA_DIR` | `./data` | SQLite 与文件存储目录 |

## 实测性能（gfx1100，共存状态）

| 模型 | tok/s | 显存 |
|---|---|---|
| 14B AWQ（对话层） | 26.5 | ~12GB（util 0.3）|
| 32B AWQ（批处理层） | 12.5 | ~24GB（util 0.5）|

详见 `docs/PERFORMANCE.md` 与 `PROGRESS.md` 模块 1。

---

## 从零复现（快速上手）

前置：AMD Radeon gfx1100（48GB VRAM）、ROCm 7.2.x、Python 3.12 环境（含 ROCm torch + vLLM 0.16.1）。

### 1. 下载模型（约 28GB，磁盘需 ≥35GB）

```bash
export HF_ENDPOINT=https://hf-mirror.com
mkdir -p /persistent/models
/opt/venv/bin/python -m huggingface_hub.commands.huggingface_cli download \
  Qwen/Qwen2.5-14B-Instruct-AWQ --local-dir /persistent/models/Qwen2.5-14B-Instruct-AWQ
/opt/venv/bin/python -m huggingface_hub.commands.huggingface_cli download \
  Qwen/Qwen2.5-32B-Instruct-AWQ --local-dir /persistent/models/Qwen2.5-32B-Instruct-AWQ
```

### 2. 顺序启动双模型（并发启动会出错）

```bash
bash scripts/start_vllm.sh /persistent/models/Qwen2.5-14B-Instruct-AWQ Qwen2.5-14B-AWQ 8000 0.3 8192
# 等 8000 就绪
bash scripts/start_vllm.sh /persistent/models/Qwen2.5-32B-Instruct-AWQ Qwen2.5-32B-AWQ 8001 0.5 4096
curl http://127.0.0.1:8000/v1/models   # 健康检查
curl http://127.0.0.1:8001/v1/models
```

### 3. 启动后端与前端

```bash
cd /persistent/learning-companion
/opt/venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port 8510 &
cd web && npm install && npm run dev -- --host 0.0.0.0 --port 5173
# 浏览器打开 http://127.0.0.1:5173
```

### 4. 端到端冒烟（可选）

```bash
curl -sS http://127.0.0.1:8510/api/stats
curl -sS -X POST http://127.0.0.1:8510/api/skills -H 'Content-Type: application/json' \
  -d '{"name":"Raft 共识算法"}'
/opt/venv/bin/python -m unittest discover -s tests -v   # 后端测试
```

### 5. 性能基准

```bash
python scripts/bench.py http://127.0.0.1:8000/v1 Qwen2.5-14B-AWQ
python scripts/bench.py http://127.0.0.1:8001/v1 Qwen2.5-32B-AWQ
```

## 项目结构

```
learning-companion/
├── PROGRESS.md            # 开发过程记录（模块/坑/验证命令）
├── README.md              # 本文件
├── scripts/
│   ├── start_vllm.sh      # 启动单模型 vLLM（顺序启动）
│   ├── stop_vllm.sh       # 停止 vLLM
│   └── bench.py           # 吞吐/显存基准
├── app/                   # FastAPI 后端（db/extract/llm/review/main）
├── web/                   # React 前端（上传/花园/技能详情/复习）
├── tests/                 # 后端测试（unittest）
└── data/                  # SQLite 与上传文件（运行时生成，不入库）
```
