import { useEffect, useState } from "react"
import { api, type Card as SkillCard } from "../lib/api"
import { Button } from "../components/ui/Button"
import { Card, CardBody, CardHeader } from "../components/ui/Card"
import { Badge } from "../components/ui/Badge"
import { Spinner } from "../components/ui/Spinner"

export function SkillDetailPage({ skillId, onBack, onReview }: {
  skillId: number
  onBack: () => void
  onReview: (sessionId: number) => void
}) {
  const [skill, setSkill] = useState<any>(null)
  const [cards, setCards] = useState<SkillCard[]>([])
  const [loading, setLoading] = useState(true)
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState("")

  const load = () => {
    setLoading(true)
    void api.getSkill(skillId).then((d: any) => {
      setSkill(d)
      setCards((d.cards as SkillCard[]) ?? [])
      setLoading(false)
    }).catch((e) => { setError((e as Error).message); setLoading(false) })
  }
  useEffect(load, [skillId])

  const startReview = async () => {
    setStarting(true); setError("")
    try {
      const r = await api.startReview(skillId)
      if (!r.ok) { setError(r.error ?? "无法开始复习"); setStarting(false); return }
      onReview(r.session.id)
    } catch (e) { setError((e as Error).message); setStarting(false) }
  }

  if (loading) return <div className="flex h-full items-center justify-center"><Spinner className="h-6 w-6" /></div>
  if (error && !skill) return <div className="p-8 text-red-600">{error}</div>
  if (!skill) return null

  const masteries = cards.map((c) => c.mastery_level)
  const avg = masteries.length ? (masteries.reduce((a, b) => a + b, 0) / masteries.length).toFixed(1) : "—"

  return (
    <div className="mx-auto max-w-4xl px-8 py-8">
      <button onClick={onBack} className="mb-4 text-sm text-zinc-500 hover:text-accent">← 返回花园</button>
      <div className="mb-6 flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-ink">{skill.name}</h1>
          <p className="mt-1 text-sm text-zinc-500">
            {skill.description || "私有学习技能"} · 生长值 {Math.round(skill.growth_value)}/100
          </p>
        </div>
        <Badge tone={skill.status === "成熟" ? "success" : skill.status === "衰退" ? "danger" : "default"}>
          {skill.status}
        </Badge>
      </div>

      <div className="mb-6 grid grid-cols-3 gap-4">
        <Card><CardBody className="text-center">
          <div className="text-2xl font-bold text-accent">{cards.length}</div>
          <div className="text-xs text-zinc-500">记忆卡片</div>
        </CardBody></Card>
        <Card><CardBody className="text-center">
          <div className="text-2xl font-bold text-accent">{avg}</div>
          <div className="text-xs text-zinc-500">平均掌握度 /5</div>
        </CardBody></Card>
        <Card><CardBody className="text-center">
          <div className="text-2xl font-bold text-accent">{Math.round(skill.growth_value)}</div>
          <div className="text-xs text-zinc-500">生长值</div>
        </CardBody></Card>
      </div>

      <Card className="mb-6">
        <CardHeader title="开始复习"
          right={<Button onClick={startReview} disabled={starting || cards.length === 0}>
            {starting ? <><Spinner /> 准备中</> : "进入复习对话"}
          </Button>} />
        <CardBody className="text-sm text-zinc-500">
          复习采用费曼技巧：先学习卡片，再用自己的话复述，AI 判断理解程度。每张卡最多重讲 2 次，之后可人工确认掌握。
          {cards.length === 0 && "（该技能还没有卡片）"}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={`全部卡片（${cards.length}）`} sub="点击卡片可查看来源" />
        <CardBody className="space-y-2">
          {cards.length === 0 && <div className="py-8 text-center text-sm text-zinc-400">暂无卡片</div>}
          {cards.map((c, i) => (
            <div key={c.id} className="rounded-lg border border-zinc-100 bg-paper-soft px-4 py-3">
              <div className="flex items-start justify-between gap-3">
                <div className="text-sm text-ink">
                  <span className="mr-2 font-mono text-xs text-zinc-400">{i + 1}</span>
                  {c.content}
                </div>
                <Badge tone={c.mastery_level >= 4 ? "success" : c.mastery_level >= 2 ? "warn" : "muted"}>
                  {c.mastery_level}/5
                </Badge>
              </div>
              {c.source_material && (
                <div className="mt-1 pl-6 text-xs text-zinc-400">来源：{c.source_material}</div>
              )}
            </div>
          ))}
        </CardBody>
      </Card>
    </div>
  )
}
