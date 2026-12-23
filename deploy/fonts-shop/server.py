#!/usr/bin/env python3
"""Vetor fonts shop endpoint (standalone, stdlib-only + optional fpdf2 for PDF).

Публичный сайт остаётся статичным (GitHub Pages): исходники шрифтов и ключи
ЮKassa лежат только на VPS. Этот сервис создаёт платёж в ЮKassa (тот же
магазин, что и чаевые), проверяет его статус на сервере и отдаёт ZIP-архив
со шрифтами и персональной лицензией только после успешной оплаты.

  GET  /fonts/health
  GET  /fonts/product
  POST /fonts/create            {"email": "buyer@example.com", "attempt": "<uuid>", "version": "..."} -> {"confirmation_url", "order_id"}
  GET  /fonts/order/<order_id>  -> {"status", "paid", "download_url"?}
  GET  /fonts/download/<order_id>?token=<download_token> -> application/zip

Env (файл /opt/fonts-shop/.env или FONTS_ENV_FILE):
  YOOKASSA_SHOP_ID, YOOKASSA_SECRET_KEY, YOOKASSA_VAT_CODE
  BIND_HOST=127.0.0.1, BIND_PORT=8098
  FONTS_PUBLIC_API=https://api.vetor-studio.ru
  FONTS_SITE_URL=https://vetor-studio.ru
  FONTS_STORE_DIR=/opt/fonts-shop/store
  FONTS_DATA_DIR=/opt/fonts-shop/data
  FONTS_CERT_FONT=/opt/fonts-shop/DejaVuSans.ttf
"""

import base64
import hashlib
import shutil
import smtplib
import ssl
import logging
from email.message import EmailMessage
from orders import Orders
import hmac
import html
import io
import json
import os
import re
import secrets
import threading
import time
import urllib.error
import urllib.request
import uuid
import zipfile
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
ENV_FILE = Path(os.environ.get("FONTS_ENV_FILE", str(BASE_DIR / ".env")))
STORE_DIR = Path(os.environ.get("FONTS_STORE_DIR", str(BASE_DIR / "store")))
DATA_DIR = Path(os.environ.get("FONTS_DATA_DIR", str(BASE_DIR / "data")))
ORDERS_FILE = DATA_DIR / "orders.json"
CERT_FONT = Path(os.environ.get("FONTS_CERT_FONT", str(BASE_DIR / "DejaVuSans.ttf")))
PRODUCT_FILE = STORE_DIR / "product.json"

HOST = os.environ.get("BIND_HOST", "127.0.0.1")
PORT = int(os.environ.get("BIND_PORT", "8098"))
PUBLIC_API = os.environ.get("FONTS_PUBLIC_API", "https://api.vetor-studio.ru").rstrip("/")
SITE_URL = os.environ.get("FONTS_SITE_URL", "https://vetor-studio.ru").rstrip("/")
YOOKASSA_API_BASE = os.environ.get("YOOKASSA_API_BASE", "https://api.yookassa.ru/v3").rstrip("/")
EMAIL_RE = re.compile(r"^[^@\s]{1,64}@[^@\s]{1,190}\.[^@\s]{2,}$")
ALLOWED_ORIGINS = {"https://vetor-studio.ru", "https://www.vetor-studio.ru"}
LOCAL_ORIGIN_RE = re.compile(r"^http://(localhost|127\.0\.0\.1)(:\d+)?$")
MIN_CHECK_INTERVAL = 1.5
SUPPORT_EMAIL = "Vetor-studio@yandex.com"
SUPPORT_TELEGRAM = "https://t.me/felwory"


def load_env():
    keys = {
        "YOOKASSA_SHOP_ID": "",
        "YOOKASSA_SECRET_KEY": "",
        "YOOKASSA_VAT_CODE": "1",
        "SMTP_HOST": "", "SMTP_PORT": "465", "SMTP_USER": "",
        "SMTP_PASSWORD": "", "SMTP_FROM": "",
    }
    if ENV_FILE.is_file():
        with open(ENV_FILE, encoding="utf-8") as fh:
            for line in fh:
                line = line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                key, value = line.split("=", 1)
                if key in keys:
                    keys[key] = value.strip().strip('"').strip("'")
    if not keys["YOOKASSA_SHOP_ID"] or not keys["YOOKASSA_SECRET_KEY"]:
        raise SystemExit("нет YOOKASSA_SHOP_ID / YOOKASSA_SECRET_KEY в " + str(ENV_FILE))
    return keys


