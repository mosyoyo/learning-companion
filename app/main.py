"""main.py — FastAPI backend for the Learning Companion.

Endpoints:
  POST /api/skills               创建技能
  GET  /api/skills               技能列表（花园视图数据）
  GET  /api/skills/{id}          技能详情（含卡片）
  POST /api/extract              上传资料 → 抽取卡片（两段式）
  POST /api/review               创建/续接复习会话
  POST /api/review/{id}/message  复习对话（实时落库 + 结构化判断）
  POST /api/review/{id}/complete 完成复习（growth 更新）
  POST /api/review/{id}/abandon  放弃复习（growth 不变）
  POST /api/decay                手动触发幂等衰减（或由定时任务调用）
  GET  /api/stats                统计

Security: 全链路仅访问本地 127.0.0.1 端点，无任何云端调用。
"""
from __future__ import annotations

import json
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse, StreamingResponse
from pydantic import BaseModel, Field

from . import db, extract, llm, review

app = FastAPI(title="Learning Companion API")

# 本地开发允许前端访问；生产应同源部署
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---- request models -------------------------------------------------------

class SkillCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    description: str = ""


class ExtractRequest(BaseModel):
    skill_id: Optional[int] = None
    skill_name: str = Field(default="", max_length=100)
    text: str = Field(min_length=10, max_length=500_000)
    run_full: bool = False


class ReviewStart(BaseModel):
    skill_id: int


class ReviewMessage(BaseModel):
    message: str = Field(min_length=1, max_length=4000)


# ---- skills ---------------------------------------------------------------

@app.post("/api/skills")
def create_skill(req: SkillCreate) -> dict:
    sid = db.create_skill(req.name, req.description)
    return {"id": sid, **db.get_skill(sid)}


@app.get("/api/skills")
def list_skills() -> dict:
    skills = db.list_skills()
    for s in skills:
        s["card_count"] = len(db.list_cards(s["id"]))
    return {"skills": skills}


@app.get("/api/skills/{skill_id}")
def get_skill(skill_id: int) -> dict:
    s = db.get_skill(skill_id)
    if s is None:
        raise HTTPException(404, "skill not found")
    s["cards"] = db.list_cards(skill_id)
    s["sessions"] = [db.get_session(session["id"]) for session in db.list_sessions(skill_id)]
    return s


# ---- extract --------------------------------------------------------------

@app.post("/api/extract")
def api_extract(req: ExtractRequest) -> dict:
    if req.skill_id is None:
        if not req.skill_name.strip():
            raise HTTPException(422, "skill_name or skill_id required")
        req.skill_id = db.create_skill(req.skill_name.strip())
    elif db.get_skill(req.skill_id) is None:
        raise HTTPException(404, "skill not found")

    result = extract.extract_two_stage(req.skill_id, req.text, run_full=req.run_full)
    result["skill_id"] = req.skill_id
    return result


# ---- review ---------------------------------------------------------------

@app.post("/api/review")
def start_review(req: ReviewStart) -> dict:
    return review.start(req.skill_id)


@app.post("/api/review/{session_id}/message")
def review_message(session_id: int, req: ReviewMessage) -> dict:
    return review.respond(session_id, req.message)


@app.post("/api/review/{session_id}/complete")
def review_complete(session_id: int) -> dict:
    return db.complete_session(session_id)


@app.post("/api/review/{session_id}/override")
def review_override(session_id: int) -> dict:
    return review.override_current(session_id)


@app.post("/api/review/{session_id}/abandon")
def review_abandon(session_id: int) -> dict:
    db.abandon_session(session_id)
    return {"ok": True}


@app.post("/api/decay")
def api_decay() -> dict:
    return db.apply_decay()


@app.get("/api/stats")
def stats() -> dict:
    skills = db.list_skills()
    cards = db.list_cards()
    sessions = db.list_sessions()
    active = [s for s in sessions if s["status"] == "进行中"]
    return {
        "skills": len(skills),
        "cards": len(cards),
        "sessions": len(sessions),
        "active_sessions": len(active),
        "total_growth": round(sum(s["growth_value"] for s in skills), 1),
        "avg_growth": round(sum(s["growth_value"] for s in skills) / len(skills), 1) if skills else 0,
    }


@app.get("/", response_class=HTMLResponse)
def index() -> str:
    """Placeholder until web/ is built."""
    return "<h3>Learning Companion API</h3><p>前端四页面构建中。API 见 /docs</p>"
