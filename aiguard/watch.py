"""Read-only, local alert console for the pilot, before the web client exists."""
import getpass
import time
from datetime import datetime

import httpx


def main():
    key = getpass.getpass("Clave de operador: ")
    seen = set()
    offline = False
    last_warning = None
    with httpx.Client(base_url="http://127.0.0.1:8080/v1/", trust_env=False,
                      headers={"Authorization": "Bearer " + key}) as client:
        while True:
            try:
                rows = []
                params = {"state": "open", "limit": 100}
                while True:
                    resp = client.get("events", params=params)
                    if resp.status_code in (401, 403):
                        raise SystemExit("Clave inválida o revocada")
                    batch = resp.raise_for_status().json()
                    rows.extend(batch)
                    if len(batch) < 100:
                        break
                    params["before"] = batch[-1]["id"]
                status = client.get("status").raise_for_status().json()
                services = {x["service"]: x for x in status["services"]}
                warning = []
                if not status["enabled_cameras"]:
                    warning.append("Sin cámaras habilitadas")
                else:
                    for name, maximum in (("frigate", 20), ("worker", 240)):
                        service = services.get(name)
                        if not service or status["time"] - service["checked"] > maximum:
                            warning.append(name + " sin actualización")
                        elif service["state"] != "ok":
                            warning.append(name + " " + service["state"])
                analysis = services.get("analysis")
                if analysis and analysis["state"] != "ok":
                    warning.append("Último análisis " + analysis["state"])
                if offline:
                    print("Conexión recuperada")
                offline = False
                current = set()
                for row in reversed(rows):
                    fingerprint = (row["id"], row["inside"], row["result"])
                    current.add(fingerprint)
                    if fingerprint not in seen:
                        when = datetime.fromtimestamp(row["started"]).isoformat(timespec="seconds")
                        print(f"\a{when} #{row['id']} {row['camera']}",
                              "Interior" if row["inside"] else "Muro", row["result"] or "", flush=True)
                if current != seen or warning != last_warning:
                    print(f"{len(rows)} sin tomar.", " · ".join(warning), flush=True)
                seen = current
                last_warning = warning
            except (httpx.HTTPError, ValueError):
                if not offline:
                    print("Sin conexión con AIGuard. Revisá la operación manual.", flush=True)
                offline = True
            time.sleep(3)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        pass