YK = load_env()
AUTH = "Basic " + base64.b64encode(
    f"{YK['YOOKASSA_SHOP_ID']}:{YK['YOOKASSA_SECRET_KEY']}".encode()
).decode()

_lock = threading.Lock()
_hits = {}
_total = []
_creation_lock = threading.Lock()
MAIL = bool(YK["SMTP_HOST"] and YK["SMTP_FROM"])
os.umask(0o077)


def now_iso():
    return datetime.now(timezone.utc).isoformat()


def allowed_origin(origin):
    return bool(origin) and (origin in ALLOWED_ORIGINS or bool(LOCAL_ORIGIN_RE.match(origin)))


def allowed(ip):
    now = time.time()
    with _lock:
        _total[:] = [t for t in _total if now - t < 3600]
        mine = [t for t in _hits.get(ip, []) if now - t < 60]
        if len(mine) >= 6 or len(_total) >= 120:
            return False
        mine.append(now)
        _hits[ip] = mine
        _total.append(now)
        if len(_hits) > 5000:
            _hits.clear()
        return True


def load_product():
    try:
        product = json.loads(PRODUCT_FILE.read_text(encoding="utf-8"))
    except Exception as exc:  # noqa: BLE001
        raise RuntimeError("не удалось прочитать product.json: %s" % exc)
    price = str(os.environ.get("FONTS_PRICE", product.get("price", "850.00"))).strip()
    try:
        amount = Decimal(price).quantize(Decimal("0.01"))
    except InvalidOperation as exc:
        raise RuntimeError("некорректная цена товара: %s" % price) from exc
    if not amount.is_finite() or amount <= 0:
        raise RuntimeError("цена товара должна быть положительной")
    product["price"] = f"{amount:.2f}"
    product.setdefault("currency", "RUB")
    product.setdefault("id", "bundle")
    product.setdefault("title", "Архив шрифтов Vetor")
    product.setdefault("fonts", [])
    return product


def snapshot_catalog():
    # Keep immutable copies of the files referenced by outstanding purchases.
    product = load_product()
    sources = {}
    for item in product["fonts"]:
        for name in item.get("files", []):
            path = (STORE_DIR / name).resolve()
            if (not path.is_relative_to((STORE_DIR / "fonts").resolve()) or
                    not path.is_file() or path.suffix.lower() not in (".ttf", ".woff2", ".otf")):
                raise ValueError("Invalid or missing font in catalog")
            sources[path.relative_to(STORE_DIR.resolve()).as_posix()] = path
    if not sources or not all(item.get("files") for item in product["fonts"]):
        raise ValueError("Empty font catalog")
    for path in (STORE_DIR / "fonts").rglob("*.txt"):
        if path.name.startswith(("OFL", "LICENSE")):
            sources[path.relative_to(STORE_DIR).as_posix()] = path
    digest = hashlib.sha256(json.dumps(product, sort_keys=True).encode())
    for name, path in sorted(sources.items()):
        digest.update(name.encode())
        digest.update(hashlib.sha256(path.read_bytes()).digest())
    version = digest.hexdigest()
    directory = DATA_DIR / "catalog" / version
    if not directory.exists():
        temp = directory.with_name(version + "-" + uuid.uuid4().hex)
        for name, path in sources.items():
            dest = temp / name
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(path, dest)
        temp.rename(directory)
    product["version"] = version
    product["paths"] = sorted(sources)
    return product


PRODUCT = snapshot_catalog()
DB = Orders(DATA_DIR, PRODUCT)


def public_product():
    return {
        "ok": True,
        "version": PRODUCT["version"], "mail": MAIL,
        "id": PRODUCT["id"],
        "title": PRODUCT.get("title", "Архив шрифтов Vetor"),
        "titleEn": PRODUCT.get("titleEn", "Vetor font archive"),
        "price": PRODUCT["price"],
        "currency": PRODUCT.get("currency", "RUB"),
        "licenseVersion": PRODUCT.get("licenseVersion", "1.0"),
        "fonts": [
            {"id": item.get("id"), "family": item.get("family", ""), "note": item.get("note", "")}
            for item in PRODUCT.get("fonts", [])
        ],
        "support": {"email": SUPPORT_EMAIL, "telegram": SUPPORT_TELEGRAM},
    }


