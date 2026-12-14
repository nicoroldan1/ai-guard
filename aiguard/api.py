import os
import sqlite3
from pathlib import Path
import threading
import time
from contextlib import asynccontextmanager
from typing import Literal

from fastapi import APIRouter, Depends, FastAPI, HTTPException, Query, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from . import local
from .db import digest, init, issue, log, mark, purge, session
from .engine import AnalysisFailure, VIEW, process_one
from .models import Checks, Status, Metrics
from .models import Account, Audit, Camera, CameraView, Close, CreateUser, Event, Key, Label, Name, Site, User


def loop(stop, fn, interval, service):
    while not stop.is_set():
        try:
            busy = fn()
            if service == "worker":
                with session(True) as db:
                    mark(db, service, "ok")
            if busy is True:
                continue
        except Exception:
            # Do not send upstream responses, frames or credentials to logs.
            print(f"AIGuard: {service} failed", flush=True)
            try:
                with session(True) as db:
                    mark(db, service, "error")
            except sqlite3.Error:
                pass
        stop.wait(interval)


@asynccontextmanager
async def lifespan(app):
    os.umask(0o077)
    init()
    purge()
    stop = threading.Event()
    tasks = [(local.poll, 3, "frigate"), (lambda: process_one(local.analyze), 2, "worker"),
             (purge, 600, "retention")]
    threads = [threading.Thread(target=loop, args=(stop, *task), daemon=True) for task in tasks]
    for thread in threads:
        thread.start()
    yield
    stop.set()
    for thread in threads:
        thread.join(timeout=2)


app = FastAPI(title="AIGuard · Piloto local", version="0.2.0", lifespan=lifespan,
              docs_url=None, redoc_url=None)
api = APIRouter(prefix="/v1")
bearer = HTTPBearer(auto_error=False)


@app.middleware("http")
async def private(request, call_next):
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; "
        "form-action 'none'; media-src 'self' blob:; connect-src 'self'; script-src 'self'"
    )
    response.headers["Referrer-Policy"] = "no-referrer"
    return response


@app.exception_handler(RequestValidationError)
async def invalid(request, exc):
    return JSONResponse({"detail": "invalid_input", "fields":
        [{"path": e["loc"], "code": e["type"]} for e in exc.errors()]}, status_code=422)


def who(auth: HTTPAuthorizationCredentials | None = Depends(bearer)) -> User:
    if auth:
        with session() as db:
            row = db.execute("SELECT id,name,role FROM users WHERE digest=?",
                             (digest(auth.credentials),)).fetchone()
        if row:
            return User(**dict(row))
    raise HTTPException(401, "unauthorized", headers={"WWW-Authenticate": "Bearer"})


def allow(*roles):
    def check(user: User = Depends(who)):
        if user.role not in roles and user.role != "admin":
            raise HTTPException(403, "forbidden")
        return user
    return Depends(check)


admin = allow()
operate = allow("operator")
inspect = allow("auditor")


@app.get("/health")
def health() -> dict[str, bool]:
    with session() as db:
        db.execute("SELECT id FROM users LIMIT 1")
    return {"ok": True}


@api.get("/me")
def me(user: User = Depends(who)) -> User:
    return user


@api.get("/site")
def site(user: User = Depends(who)) -> Site | None:
    with session() as db:
        row = db.execute("SELECT name,timezone,retention_days FROM site").fetchone()
        return Site(**dict(row)) if row else None


@api.put("/site")
def configure(data: Site, user: User = admin) -> Site:
    with session(True) as db:
        db.execute("INSERT OR REPLACE INTO site VALUES(1,?,?,?)",
                   (data.name, data.timezone, data.retention_days))
        log(db, user.name, "site.configured", data.retention_days)
    purge()
    return data


@api.get("/cameras")
def cameras(user: User = Depends(who)) -> list[CameraView]:
    with session() as db:
        return [dict(row) for row in db.execute("SELECT * FROM cameras ORDER BY name")]


