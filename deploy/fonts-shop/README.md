# Vetor fonts shop (VPS)

Публичный репозиторий сайта остаётся полностью открытым: в нём нет ни файлов
платных шрифтов, ни ключей ЮKassa, ни лицензий/заказов. Здесь лежит только
серверный код, который разворачивается на VPS в `/opt/fonts-shop`.

## Как работает

1. `POST /fonts/create` с `Origin: https://vetor-studio.ru` и `{email}` создаёт
   платёж в ЮKassa (тот же магазин, что и чаевые `/tips/*`) на фиксированную
   цену из `store/product.json` (сейчас 850 ₽).
2. ЮKassa возвращает `confirmation_url`; сайт перенаправляет покупателя на
   оплату и возвращает на `https://vetor-studio.ru/fonts?order=<uuid>`.
3. `GET /fonts/order/<uuid>` проверяет статус платежа запросом к ЮKassa
   (сумма и metadata сверяются), после `succeeded` выдаёт одноразовый
   `download_token` и ссылку на скачивание.
4. `GET /fonts/download/<uuid>?token=...` собирает ZIP со шрифтами из
   `store/fonts`, персональной лицензией `LICENSE.txt` / `LICENSE.pdf` и
   `README.txt`. Файлы шрифтов лежат только в `/opt/fonts-shop/store`
   (права 600/700, не отдаются Caddy напрямую).

## Развёртывание

- `/opt/fonts-shop/server.py` — этот сервер;
- `/opt/fonts-shop/store/` — `product.json` и `fonts/` (загружаются отдельно,
  не коммитятся в публичный репозиторий);
- `/opt/fonts-shop/.env` — ключи `YOOKASSA_*` (mode 600, владелец `fontshop`);
- `/opt/fonts-shop/DejaVuSans.ttf` — шрифт для PDF-лицензии (если доступен `fpdf2`;
  на VPS стоит системный Python 3.9 без pip, сервер использует только stdlib);
- `fonts-shop.service` — systemd-юнит на `127.0.0.1:8098`;
- Caddy: `handle /fonts/* { reverse_proxy 127.0.0.1:8098 }` в блоке
  `api.vetor-studio.ru`.

Архив всегда содержит `LICENSE.txt`, `LICENSE.html` (для печати/PDF) и `README.txt`;
`LICENSE.pdf` добавляется автоматически, если в окружении доступен `fpdf2`.

Проверка: `GET https://api.vetor-studio.ru/fonts/health`.
