import os
import socket
import sqlite3
import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path

import httpx


class Runtime(unittest.TestCase):
    def test_cli_and_real_server_restart(self):
        with tempfile.TemporaryDirectory() as folder:
            env = dict(os.environ, AIGUARD_DB=str(Path(folder) / "test.db"))

            def cli(*args):
                return subprocess.check_output([sys.executable, "-m", "aiguard.db", *args],
                                               env=env, text=True).strip()

            def auth(token):
                return {"Authorization": "Bearer " + token}

            def server():
                with socket.socket() as s:
                    s.bind(("127.0.0.1", 0))
                    port = s.getsockname()[1]
                proc = subprocess.Popen([sys.executable, "-m", "uvicorn", "aiguard.api:app",
                                         "--host", "127.0.0.1", "--port", str(port), "--log-level", "error"],
                                        env=env)
                self.addCleanup(stop, proc)
                client = httpx.Client(base_url=f"http://127.0.0.1:{port}", trust_env=False)
                self.addCleanup(client.close)
                for _ in range(100):
                    try:
                        if client.get("/health").status_code == 200:
                            return proc, client
                    except httpx.ConnectError:
                        time.sleep(.05)
                self.fail("Uvicorn did not start")

            def stop(proc):
                if proc.poll() is None:
                    proc.terminate()
                    proc.wait(timeout=10)

            key = cli("bootstrap")
            proc, client = server()
            self.assertIn("/v1/checks", client.get("/openapi.json").json()["paths"])
            self.assertEqual(client.put("/v1/site", json={"name": "Pilot"}, headers=auth(key)).status_code, 200)
            self.assertEqual(client.get("/v1/status", headers=auth(key)).json()["enabled_cameras"], 0)
            backup = Path(folder) / "backup.db"
            cli("backup", "--out", str(backup))
            with sqlite3.connect(backup) as db:
                self.assertEqual(db.execute("SELECT name FROM site").fetchone()[0], "Pilot")
            db.close()
            stop(proc)
            new_key = cli("rotate-admin")
            _, client = server()
            self.assertEqual(client.get("/v1/me", headers=auth(key)).status_code, 401)
            self.assertEqual(client.get("/v1/site", headers=auth(new_key)).json()["name"], "Pilot")
