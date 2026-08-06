# Design System — 学习花园

> 本文件是前端设计系统的**规范性**来源（Todo 9）。所有页面必须从此处提取 token，
> 不得引入未声明的新原始色值。关联计划：`.omo/plans/qwen3-learning-flow.md`（Todo 9/10）。

---

## 1. Atmosphere & Identity

学习花园是一个安静的私有数字花园：黑、白、灰为基底，只有一抹琥珀金作为"日照"般的强调色。
它不喧哗——大量留白、低对比的次级文本、克制的圆角，让注意力自然落在"正在生长的技能"上。
签名元素是琥珀金进度条：它是唯一允许使用强调色的满宽组件，象征每株技能植物的日照时长，
任何其他组件都不得与它争夺视觉焦点。

## 2. Color

Token 全部提取自 `web/src/index.css:1-27` 与 `web/src/components/ui/*`。核心 token：

| Token | 值 | 用途 | 浅色变体 |
|---|---|---|---|
| `accent` | `#b45309` | 强调（琥珀金） | `accent-dim: #fef3c7`（选中底色） |
| `accent-light` | `#d97706` | 强调 hover | — |
| `ink` | `#18181b` | 主文字 | `ink-soft: #3f3f46`（次级文字） |
| `paper` | `#fafafa` | 页面底色 | `paper-soft: #f4f4f5`（hover 底色） |
| `zinc-200/300/500` | Tailwind zinc 系列 | 边框 / 占位 / 弱文字 | — |
| `emerald/amber/red-50..700` | Tailwind 语义色 | success / warn / danger | — |

规则：新增色值必须声明为 token（组件内不得出现未声明的原始 hex）。

## 3. Typography

字体栈：`"Inter", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif`；
等宽：`"JetBrains Mono", ui-monospace, "SF Mono", Menlo, monospace`（提取自 `index.css`）。

字号阶梯（至少 8 级，均用于正文/界面，标题用加粗而非放大）：

| 级别 | 字号 | 用法 |
|---|---|---|
| xs | 12px | 元数据、标签 |
| sm | 14px | 默认正文、按钮 |
| base | 16px | 面板标题 |
| lg | 18px | 小节标题 |
| xl | 20px | 页面主标题（`text-2xl` 视内容量保留） |
| 2xl | 24px | 花园页主标题 |
| 3xl | 30px | 空状态大标题 |
| 4xl | 36px | 首屏强调 |

## 4. Spacing & Layout

- 基础单位：**4px**（`px-1..px-5`、`py-1..py-4`、`gap-1..gap-4` 均为 4 的倍数）。
- 断点：**375px**（移动）、**768px**（平板）、**1280px**（桌面）。
- 最大内容宽度：**64rem（1024px，`max-w-5xl`）**，页面内容居中。
- 外壳高度：使用 `min-h-dvh`（动态视口）而非 `h-screen`，避免移动端地址栏收缩溢出。
- 卡片圆角 `rounded-xl`（12px），按钮/输入框 `rounded-lg`（8px），徽章 `rounded-full`。

## 5. Components

| 组件 | 默认 | hover | active | focus | disabled | loading | empty | error |
|---|---|---|---|---|---|---|---|---|
| Button | 见变体 | 见变体 | 默认 | 浏览器 focus ring | `opacity-50 cursor-not-allowed` | 内容换 Spinner | — | 外层 error 文本 |
| Card | 白底/边框/阴影 | — | — | — | — | — | 空状态居中图标+文案 | 错误提示区 |
| Input/Textarea | 白底/灰边框 | — | — | `border-accent ring-accent/20` | `disabled:opacity-50` | — | 占位符 `placeholder:text-zinc-400` | 外层 error 文本 |
| Badge | 变体 | — | — | — | — | — | — | danger 变体 |
| Progress | `bg-zinc-200` 轨道 | — | — | — | — | 宽度动画 | 0% 空轨道 | 无（值钳位 0-100） |
| Spinner | 旋转 SVG | — | — | — | — | — | — | — |

Button 变体：`primary`（accent 底白字）、`secondary`（ink 底白字）、`ghost`（透明）、`danger`（红）。
Card 变体：`CardHeader`（下边框+标题/副标题/右侧操作）、`CardBody`（`px-5 py-4`）。

上传/源文档专用模式（本节新增，token 全部取自 §2）：
- **Dropzone**（UploadPage）：`border-2 border-dashed border-zinc-300`，hover/drag-over 切 `border-accent bg-accent-dim`；`min-h-36` 可点击整区（键盘可达 `role="button"` + Tab/Enter）。
- **源文档 Markdown 渲染**（SourcePage）：正文 `text-sm leading-7 text-ink-soft`；标题加粗 `text-ink`；行内代码 `bg-paper-soft font-mono`；代码块 `bg-zinc-900 p-4 rounded-lg`（深色块，zinc 系列扩展）；引用块 `border-l-2 border-accent`；表格 `border-zinc-200` 网格。仅接受 `.md/.markdown` 上传。

## 6. Motion & Interaction

| 交互 | 时长 | 缓动 |
|---|---|---|
| hover 颜色过渡 | 150ms | ease |
| Progress 宽度变化 | 500ms | ease（`transition-all duration-500`） |
| Spinner 旋转 | 1s 线性循环 | linear |
| 路由切换（无，采用硬导航语义） | — | — |

**transform/opacity-only 规则**：任何持续性动画只允许使用 `transform` 与 `opacity`
（避免触发 layout 抖动）；颜色过渡允许 `transition-colors`。禁止对 `height/width/top/left`
做持续动画。

## 7. Depth & Surface

深度策略：**扁平+微阴影（flat with soft shadow）**。卡片用 `shadow-sm` + 细边框
（`border-zinc-200`）建立层级；不使用重投影或悬浮抬升。唯一例外是 focus ring
（`ring-2 ring-accent/20`），它属于可访问性而非装饰性深度。

## 8. Accessibility Constraints & Accepted Debt

- **WCAG AA**：正文对比度至少 4.5:1（ink 与 paper、accent 白字均满足；弱文字仅用于装饰性元数据）。
- **焦点可见**：所有可交互元素保留可见 focus 指示（Input 用 focus ring；Button/Card 用浏览器默认 focus outline）。
- **键盘可达**：导航、上传、学习、评估、复习流程全部可用 Tab/Enter/空格完成。
- **reduced-motion**：尊重 `prefers-reduced-motion`，动画时长缩短或禁用（Progress/Spinner 过渡在 reduced-motion 下不播放）。
- **接受的债务**：Badge 语义色（emerald/red/amber）在低视力下仅靠颜色区分，暂未添加图标辅助；
  `text-zinc-400` 微文案对比度低于 AA，仅用于装饰性说明，不承载关键信息。
