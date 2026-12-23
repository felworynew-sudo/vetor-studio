# Vetor fonts shop (VPS)

Публичный репозиторий сайта остаётся полностью открытым: в нём нет ни файлов
платных шрифтов, ни ключей ЮKassa, ни лицензий/заказов. Здесь лежит только
серверный код, который разворачивается на VPS в `/opt/fonts-shop`.

## Как работает

1. `POST /fonts/create` с `Origin: https://vetor-studio.ru` и `{email}` создаёт
   платёж в ЮKassa (тот же магазин, что и чаевые `/tips/*`) на действующую
   цену из `store/product.json` (сейчас 850 ₽).
2. ЮKassa возвращает `confirmation_url`; сайт перенаправляет покупателя на
   оплату и возвращает на `https://vetor-studio.ru/fonts?order=<uuid>`.
3. `GET /fonts/order/<uuid>` проверяет статус платежа запросом к ЮKassa
   (сумма и metadata сверяются), после `succeeded` выдаёт персональный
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

## Эксплуатация

Устанавливать server.py и orders.py вместе. Перед обновлением сохранять каталог
магазина, включая data и store. В рабочий продукт добавлять id семейства из
src/data/fonts.json и явный массив files с путями относительно store.
При старте проверяются файлы. Версии сохраняются в data/catalog для старых покупок.

При первом старте заказы из data/orders.json переносятся в data/orders.sqlite3.
Ошибка чтения прерывает запуск. Исходный журнал сохраняется. После переключения
делать согласованные резервные копии SQLite и каталога версий. При откате после
реальных продаж сохранять новые заказы и сверять их с ЮKassa.

В POST /fonts/create передаются email, version из GET /fonts/product и attempt
(UUID браузера). При повторе той же операции сохранять attempt. Сервер проверяет
статус через ЮKassa по запросу и в фоне. Для ускорения можно подключить события
payment.succeeded и payment.canceled к https://api.vetor-studio.ru/fonts/webhook
через кабинет ЮKassa, если это не нарушит обработку других продуктов магазина.
Событие запускает повторную сверку с API, само по себе лицензию не выдаёт.

Для доставки писем использовать настройки SMTP_HOST, SMTP_PORT, SMTP_USER,
SMTP_PASSWORD, SMTP_FROM в закрытом файле конфигурации сервера.
Порт 465 использует TLS, 587 использует STARTTLS. Не помещать конфигурацию,
материалы архивов и данные заказов в репозиторий. Проверка без сетевых платежей
и писем из папки модуля — python3 -B test_shop.py -v.
