// API client for the Learning Companion backend (same-origin via Vite proxy / FastAPI)

export interface Skill {
  id: number
  name: string
  description: string
  growth_value: number
  decay_rate: number
  status: "萌芽" | "生长中" | "成熟" | "衰退"
  last_reviewed_at: string | null
  card_count?: number
}

export interface Card {
  id: number
  skill_id: number
  content: string
  source_material: string
  mastery_level: number
  last_reviewed_at: string | null
}

export interface TranscriptEntry {
  role: "ai" | "user"
  stage?: string
  card_id?: number
  content: string
  judgment?: { mastery_level: number; needs_retry: boolean }
}

export interface ReviewSession {
  id: number
  skill_id: number
  status: string
  card_index: number
  total_cards: number
  phase: string
  retries: number
  judged: Record<string, unknown>
  user_override: boolean
  transcript: TranscriptEntry[]
  created_at: string
  completed_at: string | null
}

async function j<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error((body as { detail?: string }).detail ?? `HTTP ${res.status}`)
  }
  return res.json() as Promise<T>
}

export const api = {
  async listSkills(): Promise<Skill[]> {
    const d = await j<{ skills: Skill[] }>(await fetch("/api/skills"))
    return d.skills
  },
  async createSkill(name: string, description = ""): Promise<Skill> {
    return j(await fetch("/api/skills", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, description }),
    }))
  },
  async getSkill(id: number) {
    return j<{ [k: string]: unknown }>(await fetch(`/api/skills/${id}`))
  },
  async extract(skillId: number, text: string, runFull = false) {
    return j(await fetch("/api/extract", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ skill_id: skillId, text, run_full: runFull }),
    }))
  },
  async startReview(skillId: number) {
    return j<{ ok: boolean; resumed: boolean; session: ReviewSession; error?: string }>(
      await fetch("/api/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ skill_id: skillId }),
      }),
    )
  },
  async reviewMessage(sessionId: number, message: string) {
    return j(await fetch(`/api/review/${sessionId}/message`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message }),
    }))
  },
  async reviewOverride(sessionId: number) {
    return j(await fetch(`/api/review/${sessionId}/override`, { method: "POST" }))
  },
  async reviewComplete(sessionId: number) {
    return j(await fetch(`/api/review/${sessionId}/complete`, { method: "POST" }))
  },
  async reviewAbandon(sessionId: number) {
    return j(await fetch(`/api/review/${sessionId}/abandon`, { method: "POST" }))
  },
  async stats() {
    return j<Record<string, number>>(await fetch("/api/stats"))
  },
}
