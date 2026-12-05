"""Run with Python Playwright and Chromium: python tests/contact_mobile.py."""
import re
import shutil
import threading
import unittest
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
ENDPOINT = "https://formspree.io/f/mockform"


class ContactTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory=ROOT))
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()
        cls.runtime = sync_playwright().start()
        cls.browser = cls.runtime.chromium.launch(executable_path=shutil.which("chromium"), args=["--no-sandbox"])

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.runtime.stop()
        cls.server.shutdown()
        cls.server.server_close()

    def setUp(self):
        self.page = self.browser.new_page(viewport={"width": 390, "height": 844}, is_mobile=True)
        self.addCleanup(self.page.close)
        self.requests = []
        self.status = 200
        self.config = ENDPOINT

        def intercept(route):
            request = route.request
            if request.resource_type == "document":
                html, count = re.subn(r'data-formspree-endpoint="[^"]*"', f'data-formspree-endpoint="{self.config}"', (ROOT / "index.html").read_text())
                self.assertEqual(count, 1)
                route.fulfill(body=html, content_type="text/html")
            elif request.url == ENDPOINT:
                self.requests.append(request)
                route.fulfill(status=self.status, json={"ok": self.status == 200})
            elif request.url.endswith("/api/contact") or request.url.startswith("https://formspree.io/"):
                self.requests.append(request)
                route.abort()
            elif request.url.startswith(self.origin):
                route.continue_()
            else:
                route.abort()

        self.origin = f"http://127.0.0.1:{self.server.server_port}"
        self.page.route("**/*", intercept)

    def open(self, query=""):
        self.page.goto(self.origin + "/" + query)
        if not self.page.locator("#contact-dialog").is_visible():
            self.page.click("#footer-contact")
        self.assertEqual(self.requests, [])

    def fill(self):
        for field, value in [("firstName", "Example"), ("email", "test@example.org"), ("message", "Sample message")]:
            self.page.locator(f'[name="{field}"]').fill(value)

    def submit(self, expected):
        self.page.click("#submit-message")
        self.page.get_by_role("status").filter(has_text=expected).wait_for()

    def test_accept(self):
        self.open()
        self.assertTrue(self.page.locator("#contact-processor").is_visible())
        self.fill()
        self.submit("Formspree accepted")
        self.assertEqual(len(self.requests), 1)
        self.assertEqual(self.requests[0].method, "POST")
        self.assertEqual(self.requests[0].headers["accept"], "application/json")
        self.assertIn("Sample message", self.requests[0].post_data)
        self.assertEqual(self.page.locator('[name="message"]').input_value(), "")

    def test_reject_then_retry(self):
        self.open()
        self.fill()
        for code, text in [(422, "could not be confirmed"), (429, "Please wait")]:
            self.status = code
            self.submit(text)
            self.assertEqual(self.page.locator('[name="message"]').input_value(), "Sample message")
        self.status = 200
        self.submit("Formspree accepted")
        self.assertEqual(len(self.requests), 3)

    def test_unconfigured(self):
        self.config = ""
        self.open("?endpoint=" + ENDPOINT)
        self.assertFalse(self.page.locator("#message-form").is_visible())
        self.assertTrue(self.page.locator(".contact-alternative a").is_visible())

    def test_invalid_config(self):
        self.config = ENDPOINT + "?recipient=elsewhere"
        self.open()
        self.assertFalse(self.page.locator("#message-form").is_visible())

    def test_validation_only(self):
        self.open("?contact=test")
        self.fill()
        self.submit("Nothing was sent")
        self.assertEqual(self.requests, [])

    def test_invalid_and_honeypot(self):
        self.open()
        self.page.click("#submit-message")
        self.assertEqual(self.requests, [])
        self.fill()
        self.page.locator('[name="_gotcha"]').evaluate("el => el.value = 'filled'")
        self.submit("Submission blocked")
        self.assertEqual(self.requests, [])


if __name__ == "__main__":
    unittest.main()