@api.put("/cameras/{name}")
def save_camera(name: Name, data: Camera, user: User = admin) -> CameraView:
    with session(True) as db:
        if not db.execute("SELECT 1 FROM site").fetchone():
            raise HTTPException(409, "site_required")
        old = db.execute("SELECT * FROM cameras WHERE name=?", (name,)).fetchone()
        if old and old["enabled"] and (old["wall"], old["inside"]) != (data.wall, data.inside):
            raise HTTPException(409, "pause_before_edit")
        since = old["since"] if old and old["enabled"] else time.time()
        db.execute("""INSERT INTO cameras VALUES(?,?,?,?,?,?) ON CONFLICT(name) DO UPDATE SET
            title=excluded.title,wall=excluded.wall,inside=excluded.inside,
            enabled=excluded.enabled,since=excluded.since""",
            (name, data.title, data.wall, data.inside, data.enabled, since))
        log(db, user.name, "camera.enabled" if data.enabled else "camera.paused", name)
        return CameraView(name=name, since=since, **data.model_dump())


@api.get("/users")
def users(user: User = admin) -> list[Account]:
    with session() as db:
        return [dict(row) for row in db.execute(
            "SELECT id,name,role,created_at,digest IS NOT NULL AS active FROM users ORDER BY id")]


@api.post("/users", status_code=201)
def create(data: CreateUser, user: User = admin) -> Key:
    if data.name.lower() in {"admin", "system"}:
        raise HTTPException(409, "reserved_name")
    with session(True) as db:
        try:
            return issue(db, user.name, data.name, data.role)
        except sqlite3.IntegrityError:
            raise HTTPException(409, "name_taken") from None


@api.delete("/users/{uid}", status_code=204)
def revoke(uid: int, user: User = admin):
    with session(True) as db:
        if uid == user.id or uid == 1:
            raise HTTPException(409, "protected_account")
        if not db.execute("UPDATE users SET digest=NULL WHERE id=? AND digest IS NOT NULL", (uid,)).rowcount:
            raise HTTPException(404, "no_active_account")
        db.execute("UPDATE events SET owner=NULL,taken_at=NULL WHERE owner=? AND closed_at IS NULL", (uid,))
        log(db, user.name, "user.revoked", uid)


@api.get("/checks")
def checks(user: User = admin) -> Checks:
    return local.checks(cameras(user))


@api.get("/status")
def status(user: User = Depends(who)) -> Status:
    with session() as db:
        return {"time": time.time(), "model": local.MODEL,
                "site_configured": bool(db.execute("SELECT 1 FROM site").fetchone()),
                "enabled_cameras": db.execute("SELECT count(*) FROM cameras WHERE enabled=1").fetchone()[0],
                "services": [dict(row) for row in db.execute("SELECT * FROM status")],
                "pending": db.execute("SELECT count(*) FROM events WHERE wall=1 AND result IS NULL").fetchone()[0],
                "open_alerts": db.execute("SELECT count(*) FROM events WHERE alert_at IS NOT NULL AND closed_at IS NULL").fetchone()[0]}


@api.get("/events")
def events(state: Literal["open", "taken", "closed", "unalerted"] | None = None,
           camera: Name | None = None, before: int | None = Query(None, gt=0),
           limit: int = Query(50, ge=1, le=100), user: User = Depends(who)) -> list[Event]:
    filters, values = [], []
    for sql, value in (("state=?", state), ("camera=?", camera), ("id<?", before)):
        if value is not None:
            filters.append(sql)
            values.append(value)
    sql = "SELECT * FROM (" + VIEW + ")"
    if filters:
        sql += " WHERE " + " AND ".join(filters)
    with session() as db:
        return [dict(row) for row in db.execute(sql + " ORDER BY id DESC LIMIT ?", [*values, limit])]


def find(db, eid):
    row = db.execute(VIEW + " WHERE id=?", (eid,)).fetchone()
    if not row:
        raise HTTPException(404, "event_missing")
    return dict(row)


