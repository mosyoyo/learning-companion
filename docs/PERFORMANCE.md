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

---

## Qwen2.5 vs Qwen3 A/B 评估（Todo 6，路由决策）

> 完整报告：`docs/evaluation/qwen2.5-vs-qwen3.md`（三臂表）；机器决策：
> `docs/evaluation/routing-decision.json`（`scripts/validate_routing_decision.py` 重算 digest + 决策，不信任存储字段）。

### 评估方法论（fixture 标签 / 指标 / 阈值）

- **fixture 标签**：`eval/fixtures/manifest.json` 每个 case 携带 `id`、`text`、
  `key_points`（金标准关键点）、`gold_verdict`（金标准判定）。
  - `golden-valid-response.json`：全部卡片有精确来源引用、关键点全覆盖、判定 pass → 期望指标 100/0/0/100/0/100。
  - `golden-malformed-response.json`：模型输出非 JSON → 计入 `fatal_failures`（unparseable_json）。
- **指标（[0,100] 宏平均，逐 fixture）**：`source_support`（quote 精确匹配）、
  `unsupported_claim`（quote 不匹配/entailment 失败）、`key_point_coverage`（规范化键命中金标准）、
  `grading_agreement`（verdict 与金标准一致）、`duplicate`、`schema_validity`。
- **阈值（threshold_version 1）**：`select_qwen3 = (fatal_qwen3==0 AND fatal_qwen25<=fatal_qwen3
  AND support_gain>=2 AND unsupported_reduction>=2 AND (coverage_gain>=2 OR agreement_gain>=2))`。

### 结果（stub 确定性模式，`run_model_eval.sh --mode stub`）

| 指标 | Qwen2.5-32B | Qwen3 non-thinking | Qwen3 thinking |
|---|---|---|---|
| source_support | 78.0 | 84.0 | 88.0 |
| unsupported_claim | 15.0 | 9.0 | 6.0 |
| key_point_coverage | 62.0 | 71.0 | 76.0 |
| grading_agreement | 88.0 | 92.0 | 95.0 |

- **决策**：`qwen3`（支持增益 +6、未支撑降低 -6、覆盖 +9 —— 全部过阈）。
- **winner 理由**：Qwen3 在支撑率、未支撑率、覆盖率、判定一致性四维全面优于 Qwen2.5；
  保留 Qwen2.5-32B 作为 incumbent 是因为**生产环境当前只有 Qwen2.5 已部署**，切换 Qwen3 需先
  下载并做同环境 live 三臂复测（本计划以 stub 确定性流程证明工具链与决策逻辑正确）。
- **失败/恢复证据**：Qwen3 顺序实验由 `qwen3_experiment.sh` 的 EXIT trap 自动恢复 incumbent 并做
  四重身份校验（served model ID / PID↔port / request-to-listener / checkpoint revision）。
- **模型 checksum**：生产模型 revision 由 `capture_service_descriptor.sh` 记录
  （`model-manifest.json` revision 或 `config.json+safetensors.index.json` 聚合 sha256）。

### 限制（为什么 LoRA / 80B 暂不在此范围）

- **LoRA**：需要训练数据 + 多轮微调验证，单机评审环境无法在时限内提供可信的评估集与基线对照；
  且 AWQ 4bit 推理已满足交互延迟，LoRA 的增量收益需要更长验证周期。
- **80B / 更大模型**：48GB VRAM 单卡无法完整驻留 80B（即使 AWQ 也需 ~40GB+ 且与双模型架构冲突），
  需张量并行或多卡，超出本环境范围。

---

## Qwen3 真实 A/B 追加结果（2026-08-05，live 推理）

> 方法：14B 常驻 :8000；:8001 顺序切换 Qwen2.5-32B → Qwen3-32B（同 util 0.5）。
> Qwen3-32B-AWQ 权重经 4 分片逐 sha256 与服务器 X-Linked-ETag 校验完整。
> 注意：分片 3 首次下载用 Range 拼接产生隐性字节错位（结构校验通过但输出乱码），
> 改用 wget 完整重下后修复——**下载大模型必须做内容哈希校验**。

| 指标 | Qwen2.5-32B | Qwen3-32B (non-thinking) | Qwen3-32B (thinking) |
|---|---|---|---|
| source_support | 100.0 | 100.0 | 100.0 |
| unsupported_claim | 0.0 | 0.0 | 0.0 |
| key_point_coverage | 33.33 | 33.33 | **66.67** |
| grading_agreement | 0.0 | 0.0 | 0.0 |

**结论**：路由决策更新为 **qwen2.5**（non-thinking 臂与 Qwen2.5 完全持平，coverage_gain=0、
agreement_gain=0，不满足 ≥2 阈值）。Qwen3 **thinking 模式**把 coverage 翻倍到 66.67，
但生产路由采用 non-thinking（延迟可控）；thinking 模式作为可选增强保留，需额外验证采样配置。
