"""Test the guest-to-kitchen sample without any hosted account."""
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
    page = browser.new_page()
    page.set_default_timeout(25000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.route("**/*", lambda route: route.continue_() if route.request.url.startswith("http://127.0.0.1:8080/") else route.abort())
    base = "http://127.0.0.1:8080/"
    page.goto(base, wait_until="domcontentloaded", timeout=60000)
    page.wait_for_selector(".table-card svg[width='280']", state="attached")
    page.evaluate("document.fonts.ready")
    for width, height in [(1366,865),(390,844),(320,780),(768,990),(1024,800),(1440,960)]:
        page.set_viewport_size({"width":width,"height":height})
        page.wait_for_timeout(350)
        print(width, page.evaluate("document.documentElement.scrollWidth"))
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        if os.getenv("CAPTURE"):
            page.screenshot(path=f"/tmp/hero{width}.jpg",quality=90)
    page.get_by_text("Try the demo",exact=True).click()
    page.get_by_label("Add one Masala eggs").click()
    page.get_by_label("Add one Doodh patti").click()
    page.get_by_text("£11 total").wait_for()
    for label in ["Send demo order to kitchen","Start preparing","Mark served","Try again"]:
        page.get_by_text(label,exact=True).click()
    page.keyboard.press("Escape")
    page.get_by_role("dialog").wait_for(state="hidden")
    assert page.evaluate("document.activeElement.innerText.trim()")=="Try the demo"
    page.get_by_role("link",name="Pricing",exact=True).first.click()
    page.wait_for_timeout(1450)
    if os.getenv("CAPTURE"):
        page.screenshot(path="/tmp/plans.jpg",quality=85)
    page.goto(base+"?demo=1",wait_until="domcontentloaded")
    page.get_by_role("dialog").wait_for()
    assert not errors,errors
    print("Demo passed")
    browser.close()
