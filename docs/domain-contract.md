# Learning Companion — 领域契约（NORMATIVE）

> 本文件是学习/复习闭环的**规范性契约**。执行者不得自行设计生命周期——只能转写以下精确规则。
> 关联计划：`.omo/plans/qwen3-learning-flow.md`（Todo 2 定义本契约；Todo 3 实现存储；Todo 7 实现服务）。

---

## 1. 数据记录与所有权

| 记录 | 字段要点 | 状态归属 |
|---|---|---|
| `skills` | id, name(UNIQUE), description, growth_value(0-100), decay_rate, status, last_reviewed_at, last_decay_at | 花园聚合 |
| `materials` | id, skill_id(FK), raw_text, normalized_text, content_sha256, created_at | 上传内容 |
| `extraction_runs` | id, material_id(FK), status, model, error_detail, retries, created_at | **作业状态归属 extraction_run** |
| `learning_units` | id, skill_id(FK), content, source_material, source_start, source_end, source_quote, key_points(JSON), example, pitfall, accepted_misconceptions(JSON), status | **内容状态归属 unit** |
| `learning_progress` | unit_id(FK UNIQUE), progress_status, mastery_level, repetitions, ease_factor, interval_days, next_review_at, progress_version | 每 unit 一行 |
| `study_sessions` | id, skill_id(FK), session_type(learn/assessment/review), status, idempotency_key, created_at, completed_at | 部分唯一索引 `(skill_id, session_type)` WHERE `status='active'` |
| `assessment_attempts` | id, session_id(FK), unit_id(FK), idempotency_key, recall_text, payload_hash, status(judged/failed), score, mastery_level, needs_retry, created_at | 幂等 `UNIQUE(session_id, idempotency_key, payload_hash)` |

## 2. 完整迁移表（source → target | trigger | guard | writes）

### extraction_run（作业状态）
| 迁移 | 触发 | 守卫 | 写入 |
|---|---|---|---|
| `queued→running` | worker 拾取 | 单 worker claim 事务 | status=running |
| `running→verified` | 全文运行成功且全部 unit 验证通过 | source 跨度 + entailment 精确 | run status, unit 行 |
| `running→failed` | 错误/超时/验证拒绝 | — | status=failed, error_detail |
| `failed→queued` | 重试 | 有界重试计数 | status=queued |

### learning_unit（内容状态）
| 迁移 | 触发 | 守卫 | 写入 |
|---|---|---|---|
| `preview→superseded` | verified 运行取代 | — | status=superseded |
| `candidate→verified` | 全文验证成功 | 精确 quote/offset + entailment | status=verified |
| `candidate→duplicate` | 规范化 key 重复 | — | status=duplicate（保留用于指标） |
| `candidate→rejected` | 来源不匹配/无支撑/entailment 失败 | — | status=rejected |
| `verified→superseded` | 更新 verified 运行 | — | status=superseded |

### learning_progress（进度状态）
| 迁移 | 触发 | 守卫 | 写入 |
|---|---|---|---|
| `unlearned→learning` | learning 会话开始 | unit verified | progress=learning |
| `learning→assessment_due` | 学习标记完成 | — | 调度首次评估, progress=assessment_due |
| `assessment_due→review_due` | 首次评估完成 | 记录 grade | 按 SM-2 调度 next_review_at, progress=review_due |
| `review_due→review_due` | 复习完成, grade≥3 | next_review_at 重算 | 新间隔 |
| `review_due→learning` | 复习 grade<3 | — | 间隔重置 1d, progress=learning |
| `review_due→mastered` | repetitions≥6 且 interval≥30d 且 grade≥4 | — | progress=mastered（终态，不重开） |

### study_sessions
| 迁移 | 触发 | 守卫 | 写入 |
|---|---|---|---|
| `active→completed` | 用户完成/全部 unit 处理 | 唯一 active 索引持有 | status=completed |
| `active→abandoned` | 用户放弃 | — | status=abandoned |

## 3. 调度（SM-2，确定性）

- **时间戳**：UTC-aware ISO-8601，`Z` 后缀。
- **调度日**：`Asia/Shanghai` 日历日，固定本地到期时间 **23:00**。
- **间隔舍入**：half-up（`floor(x + 0.5)`）。
- **grade 映射**：mastery 5→5, 4→4, 3→3, 0–2→2；`user_override`→3，间隔上限 3 天。
- **SM-2 精确顺序（每个 grade 必执行）**：
  1. 更新 ease：`ef = ef + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))`，夹在 `[1.3, 2.5]`（**每个 grade 都更新，含 grade<3**）。
  2. grade≥3 → repetitions+1，interval = 1d（首次）/ 6d（第二次）/ `round(prev * ef)`（其后）；grade<3 → repetitions=0, interval=1d。
  3. 由固定本地 23:00 计算 next_review_at。
