"""Klijent za servis Pošte Srbije (WSP): provera adrese (9, 3, 4), prijava pošiljke (73) i praćenje (64).

Samo standardna biblioteka. Pravila kojih nema u uputstvu potvrđena su na Poštinom testnom serveru:
naziv polja `IdVrstaTranskacije` je Poštin, `Rezultat` 0 kod adrese ne znači da adresa postoji, a odbijena
prijava takođe vraća prijemni broj, koji ne važi. Ime potpisnika sa praćenja se odmah odbacuje.
"""
from __future__ import annotations

import json
import re
import time
import unicodedata
import urllib.request
import uuid

ENDPOINTS = {
    "test": "http://212.62.32.201/WspWebApi/transakcija",
    "production": "https://api.posta.rs/transakcija",
}
SETTLEMENT, STREET, AVAILABILITY, TRACKING, MANIFEST = 3, 4, 9, 64, 73
SERVICE, SERVICE_NAME = 58, "Danas za sutra do 19h"
NAME_MAX = 35
TRANSIENT = ("ora-", "odp gres", "timeout", "timed out", "connection", "nedostupan", "nije dostupan", "pokusajte")


class WspError(Exception):
    """certain=True: Pošta sigurno nije upisala pošiljku. manifest je popunjen kad je upis ipak prošao."""

    def __init__(self, code: str, message: str = "", certain: bool = True, manifest: str | None = None):
        super().__init__(code)
        self.code, self.certain, self.manifest = code, certain, manifest
        self.message = re.sub(r"\s+", " ", message or "").strip()[:300]


_CYRILLIC = dict(zip("абвгдђежзијклљмнњопрстћуфхцчџш",
                     ["a", "b", "v", "g", "d", "đ", "e", "ž", "z", "i", "j", "k", "l", "lj", "m", "n", "nj", "o", "p",
                      "r", "s", "t", "ć", "u", "f", "h", "c", "č", "dž", "š"]))


def latin(value: str) -> str:
    """Pošta ne prima ćirilicu u adresama."""
    out = []
    for char in str(value or ""):
        found = _CYRILLIC.get(char.lower())
        out.append(char if found is None else found if char.islower() else found[0].upper() + found[1:])
    return re.sub(r"\s+", " ", "".join(out)).strip()


def key(value: str) -> str:
    """Oblik za poređenje: bez kvačica, đ kao dj, uobičajene skraćenice raspisane."""
    text = latin(value).lower().replace("đ", "dj")
    text = "".join(c for c in unicodedata.normalize("NFD", text) if not unicodedata.combining(c))
    text = re.sub(r"[^a-z0-9]+", " ", text).strip()
    return re.sub(r"^bul(?:ev)? ", "bulevar ", text)


def valid_number(value) -> bool:
    """Prijemni broj po UPU S10, izdat u Srbiji, sa ispravnom kontrolnom cifrom."""
    match = re.fullmatch(r"[A-Z]{2}(\d{8})(\d)RS", str(value or ""))
    if not match:
        return False
    check = 11 - sum(int(d) * w for d, w in zip(match[1], (8, 6, 4, 2, 3, 5, 9, 7))) % 11
    return {10: 0, 11: 5}.get(check, check) == int(match[2])


def split_number(value: str) -> tuple[str, str, str]:
    """„12a/4“ -> broj, podbroj, stan; „bb“ -> -1 (tako Pošta označava ulicu bez broja)."""
    text = latin(value).replace(" ", "")
    if not text or text.lower() in ("bb", "b.b.", "b.b"):
        return "-1", "", ""
    match = re.fullmatch(r"(\d+)([A-Za-z]{0,3})(?:[/-](\w+))?", text)
    return (match[1], match[2], match[3] or "") if match else (text, "", "")


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):  # lozinka je u telu zahteva
        return None


