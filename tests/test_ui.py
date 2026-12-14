"""Browser tests use an isolated database and simulated Frigate and Ollama.
Enable the optional tests by setting AIGUARD_TEST_BROWSER to a Chromium binary.
"""
import os
import socket
import subprocess
import tempfile
import threading
import time
import unittest
from pathlib import Path
from unittest.mock import patch

import uvicorn
from fastapi.testclient import TestClient

from aiguard import local
from aiguard.api import app
from aiguard.db import init, issue, mark, session
from aiguard.engine import ingest
from aiguard.models import FrigateEvent


class Panel(unittest.TestCase):
    def test_local_shell_and_private_api(self):
        with tempfile.TemporaryDirectory() as root, patch.dict(os.environ, AIGUARD_DB=root + "/test.db"):
            init()
            client = TestClient(app)
            response = client.get("/")
            self.assertEqual(response.status_code, 200)
            self.assertIn('src="/ui/app.js"', response.text)
            self.assertEqual(response.headers["cache-control"], "no-store")
            self.assertIn("frame-ancestors 'none'", response.headers["content-security-policy"])
            for file in ("app.js", "base.js", "operations.js", "admin.js", "mark.svg", "panel.css"):
                self.assertEqual(client.get("/ui/" + file).status_code, 200)
            self.assertEqual(client.get("/ui/api.py").status_code, 404)
            self.assertEqual(client.get("/v1/status").status_code, 401)
            client.close()


def poll():
    with session(True) as db:
        mark(db, "frigate", "ok")


def checks(cams):
    return dict(frigate="ok", ollama="ok", cameras=[
        dict(name=c["name"], exists=True, wall=c["wall"] == "muro", inside=True, recording=True)
        for c in cams])


def example(i, camera="norte", inside=True, wall=False):
    now = time.time()
    with session(True) as db:
        ingest(db, FrigateEvent(id=str(i), camera=camera, label="person", start_time=now,
                                end_time=now, zones=["interior" if inside else "muro"], has_clip=True))
        decision = None if inside else "climbing" if wall else "inconclusive"
        db.execute("""UPDATE events SET alert_at=?,result=?,analyzed=? WHERE source=?""",
                   (now, decision, now if decision else None, str(i)))


