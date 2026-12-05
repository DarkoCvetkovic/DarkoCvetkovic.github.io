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
        self.delay = False
        self.config = ENDPOINT

        def intercept(route):
            request = route.request
            if request.resource_type == "document":
                html, count = re.subn(r'data-formspree-endpoint="[^"]*"', f'data-formspree-endpoint="{self.config}"', (ROOT / "index.html").read_text())
                self.assertEqual(count, 1)
                route.fulfill(body=html, content_type="text/html")
            elif request.url == ENDPOINT:
                self.requests.append(request)
                if self.delay:
                    self.held = route
                else:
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
        self.submit("Message sent")
        self.assertEqual(len(self.requests), 1)
        self.assertEqual(self.requests[0].method, "POST")
        self.assertEqual(self.requests[0].headers["accept"], "application/json")
        self.assertIn("Sample message", self.requests[0].post_data)
        self.assertEqual(self.page.locator('[name="message"]').input_value(), "Sample message")

    def test_distinct_subjects(self):
        self.open()
        subjects = []
        for attempt in range(3):
            self.fill()
            self.page.select_option('[name="topic"]', 'Collaboration')
            if attempt == 2:
                self.page.locator('[name="topic"]').evaluate("el => el.selectedOptions[0].value = 'private user text'")
            self.submit("Message sent")
            body = self.requests[-1].post_data
            subject = re.search(r'name="subject"\r\n\r\n([^\r\n]+)', body)[1]
            topic = "Collaboration" if attempt < 2 else "Other"
            self.assertRegex(subject, rf"^Portfolio contact · {topic} · [a-f0-9]{{12}}$")
            self.assertIn('name="email"\r\n\r\ntest@example.org', body)
            subjects.append(subject)
            self.page.click("#finish-contact")
            self.page.click("#footer-contact")
        self.assertEqual(len(set(subjects)), 3)

    def test_reject_then_retry(self):
        self.open()
        self.fill()
        for code, text in [(422, "could not be confirmed"), (429, "Please wait")]:
            self.status = code
            self.submit(text)
            self.assertEqual(self.page.locator('[name="message"]').input_value(), "Sample message")
        self.status = 200
        self.submit("Message sent")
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

    def check_layout(self, width, height):
        self.page.set_viewport_size({"width": width, "height": height})
        self.open()
        self.fill()
        dialog = self.page.locator("#contact-dialog")
        button = self.page.locator("#submit-message")
        field = self.page.locator('[name="message"]')
        button.scroll_into_view_if_needed()

        def boxes():
            return [self.page.locator(selector).bounding_box() for selector in
                    ("#contact-dialog", "#message-form", '[name="message"]', "#submit-message", "#delivery")]

        initial = boxes()
        self.assertLessEqual(initial[0]["height"], height)
        self.assertLessEqual(initial[0]["width"], width)
        self.delay = True
        for code in (422, 200):
            button.click()
            self.page.locator("#delivery").get_by_text("Submitting…").wait_for()
            self.assertEqual(boxes(), initial)
            self.assertEqual(field.input_value(), "Sample message")
            self.assertFalse(field.is_editable())
            self.assertTrue(button.is_disabled())
            self.held.fulfill(status=code, json={"ok": code == 200})
            self.page.locator("#delivery").get_by_text("Message sent" if code == 200 else "could not be confirmed", exact=False).wait_for()
            self.assertEqual(field.input_value(), "Sample message")
            self.assertEqual(field.is_editable(), code != 200)
            self.assertEqual(button.is_enabled(), code != 200)
            if code != 200:
                self.assertEqual(boxes(), initial)
            else:
                self.assertEqual(dialog.bounding_box(), initial[0])
                self.assertFalse(button.is_visible())
                self.assertFalse(self.page.locator("#message-form").is_visible())
                close = self.page.locator("#finish-contact")
                self.assertTrue(close.evaluate("el => el === document.activeElement"))
                bounds = close.bounding_box()
                self.assertGreaterEqual(bounds["y"], 0)
                self.assertLessEqual(bounds["y"] + bounds["height"], height)
        self.page.locator("#message-form").evaluate("form => form.requestSubmit()")
        self.assertEqual(len(self.requests), 2)
        self.page.keyboard.press("Escape")
        self.assertTrue(self.page.locator("#footer-contact").evaluate("el => document.activeElement === el"))
        self.page.click("#footer-contact")
        self.assertEqual(field.input_value(), "")
        self.assertTrue(field.is_editable())
        self.assertTrue(button.is_enabled())
        self.assertTrue(dialog.is_visible())

    def test_phone_geometry(self):
        self.check_layout(390, 844)

    def test_desktop_geometry(self):
        self.check_layout(1280, 900)

    def test_small_phone_geometry(self):
        self.check_layout(320, 568)

    def test_landscape_geometry(self):
        self.check_layout(640, 320)

    def test_serbian_confirmation_keyboard(self):
        self.open()
        self.page.keyboard.press("Escape")
        self.page.select_option("#language", "sr-Latn")
        self.page.click("#footer-contact")
        self.fill()
        self.submit("Poruka je poslata")
        self.assertEqual(self.page.locator("#finish-contact").inner_text().strip(), "Zatvori")
        self.page.keyboard.press("Enter")
        self.assertFalse(self.page.locator("#contact-dialog").is_visible())
        self.assertTrue(self.page.locator("#footer-contact").evaluate("el => document.activeElement === el"))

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
