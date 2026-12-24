"""Personalized A4 license. Fonts, logo and order data stay on the shop host."""
from io import BytesIO
from pathlib import Path
from threading import RLock
import logging
import sys

HERE = Path(__file__).resolve().parent
if (HERE / "vendor").is_dir():
    sys.path.insert(0, str(HERE / "vendor"))

from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import A4
from reportlab.lib.utils import simpleSplit
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen.canvas import Canvas

INK = "#191726"
MUTED = "#656173"
VIOLET = "#6041BF"
LIME = "#FFEB20"
WHITE = "#FFFFFF"
PALE = "#F2F0FA"
HAIR = "#DAD7E4"
WIDTH, HEIGHT = A4
LEFT, RIGHT = 38, WIDTH - 38
LOCK = RLock()
LOGO = HERE / "vetorlogo.png"
BODY = "VetorDocument"
LABELS = ("Область применения", "Устройства", "Встраивание", "Ограничения",
          "Авторские права", "Ответственность")


def register(name, path):
    if name not in pdfmetrics.getRegisteredFontNames():
        pdfmetrics.registerFont(TTFont(name, str(path), asciiReadable=False))
    return name


def display_font(name, path, fallback, sample):
    if not path or not path.is_file():
        return fallback
    try:
        face = pdfmetrics.getFont(register(name, path)).face
        if all(ord(c) in face.charWidths for c in sample):
            return name
    except Exception as exc:
        logging.warning("PDF specimen unavailable: %s", type(exc).__name__)
    return fallback


def wrap(text, font, size, width):
    # A licensee address can be a single long string.
    result = []
    for line in simpleSplit(text, font, size, width):
        current = ""
        for char in line:
            if current and pdfmetrics.stringWidth(current + char, font, size) > width:
                result.append(current)
                current = ""
            current += char
        result.append(current)
    return result


