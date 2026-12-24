"""Run with python3 -m unittest -v test_shop. No requests to the payment provider."""
import importlib.util
import concurrent.futures
import json
import os
import tempfile
import threading
import time
import unittest
import urllib.request
import urllib.error
import uuid
import zipfile
import io
from pathlib import Path
from unittest.mock import patch


class Checkout(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        root = Path(temp.name)
        store = root / "store"
        (store / "fonts").mkdir(parents=True)
        (store / "fonts/Test.ttf").write_bytes(b"fixture")
        (store / "product.json").write_text(json.dumps({
            "price": "850.00", "fonts": [{"family": "Test", "files": ["fonts/Test.ttf"]}]
        }))
        data = root / "data"
        data.mkdir()
        (data / "orders.json").write_text('{"orders": {}, "next_license": 7}')
        (root / "test.conf").write_text("YOOKASSA_SHOP_ID=demo\nYOOKASSA_SECRET_KEY=demo\n")
        cfg = {"FONTS_ENV_FILE": str(root / "test.conf"), "FONTS_STORE_DIR": str(store),
               "FONTS_DATA_DIR": str(data), "FONTS_PRICE": "850.00", "YOOKASSA_API_BASE": "http://127.0.0.1:1"}
        spec = importlib.util.spec_from_file_location("test_server", Path(__file__).with_name("server.py"))
        self.shop = importlib.util.module_from_spec(spec)
        with patch.dict(os.environ, cfg):
            spec.loader.exec_module(self.shop)
        self.created = []
        self.payment = None
        self.shop.yookassa_request = self.provider
        http = self.shop.ThreadingHTTPServer(("127.0.0.1", 0), self.shop.Handler)
        threading.Thread(target=http.serve_forever, kwargs={"poll_interval": .025}, daemon=True).start()
        self.addCleanup(http.server_close)
        self.addCleanup(http.shutdown)
        self.base = "http://127.0.0.1:%s/fonts/" % http.server_address[1]
        self.data = {"email": "buyer@example.com", "attempt": str(uuid.uuid4()), "version": self.shop.PRODUCT["version"]}

    def provider(self, path, method="GET", body=None, idempotence_key=None):
        if method == "POST":
            self.created.append(idempotence_key)
            self.payment = dict(id="test", status="pending", paid=False,
                                amount=body["amount"], metadata=body["metadata"],
                                confirmation={"confirmation_url": "https://example.com/pay"})
        return 200, self.payment

    def request(self, path, data=None, status=200):
        req = urllib.request.Request(self.base+path, data=json.dumps(data).encode() if data else None,
                                     headers={"Origin": "https://vetor-studio.ru", "Content-Type": "application/json"})
        try:
            res = urllib.request.urlopen(req, timeout=5)
        except urllib.error.HTTPError as ex:
            res = ex
        with res:
            self.assertEqual(status, res.status)
            return res.read() if path.startswith("download/") else json.load(res)

    def test_purchase(self):
        order_id = self.request("create", self.data)["order_id"]
        self.assertEqual(self.request("create", self.data)["order_id"], order_id)
        self.assertEqual(self.created, [order_id])
        self.shop.PRODUCT["price"] = "950.00"
        (self.shop.STORE_DIR / "fonts/Test.ttf").write_bytes(b"changed")
        self.payment.update(status="succeeded", paid=True)
        order = self.shop.get_order(order_id)
        with concurrent.futures.ThreadPoolExecutor(4) as pool:
            numbers = list(pool.map(lambda i: self.shop.refresh_payment(order, True)["license_number"], range(8)))
        self.assertEqual(len(set(numbers)), 1)
        self.assertTrue(numbers[0].endswith("000007"))
        result = self.request("order/"+order_id)
        self.assertTrue(result["paid"])
        self.assertEqual(result["amount"], "850.00")
        archive = self.request(result["download_url"].split("/fonts/")[1])
        with zipfile.ZipFile(io.BytesIO(archive)) as z:
            self.assertEqual(z.read("fonts/Test.ttf"), b"fixture")
            self.assertIn(numbers[0], z.read("LICENSE.txt").decode())
            self.assertIn("Test", z.read("README.txt").decode())
            self.assertIsNone(z.testzip())
            self.assertTrue(z.read("LICENSE.pdf").startswith(b"%PDF-"))
            self.assertIn(numbers[0], z.read("LICENSE.html").decode())
            for term in self.shop.LICENSE_TERMS:
                self.assertIn(term, z.read("LICENSE.html").decode())
                self.assertIn(term, z.read("LICENSE.txt").decode())
        # The client may finish reading the response before the handler commits.
        reopened = self.shop.Orders(self.shop.DATA_DIR, self.shop.PRODUCT)
        deadline = time.monotonic() + 10
        while not reopened.get(order_id)["downloads"] and time.monotonic() < deadline:
            time.sleep(.025)
        self.assertEqual(reopened.get(order_id)["downloads"], 1)

    def test_closed_tab_and_mail(self):
        order_id = self.request("create", self.data)["order_id"]
        self.payment.update(status="succeeded", paid=True)
        self.shop.MAIL = True
        self.shop.YK["SMTP_FROM"] = "test@example.com"
        with patch.object(self.shop.smtplib, "SMTP_SSL") as client:
            self.shop.reconcile()
            self.shop.reconcile()
            send = client.return_value.send_message
            self.assertEqual(send.call_count, 1)
            self.assertIn(order_id, send.call_args[0][0].get_content())
        self.assertTrue(self.request("order/"+order_id)["paid"])

    def test_pending_cancel(self):
        order_id = self.request("create", self.data)["order_id"]
        res = self.request("order/"+order_id)
        self.assertEqual(res["status"], "pending")
        self.assertNotIn("download_url", res)
        self.payment.update(status="canceled")
        self.request("webhook", {"event": "payment.canceled", "object": {"id": "test"}})
        self.assertEqual(self.request("order/"+order_id)["status"], "canceled")
        self.request("order/unknown", status=404)

    def test_repeat_notification(self):
        order_id = self.request("create", self.data)["order_id"]
        self.payment.update(status="succeeded", paid=True)
        for i in range(2):
            self.request("webhook", {"event": "payment.succeeded", "object": {"id": "test"}})
        self.assertTrue(self.request("order/"+order_id)["license_number"].endswith("000007"))

    def test_price_changed_before_submit(self):
        self.data["version"] = "old"
        self.request("create", self.data, 409)
        self.assertFalse(self.created)

    def test_lost_response(self):
        def lost(*a, **kwargs):
            self.provider(*a, **kwargs)
            raise TimeoutError()
        self.shop.yookassa_request = lost
        self.request("create", self.data, 503)
        self.shop.yookassa_request = self.provider
        order_id = self.request("create", self.data)["order_id"]
        self.assertEqual(self.created, [order_id, order_id])

    def test_invalid_legacy_store(self):
        target = self.shop.DATA_DIR / "damaged"
        target.mkdir()
        (target/"orders.json").write_text("{")
        with self.assertRaises(ValueError):
            self.shop.Orders(target, self.shop.PRODUCT)
        self.assertEqual((target/"orders.json").read_text(), "{")


if __name__ == "__main__":
    unittest.main()