def get_order(order_id):
    return DB.get(order_id)


def yookassa_request(path, method="GET", body=None, idempotence_key=None):
    url = YOOKASSA_API_BASE + path
    data = json.dumps(body).encode("utf-8") if body is not None else None
    headers = {
        "Authorization": AUTH,
        "Content-Type": "application/json",
    }
    if idempotence_key:
        headers["Idempotence-Key"] = idempotence_key
    req = urllib.request.Request(url, data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=20) as response:
            raw = response.read()
            return response.status, json.loads(raw) if raw else {}
    except urllib.error.HTTPError as exc:
        try:
            raw = exc.read()
            return exc.code, json.loads(raw) if raw else {}
        except Exception:  # noqa: BLE001
            return exc.code, {}


def create_payment(order):
    order_id, email, price = order["order_id"], order["email"], order["amount"]
    body = {
        "amount": {"value": price, "currency": order["currency"]},
        "capture": True,
        "confirmation": {
            "type": "redirect",
            "return_url": "%s/fonts/?order=%s" % (SITE_URL, order_id),
        },
        "description": "Архив шрифтов Vetor — лицензия",
        "metadata": {
            "kind": "font_order",
            "order_id": order_id,
            "product": order["product"],
        },
    }
    if email:
        body["receipt"] = {
            "customer": {"email": email},
            "items": [{
                "description": "Архив шрифтов Vetor (цифровой товар)",
                "quantity": "1.00",
                "amount": {"value": price, "currency": order["currency"]},
                "vat_code": int(YK["YOOKASSA_VAT_CODE"] or 1),
                "payment_subject": "service",
                "payment_mode": "full_payment",
            }],
        }
    return yookassa_request("/payments", method="POST", body=body, idempotence_key=order_id)


def refresh_payment(order, force=False):
    if order["status"] != "pending":
        return order
    if not force and time.time() - order.get("last_checked_at", 0) < MIN_CHECK_INTERVAL:
        return order
    payment_id = order["payment_id"]
    code, response = yookassa_request("/payments/" + payment_id)
    if code != 200:
        raise RuntimeError("payment status unavailable")
    amount, metadata = response.get("amount") or {}, response.get("metadata") or {}
    if (response.get("id") != payment_id or metadata.get("order_id") != order["order_id"]
            or metadata.get("kind") != "font_order" or metadata.get("product") != order["product"]
            or amount.get("currency") != order["currency"] or amount.get("value") != order["amount"]):
        raise ValueError("payment and order do not match")
    state = response.get("status")
    if state == "succeeded" and response.get("paid") is True:
        status = "succeeded"
    elif state == "canceled":
        status = "canceled"
    else:
        status = "pending"
    return DB.update(order["order_id"], status=status, last_checked_at=time.time())


def deliver(order):
    message = EmailMessage()
    message["From"] = YK["SMTP_FROM"]
    message["To"] = order["email"]
    message["Subject"] = "Vetor Studio — шрифты и лицензия " + order["license_number"]
    message["Message-ID"] = "<%s@vetor-studio.ru>" % order["order_id"]
    message.set_content("Спасибо за покупку! Скачайте архив с лицензией по личной ссылке. "
                        "Сохраните письмо и не пересылайте ссылку посторонним.\n\n"
                        + SITE_URL + "/fonts/?order=" + order["order_id"]
                        + "\n\nПоддержка: " + SUPPORT_EMAIL)
    context = ssl.create_default_context()
    port = int(YK["SMTP_PORT"])
    if port == 465:
        smtp = smtplib.SMTP_SSL(YK["SMTP_HOST"], port, timeout=15, context=context)
    else:
        smtp = smtplib.SMTP(YK["SMTP_HOST"], port, timeout=15)
    with smtp:
        if port != 465:
            smtp.starttls(context=context)
        if YK["SMTP_USER"]:
            smtp.login(YK["SMTP_USER"], YK["SMTP_PASSWORD"])
        smtp.send_message(message)
    DB.update(order["order_id"], mail_done=True)


