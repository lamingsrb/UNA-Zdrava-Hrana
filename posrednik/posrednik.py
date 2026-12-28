"""Posrednik: jedini deo prodavnice koji razgovara sa spoljnim servisima (Pošta, obaveštenja na telefon).

Aplikacija i baza nemaju izlaz na internet. Posrednik na svakih nekoliko sekundi pita aplikaciju ima li
posla, obavi ga napolju i vrati ishod. Nema pristup bazi, a aplikacija nema lozinku za Poštu.

Okruženje:
  APP_URL        unutrašnja adresa aplikacije, npr. http://app:3000
  BRIDGE_SECRET  zajednička tajna sa aplikacijom (najmanje 32 znaka)
  CONFIG_FILE    privatan JSON sa pristupima; bez njega rade samo obaveštenja na telefon
                 {"posta": {"environment": "production", "username": "", "password": "", "brand": "", "warehouse": ""},
                  "telegram": {"token": "", "chat": ""}}

U dnevnik idu samo šifre i brojevi porudžbina, nikad podaci kupaca ni odgovori servisa.
"""
from __future__ import annotations

import base64
import json
import os
import re
import signal
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

from wsp import Wsp, WspError

BELGRADE = ZoneInfo("Europe/Belgrade")
PUSH_HOSTS = re.compile(r"(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.push\.apple\.com"
                        r"|[a-z0-9-]+\.notify\.windows\.com)")
WORK_EVERY, HEARTBEAT_EVERY = 15, 60


def log(message: str) -> None:
    print(f"{datetime.now(timezone.utc):%Y-%m-%dT%H:%M:%SZ} {message}", flush=True)


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


class App:
    """Unutrašnja ruta prodavnice."""

    def __init__(self, url: str, secret: str, opener=None):
        self.url, self.secret = url.rstrip("/") + "/api/interno/posrednik", secret
        self.opener = opener or urllib.request.build_opener(_NoRedirect())

    def call(self, action: str, **body):
        request = urllib.request.Request(self.url, json.dumps({"action": action, **body}).encode(), {
            "Content-Type": "application/json", "Authorization": f"Bearer {self.secret}"}, method="POST")
        with self.opener.open(request, timeout=30) as response:
            answer = json.loads(response.read(8_000_000).decode("utf-8"))
        if not answer.get("ok"):
            raise OSError("aplikacija je odbila zahtev")
        return answer.get("data") or {}


def load_config(path: str | None) -> dict:
    """Prazan ili nedostupan fajl nije greška: Pošta tada nije povezana."""
    if not path or not os.path.exists(path):
        return {}
    with open(path, encoding="utf-8") as file:
        config = json.load(file)
    out = {}
    post = config.get("posta") or {}
    if all(post.get(name) for name in ("username", "password", "brand", "warehouse")):
        out["posta"] = {**post, "environment": post.get("environment") or "production"}
    telegram = config.get("telegram") or {}
    if telegram.get("token") and telegram.get("chat"):
        out["telegram"] = telegram
    return out


def movement(number: str, row: dict) -> dict | None:
    """Poštino kretanje u naš oblik. Privremeni statusi se preskaču."""
    match = re.fullmatch(r"([A-Z]{2})(?:;([A-Z]{2})?)?", str(row.get("StatusSifra") or ""))
    if not match or row.get("Privremen"):
        return None
    try:
        at = datetime.strptime(str(row.get("Datum") or ""), "%d.%m.%Y %H:%M:%S").replace(tzinfo=BELGRADE)
    except ValueError:
        return None
    code, detail = match[1], match[2]
    return {"number": number, "code": code, "detail": detail, "place": (str(row.get("Mesto") or "")[:80] or None),
            # „UR;OZ“ je opoziv pošiljaoca, a ne uručenje, pa ne menja porudžbinu
            "at": at.isoformat(), "final": row.get("Konacno") is True and code == "UR" and not detail,
            "returned": row.get("Retur") == "D"}


