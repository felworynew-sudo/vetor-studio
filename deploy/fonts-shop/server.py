#!/usr/bin/env python3
"""Vetor fonts shop endpoint (standalone, stdlib-only + optional fpdf2 for PDF).

Публичный сайт остаётся статичным (GitHub Pages): исходники шрифтов и ключи
ЮKassa лежат только на VPS. Этот сервис создаёт платёж в ЮKassa (тот же
магазин, что и чаевые), проверяет его статус на сервере и отдаёт ZIP-архив
со шрифтами и персональной лицензией только после успешной оплаты.

  GET  /fonts/health
  GET  /fonts/product
  POST /fonts/create            {"email": "buyer@example.com"} -> {"confirmation_url", "order_id"}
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
_orders_cache = None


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
    if amount <= 0:
        raise RuntimeError("цена товара должна быть положительной")
    product["price"] = f"{amount:.2f}"
    product.setdefault("currency", "RUB")
    product.setdefault("id", "bundle")
    product.setdefault("title", "Архив шрифтов Vetor")
    product.setdefault("fonts", [])
    return product


PRODUCT = load_product()


def public_product():
    return {
        "ok": True,
        "id": PRODUCT["id"],
        "title": PRODUCT.get("title", "Архив шрифтов Vetor"),
        "titleEn": PRODUCT.get("titleEn", "Vetor font archive"),
        "price": PRODUCT["price"],
        "currency": PRODUCT.get("currency", "RUB"),
        "licenseVersion": PRODUCT.get("licenseVersion", "1.0"),
        "fonts": [
            {"family": item.get("family", ""), "note": item.get("note", "")}
            for item in PRODUCT.get("fonts", [])
        ],
        "support": {"email": SUPPORT_EMAIL, "telegram": SUPPORT_TELEGRAM},
    }


def load_orders_unlocked():
    global _orders_cache
    if _orders_cache is not None:
        return _orders_cache
    try:
        data = json.loads(ORDERS_FILE.read_text(encoding="utf-8"))
        if not isinstance(data, dict):
            raise ValueError("bad orders file")
        data.setdefault("orders", {})
        data.setdefault("next_license", 1)
        _orders_cache = data
    except Exception:  # noqa: BLE001
        _orders_cache = {"orders": {}, "next_license": 1}
    return _orders_cache


def save_orders_unlocked():
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    tmp = ORDERS_FILE.with_suffix(".tmp")
    tmp.write_text(json.dumps(load_orders_unlocked(), ensure_ascii=False, indent=2), encoding="utf-8")
    try:
        os.chmod(tmp, 0o600)
    except OSError:
        pass
    os.replace(tmp, ORDERS_FILE)


def get_order(order_id):
    with _lock:
        order = load_orders_unlocked()["orders"].get(order_id)
        return dict(order) if order else None


def update_order(order_id, **patch):
    with _lock:
        data = load_orders_unlocked()
        order = data["orders"].get(order_id)
        if not order:
            return None
        order.update(patch)
        save_orders_unlocked()
        return dict(order)


def next_license_number_unlocked():
    data = load_orders_unlocked()
    year = datetime.now(timezone.utc).year
    seq = int(data.get("next_license", 1))
    data["next_license"] = seq + 1
    return "VF-WEB-%d-%06d" % (year, seq)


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


def create_payment(order_id, email):
    price = PRODUCT["price"]
    body = {
        "amount": {"value": price, "currency": PRODUCT.get("currency", "RUB")},
        "capture": True,
        "confirmation": {
            "type": "redirect",
            "return_url": "%s/fonts?order=%s" % (SITE_URL, order_id),
        },
        "description": "Архив шрифтов Vetor — лицензия",
        "metadata": {
            "kind": "font_order",
            "order_id": order_id,
            "product": PRODUCT["id"],
        },
    }
    if email:
        body["receipt"] = {
            "customer": {"email": email},
            "items": [{
                "description": "Архив шрифтов Vetor (цифровой товар)",
                "quantity": "1.00",
                "amount": {"value": price, "currency": PRODUCT.get("currency", "RUB")},
                "vat_code": int(YK["YOOKASSA_VAT_CODE"] or 1),
                "payment_subject": "service",
                "payment_mode": "full_payment",
            }],
        }
    return yookassa_request("/payments", method="POST", body=body, idempotence_key=str(uuid.uuid4()))


def refresh_payment(order, force=False):
    payment_id = order.get("payment_id")
    if not payment_id or order.get("status") == "succeeded":
        return order
    last = float(order.get("last_checked_at") or 0)
    if not force and time.time() - last < MIN_CHECK_INTERVAL:
        return order
    code, response = yookassa_request("/payments/" + str(payment_id))
    if code != 200:
        return order
    status = str(response.get("status") or "pending")
    paid = bool(response.get("paid")) and status == "succeeded"
    # Сверяем сумму и метаданные, чтобы чужой платёж не открыл архив.
    amount_ok = str(((response.get("amount") or {}).get("value")) or "") == PRODUCT["price"]
    metadata = response.get("metadata") or {}
    if metadata.get("order_id") and metadata.get("order_id") != order["order_id"]:
        metadata_ok = False
    else:
        metadata_ok = metadata.get("kind") in (None, "font_order")
    new_status = "succeeded" if (paid and amount_ok and metadata_ok) else ("canceled" if status == "canceled" else "pending")
    patch = {"status": new_status, "last_checked_at": time.time()}
    if new_status == "succeeded" and not order.get("license_number"):
        with _lock:
            patch["license_number"] = next_license_number_unlocked()
            data = load_orders_unlocked()
            record = data["orders"].get(order["order_id"])
            if record:
                record.update(patch)
                save_orders_unlocked()
                return dict(record)
    order = update_order(order["order_id"], **patch) or order
    return order


def mask_email(email):
    if not email or "@" not in email:
        return email or ""
    name, domain = email.split("@", 1)
    return (name[:1] + "***@" + domain) if name else "***@" + domain


def license_text(order, product):
    issued = datetime.now(timezone.utc).strftime("%d.%m.%Y")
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
        issued = datetime.now(timezone.utc).strftime("%d.%m.%Y")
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
    issued = datetime.now(timezone.utc).strftime("%d.%m.%Y")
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
- fonts/Vetor/      — Vetor Variable (TTF + WOFF2)
- fonts/LifeCopy/   — LifeCopy Variable и LifeCopy Black (TTF + WOFF2)
- fonts/WME/        — WME Sans (Variable + начертания) и WME Display (TTF + WOFF2)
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
""" % (SUPPORT_EMAIL, SUPPORT_TELEGRAM)


