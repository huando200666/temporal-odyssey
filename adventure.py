"""Authenticated adventure transitions. Only verified transitions write reward data."""
import json
import math
import time
from pathlib import Path
from typing import Literal
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field, FiniteFloat
from sqlalchemy import Column, ForeignKey, Integer, String, Text, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from sqlalchemy.orm.exc import StaleDataError

from auth import get_current_user
from database import Base, JournalEntry, PlayedCount, User, get_db

router = APIRouter(prefix="/api/adventure", tags=["Adventure"])
ROOT = Path(__file__).resolve().parent / "static/js/adventure"
LEVELS = {key: json.loads((ROOT / f"{key}.json").read_text(encoding="utf8"))
          for key in ("laclong",)}


class Adventure(Base):
    __tablename__ = "adventure_progress"
    uid = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    stage = Column(String(50), primary_key=True)
    data = Column(Text, nullable=False)
    revision = Column(Integer, nullable=False)
    # Two simultaneous requests cannot commit the same transition, even on SQLite.
    __mapper_args__ = {"version_id_col": revision}


class Command(BaseModel):
    model_config = ConfigDict(extra="forbid")
    action: Literal["load", "start", "save", "accept", "play", "pulse", "collect", "study", "answer"]
    sid: str = Field(default="", max_length=60)
    avatar: Literal["male", "female"] | None = None
    pos: tuple[FiniteFloat, FiniteFloat] | None = None
    key: str = Field(default="", max_length=30)
    item: str = Field(default="", max_length=30)
    choice: int | None = Field(default=None, ge=0, le=15)
    watched: FiniteFloat = Field(default=0, ge=0, le=86400)
    ended: bool = False


def fresh(c):
    return dict(id=c["id"], sid=str(uuid4()), pos=c["spawn"], avatar=None,
                accepted=False, watched=0, ranges=[], viewed=False, found=[],
                attempts=0, completed=False, earned=0, cards=[], task=0)


def require(value, message="Chưa đủ điều kiện thực hiện nhiệm vụ"):
    if not value:
        raise HTTPException(409, message)


def prepare_study(s):
    if "study" in s:
        return
    if s["completed"] or s["found"]:
        s["legacy"] = {k: s[k] for k in ("completed", "found", "cards", "earned")}
        s.update(completed=False, found=[], cards=[], earned=0, attempts=0)
    s["study"] = dict(answers={}, finishedAt=0, version=2)


def phase(c, s):
    if s["completed"] or not s["accepted"]:
        return "inactive", None, None
    log = s["study"]["answers"]
    for step in c["plan"]:
        if step["kind"] == "movie" and not s["viewed"]:
            return "film", None, step["at"]
        for k in step["keys"]:
            if k not in log or (step["id"] != "pre" and log[k]["last"] != c["questions"][k]["correct"]):
                return step["id"], k, step["at"]
    return "final", None, "temple"


