import { useRef, useState } from "react"
import { api } from "../lib/api"
import { Button } from "../components/ui/Button"
import { Card, CardBody, CardHeader } from "../components/ui/Card"
import { Input, Textarea } from "../components/ui/Input"
import { Spinner } from "../components/ui/Spinner"
import { Badge } from "../components/ui/Badge"

// UploadPage — 创建材料导入（POST /api/materials → queued 作业），
// 跳转到 /processing/:runId 显示验证状态/失败/重试；未验证前不提供"开始学习"。
export function UploadPage({ onImported }: {
  onImported: (runId: number, skillId: number) => void
}) {
  const [skillName, setSkillName] = useState("")
  const [text, setText] = useState("")
  const [fileName, setFileName] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const fileRef = useRef<HTMLInputElement>(null)

  const handleFile = (f: File | undefined) => {
    if (!f) return
    setFileName(f.name)
    const reader = new FileReader()
    reader.onload = () => {
      const content = String(reader.result ?? "")
      if (!skillName) setSkillName(f.name.replace(/\.[^.]+$/, ""))
      setText(content)
    }
    reader.readAsText(f)
  }

  const run = async () => {
    if (!skillName.trim()) { setError("请填写技能名称"); return }
    if (text.trim().length < 10) { setError("资料内容太短（至少 10 字）"); return }
    setError(""); setLoading(true)
    try {
      // 内联创建技能（目标 schema）+ 创建材料导入作业
      const r = await api.createMaterial(skillName.trim(), text)
      onImported(r.run_id, r.skill_id)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-6 py-8 md:px-8">
      <h1 className="text-2xl font-bold text-ink">上传学习资料</h1>
      <p className="mt-1 text-sm text-zinc-500">粘贴文本或选择文件，Agent 在本地 GPU 上抽取并验证学习单元。验证完成前不会解锁学习。</p>

      <Card className="mt-6">
        <CardHeader title="资料信息" />
        <CardBody className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-500">技能名称</label>
            <Input value={skillName} onChange={(e) => setSkillName(e.target.value)}
              placeholder="例如：Raft 共识算法" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-500">
              学习资料 {fileName && <Badge tone="muted">{fileName}</Badge>}
            </label>
            <Textarea rows={10} value={text} onChange={(e) => setText(e.target.value)}
              placeholder="在此粘贴资料正文…" />
          </div>
          <div className="flex items-center gap-3">
            <input ref={fileRef} type="file" accept=".txt,.md,.markdown" className="hidden"
              onChange={(e) => handleFile(e.target.files?.[0])} />
            <Button variant="secondary" onClick={() => fileRef.current?.click()}>选择文件</Button>
            <Button onClick={() => run()} disabled={loading}>
              {loading ? <><Spinner /> 创建导入…</> : "创建导入"}
            </Button>
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
        </CardBody>
      </Card>
    </div>
  )
}