class Wsp:
    """config: environment, username, password, brand, warehouse."""

    def __init__(self, config: dict, opener=None, sleep=time.sleep):
        self.config, self.sleep = config, sleep
        self.url = ENDPOINTS[config["environment"]]
        self.opener = opener or urllib.request.build_opener(_NoRedirect())

    def call(self, transaction: int, body: dict, transaction_id: str | None = None, timeout: int = 15):
        client = {"Username": self.config["username"], "Password": self.config["password"], "Jezik": "LAT",
                  "IdTipUredjaja": 2, "NazivUredjaja": "UNA"}
        payload = {"StrKlijent": json.dumps(client), "Servis": 101, "IdVrstaTranskacije": transaction,
                   "TipSerijalizacije": 2, "IdTransakcija": transaction_id or str(uuid.uuid4()),
                   "StrIn": json.dumps(body)}
        request = urllib.request.Request(self.url, json.dumps(payload).encode(),
                                         {"Content-Type": "application/json"}, method="POST")
        try:
            with self.opener.open(request, timeout=timeout) as response:
                answer = json.loads(response.read(8_000_000).decode("utf-8"))
            result = answer["Rezultat"]
            out = json.loads(answer.get("StrOut") or "{}") or {}
            note = json.loads(answer.get("StrRezultat") or "{}") or {}
            if type(result) is not int or not isinstance(out, dict) or not isinstance(note, dict):
                raise ValueError
        except (OSError, ValueError, KeyError, TypeError) as error:
            raise WspError("uncertain", "Pošta trenutno ne odgovara.", certain=False) from error
        return result, out, str(note.get("PorukaKorisnik") or note.get("Poruka") or "")

    # ---------------------------------------------------------------- adrese

    def _check(self, role: int, address: dict):
        base = dict(IdNaselje=0, Naselje="", IdUlica=0, Ulica="", Broj="", Podbroj="", Sprat="", Stan="",
                    Pak="", Posta="", Vrsta="S")
        result, out, message = self.call(AVAILABILITY, {"TipAdrese": role, "IdRukovanje": SERVICE,
                                                        "Adresa": base | address, "Datum": ""})
        if result == 2:
            raise WspError("uncertain", message, certain=False)
        found = out.get("Adresa") or {}
        # nepoznata adresa takođe vraća 0, ali sa nulama umesto oznaka i PAK-om koji počinje sa X
        hard = result == 0 and found.get("IdNaselje") and found.get("IdUlica") and \
            re.fullmatch(r"\d{6}", str(found.get("Pak") or ""))
        return (found if hard else None), message

    def resolve(self, city: str, street: str, number: str, postal: str, role: int = 2) -> dict:
        city, street = latin(city), latin(street)
        house, sub, flat = split_number(number)
        rest = {"Broj": house, "Podbroj": sub, "Stan": flat}
        found, message = self._check(role, {"Naselje": city, "Ulica": street, "Posta": postal} | rest)
        if not found:
            found, message = self._search(role, city, street, rest, message)
        office = str(found.get("Posta") or "")
        if not re.match(r"\d{5}\b", office):
            raise WspError("address", "Pošta nije vratila poštanski broj za ovu adresu.")
        return {"IdNaselje": found["IdNaselje"], "Naselje": found["Naselje"], "IdUlica": found["IdUlica"],
                "Ulica": found["Ulica"], "Broj": house, "Podbroj": sub, "Stan": flat,
                "PostanskiBroj": office[:5], "Pak": found["Pak"], "posta": office}

    def _search(self, role, city, street, rest, message):
        _, out, _ = self.call(SETTLEMENT, {"Naziv": city, "BrojSlogova": 50, "NacinSortiranja": 0})
        places = {}
        for row in out.get("Naselja") or []:
            name = str(row.get("Naziv") or "")
            # „BEOGRAD (NOVI BEOGRAD)“ je naselje Beograd, traženo po opštini
            inner = re.search(r"\((.+)\)", name)
            if key(city) in (key(re.sub(r"\(.*", "", name)), key(inner[1]) if inner else ""):
                places.setdefault(row["Id"], name)
        if not places:
            raise WspError("address", f"Pošta nema naselje „{city}“ u adresaru.")
        streets = []
        words = sorted(key(street).split(), key=len, reverse=True)
        for place in list(places)[:4]:
            for term in dict.fromkeys([street, *words[:1], *[w[:5] for w in words[:1]]]):
                _, out, _ = self.call(STREET, {"IdNaselje": place, "Naziv": term, "BrojSlogova": 50, "NacinSortiranja": 0})
                rows = [(place, r["Id"], str(r.get("Naziv") or "")) for r in out.get("Ulice") or []]
                streets += [r for r in rows if r not in streets]
                if any(key(r[2]) == key(street) for r in rows):
                    break
        exact = [r for r in streets if key(r[2]) == key(street)]
        if len(exact) == 1:
            found, message = self._check(role, {"IdNaselje": exact[0][0], "IdUlica": exact[0][1]} | rest)
            if found:
                return found, message
            raise WspError("address", message or "Pošta nije prepoznala kućni broj na ovoj ulici.")
        if exact:
            raise WspError("address", "Postoji više mesta sa istom ulicom. Upišite tačno naselje.")
        wanted = set(key(street).split())
        near = [r[2] for r in streets if wanted & set(key(r[2]).split())]
        raise WspError("address", f"Pošta nema ulicu „{street}“." +
                       (" Slične su: " + ", ".join(dict.fromkeys(near[:4])) + "." if near else ""))

    # ---------------------------------------------------------------- pošiljka

    def manifest(self, job: dict, recipient: dict, sender: dict, number: str = "") -> dict:
        cod, courier = job["codPara"], job["courierPickup"]
        shop = job["sender"]
        mine = _party({"Vrsta": "P", "Naziv": latin(shop["name"])[:NAME_MAX].strip()}, shop["phone"], sender, shop["contact"])
        name = latin(job["recipient"])
        first, _, last = name.partition(" ")
        parcel = {
            "Rbr": "1", "PrijemniBroj": number, "ImaPrijemniBrojDN": "D" if number else "N",
            "ExtBrend": self.config["brand"], "ExtMagacin": self.config["warehouse"], "ExtReferenca": job["externalId"],
            "NacinPrijema": "K" if courier else "P", "IdRukovanje": SERVICE, "NacinPlacanja": job["payer"],
            "Posiljalac": mine, "MestoVracanja": mine,
            "Primalac": _party({"Vrsta": "F", "Naziv": name[:NAME_MAX].strip(), "Ime": first[:NAME_MAX],
                                "Prezime": (last or first)[:NAME_MAX].strip()}, job["phone"], recipient),
            "Masa": job["weightGrams"], "Vrednost": (job["goodsPara"] or cod) if cod else 0, "VrednostDTS": 0,
            "Otkupnina": cod, "Sadrzaj": latin(job["content"]), "Artikli": [],
            "PosebneUsluge": ",".join((["PNA"] if courier else []) + (["VD", "OTK"] if cod else [])), "Postarina": 0,
        }
        if courier:
            parcel["MestoPreuzimanja"] = mine
        if cod:
            account = re.fullmatch(r"(\d{3})-(\d{1,13})-(\d{2})", job["account"])
            if not account:
                raise WspError("payment", "Račun za otkupninu nije upisan ili nije ispravan.")
            parcel["OtkupniDokumenti"] = [{
                "Iznos": cod, "VrstaDokumenta": "N", "TekuciRacun": account[1] + account[2].zfill(13) + account[3],
                "ModelPNB": "00", "PNB": job["reference"], "SifraPlacanja": job["paymentCode"]}]
        # IndGrupnostUrucenja i NazivPP se ne šalju: Pošta ih čita iz ugovora i odbija poslate
        return {"ExtIdManifest": job["externalId"], "IdTipPosiljke": 1, "Porudzbine": [{
            "ExtIdPorudzbinaKupca": "kupac-" + job["externalId"], "ExtIdPorudzbina": job["externalId"],
            "Posiljke": [parcel]}]}

    def submit(self, job: dict, recipient: dict, sender: dict, attempts: int = 2) -> dict:
        """Svaki pokušaj nosi iste dve oznake, jer Pošta može da upiše pošiljku i kad se odgovor izgubi."""
        number, last = "", None
        for attempt in range(attempts):
            if attempt:
                self.sleep(4)
            try:
                result, out, message = self.call(MANIFEST, self.manifest(job, recipient, sender, number),
                                                 job["transactionId"], timeout=20)
            except WspError as error:
                if error.certain:
                    raise
                last = error
                continue
            parcel = _parcel(out)
            answered = parcel.get("PrijemniBroj")
            reasons = [str(e.get("PorukaGreske") or "").strip() for e in out.get("Greske") or [] if isinstance(e, dict)]
            if result == 0 and valid_number(answered):
                return _saved(job, out.get("IdManifest"), parcel, recipient, sender)
            held = next((m for r in reasons if (m := re.search(r"postoji unet manifest.*?IdManifest\s+je:\s*(\d+)", r, re.I))), None)
            if held:
                # prvi pokušaj je upisan; broj je dokazan samo ako Pošta ponovi onaj koji nam je tada dala
                if number and answered == number and valid_number(number):
                    return _saved(job, int(held[1]), parcel, recipient, sender)
                raise WspError("uncertain", f"Pošta je već primila ovu pošiljku (manifest {held[1]}), a broj nije stigao.",
                               False, held[1])
            text = " ".join(reasons) or message
            if result in (0, 2) or any(m in key(text) or m in text.lower() for m in TRANSIENT) or not text:
                number = answered if valid_number(answered) else number
                last = WspError("uncertain", text, certain=False)
                continue
            # broj koji ovde stigne samo je ponovljen ulaz: ništa nije upisano pod njim
            raise WspError(_code(text), text)
        raise last or WspError("uncertain", certain=False)

    # ---------------------------------------------------------------- praćenje

    def track(self, numbers: list[str]) -> dict:
        result, out, _ = self.call(TRACKING, {"EksterniBroj": "", "UkljucitiPrivremeneStatuse": "",
                                              "Posiljke": numbers}, timeout=30)
        if result != 0:
            raise WspError("uncertain", certain=False)
        rows = {}
        for row in out.get("Posiljke") or []:
            number = row.get("PrijemniBroj")
            if number in numbers and number not in rows:
                rows[number] = [m for m in (_movement(row.get(name)) for name in ("Prijem", "UrucenjePrimaocu", "Konacno")) if m]
        return rows