- **花园生长值**（确定性）：
  `growth = clamp(floor(100 * (0.6*coverage + 0.4*mastery)) - 3*overdue_count, 0, 100)`
  - `coverage = learned_verified / max(1, total_verified)`
  - `mastery = sum(latest_mastery over assessed units) / max(1, 5*total_verified)`
  - `overdue_count = verified units with next_review_at < now`
  - `total_verified = 0 ⇒ growth = 0`
  - 状态带：萌芽 <30 / 生长中 30-69 / 成熟 70-100 / 衰退（overdue_count>0）
  - API 暴露 `growth_value`（整数）与派生 `status`

## 4. 评分契约

- **版本化 prompt**（`GRADING_PROMPT_V1`，Todo 7 内嵌）：输入 unit（content/key_points/source quote/span/accepted misconceptions）+ 用户 recall；输出固定 schema：
  `{"feedback": str, "score": int 0-5, "mastery_level": int 0-5, "needs_retry": bool, "matched_key_points": [str]}`
- **rubric 权重**：每条 key_point 权重 1.0（契约内枚举）；服务端按 `matched_key_points` **重算权威 score**（模型 advisory 字段忽略）。
- **score→grade 公式**：`score = clamp(sum(weight of matched key_points), 0, 5)`；grade = score（0-5）。
- **accepted misconceptions**：按 unit 存储为 checked-in 列表。
- **fail-closed**：judgment 输出畸形/不可得 → 写入 attempt 行 `status='failed'`，**不更新 schedule**，会话保持 active，返回可重试错误。

## 5. 幂等与并发

- `UNIQUE(skill_id, session_type, idempotency_key)`（study_sessions）。
- `UNIQUE(session_id, idempotency_key, payload_hash)`（assessment_attempts）；request payload 哈希——同 key 不同 payload → **409**；同 key 同 payload → 返回原 attempt。
- 事务顺序：insert attempt → version-checked progress update（`WHERE progress_version = expected`）→ scheduling → session completion。
- 单活跃会话：部分唯一索引 `(skill_id, session_type)` WHERE `status='active'`。

## 6. Drain 协议（EPERM 安全）

状态机 `accepting → draining → drained → accepting`，持久化于 `drain.state.json`（原子写，字段 `state`, `owner_token`, `owner_pid`, `owner_start_time`, `started_at`）。

- **无竞态准入（精确顺序）**：`reconcile_stale()` 先 → 获取 `drain.lock` 的 SHARED flock → 持锁重读 `drain.state.json`（必须 `accepting`）→ 事务提交/回滚全程持 SH。
- 维护方（restore/reset）：获取 `drain.lock` 的 EXCLUSIVE flock（**获取本身 30s 上限**）→ 声明 `drained` 前零写者 → 贯穿 undrain 持有 EX。
- `reconcile_stale()`（**同时处理 `draining` 与 `drained`**）：
  - flock 探针：`LOCK_EX|LOCK_NB` 成功 = owner fd 已消失。
  - `kill(owner_pid, 0)`：`0`=存活（不 undrain）、`EPERM`=存活或未知（fail-closed，不 undrain）、`ESRCH`=缺失（仅当 flock 探针也成功才 undrain）。
  - PID 复用：仅当成功读取当前进程启动时间**且**与 `owner_start_time` 不同才判定复用；`/proc` 不可读或 PID/start-time 畸形 → fail-closed。
  - 运行时机：API 启动**且**每次写准入前。
- 锁序（restore/reset 相同）：`maintenance.lock` EXCL → `drain.lock` EXCL（≤30s）→ `draining` → 零在途（30s）→ `drained` → 文件系统工作 → 原子重置 `accepting` → 释放 `drain.lock` → 释放 `maintenance.lock`。
- BACKUP **不 drain**（SQLite online backup API 对并发写安全）：仅短暂获取 `maintenance.lock` EXCL 串行化 backup-vs-backup/restore。
- `maintenance.lock` **仅**维护操作使用，API 永不触碰。
- 进程死亡：flock 由 OS 释放；重启经 `reconcile_stale()` 恢复。

## 7. 校验与不变式

- 禁止 preview-only 或 rejected unit 进入学习/评估/复习（API 返回 409）。
- 无支撑断言（quote 不匹配/entailment 失败）→ unit `rejected`，命名失败字段。
- garden growth 只由派生公式计算，不允许客户端提供 mastery。
