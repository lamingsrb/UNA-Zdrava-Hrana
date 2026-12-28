"""Bez mreže i bez pravih podataka: python3 -m unittest discover -s posrednik."""
import base64
import io
import json
import os
import sys
import tempfile
import urllib.error
from datetime import datetime
from unittest import TestCase, main

sys.path.insert(0, os.path.dirname(__file__))
from posrednik import BELGRADE, Bridge, load_config, movement  # noqa: E402
from wsp import Wsp, WspError, key, latin, split_number, valid_number  # noqa: E402

CONFIG = {"environment": "test", "username": "qa", "password": "secret", "brand": "QA", "warehouse": "QA"}
HARD = {"IdNaselje": 100001, "Naselje": "BEOGRAD", "IdUlica": 1186, "Ulica": "TAKOVSKA", "Pak": "135403", "Posta": "11120 BEOGRAD 35"}
SOFT = {"IdNaselje": 0, "Naselje": "Novi Beograd", "IdUlica": 0, "Ulica": "Takovska", "Pak": "X11070", "Posta": "11070"}
NUMBER, OTHER = "PJ700231493RS", "PJ700231502RS"
ADDRESS = {"IdNaselje": 1, "Naselje": "BEOGRAD", "IdUlica": 2, "Ulica": "TAKOVSKA", "Broj": "2", "Podbroj": "", "Stan": "4",
           "PostanskiBroj": "11120", "Pak": "135403", "posta": "11120 BEOGRAD 35"}


def job(**more):
    return {"id": "11111111-1111-4111-8111-111111111111", "externalId": "UNA-9001", "reference": "UNA-9001",
            "transactionId": "00000000-0000-4000-8000-000000000001", "recipient": "Петар Петровић", "phone": "+381 64/123-4567",
            "city": "Beograd", "street": "Takovska", "number": "2/4", "extra": "interfon 4", "postal": "11000",
            "weightGrams": 300, "codPara": 250000, "goodsPara": 200000, "content": "Roba", "courierPickup": False,
            "account": "160-123456-78", "paymentCode": "189", "payer": "PRG", "note": "", "date": "2026-12-25",
            "sender": {"name": "QA PRODAVNICA SA VEOMA DUGIM NAZIVOM FIRME", "phone": "0600000000", "contact": "QA",
                       "city": "Beograd", "street": "Takovska", "number": "2", "postal": "11000"}} | more


class Post:
    """Poštin servis: odgovori redom; izuzetak znači prekinutu vezu."""

    def __init__(self, *answers):
        self.answers, self.sent = list(answers), []

    def open(self, request, timeout):
        envelope = json.loads(request.data)
        self.sent.append((envelope["IdVrstaTranskacije"], json.loads(envelope["StrIn"]), envelope["IdTransakcija"]))
        answer = self.answers.pop(0)
        if isinstance(answer, Exception):
            raise answer
        result, out, message = answer
        return io.BytesIO(json.dumps({"Rezultat": result, "StrOut": json.dumps(out),
                                      "StrRezultat": json.dumps({"PorukaKorisnik": message})}).encode())


class FakeApp:
    def __init__(self, go=True, **work):
        self.go, self.calls = go, []
        self.jobs = {"shipment": None, "addresses": [], "track": [], "notices": []} | work

    def call(self, action, **body):
        self.calls.append((action, body))
        return self.jobs if action == "work" else {"go": self.go} if action == "submit" else {}

    def last(self, action):
        return [body for name, body in self.calls if name == action][-1]


class Web:
    """Servisi za obaveštenja: status po adresi."""

    def __init__(self, statuses):
        self.statuses, self.sent = statuses, []

    def open(self, request, timeout):
        self.sent.append(request)
        status = self.statuses.get(request.full_url, 201)
        if isinstance(status, Exception):
            raise status
        if status >= 400:
            raise urllib.error.HTTPError(request.full_url, status, "", {}, None)
        answer = io.BytesIO(b"")
        answer.status = status
        return answer


def answer(result, number=NUMBER, errors=(), manifest=10):
    return result, {"IdManifest": manifest, "Greske": [{"PorukaGreske": e} for e in errors], "Porudzbine": [
        {"Posiljke": [{"PrijemniBroj": number, "PosebneUsluge": "VD,OTK", "Vrednost": 200000, "Postarina": 54700}]}]}, ""


def wsp(*answers):
    server = Post(*answers)
    return Wsp(CONFIG, server, lambda _s: None), server