def reconcile():
    # Browser-independent settlement, including when a customer closes the tab.
    for row in DB.unfinished(MAIL):
        try:
            now = time.time()
            if row["status"] == "pending":
                age = now - row["started"]
                delay = 20 if age < 600 else (300 if age < 86400 else 3600)
                if now - row.get("last_checked_at", 0) < delay:
                    continue
                row = refresh_payment(row)
            if (MAIL and row["status"] == "succeeded" and row.get("email")
                    and not row.get("mail_done") and row.get("retry_mail_at", 0) <= now):
                DB.update(row["order_id"], retry_mail_at=now + 600)
                deliver(row)
        except Exception as exc:
            logging.warning("settlement/delivery deferred: %s", type(exc).__name__)


def worker():
    while True:
        try:
            reconcile()
        except Exception as exc:
            logging.error("order store unavailable: %s", type(exc).__name__)
        time.sleep(20)


def mask_email(email):
    if not email or "@" not in email:
        return email or ""
    name, domain = email.split("@", 1)
    return (name[:1] + "***@" + domain) if name else "***@" + domain


def license_text(order, product):
    issued = order.get("issued") or datetime.now(timezone.utc).strftime("%d.%m.%Y")
    lines = [
        "ЛИЦЕНЗИОННЫЙ ДОГОВОР (ПРОСТАЯ НЕИСКЛЮЧИТЕЛЬНАЯ ЛИЦЕНЗИЯ)",
        "на использование шрифтов",
        "",
        "Номер лицензии: %s" % order.get("license_number", ""),
        "Дата выдачи: %s" % issued,
        "Лицензиат: %s" % (order.get("email") or "покупатель"),
        "Заказ: %s" % order["order_id"],
        "Продукт: %s" % product.get("title", "Архив шрифтов Vetor"),
        "",
        "Состав архива:",
    ]
    for item in product.get("fonts", []):
        family = item.get("family", "")
        note = item.get("note", "")
        lines.append("  • %s — %s" % (family, note) if note else "  • %s" % family)
    lines += [
        "",
        "УСЛОВИЯ ЛИЦЕНЗИИ:",
        "1. Лицензиату предоставляется простая (неисключительная) бессрочная лицензия",
        "   на использование указанных шрифтов на территории всего мира без ограничения",
        "   срока, для личных и коммерческих дизайн-проектов лицензиата: графика, логотипы,",
        "   вывески, полиграфия, упаковка, сайты, приложения, видео, социальные сети и мерч.",
        "2. Разрешена установка и использование шрифтов на рабочих устройствах лицензиата",
        "   (до 5 устройств на одного лицензиата — физическое лицо или одну компанию).",
        "3. Разрешено преобразование текста в кривые и встраивание шрифтов в макеты,",
        "   PDF, видео и веб-страницы в объёме, необходимом для проекта.",
        "4. Запрещены перепродажа, сдача в аренду, передача файлов шрифтов третьим лицам,",
        "   публикация файлов шрифтов в открытом доступе, а также изменение названия",
        "   шрифта и продажа изменённых версий как самостоятельного шрифтового продукта.",
        "5. Авторские права и товарные знаки остаются у правообладателя. Лицензия",
        "   не подлежит передаче без письменного согласия правообладателя.",
        "6. Шрифты предоставляются «как есть», без гарантии пригодности для конкретной",
        "   задачи. Ответственность правообладателя ограничена стоимостью лицензии.",
        "",
        "Лицензия действительна без дополнительного продления. Для расширенных прав",
        "(более 5 устройств, распространение в составе продукта, ребрендинг) свяжитесь",
        "с продавцом: %s · %s" % (SUPPORT_EMAIL, SUPPORT_TELEGRAM),
        "",
        "Проверка подлинности лицензии — по номеру %s у продавца." % order.get("license_number", ""),
    ]
    return "\n".join(lines) + "\n"