class Bridge:
    def __init__(self, app: App, config: dict, wsp: Wsp | None = None, opener=None):
        self.app, self.config = app, config
        self.wsp = wsp or (Wsp(config["posta"]) if "posta" in config else None)
        self.opener = opener or urllib.request.build_opener(_NoRedirect())
        self.post_error: str | None = None
        self.senders: dict[tuple, dict] = {}
        self.cleaned = ""

    # ---------------------------------------------------------------- Pošta

    def sender(self, shop: dict) -> dict:
        """Adresa radnje se proverava jednom, pa se pamti dok se ne promeni."""
        ident = (shop["city"], shop["street"], shop["number"], shop["postal"])
        if ident not in self.senders:
            try:
                self.senders[ident] = self.wsp.resolve(*ident, role=1)
            except WspError as error:
                if error.certain:
                    raise WspError("address", f"Adresa radnje: {error.message}") from error
                raise
        return self.senders[ident]

    def shipment(self, job: dict) -> str:
        outcome = {"id": job["id"], "outcome": "failed", "tracking": None, "manifest": None, "label": None,
                   "code": None, "message": None}
        sent = False
        try:
            sender = self.sender(job["sender"])
            recipient = self.wsp.resolve(job["city"], job["street"], job["number"], job["postal"])
            if not self.app.call("submit", id=job["id"]).get("go"):
                return "zaustavljeno"
            sent = True
            saved = self.wsp.submit(job, recipient, sender)
            outcome.update(outcome="saved", tracking=saved["tracking"], manifest=saved["manifest"] or None, label=saved["label"])
            self.post_error = None
        except WspError as error:
            # pre slanja je ishod uvek poznat; posle slanja nejasan odgovor čeka proveru čoveka
            unsure = sent and not error.certain
            outcome.update(outcome="review" if unsure else "failed", code=error.code, manifest=error.manifest,
                           message=error.message or "Pošta nije objasnila razlog.")
            if not error.certain:
                self.post_error = error.message or "Pošta trenutno ne odgovara."
        self.app.call("shipment", **outcome)
        return outcome["outcome"]

    def address(self, job: dict) -> None:
        ok, message, resolved = None, None, None
        try:
            found = self.wsp.resolve(job["city"], job["street"], job["number"], job["postal"])
            ok, self.post_error = True, None
            resolved = {name: found[name] for name in ("IdNaselje", "Naselje", "IdUlica", "Ulica", "PostanskiBroj", "Pak")}
        except WspError as error:
            ok, message = (False if error.certain else None), error.message or None
            if not error.certain:
                self.post_error = message or "Pošta trenutno ne odgovara."
        self.app.call("address", orderId=job["orderId"], ok=ok, message=message, resolved=resolved)

    def track(self, numbers: list[str]) -> None:
        try:
            rows = self.wsp.track(numbers)
        except WspError as error:
            self.post_error = error.message or "Pošta trenutno ne odgovara."
            return
        self.post_error = None
        moves = [m for number, items in rows.items() for m in (movement(number, item) for item in items) if m]
        self.app.call("movements", numbers=numbers, movements=moves)

    # ---------------------------------------------------------------- obaveštenja

    def push(self, item: dict) -> str:
        target = urllib.parse.urlsplit(item["endpoint"])
        if target.scheme != "https" or not PUSH_HOSTS.fullmatch(target.hostname or "") or target.port not in (None, 443):
            return "gone"
        request = urllib.request.Request(item["endpoint"], base64.b64decode(item["body"]), item["headers"], method="POST")
        try:
            with self.opener.open(request, timeout=15) as response:
                return "delivered" if 200 <= response.status < 300 else "failed"
        except urllib.error.HTTPError as error:
            return "gone" if error.code in (404, 410) else "failed"
        except OSError:
            return "failed"

    def telegram(self, notice: dict) -> bool:
        settings = self.config.get("telegram")
        if not settings:
            return False
        text = "\n".join(part for part in (notice["title"], notice["body"]) if part)
        request = urllib.request.Request(f"https://api.telegram.org/bot{settings['token']}/sendMessage",
                                         json.dumps({"chat_id": settings["chat"], "text": text}).encode(),
                                         {"Content-Type": "application/json"}, method="POST")
        try:
            with self.opener.open(request, timeout=15) as response:
                return response.status == 200
        except OSError:
            # adresa sadrži token, pa se greška ne ispisuje
            return False

    def notice(self, notice: dict) -> bool:
        results: dict[str, list[str]] = {"delivered": [], "gone": [], "failed": []}
        for item in notice["pushes"]:
            results[self.push(item)].append(item["subscription"])
        sent = self.telegram(notice) if notice["kind"] != "proba" else False
        sent = sent or bool(results["delivered"])
        self.app.call("notice", id=notice["id"], sent=sent, error=None if sent else "nijedan uređaj nije primio poruku", **results)
        return sent

    # ---------------------------------------------------------------- krug

    def work(self) -> bool:
        """Jedan krug; True ako je bilo pošiljke, pa odmah sledi novi krug."""
        jobs = self.app.call("work", post=self.wsp is not None, telegram="telegram" in self.config)
        for notice in jobs["notices"]:
            sent = self.notice(notice)
            log(f"obavestenje {notice['id']} {notice['kind']} {'poslato' if sent else 'nije poslato'}")
        shipment = jobs["shipment"]
        if shipment:
            log(f"posiljka {shipment['externalId']} {self.shipment(shipment)}")
        for job in jobs["addresses"]:
            self.address(job)
        if jobs["track"]:
            self.track(jobs["track"])
        return bool(shipment)

    def heartbeat(self) -> None:
        if self.wsp is None:
            post = {"state": "nije_povezano", "message": "Pristupni podaci Pošte još nisu upisani na serveru."}
        elif self.post_error:
            post = {"state": "greska", "message": self.post_error[:300]}
        else:
            post = {"state": "povezano", "message": None}
        notices = {"state": "povezano", "message": "Telegram"} if "telegram" in self.config else \
            {"state": "nije_povezano", "message": None}
        self.app.call("heartbeat", states=[{"name": "posta", **post}, {"name": "obavestenja", **notices},
                                           {"name": "posrednik", "state": "povezano", "message": None}])

    def nightly(self, now: datetime) -> None:
        day = f"{now:%Y-%m-%d}"
        if now.hour == 3 and self.cleaned != day:
            self.app.call("cleanup")
            self.cleaned = day