class WspTest(TestCase):
    def test_text_and_numbers(self):
        self.assertEqual(latin("Његошева Џона"), "Njegoševa Džona")
        self.assertEqual(key("Bul. oslobodjenja"), key("БУЛЕВАР ОСЛОБОЂЕЊА"))
        self.assertTrue(valid_number(NUMBER) and valid_number("PE750151869RS"))
        self.assertFalse(valid_number("PJ700231494RS") or valid_number(None))
        for text, parts in {"12a/4": ("12", "a", "4"), "12": ("12", "", ""), "bb": ("-1", "", ""), "BB": ("-1", "", ""),
                            "101 A": ("101", "A", ""), "7-3": ("7", "", "3")}.items():
            self.assertEqual(split_number(text), parts)

    def test_address(self):
        client, server = wsp((0, {"Adresa": HARD}, ""))
        found = client.resolve("Београд", "Таковска", "2/4", "11000")
        self.assertEqual((found["PostanskiBroj"], found["Pak"], found["Stan"]), ("11120", "135403", "4"))
        self.assertEqual(server.sent[0][1]["Adresa"]["Naselje"], "Beograd")

    def test_unknown_address_with_result_zero_is_searched_by_municipality(self):
        client, server = wsp((0, {"Adresa": SOFT}, ""),
                             (0, {"Naselja": [{"Id": 100001, "Naziv": "BEOGRAD (NOVI BEOGRAD)"}, {"Id": 9, "Naziv": "BEOGRAD (ZEMUN)"}]}, ""),
                             (0, {"Ulice": [{"Id": 1186, "Naziv": "TAKOVSKA"}, {"Id": 7, "Naziv": "TAKOVSKA 2 DEO"}]}, ""),
                             (0, {"Adresa": HARD}, ""))
        self.assertEqual(client.resolve("Novi Beograd", "Takovska", "2", "11070")["IdUlica"], 1186)
        self.assertEqual(server.sent[-1][1]["Adresa"]["IdNaselje"], 100001)

    def test_address_refusals_are_certain_and_explained(self):
        soft, places = (0, {"Adresa": SOFT}, ""), (0, {"Naselja": [{"Id": 1, "Naziv": "NIŠ"}]}, "")
        near = (0, {"Ulice": [{"Id": 1, "Naziv": "KRALJA PETRA PRVOG"}]}, "")
        for answers, text in [((soft, (0, {"Naselja": []}, "")), "nema naselje"),
                              ((soft, places, near, near, near), "KRALJA PETRA PRVOG")]:
            client, _ = wsp(*answers)
            with self.assertRaises(WspError) as caught:
                client.resolve("Nis", "Kralja Petra I", "2", "18000")
            self.assertEqual((caught.exception.code, caught.exception.certain), ("address", True))
            self.assertIn(text, caught.exception.message)

    def test_manifest_rules(self):
        client, _ = wsp()
        body = client.manifest(job(), ADDRESS, ADDRESS)
        parcel = body["Porudzbine"][0]["Posiljke"][0]
        self.assertNotIn("IndGrupnostUrucenja", body["Porudzbine"][0])
        for absent in ("NazivPP", "MestoPreuzimanja"):
            self.assertNotIn(absent, parcel)
        self.assertEqual((parcel["PosebneUsluge"], parcel["NacinPrijema"], parcel["IdRukovanje"], parcel["NacinPlacanja"]),
                         ("VD,OTK", "P", 58, "PRG"))
        self.assertEqual(parcel["OtkupniDokumenti"], [{"Iznos": 250000, "VrstaDokumenta": "N", "TekuciRacun": "160000000012345678",
                                                       "ModelPNB": "00", "PNB": "UNA-9001", "SifraPlacanja": "189"}])
        self.assertEqual((parcel["Primalac"]["Naziv"], parcel["Primalac"]["KontaktTelefon"]), ("Petar Petrović", "0641234567"))
        self.assertEqual(parcel["Primalac"]["Adresa"]["OznakaZemlje"], "RS")
        self.assertNotIn("posta", parcel["Primalac"]["Adresa"])
        self.assertLessEqual(len(parcel["Posiljalac"]["Naziv"]), 35)
        paid = client.manifest(job(codPara=0, courierPickup=True, account="", payer="POF"), ADDRESS, ADDRESS)["Porudzbine"][0]["Posiljke"][0]
        self.assertEqual((paid["PosebneUsluge"], paid["Vrednost"], paid["Otkupnina"], paid["NacinPlacanja"]), ("PNA", 0, 0, "POF"))
        self.assertIn("MestoPreuzimanja", paid)
        self.assertNotIn("OtkupniDokumenti", paid)
        with self.assertRaises(WspError) as caught:
            client.manifest(job(account=""), ADDRESS, ADDRESS)
        self.assertEqual((caught.exception.code, caught.exception.certain), ("payment", True))

    def test_saved(self):
        client, _ = wsp(answer(0))
        saved = client.submit(job(note="Zvati pre dolaska"), ADDRESS, ADDRESS)
        self.assertEqual((saved["tracking"], saved["manifest"]), (NUMBER, "10"))
        self.assertEqual((saved["label"]["recipient"]["street"], saved["label"]["codPara"]), ("TAKOVSKA 2/4", 250000))
        self.assertEqual(saved["label"]["note"], "interfon 4, Zvati pre dolaska")
        self.assertNotIn("secret", json.dumps(saved))

    def test_refusal_is_final_even_though_the_echo_has_a_number(self):
        for text, code in [("NIJE MOGUĆE NAĆI B2B PARTNER BREND", "validation"), ("Tekući račun nije ispravan", "payment"),
                           ("Za određivanje adrese neophodni podaci su Naselje", "address")]:
            client, server = wsp(answer(3, errors=[text]))
            with self.assertRaises(WspError) as caught:
                client.submit(job(), ADDRESS, ADDRESS)
            self.assertEqual((caught.exception.code, caught.exception.certain, len(server.sent)), (code, True, 1))

    def test_lost_answer_is_repeated_with_the_same_identity_and_never_reported_as_failed(self):
        client, server = wsp(TimeoutError(), answer(0))
        self.assertEqual(client.submit(job(), ADDRESS, ADDRESS)["tracking"], NUMBER)
        self.assertEqual({sent[2] for sent in server.sent}, {"00000000-0000-4000-8000-000000000001"})
        self.assertEqual(server.sent[0][1]["ExtIdManifest"], server.sent[1][1]["ExtIdManifest"])
        duplicate = "Već postoji unet manifest sa zadatom EXT referencom. IdManifest je: 77"
        for answers in [(TimeoutError(), TimeoutError()), (TimeoutError(), answer(3, errors=[duplicate])),
                        (answer(3, errors=["ODP greška: ORA-03135"]), answer(3, OTHER, [duplicate]))]:
            client, _ = wsp(*answers)
            with self.assertRaises(WspError) as caught:
                client.submit(job(), ADDRESS, ADDRESS)
            self.assertEqual((caught.exception.code, caught.exception.certain), ("uncertain", False))
        client, server = wsp(answer(3, errors=["ODP greška: ORA-03135"]), answer(3, errors=[duplicate]))
        self.assertEqual(client.submit(job(), ADDRESS, ADDRESS)["manifest"], "77")
        self.assertEqual(server.sent[1][1]["Porudzbine"][0]["Posiljke"][0]["PrijemniBroj"], NUMBER)

    def test_tracking_drops_the_signature(self):
        move = {"PrijemniBroj": NUMBER, "StatusSifra": "UR;", "Potpisnik": "Ime Primaoca", "Retur": None, "Konacno": True,
                "Datum": "24.02.2026 11:00:00"}
        client, _ = wsp((0, {"Posiljke": [{"PrijemniBroj": NUMBER, "Konacno": move}, {"PrijemniBroj": OTHER}]}, ""))
        rows = client.track([NUMBER])
        self.assertEqual(list(rows), [NUMBER])
        self.assertNotIn("Potpisnik", json.dumps(rows))


