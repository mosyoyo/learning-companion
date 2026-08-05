# Required Artifacts — Todo 1–11 规范映射（NORMATIVE）

> 本表列出每一个 Todo 1–11 的必需相对路径、`kind`、生产者 todo、期望命令与验证规则。
> 由 `eval/evidence-manifest.json`（machine-readable）与 `docs/expected-producer-artifacts.json`
> 联合驱动；F1 只依据实际文件与 sha256 判定，绝不接受手写 `APPROVED`。

## 1–3

| 路径 | kind | 生产者 | 期望命令 | 验证规则 |
|---|---|---|---|---|
| `docs/service-descriptor.schema.json` | file | 1 | `python -c 'import json; json.load(open(...))'` | JSON 有效且 `descriptor_schema_version == 1` |
| `scripts/verify_restoration.sh` | file | 1 | `bash scripts/verify_restoration.sh --help` | 退出 0（四重身份校验助手存在） |
| `scripts/qwen3_experiment.sh` | file | 1 | `bash scripts/qwen3_experiment.sh preflight` | 输出 PREFLIGHT_OK 或 PREFLIGHT_FAIL（无进程变更） |
| `scripts/start_incumbent_model.sh` | file | 1 | `bash scripts/start_incumbent_model.sh --help` | 退出 0 |
| `scripts/capture_service_descriptor.sh` | file | 1 | `bash scripts/capture_service_descriptor.sh --help` | 退出 2（缺参报错即说明脚本可执行） |
| `docs/domain-contract.md` | file | 2 | 存在且非空 | 包含 §1–§7 规范标题 |
| `scripts/plan_lint.py` | file | 2 | `python scripts/plan_lint.py` | 退出 0（自测） |

## 3（存储/重置）

| 路径 | kind | 生产者 | 期望命令 | 验证规则 |
|---|---|---|---|---|
| `app/drain.py` | file | 3 | `python -c 'import app.drain'` | 导入成功 |
| `scripts/manage_learning_db.sh` | file | 3 | `bash scripts/manage_learning_db.sh dry-run` | 输出 DRYRUN_OK |
| `scripts/assert_drain_released.py` | file | 3 | `python scripts/assert_drain_released.py` | 无 drain 持锁时退出 0 |
| `db/migrations/0001_initial.sql` | file | 3 | sqlite 执行 | 幂等建表，7 张表 |
| `scripts/canonicalize_schema.py` | file | 3 | `python scripts/canonicalize_schema.py` | 退出 0（规范 schema 生成） |
| `docs/target-schema.sql` | file | 3 | 与 golden 比对 | 内容 sha256 匹配 golden |
| `tests/fixtures/golden-target-schema.sql` | file | 3 | 存在 | 非空 |
| `tests/fixtures/golden-target-schema.sha256` | file | 3 | 存在 | 与 canonicalize 输出匹配 |

## 5（API/评测契约）

| 路径 | kind | 生产者 | 期望命令 | 验证规则 |
|---|---|---|---|---|
| `docs/report-schema.json` | file | 5 | JSON 有效 | `report_schema_version == 1` |
| `scripts/run_eval.py` | file | 5 | `python scripts/run_eval.py --help` | 退出 0 |
| `scripts/validate_eval_report.py` | file | 5 | `python scripts/validate_eval_report.py <report>` | 有效报告退出 0 |
| `scripts/audit_contracts.sh` | file | 5 | `bash scripts/audit_contracts.sh` | 退出 0（parity 0） |
| `docs/openapi-snapshot.json` | file | 5 | 存在 | 与 app.openapi() 一致 |
| `eval/fixtures/manifest.json` | file | 5 | JSON 有效 | cases 数组非空 |
| `eval/fixtures/golden-valid-response.json` | file | 5 | 存在 | 非空 |
| `eval/fixtures/golden-malformed-response.json` | file | 5 | 存在 | 非空 |

## 6（A/B 路由）