def license_pdf(order, product):
    try:
        from fpdf import FPDF  # type: ignore
    except Exception:  # noqa: BLE001
        return None
    if not CERT_FONT.is_file():
        return None
    try:
        pdf = FPDF(format="A4")
        pdf.set_auto_page_break(auto=True, margin=18)
        pdf.add_page()
        pdf.add_font("Cert", "", str(CERT_FONT))
        pdf.add_font("Cert", "B", str(CERT_FONT))
        pdf.set_font("Cert", "B", 18)
        pdf.cell(0, 14, "Лицензия на использование шрифтов", new_x="LMARGIN", new_y="NEXT", align="C")
        pdf.ln(4)
        pdf.set_font("Cert", "", 10)
        issued = order.get("issued") or datetime.now(timezone.utc).strftime("%d.%m.%Y")
        rows = [
            ("Номер лицензии", str(order.get("license_number", ""))),
            ("Дата выдачи", issued),
            ("Лицензиат", str(order.get("email") or "покупатель")),
            ("Заказ", str(order["order_id"])),
            ("Продукт", str(product.get("title", "Архив шрифтов Vetor"))),
        ]
        for label, value in rows:
            pdf.set_font("Cert", "B", 10)
            pdf.cell(45, 8, label + ":")
            pdf.set_font("Cert", "", 10)
            pdf.cell(0, 8, value, new_x="LMARGIN", new_y="NEXT")
        pdf.ln(4)
        pdf.set_font("Cert", "B", 11)
        pdf.cell(0, 8, "Состав архива:", new_x="LMARGIN", new_y="NEXT")
        pdf.set_font("Cert", "", 9.5)
        for item in product.get("fonts", []):
            family = item.get("family", "")
            note = item.get("note", "")
            pdf.multi_cell(0, 6, ("• %s — %s" % (family, note)).strip(), new_x="LMARGIN", new_y="NEXT")
        pdf.ln(3)
        pdf.set_font("Cert", "B", 11)
        pdf.cell(0, 8, "Условия лицензии:", new_x="LMARGIN", new_y="NEXT")
        pdf.set_font("Cert", "", 9.2)
        terms = (
            "1. Простая (неисключительная) бессрочная лицензия на использование шрифтов на территории всего мира "
            "для личных и коммерческих дизайн-проектов лицензиата: графика, логотипы, полиграфия, упаковка, сайты, "
            "приложения, видео, соцсети и мерч.\n"
            "2. Установка и использование на рабочих устройствах лицензиата (до 5 устройств на одного лицензиата — "
            "физическое лицо или одну компанию).\n"
            "3. Разрешено преобразование текста в кривые и встраивание шрифтов в макеты, PDF, видео и веб-страницы "
            "в объёме, необходимом для проекта.\n"
            "4. Запрещены перепродажа, сдача в аренду, передача файлов шрифтов третьим лицам, публикация файлов "
            "в открытом доступе, изменение названия шрифта и продажа изменённых версий как самостоятельного шрифта.\n"
            "5. Авторские права и товарные знаки остаются у правообладателя. Лицензия не подлежит передаче без "
            "письменного согласия правообладателя.\n"
            "6. Шрифты предоставляются «как есть», без гарантии пригодности для конкретной задачи. "
            "Ответственность правообладателя ограничена стоимостью лицензии."
        )
        pdf.multi_cell(0, 5.6, terms, new_x="LMARGIN", new_y="NEXT")
        pdf.ln(3)
        pdf.set_font("Cert", "", 9)
        pdf.multi_cell(
            0,
            5.5,
            "Лицензия действительна без дополнительного продления. Для расширенных прав свяжитесь с продавцом: "
            "%s · %s. Проверка подлинности лицензии — по номеру %s."
            % (SUPPORT_EMAIL, SUPPORT_TELEGRAM, order.get("license_number", "")),
            new_x="LMARGIN",
            new_y="NEXT",
        )
        return bytes(pdf.output())
    except Exception:  # noqa: BLE001
        return None