@api.get("/events/{eid}")
def event(eid: int, user: User = Depends(who)) -> Event:
    with session() as db:
        return find(db, eid)


@api.get("/events/{eid}/clip", responses={200: {"content": {"video/mp4": {}}}}, response_class=Response)
def evidence(eid: int, user: User = operate):
    with session(True) as db:
        row = find(db, eid)
        log(db, user.name, "clip.requested", eid)
    try:
        data = local.clip(row["source"])
    except AnalysisFailure as exc:
        raise HTTPException(410 if str(exc) == "clip_missing" else 502, str(exc)) from None
    return Response(data, media_type="video/mp4")


@api.post("/events/{eid}/take")
def take(eid: int, user: User = operate) -> Event:
    with session(True) as db:
        row = find(db, eid)
        if row["state"] != "open":
            raise HTTPException(409, "not_open")
        db.execute("UPDATE events SET owner=?,taken_at=? WHERE id=?", (user.id, time.time(), eid))
        log(db, user.name, "alert.taken", eid)
        return find(db, eid)


@api.post("/events/{eid}/release")
def release(eid: int, user: User = operate) -> Event:
    with session(True) as db:
        row = find(db, eid)
        if row["state"] != "taken" or (row["owner"] != user.id and user.role != "admin"):
            raise HTTPException(409, "cannot_release")
        db.execute("UPDATE events SET owner=NULL,taken_at=NULL WHERE id=?", (eid,))
        log(db, user.name, "alert.released", eid)
        return find(db, eid)


@api.post("/events/{eid}/close")
def close(eid: int, data: Close, user: User = operate) -> Event:
    with session(True) as db:
        row = find(db, eid)
        if row["state"] != "taken" or row["owner"] != user.id:
            raise HTTPException(409, "take_first")
        if row["ended"] is None and row["result"] is None:
            raise HTTPException(409, "event_active")
        if row["wall"] and row["result"] is None:
            raise HTTPException(409, "analysis_pending")
        db.execute("UPDATE events SET disposition=?,closed_at=? WHERE id=?",
                   (data.disposition, time.time(), eid))
        log(db, user.name, "alert.closed." + data.disposition, eid)
        return find(db, eid)


@api.put("/events/{eid}/label")
def label(eid: int, data: Label, user: User = operate) -> Event:
    with session(True) as db:
        find(db, eid)
        db.execute("UPDATE events SET truth=?,reviewer=? WHERE id=?", (data.truth, user.id, eid))
        log(db, user.name, "review." + data.truth, eid)
        return find(db, eid)


@api.get("/audit")
def audit(before: int | None = Query(None, gt=0), limit: int = Query(50, ge=1, le=100),
          user: User = inspect) -> list[Audit]:
    with session() as db:
        return [dict(row) for row in db.execute(
            "SELECT * FROM audit WHERE (? IS NULL OR id<?) ORDER BY id DESC LIMIT ?", (before, before, limit))]


@api.get("/metrics")
def metrics(user: User = inspect) -> Metrics:
    with session() as db:
        return dict(db.execute("""SELECT count(*) AS events, count(alert_at) AS alerts,
            count(result) AS analyzed, count(truth) AS labeled,
            count(*) FILTER (WHERE result='inconclusive') AS inconclusive,
            count(*) FILTER (WHERE disposition='false_alert') AS false_alerts,
            count(*) FILTER (WHERE truth='climbing' AND result='not_climbing') AS model_misses,
            count(*) FILTER (WHERE truth='not_climbing' AND result='climbing') AS model_false_positives,
            avg(alert_at-started) AS avg_alert_seconds, avg(taken_at-alert_at) AS avg_take_seconds
            FROM events""").fetchone())


app.include_router(api)

UI = Path(__file__).parent / "ui"
app.mount("/ui", StaticFiles(directory=UI), name="ui")


@app.get("/", include_in_schema=False)
def panel():
    return FileResponse(UI / "index.html")