def make_license(order, product, catalog, cert_font, terms, support, telegram, sample=False):
    # ReportLab's font registry and subsetting are process-global.
    with LOCK:
        register(BODY, cert_font)
        bold = display_font("VetorHeading", HERE / "Heading.ttf", BODY, "Лицензия на шрифты")
        faces = {}
        for item in product["fonts"]:
            ident = item.get("id")
            if ident not in ("vetor", "vetor-knight", "lifecopy", "wme"):
                continue
            ttf = next((catalog / p for p in item["files"] if p.lower().endswith(".ttf")), None)
            faces[ident] = display_font("Display-" + ident + "-" + product["version"][:10],
                                        ttf, bold, "Аа")
        out = BytesIO()
        c = Canvas(out, pagesize=A4, pageCompression=1, lang="ru-RU")
        number = str(order["license_number"])
        c.setTitle(("Образец · " if sample else "") + "Лицензия на шрифты · " + number)
        c.setAuthor("Vetor Studio")
        c.setSubject(product["title"])

        def text(x, top, value, size=10, font=BODY, color=INK, align="left"):
            c.setFillColor(HexColor(color))
            c.setFont(font, size)
            draw = {"left": c.drawString, "right": c.drawRightString, "center": c.drawCentredString}
            draw[align](x, HEIGHT - top, value)

        def box(x, y, w, h, color):
            c.setFillColor(HexColor(color))
            c.rect(x, HEIGHT - y - h, w, h, stroke=0, fill=1)

        def rule(y, start=LEFT, end=RIGHT, color=HAIR):
            box(start, y, end - start, .65, color)

        def label(x, y, title):
            text(x, y, title.upper(), 8.7, bold, VIOLET)

        def link(x, y, title, url, color=VIOLET):
            text(x, y, title, 10, bold, color)
            width = pdfmetrics.stringWidth(title, bold, 10)
            c.linkURL(url, (x, HEIGHT-y-3, x+width, HEIGHT-y+10), relative=0, thickness=0)

        def header(h):
            box(0, 0, WIDTH, h, INK)
            c.drawImage(str(LOGO), LEFT-1, HEIGHT-60, 106, 34, mask="auto")
            if sample:
                box(RIGHT-94, 29, 94, 24, LIME)
                text(RIGHT-47, 45, "ОБРАЗЕЦ", 11, bold, INK, "center")
            else:
                text(RIGHT, 45, "VETOR   /   TYPE", 10, bold, LIME, "right")

        def footer(page, count):
            rule(787)
            link(LEFT, 811, "vetor-studio.ru", "https://vetor-studio.ru/fonts/", INK)
            text(WIDTH/2, 811, number, 9.5, BODY, MUTED, "center")
            text(RIGHT, 811, "%02d   /   %02d" % (page, count), 10, bold, INK, "right")
            c.showPage()

        header(229)
        c.saveState()
        c.setLineWidth(.55)
        for i in range(10):
            c.setStrokeColor(HexColor("#524580"))
            c.saveState()
            c.translate(455, HEIGHT-145)
            c.scale(.92, .565)
            c.rotate(12+i*15)
            c.ellipse(-135, -82, 135, 82, stroke=1, fill=0)
            c.restoreState()
        c.restoreState()
        hero = faces.get("vetor-knight", faces.get("vetor", bold))
        text(455, 172, "Аа", min(81, 127 / pdfmetrics.stringWidth("Аа", hero, 1)), hero, LIME, "center")
        text(LEFT, 115, "Лицензия", 41, bold, WHITE)
        text(LEFT, 158, "на шрифты", 41, bold, WHITE)
        text(LEFT, 201, "№ " + number, 14, BODY, LIME)
        text(LEFT, 266, product["title"], 20, bold)
        text(RIGHT, 264, "от " + order["issued"], 11, BODY, MUTED, "right")
        rule(282)
        label(LEFT, 306, "Лицензиат")
        email = str(order.get("email") or "покупатель")
        size = 13 if pdfmetrics.stringWidth(email, BODY, 13) <= RIGHT-LEFT else 10
        lines = wrap(email, BODY, size, RIGHT-LEFT)
        for i, line in enumerate(lines):
            text(LEFT, 326 + 13*i, line, size)
        y = 353 + (len(lines)-1)*13
        label(LEFT, y, "Заказ")
        text(LEFT+62, y, str(order["order_id"]), 10, BODY, MUTED)
        y += 22
        box(LEFT, y, RIGHT-LEFT, 52, PALE)
        for start, title, value in [(LEFT+15, "Срок", "Бессрочно"),
                                     (LEFT+172, "Территория", "Весь мир"),
                                     (LEFT+329, "Устройства", "До 5 устройств")]:
            label(start, y+18, title)
            text(start, y+37, value, 12, bold)
        y += 89
        text(LEFT, y, "Состав архива", 18, bold)
        text(RIGHT, y-1, "TTF   /   WOFF2", 9.5, bold, VIOLET, "right")
        y += 13
        items = product["fonts"]
        rows = [wrap(item.get("note", ""), BODY, 9.5, RIGHT-LEFT-102) for item in items]
        heights = [max(59, 39+len(row)*12) for row in rows]
        extra = max(0, min(5, (757-y-sum(heights))/len(items)))
        for i, (item, row, height) in enumerate(zip(items, rows, heights)):
            rule(y)
            text(LEFT+26, y+40, "Аа", 31, faces.get(item.get("id"), bold), VIOLET, "center")
            text(LEFT+76, y+24, item["family"], 14, bold)
            for k, line in enumerate(row):
                text(LEFT+76, y+41+12*k, line, 9.5, BODY, MUTED)
            text(RIGHT, y+24, "%02d" % (i+1), 9, BODY, MUTED, "right")
            y += height + extra
        footer(1, 2)

        header(131)
        text(LEFT, 103, "Условия лицензии", 29, bold, WHITE)
        text(RIGHT, 101, "Редакция " + str(product.get("licenseVersion", "1.0")), 10, BODY, WHITE, "right")
        y = 163
        size = 10.3
        leading = 14
        wrapped = [wrap(term, BODY, size, RIGHT-LEFT-38) for term in terms]
        gap = (656-y-sum(leading*len(row)+19 for row in wrapped))/(len(terms)-1)
        for i, row in enumerate(wrapped):
            text(LEFT, y, "%02d" % (i+1), 12, bold, VIOLET)
            text(LEFT+38, y, LABELS[i], 13, bold)
            y += 19
            for line in row:
                text(LEFT+38, y, line, size)
                y += leading
            if i < len(terms)-1:
                rule(y + gap/2 - 7, LEFT+38)
                y += gap

        box(LEFT, 672, RIGHT-LEFT, 99, PALE)
        text(LEFT+15, 694, "Расширенные права и проверка лицензии", 12, bold)
        details = ("Продление не требуется. Чтобы использовать шрифты на более чем 5 устройствах, "
                   "распространять их в составе продукта или провести ребрендинг, свяжитесь со студией. "
                   "Для проверки подлинности укажите номер лицензии.")
        for i, line in enumerate(wrap(details, BODY, 9.5, RIGHT-LEFT-30)):
            text(LEFT+15, 710+12*i, line, 9.5)
        link(LEFT+15, 757, support, "mailto:" + support)
        link(LEFT+201, 757, telegram.replace("https://", ""), telegram)
        footer(2, 2)
        c.save()
        return out.getvalue()
