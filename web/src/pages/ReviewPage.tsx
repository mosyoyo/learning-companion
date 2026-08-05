import { useEffect, useRef, useState } from "react"
import { api, type ReviewSession, type TranscriptEntry } from "../lib/api"
import { Button } from "../components/ui/Button"
import { Card, CardBody } from "../components/ui/Card"
import { Input } from "../components/ui/Input"
import { Spinner } from "../components/ui/Spinner"
import { Badge } from "../components/ui/Badge"

export function ReviewPage({ sessionId, skillId, onExit }: {
  sessionId: number
  skillId: number
  onExit: () => void
}) {
  const [session, setSession] = useState<ReviewSession | null>(null)
  const [input, setInput] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [completed, setCompleted] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)

  const load = () => {
    void api.getSkill(skillId).then((d: any) => {
      const active = (d.sessions as any[] ?? []).find((s) => s.status === "进行中")
      if (active) {
        // 从数据库重建前端会话视图：直接用 transcript
        const s: ReviewSession = {
          id: active.id, skill_id: skillId, status: active.status,
          card_index: 0, total_cards: 0, phase: "recall", retries: 0,
          judged: {}, user_override: false,
          transcript: (active.transcript ?? []) as TranscriptEntry[],
          created_at: active.created_at, completed_at: active.completed_at,
        }
        setSession(s)
      }
    }).catch((e) => setError((e as Error).message))
  }
  useEffect(() => { load() }, [sessionId, skillId])
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }) }, [session?.transcript.length])

  const send = async () => {
    const msg = input.trim()
    if (!msg || busy) return
    setInput(""); setBusy(true); setError("")
    // 乐观更新：本地追加用户消息
    setSession((s) => s ? { ...s, transcript: [...s.transcript, { role: "user", content: msg }] } : s)
    try {
      const r = await api.reviewMessage(sessionId, msg) as any
      if (!r.ok) { setError(r.error ?? "请求失败"); setBusy(false); return }
      const aiEntry: TranscriptEntry = {
        role: "ai", content: r.content,
        stage: r.judgment ? "judge" : "text",
        judgment: r.judgment,
      }
      setSession((s) => s ? { ...s, transcript: [...s.transcript, aiEntry] } : s)
      if (r.done) setCompleted(true)
    } catch (e) {
      setError((e as Error).message)
      // 失败回滚乐观消息
      setSession((s) => s ? { ...s, transcript: s.transcript.filter((_, i) => !(i === s.transcript.length - 1)) } : s)
    } finally { setBusy(false) }
  }

  const doOverride = async () => {
    setBusy(true)
    try {
      const r = await api.reviewOverride(sessionId) as any
      if (r.ok && r.content) {
        setSession((s) => s ? { ...s, transcript: [...s.transcript, { role: "ai", content: r.content }] } : s)
      }
      if (r.done) setCompleted(true)
    } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }

  const doComplete = async () => {
    try {
      await api.reviewComplete(sessionId)
      setCompleted(true)
    } catch (e) { setError((e as Error).message) }
  }

  const doAbandon = async () => {
    await api.reviewAbandon(sessionId)
    onExit()
  }

  if (completed) {
    return (
      <div className="flex h-full items-center justify-center">
        <Card className="w-full max-w-md text-center">
          <CardBody className="py-12">
            <div className="text-4xl">🌳</div>
            <h2 className="mt-3 text-xl font-bold text-ink">复习完成</h2>
            <p className="mt-2 text-sm text-zinc-500">本次复习已记录，生长值已更新。坚持间隔复习，技能才会茁壮成长。</p>
            <div className="mt-6 flex justify-center gap-3">
              <Button onClick={onExit}>返回技能</Button>
            </div>
          </CardBody>
        </Card>
      </div>
    )
  }

  return (
    <div className="mx-auto flex h-full max-w-3xl flex-col px-8 py-6">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <button onClick={onExit} className="text-sm text-zinc-500 hover:text-accent">← 退出复习</button>
          <div className="mt-1 flex items-center gap-2">
            <h1 className="text-lg font-bold text-ink">费曼复习</h1>
            <Badge tone="default">{session?.phase ?? "…"}</Badge>
            {session && <Badge tone="muted">卡片 {Math.min(session.card_index + 1, session.total_cards)}/{session.total_cards}</Badge>}
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={doOverride} disabled={busy}>跳过重讲</Button>
          <Button variant="ghost" onClick={doAbandon} disabled={busy}>放弃</Button>
        </div>
      </div>

      {error && <p className="mb-2 text-sm text-red-600">{error}</p>}

      <Card className="flex-1 overflow-hidden">
        <CardBody className="flex h-full max-h-[60vh] flex-col overflow-y-auto">
          {!session || session.transcript.length === 0 ? (
            <div className="flex h-full items-center justify-center text-sm text-zinc-400">
              <Spinner className="mr-2" /> 加载会话…
            </div>
          ) : (
            <div className="space-y-3">
              {session.transcript.map((t, i) => (
                <div key={i} className={`flex ${t.role === "user" ? "justify-end" : "justify-start"}`}>
                  <div className={`max-w-[85%] rounded-xl px-4 py-2.5 text-sm ${
                    t.role === "user" ? "bg-ink text-white" : "bg-paper-soft text-ink"
                  }`}>
                    <div className="whitespace-pre-wrap">{t.content}</div>
                    {t.judgment && (
                      <div className="mt-2 border-t border-zinc-200 pt-2 text-xs text-zinc-500">
                        掌握度 {t.judgment.mastery_level}/5
                        {t.judgment.needs_retry ? " · 需重讲" : " · 已通过"}
                      </div>
                    )}
                  </div>
                </div>
              ))}
              <div ref={bottomRef} />
            </div>
          )}
        </CardBody>
      </Card>

      <div className="mt-4 flex items-center gap-3">
        <Input value={input} onChange={(e) => setInput(e.target.value)}
          placeholder="用自己的话复述当前卡片，或输入你的思考…"
          onKeyDown={(e) => { if (e.key === "Enter") send() }} />
        <Button onClick={send} disabled={busy || !input.trim()}>
          {busy ? <Spinner /> : "发送"}
        </Button>
      </div>
      <div className="mt-3 text-center">
        <button onClick={doComplete} className="text-sm font-medium text-accent hover:underline">
          完成全部卡片，记录生长值 →
        </button>
      </div>
    </div>
  )
}
