import { useRef, useState } from "react"
import { api } from "../lib/api"
import { Button } from "../components/ui/Button"
import { Card, CardBody, CardHeader } from "../components/ui/Card"
import { Input, Textarea } from "../components/ui/Input"
import { Spinner } from "../components/ui/Spinner"
import { Badge } from "../components/ui/Badge"

export function UploadPage({ onDone }: { onDone: (skillId: number) => void }) {
  const [skillName, setSkillName] = useState("")
  const [text, setText] = useState("")
  const [fileName, setFileName] = useState("")
  const [loading, setLoading] = useState(false)
  const [stage, setStage] = useState("") // idle | extracting | full | done
  const [cards, setCards] = useState<{ id: number; content: string; source: string }[]>([])
  const [error, setError] = useState("")
  const fileRef = useRef<HTMLInputElement>(null)

  const handleFile = (f: File | undefined) => {
    if (!f) return
    setFileName(f.name)
    const reader = new FileReader()
    reader.onload = () => {
      const content = String(reader.result ?? "")
      // 技能名默认取文件名（去扩展名）
      if (!skillName) setSkillName(f.name.replace(/\.[^.]+$/, ""))
      setText(content)
    }
    reader.readAsText(f)
  }

  const run = async () => {
    if (!skillName.trim()) { setError("请填写技能名称"); return }
    if (text.trim().length < 10) { setError("资料内容太短（至少 10 字）"); return }
    setError(""); setLoading(true); setStage("extracting")
    try {
      // 先建技能，再抽取卡片
      const s = await api.createSkill(skillName.trim())
      const r = await api.extract(s.id, text, false) as { quick?: { ok?: boolean; cards?: { id: number; content: string; source: string }[]; error?: string } }
      if (!r.quick?.ok) throw new Error(r.quick?.error ?? "抽取失败")
      setCards(r.quick.cards ?? [])
      setStage("done")
      onDone(s.id)
    } catch (e) {
      setError((e as Error).message)
      setStage("idle")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-8 py-8">
      <h1 className="text-2xl font-bold text-ink">上传学习资料</h1>
      <p className="mt-1 text-sm text-zinc-500">粘贴文本或选择文件（TXT/MD），Agent 会在本地 AMD GPU 上抽取记忆卡片。</p>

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
              {loading ? <><Spinner /> 抽取中…</> : "开始抽取卡片"}
            </Button>
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
        </CardBody>
      </Card>

      {(stage === "extracting" || stage === "full") && (
        <Card className="mt-4">
          <CardHeader title={stage === "extracting" ? "快速抽取中（14B 对话层）" : "完整抽取中（32B 批处理层）"}
            right={<Spinner />} />
          <CardBody className="text-sm text-zinc-500">
            <p>正在本地 AMD GPU 上处理资料… 快速通道约 5-20 秒返回首批卡片。</p>
          </CardBody>
        </Card>
      )}

      {stage === "done" && cards.length > 0 && (
        <Card className="mt-4">
          <CardHeader title={`已抽取 ${cards.length} 张卡片`} sub="卡片实时预览" />
          <CardBody className="space-y-2">
            {cards.map((c) => (
              <div key={c.id} className="rounded-lg border border-zinc-100 bg-paper-soft px-3 py-2">
                <div className="text-sm text-ink">{c.content}</div>
                {c.source && <div className="mt-1 text-xs text-zinc-400">来源：{c.source}</div>}
              </div>
            ))}
          </CardBody>
        </Card>
      )}
    </div>
  )
}
