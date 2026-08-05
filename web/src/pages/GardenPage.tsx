import type { Skill } from "../lib/api"
import { Card, CardBody, CardHeader } from "../components/ui/Card"
import { Button } from "../components/ui/Button"
import { Progress } from "../components/ui/Progress"
import { Badge } from "../components/ui/Badge"

const statusTone = (s: string) => (s === "成熟" ? "success" : s === "衰退" ? "danger" : s === "生长中" ? "default" : "muted") as "success" | "danger" | "default" | "muted"

export function GardenPage({ skills, onOpen, onUpload, refresh }: {
  skills: Skill[]
  onOpen: (id: number) => void
  onUpload: () => void
  refresh: () => void
}) {
  void refresh
  return (
    <div className="mx-auto max-w-5xl px-8 py-8">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-ink">技能花园</h1>
          <p className="mt-1 text-sm text-zinc-500">每株"植物"代表一个技能，生长值越高越茁壮。忘记复习会慢慢枯萎。</p>
        </div>
        <Button onClick={onUpload}>＋ 上传新资料</Button>
      </div>

      {skills.length === 0 ? (
        <Card>
          <CardBody className="py-16 text-center">
            <div className="text-4xl">🌱</div>
            <p className="mt-3 text-sm text-zinc-500">花园还是空的。上传一份学习资料，让 Agent 帮你抽取卡片开始生长吧。</p>
            <Button className="mt-4" onClick={onUpload}>开始上传</Button>
          </CardBody>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {skills.map((s) => {
            const tone = statusTone(s.status)
            return (
              <button key={s.id} onClick={() => onOpen(s.id)} className="text-left">
                <Card className="h-full transition-shadow hover:shadow-md">
                  <CardHeader
                    title={s.name}
                    right={<Badge tone={tone}>{s.status}</Badge>}
                    sub={`${s.card_count ?? 0} 张卡片`}
                  />
                  <CardBody>
                    <div className="mb-1 flex items-center justify-between text-xs text-zinc-500">
                      <span>生长值</span>
                      <span className="font-semibold text-accent">{Math.round(s.growth_value)} / 100</span>
                    </div>
                    <Progress value={s.growth_value} />
                    <div className="mt-3 text-xs text-zinc-400">
                      {s.last_reviewed_at
                        ? `上次复习 ${s.last_reviewed_at.slice(0, 10)}`
                        : "尚未复习"}
                    </div>
                  </CardBody>
                </Card>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
