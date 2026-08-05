# Qwen2.5 vs Qwen3 A/B Evaluation（真实推理）

- mode: `live`（14B 常驻 :8000；:8001 顺序切换 32B 模型）
- routing decision: **qwen2.5**（threshold_version 1）

| metric | qwen2.5-32b | qwen3-32b (non-thinking) | qwen3-32b (thinking) |
|---|---|---|---|
| source_support | 100.0 | 100.0 | 100.0 |
| unsupported_claim | 0.0 | 0.0 | 0.0 |
| key_point_coverage | 33.33 | 33.33 | 66.67 |
| grading_agreement | 0.0 | 0.0 | 0.0 |
| duplicate | 0.0 | 0.0 | 0.0 |
| schema_validity | 100.0 | 100.0 | 100.0 |

Routing decision: `qwen2.5` (threshold_version 1) — non-thinking 臂与 Qwen2.5 完全持平
（coverage_gain=0.0、agreement_gain=0.0，均不满足 ≥2 阈值）。Qwen3 thinking 臂
coverage 翻倍至 66.67，但生产路由采用 non-thinking 采样（延迟可控），且需额外
采样配置验证。