def main() -> int:
    secret = os.environ.get("BRIDGE_SECRET", "")
    if len(secret) < 32:
        log("BRIDGE_SECRET nije podešen")
        return 2
    try:
        config = load_config(os.environ.get("CONFIG_FILE"))
    except (OSError, ValueError):
        log("CONFIG_FILE nije ispravan JSON; radim bez Pošte")
        config = {}
    bridge = Bridge(App(os.environ.get("APP_URL", "http://app:3000"), secret), config)
    stop = []
    signal.signal(signal.SIGTERM, lambda *_: stop.append(True))
    log(f"start: posta={'da' if bridge.wsp else 'ne'} telegram={'da' if 'telegram' in config else 'ne'}")
    beat, quiet = 0.0, 0
    while not stop:
        busy = False
        try:
            if time.monotonic() - beat >= HEARTBEAT_EVERY:
                bridge.heartbeat()
                beat = time.monotonic()
            busy = bridge.work()
            bridge.nightly(datetime.now(BELGRADE))
            quiet = 0
        except (OSError, ValueError, KeyError) as error:
            quiet += 1
            if quiet in (1, 20):
                log(f"aplikacija se ne javlja ({type(error).__name__})")
        for _ in range(1 if busy else WORK_EVERY):
            if stop:
                break
            time.sleep(1)
    log("kraj")
    return 0


if __name__ == "__main__":
    sys.exit(main())
