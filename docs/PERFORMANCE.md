# PERFORMANCE — AMD Radeon gfx1100 实测基准

> 测试环境：AMD Radeon gfx1100（W7900 类，48GB VRAM），ROCm 7.2.1，vLLM 0.16.1
> 测试方法：真实抽取场景 prompt（~223 输入 token），warmup 1 次 + 3 次取中位数，batch=1，temperature=0.2

## 单模型 vs 共存对比

| 模型 | 量化 | 单独 tok/s | 共存 tok/s | 共存显存占用 |
|---|---|---|---|---|
| Qwen2.5-14B-Instruct | bf16 | 12.3 | —（无法共存）| 44 GB（util=0.85）|
| **Qwen2.5-14B-Instruct-AWQ**（对话层）| AWQ 4bit | 26.4 | **26.5** | ~12 GB（util=0.3）|
| **Qwen2.5-32B-Instruct-AWQ**（批处理层）| AWQ 4bit | 12.5 | **12.5** | ~24 GB（util=0.5）|

**结论：**
1. **4bit AWQ 是 bf16 的 2.1 倍速度**（26.4 vs 12.3 tok/s），且显存减半。
2. **双模型共存零性能衰减**：14B 和 32B 同时常驻 42 GB，各自吞吐与单独运行完全一致。
3. 单卡 48GB 同时承载「32B 批处理抽取 + 14B 对话」双模型架构可行。

## 双模型架构分工

```
用户上传资料
    │
    ▼
┌──────────────────┐   ┌──────────────────────┐
│ 快速通道 (14B)    │   │ 完整通道 (32B)        │
│ 前3000字符 → 3-5卡 │   │ 全文 → 5-10卡        │
│ 实测 3.7-5.4 秒    │   │ 实测 41.7 秒         │
└──────────────────┘   └──────────────────────┘
         │ 用户立即可开始复习，后台继续补卡
         ▼
    复习对话 (14B) 26.5 tok/s
```

## 关键优化点（答辩素材）

1. **4bit 量化的真实价值**：AWQ 在 gfx1100 上不仅省显存，还因 decode 带宽减半而提速 2.1 倍。
   （注意：早期错误测量显示 AWQ 更慢，实为首次 graph 编译开销污染——必须 warmup 后再测。）
2. **显存预算**：14B util=0.3 + 32B util=0.5 = 42GB，留 6GB 余量防 OOM。
3. **上下文预算**：32B 批处理层 max_len=4096（抽取不需要长上下文），14B 对话层 max_len=8192。
4. **顺序启动**：双 vLLM 实例必须串行启动，并发启动会偶发导致 14B 被误加载为 fp16（27.7GB）失败。

## 复现命令

```bash
bash scripts/start_vllm.sh /persistent/models/Qwen2.5-14B-Instruct-AWQ Qwen2.5-14B-AWQ 8000 0.3 8192
bash scripts/start_vllm.sh /persistent/models/Qwen2.5-32B-Instruct-AWQ Qwen2.5-32B-AWQ 8001 0.5 4096
python scripts/bench.py http://127.0.0.1:8000/v1 Qwen2.5-14B-AWQ
python scripts/bench.py http://127.0.0.1:8001/v1 Qwen2.5-32B-AWQ
```