def _party(base, phone, address, contact=""):
    wire = {k: v for k, v in address.items() if k != "posta" and v != ""} | {"OznakaZemlje": "RS"}
    party = base | {"KontaktTelefon": re.sub(r"^\+?381", "0", re.sub(r"[^\d+]", "", phone)), "Adresa": wire}
    return party | ({"KontaktOsoba": latin(contact)[:NAME_MAX]} if contact else {})


def _movement(row):
    """Bez imena potpisnika: to je lični podatak i ne treba nam."""
    if not isinstance(row, dict):
        return None
    return {k: row.get(k) for k in ("Status", "Mesto", "Datum", "StatusSifra", "Konacno", "Retur", "Privremen")}


def _parcel(out):
    try:
        return out["Porudzbine"][0]["Posiljke"][0] or {}
    except (KeyError, IndexError, TypeError):
        return {}


def _printed(address):
    number = "BB" if address["Broj"] == "-1" else address["Broj"]
    street = f"{address['Ulica']} {number}{address['Podbroj']}" + (f"/{address['Stan']}" if address["Stan"] else "")
    return {"street": street, "city": address["Naselje"], "office": address["posta"], "pak": address["Pak"]}


def _saved(job, manifest, parcel, recipient, sender):
    cod, shop = job["codPara"], job["sender"]
    note = ", ".join(part for part in (job["extra"], job["note"]) if part)
    return {"tracking": parcel["PrijemniBroj"], "manifest": str(manifest or ""), "label": {
        "number": parcel["PrijemniBroj"], "reference": job["reference"], "service": SERVICE_NAME,
        "sender": {"name": shop["name"], "phone": shop["phone"], "contact": shop["contact"], **_printed(sender)},
        "recipient": {"name": latin(job["recipient"]), "phone": job["phone"], "contact": "", **_printed(recipient)},
        "services": [s for s in str(parcel.get("PosebneUsluge") or "").split(",") if s],
        "weightGrams": job["weightGrams"], "valuePara": int(parcel.get("Vrednost") or 0), "codPara": cod,
        "account": job["account"] if cod else "", "paymentCode": job["paymentCode"] if cod else "",
        "model": "00" if cod else "", "paymentReference": job["reference"] if cod else "",
        "content": job["content"], "payer": job["payer"], "postagePara": int(parcel.get("Postarina") or 0),
        "note": note[:200], "date": job["date"]}}


def _code(text):
    text = key(text)
    if re.search(r"racun|model|poziv|dok 1|otkup|nacin placanja", text):
        return "payment"
    return "address" if re.search(r"adres|naselj|ulic|preuziman", text) else "validation"