def build_archive(order, product):
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
        fonts_root = STORE_DIR / "fonts"
        if fonts_root.is_dir():
            for path in sorted(fonts_root.rglob("*")):
                if path.is_file() and not path.name.startswith("."):
                    archive.write(path, "fonts/" + path.relative_to(fonts_root).as_posix())
        archive.writestr("LICENSE.txt", license_text(order, product))
        archive.writestr("LICENSE.html", license_html(order, product))
        pdf = license_pdf(order, product)
        if pdf:
            archive.writestr("LICENSE.pdf", pdf)
        archive.writestr("README.txt", README_TEXT)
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
            order = refresh_payment(order)
            paid = order.get("status") == "succeeded"
            payload = {
                "ok": True,
                "order_id": order_id,
                "status": order.get("status", "pending"),
                "paid": paid,
                "amount": PRODUCT["price"],
                "currency": PRODUCT.get("currency", "RUB"),
                "product": PRODUCT.get("title"),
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
            if order.get("status") != "succeeded":
                order = refresh_payment(order, force=True)
            if order.get("status") != "succeeded":
                return self._send(402, {"ok": False, "error": "not_paid"})
            try:
                data = build_archive(order, PRODUCT)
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
            with _lock:
                record = load_orders_unlocked()["orders"].get(order_id)
                if record:
                    record["downloads"] = int(record.get("downloads") or 0) + 1
                    record["last_download_at"] = now_iso()
                    save_orders_unlocked()
            return None
        return self._send(404, {"ok": False, "error": "not_found"})

    def do_POST(self):
        path = self.path.split("?", 1)[0].rstrip("/")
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
        if email and not EMAIL_RE.match(email):
            return self._send(400, {"ok": False, "error": "bad_email"})
        order_id = str(uuid.uuid4())
        code, response = create_payment(order_id, email or None)
        url = ((response or {}).get("confirmation") or {}).get("confirmation_url")
        if code == 200 and url:
            payment_id = str((response or {}).get("id") or "")
            with _lock:
                data_store = load_orders_unlocked()
                data_store["orders"][order_id] = {
                    "order_id": order_id,
                    "payment_id": payment_id,
                    "email": email,
                    "status": "pending",
                    "amount": PRODUCT["price"],
                    "currency": PRODUCT.get("currency", "RUB"),
                    "product": PRODUCT["id"],
                    "created_at": now_iso(),
                    "download_token": secrets.token_urlsafe(32),
                    "downloads": 0,
                    "last_checked_at": 0,
                }
                save_orders_unlocked()
            return self._send(200, {
                "ok": True,
                "order_id": order_id,
                "confirmation_url": url,
                "status_url": "%s/fonts/order/%s" % (PUBLIC_API, order_id),
                "price": PRODUCT["price"],
                "currency": PRODUCT.get("currency", "RUB"),
            })
        if code == 400 and not email and "receipt" in json.dumps(response, ensure_ascii=False).lower():
            return self._send(422, {"ok": False, "error": "receipt_required"})
        print("yookassa error %s: %s %s" % (code, (response or {}).get("code"), (response or {}).get("parameter")), flush=True)
        return self._send(502, {"ok": False, "error": "payment_failed"})


if __name__ == "__main__":
    print("fonts-shop listening on %s:%s" % (HOST, PORT), flush=True)
    ThreadingHTTPServer((HOST, PORT), Handler).serve_forever()