def license_html(order, product):
    issued = order.get("issued") or datetime.now(timezone.utc).strftime("%d.%m.%Y")
    e = html.escape
    fonts = "".join(
        "<li><b>%s</b>%s</li>" % (
            e(str(item.get("family", ""))),
            (" — " + e(str(item.get("note", "")))) if item.get("note") else "",
        )
        for item in product.get("fonts", [])
    )
    terms = [
        "Простая (неисключительная) бессрочная лицензия на использование шрифтов на территории всего мира для личных и коммерческих дизайн-проектов лицензиата: графика, логотипы, вывески, полиграфия, упаковка, сайты, приложения, видео, социальные сети и мерч.",
        "Разрешена установка и использование шрифтов на рабочих устройствах лицензиата (до 5 устройств на одного лицензиата — физическое лицо или одну компанию).",
        "Разрешено преобразование текста в кривые и встраивание шрифтов в макеты, PDF, видео и веб-страницы в объёме, необходимом для проекта.",
        "Запрещены перепродажа, сдача в аренду, передача файлов шрифтов третьим лицам, публикация файлов шрифтов в открытом доступе, изменение названия шрифта и продажа изменённых версий как самостоятельного шрифтового продукта.",
        "Авторские права и товарные знаки остаются у правообладателя. Лицензия не подлежит передаче без письменного согласия правообладателя.",
        "Шрифты предоставляются «как есть», без гарантии пригодности для конкретной задачи. Ответственность правообладателя ограничена стоимостью лицензии.",
    ]
    items = "".join("<li>%s</li>" % e(item) for item in terms)
    return """<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><title>Лицензия %(number)s</title>
<style>
body{font-family:Georgia,"Times New Roman",serif;color:#1d1d22;background:#f4f1ea;margin:0;padding:40px}
.sheet{max-width:760px;margin:0 auto;background:#fff;padding:44px 52px;border:1px solid #d9d2c4;box-shadow:0 12px 40px rgba(0,0,0,.08)}
h1{font-size:24px;letter-spacing:-.02em;margin:0 0 4px} .sub{color:#777;font-size:13px;margin-bottom:26px}
table{border-collapse:collapse;width:100%%;margin:0 0 22px;font-size:14px} td{padding:7px 0;border-bottom:1px solid #ece7dd;vertical-align:top}
td:first-child{width:170px;color:#777} h2{font-size:16px;margin:22px 0 8px}
ul{padding-left:20px;font-size:13.5px;line-height:1.55} ol{padding-left:20px;font-size:13.5px;line-height:1.55}
.foot{margin-top:28px;padding-top:14px;border-top:1px solid #ece7dd;color:#777;font-size:12px;line-height:1.5}
@media print{body{background:#fff;padding:0}.sheet{border:0;box-shadow:none;padding:20px 0}}
</style></head><body><div class="sheet">
<h1>Лицензия на использование шрифтов</h1>
<div class="sub">Vetor Studio · простая (неисключительная) лицензия</div>
<table>
<tr><td>Номер лицензии</td><td><b>%(number)s</b></td></tr>
<tr><td>Дата выдачи</td><td>%(issued)s</td></tr>
<tr><td>Лицензиат</td><td>%(buyer)s</td></tr>
<tr><td>Заказ</td><td>%(order)s</td></tr>
<tr><td>Продукт</td><td>%(product)s</td></tr>
</table>
<h2>Состав архива</h2><ul>%(fonts)s</ul>
<h2>Условия лицензии</h2><ol>%(terms)s</ol>
<div class="foot">Лицензия действительна без дополнительного продления. Расширенные права: %(email)s · <a href="%(telegram)s">Telegram</a>. Проверка подлинности лицензии — по номеру %(number)s у продавца.</div>
</div></body></html>
""" % {
        "number": e(str(order.get("license_number", ""))),
        "issued": e(issued),
        "buyer": e(str(order.get("email") or "покупатель")),
        "order": e(str(order["order_id"])),
        "product": e(str(product.get("title", "Архив шрифтов Vetor"))),
        "fonts": fonts,
        "terms": items,
        "email": e(SUPPORT_EMAIL),
        "telegram": e(SUPPORT_TELEGRAM),
    }


README_TEXT = """Архив шрифтов Vetor
====================

В архиве:
- fonts/ — %s
- LICENSE.pdf       — персональная лицензия с номером (если PDF доступен)
- LICENSE.html      — та же лицензия для печати/сохранения в PDF
- LICENSE.txt       — текст той же лицензии
- fonts/WME/OFL-Noto-Sans.txt — уведомление об открытой лицензии для CJK-глифов WME Sans

Установка:
- TTF подходят для установки в систему и программы (Windows: ПКМ -> Установить,
  macOS: двойной клик -> Установить шрифт).
- WOFF2 предназначены для сайтов: подключите через @font-face в CSS.
- Переменные шрифты поддерживают ось насыщенности wght (и opsz у Vetor Variable).

Лицензия: см. LICENSE.txt / LICENSE.pdf. Кратко: можно использовать в личных и
коммерческих проектах одного лицензиата (до 5 устройств), включая логотипы,
печать, сайты, видео и мерч; нельзя перепродавать или публиковать файлы шрифтов.

Поддержка: %s · %s
""" % ("{families}", SUPPORT_EMAIL, SUPPORT_TELEGRAM)


