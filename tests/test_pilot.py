import base64
import json
import os
import subprocess
import tempfile
import threading
import time
import unittest
from concurrent.futures import ThreadPoolExecutor
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

from aiguard import local
from aiguard.api import app
from aiguard.db import init, issue, purge, session
from aiguard.engine import AnalysisFailure, ingest, process_one
from aiguard.models import Decision, FrigateEvent


def header(token):
    return {"Authorization": "Bearer " + token}


def ok(source):
    return Decision(result="not_climbing", observation="Paso lateral visible.")


class Pilot(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        env = patch.dict(os.environ, AIGUARD_DB=folder.name + "/test.db")
        env.start()
        self.addCleanup(env.stop)
        init()
        with session(True) as db:
            self.admin = header(issue(db, "system", "admin", "admin")["token"])
        # No lifespan here: exercise each background tick deterministically.
        self.client = TestClient(app)
        self.addCleanup(self.client.close)
        self.assertEqual(self.client.put("/v1/site", json={"name": "Test"}, headers=self.admin).status_code, 200)
        self.camera = dict(title="Test", wall="A", inside="B", enabled=True)
        self.assertEqual(self.camera_put(self.camera).status_code, 200)
        self.start = time.time()
        self.event = dict(id="123.123-abc", camera="test", label="person",
                          start_time=self.start, end_time=self.start, zones=["A"], has_clip=True)

    def camera_put(self, data):
        return self.client.put("/v1/cameras/test", headers=self.admin, json=data)

    def send(self, **changes):
        with session(True) as db:
            ingest(db, FrigateEvent(**(self.event | changes)))

    def get(self, path="events", auth=None):
        r = self.client.get("/v1/" + path, headers=auth or self.admin)
        self.assertEqual(r.status_code, 200, r.text)
        return r.json()

    def account(self, name, role):
        r = self.client.post("/v1/users", headers=self.admin, json=dict(name=name, role=role))
        self.assertEqual(r.status_code, 201)
        return header(r.json()["token"])

    def test_permissions_and_revocation(self):
        self.assertEqual(self.client.get("/health").status_code, 200)
        self.assertEqual(self.client.get("/v1/events").status_code, 401)
        audit = self.account("audit", "auditor")
        op = self.account("op", "operator")
        for path, auth in [("users", op), ("events/1/clip", audit), ("audit", op)]:
            self.assertEqual(self.client.get("/v1/" + path, headers=auth).status_code, 403)
        self.assertNotIn("digest", str(self.get("users")))
        self.assertEqual(self.client.delete("/v1/users/3", headers=self.admin).status_code, 204)
        self.assertEqual(self.client.get("/v1/events", headers=op).status_code, 401)
        self.assertEqual(self.client.delete("/v1/users/1", headers=self.admin).status_code, 409)

    def test_config_and_filtering(self):
        self.assertEqual(self.camera_put(self.camera | {"wall": "B"}).status_code, 422)
        self.assertEqual(self.camera_put(self.camera | {"wall": "X"}).status_code, 409)
        for changes in [dict(label="dog"), dict(camera="other"), dict(start_time=self.start-10),
                        dict(zones=[]), dict(false_positive=True)]:
            self.send(**changes)
        self.assertEqual(self.get(), [])
        self.camera_put(self.camera | dict(enabled=False))
        self.send(zones=["B"])
        self.assertEqual(self.get(), [])
        self.assertEqual(local.poll(), "idle")
        bad = self.client.put("/v1/site", headers=self.admin, json={"name": "a", "timezone": "../secret"})
        self.assertEqual(bad.status_code, 422)
        self.assertNotIn("../secret", bad.text)

    def test_early_alert_and_replay(self):
        self.send(end_time=None)
        self.assertEqual(self.get()[0]["state"], "unalerted")
        self.assertFalse(process_one(ok))
        self.send(end_time=None, zones=["B"])
        self.assertTrue(self.get("events?state=open")[0]["inside"])
        self.send()
        self.send(end_time=None)
        init()
        self.assertTrue(process_one(ok))
        self.send(zones=["A", "B"])
        self.assertFalse(process_one(ok))
        rows = self.get()
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["result"], "not_climbing")
        self.assertEqual(rows[0]["state"], "open")
        self.assertNotIn("source", rows[0])
        self.assertEqual(sum(x["action"] == "alert.inside" for x in self.get("audit")), 1)

    def test_take_race_release_and_close(self):
        self.send(zones=["B"])
        ops = [self.account(name, "operator") for name in ("op1", "op2")]
        def post(auth, action="take", **payload):
            return self.client.post("/v1/events/1/" + action, headers=auth, json=payload).status_code
        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(post, ops))
        self.assertEqual(sorted(results), [200, 409])
        loser = ops[results.index(409)]
        self.assertEqual(post(loser, "close", disposition="uncertain"), 409)
        self.assertEqual(post(self.admin, "release"), 200)
        self.assertEqual(post(loser), 200)
        self.assertEqual(post(loser, "close", disposition="relevant"), 200)
        self.assertEqual(self.get("events?state=closed")[0]["owner"], self.get("me", loser)["id"])
        self.assertEqual(post(loser), 409)

    def test_late_interior_reopens_once(self):
        self.send()
        process_one(lambda _: Decision(result="climbing", observation="Ascenso."))
        for action, payload in [("take", {}), ("close", {"disposition": "false_alert"})]:
            response = self.client.post("/v1/events/1/" + action, headers=self.admin, json=payload)
            self.assertEqual(response.status_code, 200)
        self.send(zones=["B"])
        self.send(zones=["B"])
        self.assertEqual(self.get()[0]["state"], "open")
        self.assertEqual(sum(x["action"] == "alert.reopened" for x in self.get("audit")), 1)

    def test_retries_fail_visible(self):
        self.send()
        def fail(source):
            raise AnalysisFailure("model_unavailable")
        for _ in range(3):
            self.assertTrue(process_one(fail))
            self.assertFalse(process_one(fail))
            with session(True) as db:
                db.execute("UPDATE events SET next_try=0")
        row = self.get()[0]
        self.assertEqual((row["result"], row["attempts"], row["state"]), ("inconclusive", 3, "open"))
        self.assertFalse(process_one(ok))

    def test_missing_end(self):
        self.send(zones=["B"], end_time=None)
        with session(True) as db:
            db.execute("UPDATE events SET received=received-301")
        self.assertTrue(process_one(ok))
        self.assertEqual(self.get()[0]["issue"], "missing_end")

    def test_burst_labels_and_purge(self):
        for i in range(10):
            self.send(id=str(i))
        for _ in range(10):
            self.assertTrue(process_one(ok))
        self.assertFalse(process_one(ok))
        self.assertEqual(len(self.get("events?before=5&limit=3")), 3)
        self.assertEqual(self.get("events?state=open"), [])
        r = self.client.put("/v1/events/1/label", headers=self.admin, json={"truth": "climbing"})
        self.assertEqual(r.status_code, 200)
        self.assertEqual(self.get("metrics")["model_misses"], 1)
        with session(True) as db:
            db.execute("UPDATE events SET started=started-86400*8")
        purge()
        self.assertEqual(self.get(), [])

    def test_http_adapters_and_real_ffmpeg(self):
        path = Path(os.environ["AIGUARD_DB"]).with_suffix(".mp4")
        subprocess.run(["ffmpeg", "-loglevel", "error", "-f", "lavfi", "-i",
                        "testsrc2=size=160x90:rate=10:duration=2", "-c:v", "mpeg4", str(path)], check=True)
        video = path.read_bytes()
        requests = []
        batch = [self.event]
        class Stub(BaseHTTPRequestHandler):
            def log_message(self, *args):
                pass

            def do_GET(self):
                if self.path.startswith("/api/events?"):
                    data = json.dumps(batch).encode()
                elif self.path == "/api/config":
                    data = json.dumps({"cameras": {"test": {"zones": {"A": {}, "B": {}},
                        "record": {"enabled": True}, "private": "never_return"}}}).encode()
                elif self.path == "/api/tags":
                    data = json.dumps({"models": [{"name": local.MODEL}]}).encode()
                elif self.path == "/api/events/123.123-abc/clip.mp4":
                    data = video
                else:
                    self.send_error(404)
                    return
                self.send_response(200)
                self.end_headers()
                self.wfile.write(data)

            def do_POST(self):
                requests.append((self.path, json.loads(self.rfile.read(int(self.headers["Content-Length"])))))
                self.send_response(200)
                self.end_headers()
                decision = dict(result="climbing", observation="Ascenso visible.")
                self.wfile.write(json.dumps(dict(done=True, message=dict(content=json.dumps(decision)))).encode())

        server = ThreadingHTTPServer(("127.0.0.1", 0), Stub)
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        with patch.object(local, "address", return_value=f"http://127.0.0.1:{server.server_port}/api"):
            checks = self.get("checks")
            self.assertTrue(checks["cameras"][0]["inside"])
            self.assertEqual(checks["ollama"], "ok")
            self.assertNotIn("never_return", str(checks))
            self.assertEqual(local.poll(), "ok")
            self.assertTrue(process_one(local.analyze))
            self.assertEqual(requests[0][0], "/api/chat")
            images = requests[0][1]["messages"][0]["images"]
            self.assertEqual(len(set(images)), 5)
            self.assertTrue(all(base64.b64decode(x).startswith(b"\xff\xd8") for x in images))
            self.assertEqual(self.get()[0]["state"], "open")
            response = self.client.get("/v1/events/1/clip", headers=self.admin)
            self.assertEqual(response.content, video)
            self.assertEqual(response.headers["cache-control"], "no-store")
            batch.append(self.event | {"id": "../bad"})
            self.assertEqual(local.poll(), "invalid_event")
            self.assertEqual(len(self.get()), 1)