| 路径 | kind | 生产者 | 期望命令 | 验证规则 |
|---|---|---|---|---|
| `scripts/run_model_eval.sh` | file | 6 | `bash scripts/run_model_eval.sh --help` | 退出 0 |
| `scripts/make_stub_report.py` | file | 6 | `python scripts/make_stub_report.py --model x --out /tmp/x.json` | 退出 0 且 schema 有效 |
| `scripts/decide_routing.py` | file | 6 | `python scripts/decide_routing.py --help` | 退出 0 |
| `scripts/compare_logical_digests.py` | file | 6 | `python scripts/compare_logical_digests.py --help` | 退出 0 |
| `docs/routing-decision.schema.json` | file | 6 | JSON 有效 | `routing_schema_version == 1` |
| `scripts/validate_routing_decision.py` | file | 6 | `python scripts/validate_routing_decision.py docs/evaluation/routing-decision.json` | 退出 0（重算 digest+决策） |

## 7–9

| 路径 | kind | 生产者 | 期望命令 | 验证规则 |
|---|---|---|---|---|
| `scripts/bootstrap_study_fixture.py` | file | 7 | `python scripts/bootstrap_study_fixture.py --db /tmp/x.sqlite --out /tmp/x.json` | 退出 0 且输出含 skill_id/unit_id/preview_skill_id |
| `scripts/api_journey.sh` | file | 8 | `bash scripts/api_journey.sh` | 退出 0（一次性堆栈全程通过） |
| `web/playwright.config.ts` | file | 9 | `npx playwright test --config web/playwright.config.ts --list` | 列出 3 个 chromium 项目 |

## 11（最终基础设施）

| 路径 | kind | 生产者 | 期望命令 | 验证规则 |
|---|---|---|---|---|
| `scripts/audit_plan_evidence.py` | file | 11 | `python scripts/audit_plan_evidence.py --manifest eval/evidence-manifest.json --evidence <dir>` | 退出 0 当全部工件存在且 sha256 匹配 |
| `scripts/validate_evidence_manifest.py` | file | 11 | `python scripts/validate_evidence_manifest.py --manifest eval/evidence-manifest.json` | 退出 0（schema + 映射 + 无重叠） |
| `scripts/audit_local_endpoints.py` | file | 11 | `python scripts/audit_local_endpoints.py` | 全部本地端点退出 0 |
| `scripts/bootstrap_disposable_env.sh` | file | 11 | `bash scripts/bootstrap_disposable_env.sh --help` | 退出 0 |
| `scripts/manage_disposable_model.sh` | file | 11 | `bash scripts/manage_disposable_model.sh --port 0 --action help` | 退出 0 |
| `docs/baseline-gate.schema.json` | file | 11 | JSON 有效 | `baseline_schema_version == 1` |
| `scripts/validate_baseline_gate.py` | file | 11 | `python scripts/validate_baseline_gate.py <gate>` | 有效 gate 退出 0 |
| `scripts/produce_baseline_gate.sh` | file | 11 | `bash scripts/produce_baseline_gate.sh --help` | 退出 0 |
| `scripts/run_clean_readme.sh` | file | 11 | `bash scripts/run_clean_readme.sh --out /tmp/x.json` | 退出 0 且产出 JSON |
| `scripts/validate_clean_readme.py` | file | 11 | `python scripts/validate_clean_readme.py <json>` | 退出 0 |
| `docs/verdict.schema.json` | file | 11 | JSON 有效 | `verdict_schema_version == 1` |
| `scripts/validate_verdict.py` | file | 11 | `python scripts/validate_verdict.py --schema docs/verdict.schema.json <verdict>` | 退出 0 |
| `eval/evidence-manifest.json` | file | 11 | `python scripts/validate_evidence_manifest.py --manifest eval/evidence-manifest.json` | 退出 0 |
| `docs/expected-producer-artifacts.json` | file | 11 | JSON 有效 | 51 项 |
| `docs/producer-registry.json` | file | 11 | `python scripts/validate_producer_registry.py --registry ... --inventory ...` | 51 行且逐行可验证 |
| `scripts/validate_producer_registry.py` | file | 11 | `python scripts/validate_producer_registry.py --help` | 退出 0 |
| `scripts/smoke_local.sh` | file | 11 | `bash scripts/smoke_local.sh` | 退出 0 |
| `scripts/test_final_infra.py` | file | 11 | `python scripts/test_final_infra.py` | 退出 0（聚合自测） |

> 注：`docs/evidence-manifest.schema.json` 与 `docs/producer-registry.schema.json` 由 Todo 11
> 产出并各自经验证器/自测强制，但**故意不**列入 producer-registry（权威计数保持 51）。
