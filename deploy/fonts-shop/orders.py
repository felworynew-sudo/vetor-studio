"""Durable order store. JSON is read only on the first successful import."""
import json
import sqlite3
import time
from datetime import datetime, timezone
from contextlib import contextmanager


class Orders:
    def __init__(self, directory, legacy_product):
        directory.mkdir(mode=0o700, parents=True, exist_ok=True)
        self.file = directory / "orders.sqlite3"
        self.file.touch(mode=0o600, exist_ok=True)
        with self.transaction() as con:
            con.execute("""CREATE TABLE IF NOT EXISTS orders (
                id TEXT PRIMARY KEY NOT NULL, attempt TEXT UNIQUE,
                payment TEXT UNIQUE, license TEXT UNIQUE, record TEXT NOT NULL)""")
            con.execute("CREATE TABLE IF NOT EXISTS sequence (next_number INTEGER NOT NULL)")
            if not con.execute("SELECT 1 FROM sequence").fetchone():
                legacy = directory / "orders.json"
                data = json.loads(legacy.read_text(encoding="utf-8")) if legacy.exists() else {"orders": {}}
                seq = max(1, int(data.get("next_license", 1)))
                for key, row in data["orders"].items():
                    if row["order_id"] != key or not row.get("payment_id"):
                        raise ValueError("Invalid legacy order")
                    row.setdefault("snapshot", legacy_product)
                    row.setdefault("attempt", key)
                    row.setdefault("started", time.time())
                    if row.get("license_number"):
                        seq = max(seq, int(row["license_number"].split("-")[-1]) + 1)
                        row["mail_done"] = True
                    self.put(con, row)
                con.execute("INSERT INTO sequence VALUES (?)", (seq,))

    @contextmanager
    def transaction(self):
        con = sqlite3.connect(self.file, timeout=10)
        try:
            con.execute("BEGIN IMMEDIATE")
            yield con
            con.commit()
        finally:
            con.close()

    @staticmethod
    def put(con, row):
        con.execute("""INSERT INTO orders VALUES(?,?,?,?,?)
            ON CONFLICT(id) DO UPDATE SET payment=excluded.payment,
            license=excluded.license, record=excluded.record""",
                    (row["order_id"], row["attempt"], row.get("payment_id"),
                     row.get("license_number"), json.dumps(row, ensure_ascii=False)))

    @staticmethod
    def find(con, value, field="id"):
        if field not in ("id", "attempt", "payment"):
            raise ValueError("Unknown order field")
        result = con.execute("SELECT record FROM orders WHERE " + field + "=?", (value,)).fetchone()
        return json.loads(result[0]) if result else None

    def get(self, value, field="id"):
        with self.transaction() as con:
            return self.find(con, value, field)

    def reserve(self, row):
        with self.transaction() as con:
            existing = self.find(con, row["attempt"], "attempt")
            if existing:
                return existing
            self.put(con, row)
            return row

    def update(self, key, **patch):
        with self.transaction() as con:
            row = self.find(con, key)
            if not row:
                raise KeyError("Unknown order")
            if patch.get("status") and row["status"] in ("succeeded", "canceled"):
                return row
            if patch.get("status") == "succeeded" and not row.get("license_number"):
                seq = con.execute("SELECT next_number FROM sequence").fetchone()[0]
                con.execute("UPDATE sequence SET next_number=next_number+1")
                now = datetime.now(timezone.utc)
                row["license_number"] = "VF-WEB-%d-%06d" % (now.year, seq)
                row["issued"] = now.strftime("%d.%m.%Y")
            if patch.get("status") in ("succeeded", "canceled"):
                row.pop("confirmation_url", None)
            if "last_download_at" in patch:
                row["downloads"] = int(row.get("downloads", 0)) + 1
            row.update(patch)
            self.put(con, row)
            return row

    def unfinished(self, mail_enabled):
        with self.transaction() as con:
            rows = con.execute("SELECT record FROM orders").fetchall()
        for (raw,) in rows:
            row = json.loads(raw)
            if row["status"] == "pending" or (mail_enabled and row["status"] == "succeeded"
                                               and not row.get("mail_done") and row.get("email")):
                yield row
