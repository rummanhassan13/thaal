"""Serve the built public directory locally and verify the navigation fallback."""
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright

handler = partial(SimpleHTTPRequestHandler, directory=".output/public")
with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as pw:
    Thread(target=server.serve_forever, daemon=True).start()
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
    ctx = browser.new_context()
    page = ctx.new_page()
    base = f"http://127.0.0.1:{server.server_port}"
    page.goto(base + "/offline.html")
    page.evaluate("navigator.serviceWorker.register('/sw.js')")
    page.wait_for_function("navigator.serviceWorker.controller !== null", timeout=25000)
    ctx.set_offline(True)
    page.goto(base + "/m/offline-test")
    assert "You're offline" in page.locator("body").inner_text()
    print("Offline navigation passed")
    browser.close()
    server.shutdown()
