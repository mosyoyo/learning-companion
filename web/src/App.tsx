import { useEffect, useState } from "react"
import { GardenPage } from "./pages/GardenPage"
import { UploadPage } from "./pages/UploadPage"
import { SkillDetailPage } from "./pages/SkillDetailPage"
import { ReviewPage } from "./pages/ReviewPage"
import { api } from "./lib/api"

export type View = "garden" | "upload"

export default function App() {
  const [view, setView] = useState<View>("garden")
  const [activeSkillId, setActiveSkillId] = useState<number | null>(null)
  const [reviewSessionId, setReviewSessionId] = useState<number | null>(null)
  const [skills, setSkills] = useState<Awaited<ReturnType<typeof api.listSkills>>>([])
  const [refreshKey, setRefreshKey] = useState(0)

  const refresh = () => setRefreshKey((k) => k + 1)
  useEffect(() => { void api.listSkills().then(setSkills).catch(() => {}) }, [refreshKey])

  return (
    <div className="flex h-screen">
      <aside className="flex w-60 flex-col border-r border-zinc-200 bg-white">
        <div className="border-b border-zinc-100 px-5 py-4">
          <div className="text-base font-bold text-ink">学习花园</div>
          <div className="text-xs text-zinc-400">私有本地学习 Agent</div>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-3">
          <button
            onClick={() => { setView("garden"); setActiveSkillId(null) }}
            className={`block w-full rounded-lg px-3 py-2 text-left text-sm ${
              view === "garden" && !activeSkillId ? "bg-accent-dim font-medium text-accent" : "text-ink-soft hover:bg-paper-soft"
            }`}
          >
            🌱 技能花园
          </button>
          <button
            onClick={() => { setView("upload"); setActiveSkillId(null) }}
            className={`block w-full rounded-lg px-3 py-2 text-left text-sm ${
              view === "upload" ? "bg-accent-dim font-medium text-accent" : "text-ink-soft hover:bg-paper-soft"
            }`}
          >
            📤 上传资料
          </button>
          <div className="pt-4 pb-1 px-3 text-xs font-medium text-zinc-400">我的技能</div>
          {skills.map((s) => (
            <button
              key={s.id}
              onClick={() => { setActiveSkillId(s.id); setReviewSessionId(null) }}
              className={`block w-full rounded-lg px-3 py-2 text-left text-sm ${
                activeSkillId === s.id ? "bg-accent-dim font-medium text-accent" : "text-ink-soft hover:bg-paper-soft"
              }`}
            >
              <span className="block truncate">{s.name}</span>
              <span className="block text-xs text-zinc-400">{s.status} · 生长 {Math.round(s.growth_value)}</span>
            </button>
          ))}
        </nav>
        <div className="border-t border-zinc-100 px-5 py-3 text-xs text-zinc-400">
          推理：AMD Radeon · 全离线
        </div>
      </aside>

      <main className="flex-1 overflow-y-auto bg-paper">
        {activeSkillId !== null ? (
          reviewSessionId !== null ? (
            <ReviewPage sessionId={reviewSessionId} skillId={activeSkillId}
              onExit={() => { setReviewSessionId(null); refresh() }} />
          ) : (
            <SkillDetailPage skillId={activeSkillId}
              onBack={() => setActiveSkillId(null)}
              onReview={(sid) => setReviewSessionId(sid)} />
          )
        ) : view === "upload" ? (
          <UploadPage onDone={(sid) => { setActiveSkillId(sid); setView("garden"); refresh() }} />
        ) : (
          <GardenPage skills={skills} onOpen={(id) => { setActiveSkillId(id); setView("garden") }}
            onUpload={() => setView("upload")} refresh={refresh} />
        )}
      </main>
    </div>
  )
}
