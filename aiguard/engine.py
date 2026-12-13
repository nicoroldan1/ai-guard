"""Local ingestion and durable review queue. Only one analysis worker per DB."""
import time

from .db import log, mark, session
from .models import Decision, FrigateEvent

VIEW = """SELECT *, CASE WHEN closed_at IS NOT NULL THEN 'closed'
    WHEN owner IS NOT NULL THEN 'taken'
    WHEN alert_at IS NOT NULL THEN 'open' ELSE 'unalerted' END AS state FROM events"""


def alert(db, eid, reason):
    changed = db.execute("UPDATE events SET alert_at=? WHERE id=? AND alert_at IS NULL",
                         (time.time(), eid)).rowcount
    if changed:
        log(db, "system", "alert." + reason, eid)


def ingest(db, item: FrigateEvent):
    if item.label != "person" or item.false_positive:
        return
    cam = db.execute("SELECT * FROM cameras WHERE name=? AND enabled=1", (item.camera,)).fetchone()
    if not cam or item.start_time < cam["since"]:
        return
    now = time.time()
    if item.start_time > now + 30 or (item.end_time or 0) > now + 30:
        raise ValueError("clock")
    days = db.execute("SELECT retention_days FROM site").fetchone()[0]
    if item.start_time < now - days * 86400:
        return
    wall, inside = cam["wall"] in item.zones, cam["inside"] in item.zones
    if not wall and not inside:
        return
    old = db.execute("SELECT * FROM events WHERE source=?", (item.id,)).fetchone()
    if old:
        if old["camera"] != item.camera or old["started"] != item.start_time:
            raise ValueError("source_conflict")
        eid = old["id"]
        if (old["ended"] is not None or item.end_time is None) and all(
            old[k] or not v for k, v in (("wall", wall), ("inside", inside), ("has_clip", item.has_clip))
        ):
            return
        db.execute("""UPDATE events SET ended=coalesce(ended,?), wall=max(wall,?),
                inside=max(inside,?), has_clip=max(has_clip,?) WHERE id=?""",
                (item.end_time, wall, inside, item.has_clip, eid))
        log(db, "system", "event.updated", eid)
    else:
        eid = db.execute("""INSERT INTO events(source,camera,started,received,ended,wall,inside,has_clip)
            VALUES(?,?,?,?,?,?,?,?)""", (item.id, item.camera, item.start_time, now,
                                         item.end_time, wall, inside, item.has_clip)).lastrowid
        log(db, "system", "event.received", eid)
    if inside and (not old or not old["inside"]):
        # A new inside observation after closure warrants renewed review.
        if old and old["closed_at"] is not None:
            db.execute("""UPDATE events SET closed_at=NULL, disposition=NULL, owner=NULL,
                taken_at=NULL, alert_at=NULL WHERE id=?""", (eid,))
            log(db, "system", "alert.reopened", eid)
        alert(db, eid, "inside")


def process_one(analyze):
    now = time.time()
    with session() as db:
        row = db.execute("""SELECT e.* FROM events e JOIN cameras c ON e.camera=c.name
            WHERE (e.wall=1 OR e.ended IS NULL) AND e.result IS NULL AND c.enabled=1
            AND e.next_try<=? AND (e.ended IS NOT NULL OR e.received<?)
            ORDER BY e.received, e.id LIMIT 1""", (now, now - 300)).fetchone()
    if not row:
        return False
    # A missing end notification must not leave an event pending forever.
    issue = None
    if row["ended"] is None:
        issue = "missing_end"
    else:
        try:
            decision = analyze(row["source"])
        except AnalysisFailure as exc:
            issue = str(exc)
    with session(True) as db:
        current = db.execute("SELECT * FROM events WHERE id=?", (row["id"],)).fetchone()
        if not current or current["result"] or current["ended"] != row["ended"]:
            return True
        attempt = row["attempts"] + 1
        now = time.time()
        eid = row["id"]
        db.execute("UPDATE events SET attempts=?,issue=?,next_try=? WHERE id=?",
                   (attempt, issue, now + 10 * attempt, eid))
        mark(db, "analysis", issue or "ok")
        if issue:
            log(db, "system", "analysis." + issue, eid)
            if attempt < 3:
                return True
            decision = Decision(result="inconclusive", observation="Sin evidencia suficiente para concluir.")
        db.execute("UPDATE events SET result=?,observation=?,analyzed=? WHERE id=?",
                   (decision.result, decision.observation, now, eid))
        log(db, "system", "decision." + decision.result, eid)
        if decision.result != "not_climbing":
            alert(db, eid, decision.result)
    return True


class AnalysisFailure(Exception):
    """Only fixed, non-sensitive error codes may be persisted."""
