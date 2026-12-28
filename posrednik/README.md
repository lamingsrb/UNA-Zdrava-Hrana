# Posrednik

Mali servis pored prodavnice koji jedini ima izlaz na internet. Pita aplikaciju ima li posla
(`POST /api/interno/posrednik`), obavi ga i vrati ishod:

- **Pošta Srbije (WSP)**: provera adrese, prijava pošiljke, praćenje paketa;
- **obaveštenja na telefon** (Web Push), a po želji i Telegram.

Aplikacija i baza nemaju izlaz na internet, posrednik nema pristup bazi, a lozinka za Poštu postoji samo u
njegovom privatnom fajlu na serveru (`CONFIG_FILE`, vidi zaglavlje `posrednik.py`). Bez tog fajla rade samo
obaveštenja, a slanje je ručno.

Samo standardna Python biblioteka (3.12). Provera bez mreže:

```bash
python3 -m unittest discover -s posrednik -v
```

Na Poštin testni server (`"environment": "test"`, bez HTTPS-a) idu isključivo izmišljeni podaci.