def build_archive(order, product):
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
        root = DATA_DIR / "catalog" / product["version"]
        for name in product["paths"]:
            archive.write(root / name, name)
        archive.writestr("LICENSE.txt", license_text(order, product))
        archive.writestr("LICENSE.html", license_html(order, product))
        pdf = license_pdf(order, product)
        if pdf:
            archive.writestr("LICENSE.pdf", pdf)
        archive.writestr("README.txt", README_TEXT.format(families=", ".join(item["family"] for item in product["fonts"])))
    return buffer.getvalue()


class Handler(BaseHTTPRequestHandler):
    server_version = "fonts-shop/1"

    def log_message(self, fmt, *args):  # без email и токенов в логах
        pass

    def _cors(self):
        origin = self.headers.get("Origin", "")
        if allowed_origin(origin):
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type")

    def _send(self, code, payload):
        data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self._cors()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self):
        from urllib.parse import parse_qs, urlparse

        parsed = urlparse(self.path)
        path = parsed.path.rstrip("/")
        if path == "/fonts/health":
            return self._send(200, {"ok": True, "product": PRODUCT["id"], "price": PRODUCT["price"], "currency": PRODUCT.get("currency", "RUB")})
        if path == "/fonts/product":
            return self._send(200, public_product())
        if path.startswith("/fonts/order/"):
            order_id = path[len("/fonts/order/"):]
            order = get_order(order_id)
            if not order:
                return self._send(404, {"ok": False, "error": "order_not_found"})
            try:
                order = refresh_payment(order)
            except Exception:
                return self._send(503, {"ok": False, "error": "check_unavailable"})
            paid = order.get("status") == "succeeded"
            payload = {
                "ok": True,
                "order_id": order_id,
                "status": order.get("status", "pending"),
                "paid": paid,
                "confirmation_url": order.get("confirmation_url") if not paid else None,
                "amount": order["amount"],
                "currency": order["currency"],
                "product": order["snapshot"]["title"],
                "email": mask_email(order.get("email", "")),
                "license_number": order.get("license_number") if paid else None,
            }
            if paid:
                payload["download_url"] = "%s/fonts/download/%s?token=%s" % (
                    PUBLIC_API, order_id, order.get("download_token", "")
                )
            return self._send(200, payload)
        if path.startswith("/fonts/download/"):
            order_id = path[len("/fonts/download/"):]
            token = (parse_qs(parsed.query).get("token") or [""])[0]
            order = get_order(order_id)
            if not order:
                return self._send(404, {"ok": False, "error": "order_not_found"})
            expected = str(order.get("download_token") or "")
            if not expected or not token or not hmac.compare_digest(token.encode("utf-8"), expected.encode("utf-8")):
                return self._send(403, {"ok": False, "error": "forbidden"})
            if order.get("status") == "pending":
                try:
                    order = refresh_payment(order)
                except Exception:
                    return self._send(503, {"ok": False, "error": "check_unavailable"})
            if order.get("status") != "succeeded":
                return self._send(402, {"ok": False, "error": "not_paid"})
            try:
                data = build_archive(order, order["snapshot"])
            except Exception as exc:  # noqa: BLE001
                print("archive error:", str(exc), flush=True)
                return self._send(500, {"ok": False, "error": "archive_failed"})
            filename = "Vetor-Fonts-%s.zip" % str(order.get("license_number") or "license")
            self.send_response(200)
            self._cors()
            self.send_header("Content-Type", "application/zip")
            self.send_header("Content-Disposition", 'attachment; filename="%s"' % filename)
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(data)
            DB.update(order_id, last_download_at=now_iso())
            return None
        return self._send(404, {"ok": False, "error": "not_found"})

    def do_POST(self):
        path = self.path.split("?", 1)[0].rstrip("/")
        if path == "/fonts/webhook":
            try:
                size = int(self.headers.get("Content-Length", "0"))
                if not 0 < size <= 65536:
                    raise ValueError()
                event = json.loads(self.rfile.read(size))
                obj = event["object"]
                if event.get("event") not in ("payment.succeeded", "payment.canceled"):
                    return self._send(200, {"ok": True})
                if not isinstance(obj.get("id"), str):
                    raise ValueError()
            except (TypeError, KeyError, ValueError, AttributeError):
                return self._send(400, {"ok": False})
            row = DB.get(obj["id"], "payment")
            if row:
                try:
                    refresh_payment(row, force=True)
                except Exception:
                    return self._send(503, {"ok": False})
            return self._send(200, {"ok": True})
        if path != "/fonts/create":
            return self._send(404, {"ok": False, "error": "not_found"})
        origin = self.headers.get("Origin", "")
        if not allowed_origin(origin):
            return self._send(403, {"ok": False, "error": "forbidden"})
        ip = (self.headers.get("X-Forwarded-For") or self.client_address[0]).split(",")[0].strip()
        if not allowed(ip):
            return self._send(429, {"ok": False, "error": "too_many_requests"})
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if size <= 0 or size > 2048:
                return self._send(400, {"ok": False, "error": "bad_request"})
            data = json.loads(self.rfile.read(size).decode("utf-8"))
            if not isinstance(data, dict):
                raise ValueError("bad json")
        except Exception:  # noqa: BLE001
            return self._send(400, {"ok": False, "error": "bad_request"})
        email = str(data.get("email") or "").strip()
        if not EMAIL_RE.fullmatch(email) or len(email) > 254:
            return self._send(400, {"ok": False, "error": "bad_email"})
        try:
            attempt = str(uuid.UUID(str(data.get("attempt") or uuid.uuid4())))
        except ValueError:
            return self._send(400, {"ok": False, "error": "bad_attempt"})
        try:
            with _creation_lock:
                row = DB.get(attempt, "attempt")
                if not row:
                    if data.get("version") and data["version"] != PRODUCT["version"]:
                        return self._send(409, {"ok": False, "error": "catalog_changed"})
                    row = DB.reserve({
                        "order_id": str(uuid.uuid4()), "attempt": attempt, "email": email,
                        "status": "creating", "started": time.time(), "created_at": now_iso(),
                        "amount": PRODUCT["price"], "currency": PRODUCT["currency"],
                        "product": PRODUCT["id"], "snapshot": PRODUCT,
                        "download_token": secrets.token_urlsafe(32),
                        "downloads": 0, "last_checked_at": 0,
                    })
                if row["email"] != email:
                    return self._send(409, {"ok": False, "error": "attempt_mismatch"})
                if row["status"] == "creating":
                    if time.time() - row["started"] >= 23 * 3600:
                        return self._send(409, {"ok": False, "error": "attempt_expired"})
                    code, response = create_payment(row)
                    url = (response.get("confirmation") or {}).get("confirmation_url")
                    if code != 200 or not url or not response.get("id"):
                        if code == 400:
                            DB.update(row["order_id"], status="canceled")
                            return self._send(400, {"ok": False, "error": "payment_rejected"})
                        return self._send(502, {"ok": False, "error": "payment_failed"})
                    row = DB.update(row["order_id"], payment_id=response["id"],
                                    confirmation_url=url, status="pending")
        except Exception as exc:
            logging.warning("checkout failed: %s", type(exc).__name__)
            return self._send(503, {"ok": False, "error": "payment_unavailable"})
        return self._send(200, {
            "ok": True, "order_id": row["order_id"], "status": row["status"],
            "confirmation_url": row.get("confirmation_url"),
            "status_url": "%s/fonts/order/%s" % (PUBLIC_API, row["order_id"]),
            "price": row["amount"], "currency": row["currency"],
        })


if __name__ == "__main__":
    print("fonts-shop listening on %s:%s" % (HOST, PORT), flush=True)
    server = ThreadingHTTPServer((HOST, PORT), Handler)
    threading.Thread(target=worker, daemon=True).start()
    server.serve_forever()