class BridgeTest(TestCase):
    def test_shipment_outcomes(self):
        address = (0, {"Adresa": HARD}, "")
        # upisana: pošiljalac i primalac provereni, potvrda aplikacije pre slanja
        app = FakeApp()
        client, server = wsp(address, address, answer(0))
        self.assertEqual(Bridge(app, {}, client).shipment(job()), "saved")
        self.assertEqual([name for name, _ in app.calls], ["submit", "shipment"])
        self.assertEqual((app.last("shipment")["tracking"], app.last("shipment")["manifest"]), (NUMBER, "10"))
        # porudžbina promenjena u međuvremenu: Pošti ne ide ništa
        app = FakeApp(go=False)
        client, server = wsp(address, address)
        self.assertEqual(Bridge(app, {}, client).shipment(job()), "zaustavljeno")
        self.assertEqual([t for t, _, _ in server.sent], [9, 9])
        # prekid pre slanja: sigurno nije upisana; prekid posle slanja: proverava čovek
        app = FakeApp()
        client, _ = wsp(address, TimeoutError())
        self.assertEqual(Bridge(app, {}, client).shipment(job()), "failed")
        client, _ = wsp(address, address, TimeoutError(), TimeoutError())
        self.assertEqual(Bridge(app, {}, client).shipment(job()), "review")
        self.assertIsNone(app.last("shipment")["tracking"])
        # odbijena: broj iz odgovora se ne prenosi
        client, _ = wsp(address, address, answer(3, errors=["NIJE MOGUĆE NAĆI B2B PARTNER BREND"]))
        self.assertEqual(Bridge(app, {}, client).shipment(job()), "failed")
        self.assertEqual((app.last("shipment")["tracking"], app.last("shipment")["code"]), (None, "validation"))

    def test_sender_address_is_checked_once(self):
        client, server = wsp((0, {"Adresa": HARD}, ""))
        bridge = Bridge(FakeApp(), {}, client)
        self.assertEqual(bridge.sender(job()["sender"]), bridge.sender(job()["sender"]))
        self.assertEqual(len(server.sent), 1)

    def test_address_check(self):
        app = FakeApp()
        client, _ = wsp((0, {"Adresa": HARD}, ""), TimeoutError(), (0, {"Adresa": SOFT}, ""), (0, {"Naselja": []}, ""))
        bridge = Bridge(app, {}, client)
        order = {"orderId": "o1", "city": "Beograd", "street": "Takovska", "number": "2", "postal": "11000"}
        bridge.address(order)
        self.assertEqual((app.last("address")["ok"], app.last("address")["resolved"]["Pak"]), (True, "135403"))
        bridge.address(order)
        self.assertIsNone(app.last("address")["ok"])  # Pošta ne odgovara: adresa nije proglašena lošom
        self.assertIsNotNone(bridge.post_error)
        bridge.address(order)
        self.assertEqual(app.last("address")["ok"], False)

    def test_movements(self):
        row = {"StatusSifra": "UR;", "Datum": "24.07.2026 11:00:00", "Mesto": "34000 KRAGUJEVAC", "Konacno": True, "Retur": "N", "Privremen": ""}
        self.assertEqual(movement(NUMBER, row), {"number": NUMBER, "code": "UR", "detail": None, "place": "34000 KRAGUJEVAC",
                                                 "at": "2026-07-24T11:00:00+02:00", "final": True, "returned": False})
        self.assertEqual(movement(NUMBER, row | {"Datum": "24.12.2026 11:00:00"})["at"], "2026-12-24T11:00:00+01:00")
        self.assertTrue(movement(NUMBER, row | {"Retur": "D"})["returned"])
        recall = movement(NUMBER, row | {"StatusSifra": "UR;OZ"})
        self.assertEqual((recall["final"], recall["detail"]), (False, "OZ"))
        for bad in ({"Privremen": "*"}, {"Datum": "juče"}, {"StatusSifra": "??"}):
            self.assertIsNone(movement(NUMBER, row | bad))

    def test_push(self):
        good, dead, slow = ("https://fcm.googleapis.com/fcm/send/a", "https://web.push.apple.com/b", "https://updates.push.services.mozilla.com/c")
        web = Web({dead: 410, slow: TimeoutError()})
        app = FakeApp()
        item = lambda name, url: {"subscription": name, "endpoint": url, "headers": {"TTL": "60", "Authorization": "vapid t=x, k=y"},
                                  "body": base64.b64encode(b"sifrovano").decode()}
        notice = {"id": 5, "kind": "nova_porudzbina", "title": "Nova", "body": None, "url": None, "pushes": [
            item("a", good), item("b", dead), item("c", slow), item("d", "https://zlo.example/x"), item("e", "http://fcm.googleapis.com/x")]}
        self.assertTrue(Bridge(app, {}, None, web).notice(notice))
        result = app.last("notice")
        self.assertEqual((result["sent"], result["delivered"], result["gone"], result["failed"]), (True, ["a"], ["b", "d", "e"], ["c"]))
        self.assertEqual([r.full_url for r in web.sent], [good, dead, slow])  # nepoznata adresa se nikad ne poziva
        self.assertEqual((web.sent[0].data, web.sent[0].get_header("Ttl")), (b"sifrovano", "60"))
        self.assertFalse(Bridge(app, {}, None, Web({})).notice({**notice, "pushes": []}))

    def test_heartbeat_and_nightly_cleanup(self):
        app = FakeApp()
        bridge = Bridge(app, {})
        bridge.heartbeat()
        self.assertEqual([s["state"] for s in app.last("heartbeat")["states"]], ["nije_povezano", "nije_povezano", "povezano"])
        for hour in (2, 3, 3, 4):
            bridge.nightly(datetime(2026, 12, 28, hour, 10, tzinfo=BELGRADE))
        self.assertEqual([name for name, _ in app.calls].count("cleanup"), 1)
        self.assertFalse(bridge.work())

    def test_config(self):
        self.assertEqual(load_config(None), {})
        with tempfile.TemporaryDirectory() as folder:
            path = os.path.join(folder, "c.json")
            with open(path, "w", encoding="utf-8") as file:
                json.dump({"posta": {"username": "a", "password": "", "brand": "b", "warehouse": "c"}, "telegram": {"token": "t", "chat": "1"}}, file)
            self.assertEqual(list(load_config(path)), ["telegram"])  # nepotpun nalog Pošte se ne koristi


if __name__ == "__main__":
    main()