@unittest.skipUnless(os.getenv("AIGUARD_TEST_BROWSER"), "optional Chromium test")
class Browser(unittest.TestCase):
    def setUp(self):
        from playwright.sync_api import sync_playwright

        folder = self.enterContext(tempfile.TemporaryDirectory())
        self.enterContext(patch.dict(os.environ, AIGUARD_DB=folder + "/test.db"))
        init()
        with session(True) as db:
            self.keys = [issue(db, "system", name, role)["token"]
                         for name, role in (("admin", "admin"), ("Sofia", "operator"), ("Leo", "auditor"))]
        video = Path(folder) / "test.mp4"
        subprocess.run(["ffmpeg", "-loglevel", "error", "-f", "lavfi", "-i",
                        "testsrc2=size=240x180:rate=10:duration=2", "-c:v", "libx264", str(video)], check=True)
        self.enterContext(patch.multiple(local, poll=poll, checks=checks, clip=lambda _: video.read_bytes()))
        sock = self.enterContext(socket.socket())
        sock.bind(("127.0.0.1", 0))
        self.url = "http://127.0.0.1:" + str(sock.getsockname()[1])
        server = uvicorn.Server(uvicorn.Config(app, log_level="warning"))
        thread = threading.Thread(target=server.run, kwargs=dict(sockets=[sock]), daemon=True)
        thread.start()
        self.addCleanup(thread.join, 5)
        self.addCleanup(setattr, server, "should_exit", True)
        for _ in range(100):
            if server.started:
                break
            time.sleep(.05)
        self.assertTrue(server.started)
        browser_api = self.enterContext(sync_playwright())
        self.browser = browser_api.chromium.launch(executable_path=os.environ["AIGUARD_TEST_BROWSER"],
                                                   args=["--disable-gpu", "--disable-dev-shm-usage"])
        self.addCleanup(self.browser.close)
        self.errors = []

    def enter(self, index, width):
        page = self.browser.new_page(viewport=dict(width=width, height=890), locale="es-AR")
        page.on("pageerror", lambda error: self.errors.append(str(error)))
        page.set_default_timeout(6500)
        page.goto(self.url)
        page.fill("#token", self.keys[index])
        page.locator("#login [type=submit]").click()
        page.wait_for_selector("#main h1")
        self.assertEqual(page.evaluate("localStorage.length + sessionStorage.length"), 0)
        return page

    def test_three_roles_and_turn(self):
        admin = self.enter(0, 1320)
        admin.fill("#site [name=name]", "Las Acacias")
        admin.click("#site [type=submit]")
        for k, v in dict(name="norte", title="Portón norte", wall="otra", inside="interior").items():
            admin.fill(f"#device [name={k}]", v)
        admin.click("#device [type=submit]")
        admin.get_by_text("Revisá las conexiones", exact=False).wait_for()
        self.assertFalse(admin.locator("[data-act=enable]").count())
        admin.fill("#device [name=wall]", "muro")
        admin.click("#device [type=submit]")
        admin.click("[data-act=enable]")
        admin.wait_for_selector(".tabs")
        example(1, inside=False, wall=True)
        example(2)
        example(3, inside=False)
        admin.click("[data-act=refresh]")
        admin.wait_for_selector(".selected[data-row='2']")
        self.assertIn("#2", admin.inner_text(".identifier"))
        admin.click("[data-row='3']")
        admin.wait_for_selector(".selected[data-row='3']")
        example(4)
        admin.wait_for_selector("[data-row='4']")
        self.assertIn("#3", admin.inner_text(".identifier"))
        op = self.enter(1, 390)
        self.assertFalse(op.locator("[data-route=equipo]").count())
        op.click("[data-row='2']")
        op.click("[data-act=take]")
        op.wait_for_selector("[data-act=close]")
        op.click("[data-act=clip]")
        op.wait_for_selector("video[src^='blob:']")
        op.click("[data-act=dismiss]")
        self.assertFalse(op.locator("video").count())
        op.click("[data-act=label]")
        op.select_option("[name=truth]", "inconclusive")
        op.click("#confirm [type=submit]")
        op.get_by_text("Inconcluso · #2", exact=True).wait_for()
        op.click("[data-act=close]")
        op.select_option("[name=disposition]", "uncertain")
        op.click("#confirm [type=submit]")
        op.get_by_text("Incierto", exact=True).wait_for()
        op.click(".back")
        op.click(".bottom [data-route=eventos]")
        op.select_option("#filter", "closed")
        op.wait_for_selector(".item:only-child")
        self.assertEqual(op.locator(".item").count(), 1)
        audit = self.enter(2, 1024)
        self.assertFalse(audit.locator("[data-act=take], [data-act=clip], [data-act=label]").count())
        audit.click("aside [data-route=piloto]")
        self.assertEqual(audit.locator(".row", has_text="Eventos etiquetados").locator("strong").inner_text(), "1")
        audit.click("aside [data-route=auditoria]")
        audit.get_by_text("Solicitud de grabación", exact=True).wait_for()
        admin.click("aside [data-route=equipo]")
        admin.click("[data-act=account]")
        admin.fill("dialog [name=name]", "Turno2")
        admin.click("dialog [type=submit]")
        admin.wait_for_selector(".secret")
        admin.click("dialog .primary")
        self.assertFalse(admin.locator(".secret").count())
        admin.click("[data-act=revoke][data-id='2']")
        admin.click("#confirm [type=submit]")
        op.wait_for_selector("#login")
        self.assertFalse(op.locator(".item").count())
        admin.click("aside [data-route=sitio]")
        admin.fill("[name=retention_days]", "3")
        admin.click("#site [type=submit]")
        admin.wait_for_selector("dialog[open]")
        admin.click("dialog .actions .quiet")
        for width in (320, 390, 768, 900, 1440):
            admin.set_viewport_size(dict(width=width, height=830))
            self.assertLessEqual(admin.evaluate("document.body.scrollWidth"), width)
        audit.click("aside [data-act=logout]")
        audit.wait_for_selector("#login")
        self.assertEqual(self.errors, [])

    def test_partial_outages_and_handoff(self):
        from aiguard.engine import AnalysisFailure

        with session(True) as db:
            db.execute("INSERT INTO site VALUES(1,'Test','America/Argentina/Buenos_Aires',7)")
            db.execute("INSERT INTO cameras VALUES('norte','Portón','muro','interior',1,?)", (time.time()-1,))
            mark(db, "analysis", "model_unavailable")
        example(1)
        example(2, inside=False)
        with session(True) as db:
            db.execute("UPDATE events SET alert_at=NULL, result='not_climbing' WHERE id=2")
        op = self.enter(1, 1280)
        op.get_by_text("Modelo sin conexión.", exact=False).wait_for()
        with patch.object(local, "clip", side_effect=AnalysisFailure("clip_missing")):
            op.click("[data-act=clip]")
            op.get_by_text("La grabación ya no está disponible.", exact=True).wait_for()
            op.click("dialog [data-act=dismiss]")
        op.click("[data-act=take]")
        op.wait_for_selector("[data-act=release]")
        op.click("[data-act=release]")
        op.click("#confirm [type=submit]")
        op.wait_for_selector("[data-act=take]")
        with patch.object(local, "poll", lambda: None):
            with session(True) as db:
                mark(db, "frigate", "unavailable")
            op.click("[data-act=refresh]")
            op.locator("#warning").get_by_text("Frigate · Sin conexión", exact=False).wait_for()
        op.context.set_offline(True)
        op.click("[data-act=refresh]")
        op.get_by_text("Desconectado", exact=False).wait_for()
        self.assertIn("#1", op.inner_text(".identifier"))
        with session(True) as db:
            mark(db, "analysis", "ok")
            mark(db, "frigate", "ok")
        op.context.set_offline(False)
        op.wait_for_selector("#connection .dot:not(.caution)")
        op.click("aside [data-route=eventos]")
        op.click("[data-row='2']")
        op.wait_for_selector(".reading .selected[data-row='2']")
        op.click("[data-act=label]")
        op.select_option("[name=truth]", "climbing")
        op.click("#confirm [type=submit]")
        op.get_by_text("Ascenso · #2", exact=True).wait_for()
        self.assertFalse(op.locator("[data-act=take]").count())
        self.assertEqual(self.errors, [])
