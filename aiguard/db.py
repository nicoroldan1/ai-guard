"""One installation per database. Keep transactions short and away from I/O."""
import hashlib
import os
import secrets
import sqlite3
import time
from contextlib import contextmanager, closing
from pathlib import Path


def connect():
    path = Path(os.getenv("AIGUARD_DB", "data/aiguard.db"))
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    db = sqlite3.connect(path, timeout=5)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys=ON")
    db.execute("PRAGMA secure_delete=ON")
    return db


@contextmanager
def session(write=False):
    with closing(connect()) as db, db:
        db.execute("BEGIN IMMEDIATE" if write else "BEGIN")
        yield db


def init():
    with closing(connect()) as db:
        db.execute("PRAGMA journal_mode=WAL")
        if db.execute("PRAGMA user_version").fetchone()[0] > 1:
            raise RuntimeError("Versión de base incompatible")
        db.executescript("""
        BEGIN IMMEDIATE;
        CREATE TABLE IF NOT EXISTS users(
            id INTEGER PRIMARY KEY, name TEXT UNIQUE NOT NULL,
            role TEXT NOT NULL CHECK(role IN ('admin','operator','auditor')),
            digest TEXT UNIQUE, created_at REAL NOT NULL);
        CREATE TABLE IF NOT EXISTS site(
            id INTEGER PRIMARY KEY CHECK(id=1), name TEXT NOT NULL, timezone TEXT NOT NULL,
            retention_days INTEGER NOT NULL CHECK(retention_days BETWEEN 1 AND 30));
        CREATE TABLE IF NOT EXISTS cameras(
            name TEXT PRIMARY KEY, title TEXT NOT NULL, wall TEXT NOT NULL,
            inside TEXT NOT NULL, enabled INTEGER NOT NULL, since REAL NOT NULL);
        CREATE TABLE IF NOT EXISTS events(
            id INTEGER PRIMARY KEY AUTOINCREMENT, source TEXT UNIQUE NOT NULL,
            camera TEXT REFERENCES cameras(name) NOT NULL,
            started REAL NOT NULL, received REAL NOT NULL, ended REAL,
            wall INTEGER NOT NULL, inside INTEGER NOT NULL, has_clip INTEGER NOT NULL,
            result TEXT, observation TEXT, attempts INTEGER DEFAULT 0,
            next_try REAL DEFAULT 0, issue TEXT, analyzed REAL,
            alert_at REAL, owner INTEGER REFERENCES users(id), taken_at REAL,
            closed_at REAL, disposition TEXT, truth TEXT, reviewer INTEGER REFERENCES users(id));
        CREATE INDEX IF NOT EXISTS event_time ON events(started);
        CREATE INDEX IF NOT EXISTS work ON events(result,wall,ended);
        CREATE TABLE IF NOT EXISTS audit(
            id INTEGER PRIMARY KEY AUTOINCREMENT, at REAL NOT NULL, actor TEXT NOT NULL,
            action TEXT NOT NULL, subject TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS status(
            service TEXT PRIMARY KEY, checked REAL NOT NULL, state TEXT NOT NULL, last_ok REAL);
        PRAGMA user_version=1;
        COMMIT;
        """)


def log(db, actor, action, subject):
    db.execute("INSERT INTO audit(at,actor,action,subject) VALUES(?,?,?,?)",
               (time.time(), actor, action, str(subject)))


def mark(db, service, state):
    now = time.time()
    db.execute("""INSERT INTO status VALUES(?,?,?,?) ON CONFLICT(service) DO UPDATE SET
        checked=excluded.checked, state=excluded.state,
        last_ok=coalesce(excluded.last_ok,status.last_ok)""",
        (service, now, state, now if state == "ok" else None))


def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()


def issue(db, actor, name, role):
    token = secrets.token_urlsafe(32)
    uid = db.execute("INSERT INTO users(name,role,digest,created_at) VALUES(?,?,?,?)",
                     (name, role, digest(token), time.time())).lastrowid
    log(db, actor, "user.created." + role, uid)
    return {"id": uid, "token": token}


def purge():
    with session(True) as db:
        site = db.execute("SELECT retention_days FROM site").fetchone()
        cutoff = time.time() - 86400 * (site[0] if site else 7)
        db.execute("DELETE FROM events WHERE started < ?", (cutoff,))
        db.execute("DELETE FROM audit WHERE at < ?", (cutoff,))


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description="Administración local de AIGuard")
    parser.add_argument("action", choices=["bootstrap", "rotate-admin", "backup"])
    parser.add_argument("--out", help="Archivo nuevo para backup")
    args = parser.parse_args()
    os.umask(0o077)
    init()
    if args.action == "backup":
        if not args.out:
            parser.error("Indicá --out")
        Path(args.out).touch(mode=0o600, exist_ok=False)
        with closing(connect()) as src, closing(sqlite3.connect(args.out)) as dest:
            src.backup(dest)
    else:
        with session(True) as db:
            root = db.execute("SELECT id FROM users WHERE name='admin'").fetchone()
            if args.action == "bootstrap":
                if root:
                    parser.error("Ya existe el administrador")
                key = issue(db, "system", "admin", "admin")["token"]
            else:
                if not root:
                    parser.error("Falta bootstrap")
                key = secrets.token_urlsafe(32)
                db.execute("UPDATE users SET digest=? WHERE name='admin'", (digest(key),))
                log(db, "system", "admin.rotated", root[0])
        print(key)