def transition(c, s, cmd, now):
    """Mutate progress and return True only on the first successful answer."""
    prepare_study(s)
    action = cmd.action
    require(cmd.sid == s["sid"], "Phiên đã thay đổi. Vui lòng tải lại.")
    if cmd.pos is not None:
        require(math.hypot(*cmd.pos) <= c["bounds"]["radius"] + .01 and
                cmd.pos[0] <= c["bounds"]["coast"] + .01)
        s["pos"] = cmd.pos

    def near(obj):
        return math.dist(obj["at"], s["pos"]) <= c["reach"] + .02

    if action == "start":
        require(cmd.avatar)
        s["avatar"] = cmd.avatar
        s["task"] = max(1, s["task"])
    elif action == "save":
        pass
    elif action == "accept":
        require(s["avatar"] and near(c["npc"]))
        s.update(accepted=True, task=max(2, s["task"]))
    elif action == "play":
        require(s["viewed"] or phase(c,s)[0] == "film")
        s["_tick"] = now
    elif action == "pulse":
        require(s["accepted"] and "_tick" in s)
        if not s["viewed"]:
            require(phase(c, s)[0] == "film")
            video = c["video"]
            elapsed = max(0, now - s["_tick"])
            s["_tick"] = now
            # Never credit a gap after a stale transport or a large seek.
            require(cmd.watched - s["watched"] <= min(12, elapsed + 1.25),
                    "Tiến độ phát không liên tục. Hãy mở lại phim từ mốc đã lưu.")
            s["watched"] = max(s["watched"], min(cmd.watched, video["duration"]))
            s["ranges"] = [[0, s["watched"]]]
            if cmd.ended and s["watched"] >= video["duration"] - video["tolerance"]:
                s.update(viewed=True, task=3)
    elif action == "study":
        stage, key, where = phase(c, s)
        q = c["questions"].get(cmd.key)
        require(q and cmd.choice is not None and cmd.choice < len(q["choices"]))
        review = next((r for r in c["reviews"] if cmd.key in r["keys"]), None)
        if review:
            require(s["completed"] and now*1000 >= s["study"]["finishedAt"] + 86400000*review["day"])
        else:
            require(cmd.key == key)
            target = next(o for o in [c["npc"], *c["items"], *c["places"].values()] if o["id"] == where)
            require(near(target))
        log = s["study"]["answers"]
        entry = log.setdefault(cmd.key, {"first": cmd.choice, "count": 0})
        entry["last"] = cmd.choice
        entry["count"] += 1
        if phase(c, s)[0] != stage and stage in {o["id"] for o in c["items"]} and stage not in s["found"]:
            s["found"].append(stage)
            if len(s["found"]) == len(c["items"]):
                s["task"] = 4
    elif action == "collect":
        require(cmd.item in s["found"])
    elif action == "answer":
        if s["completed"]:
            return False
        require(phase(c,s)[0] == "final" and s["viewed"] and len(s["found"]) == len(c["items"]) and near(c["places"]["temple"]))
        require(cmd.choice is not None)
        s["attempts"] += 1
        if cmd.choice == c["quiz"]["correct"]:
            s["study"]["finishedAt"] = int(now * 1000)
            s.update(completed=True, cards=[i["name"] for i in c["cards"]], task=5)
            return True
    return False


@router.post("/{stage}")
def command(stage: str, cmd: Command, db: Session = Depends(get_db),
            user: User = Depends(get_current_user)):
    c = LEVELS.get(stage)
    if not c:
        raise HTTPException(404, "Không tìm thấy màn chơi")
    for attempt in range(3):
        try:
            row = db.get(Adventure, (user.id, stage))
            if not row:
                row = Adventure(uid=user.id, stage=stage, data=json.dumps(fresh(c)))
                db.add(row)
            s = json.loads(row.data)
            prepare_study(s)
            awarded = 0
            if cmd.action != "load" and transition(c, s, cmd, time.time()):
                # Flush the version check before touching the shared economy.
                row.data = json.dumps(s)
                db.flush()
                prior = db.query(JournalEntry).filter_by(user_id=user.id, event_id=stage).filter(
                    (JournalEntry.entry_type == "complete") |
                    ((JournalEntry.entry_type == "story") & (JournalEntry.xp_delta > 0))
                ).first()
                if not prior and not s.get("legacy", {}).get("completed"):
                    awarded = max(0, min(c["xp"], 999999 - user.xp))
                    db.execute(update(User).where(User.id == user.id).values(xp=User.xp + awarded))
                    count = db.query(PlayedCount).filter_by(user_id=user.id, category=c["category"]).first()
                    if count:
                        count.count += 1
                    else:
                        db.add(PlayedCount(user_id=user.id, category=c["category"], count=1))
                s["earned"] = awarded
                db.add(JournalEntry(user_id=user.id, entry_type="complete", title=c["title"],
                                    details="Nhập vai · Đã khôi phục ký ức và vượt thử thách",
                                    event_id=stage, category=c["category"], xp_delta=awarded))
            row.data = json.dumps(s)
            db.commit()
            return {"state": {k: v for k, v in s.items() if not k.startswith("_")},
                    "xp": user.xp, "awarded": awarded}
        except (StaleDataError, IntegrityError):
            db.rollback()
    raise HTTPException(409, "Tiến độ đã đổi ở phiên khác. Hãy tải lại.")
