"""Exercise the actual release candidate on the approved page origin.
Only local PWA assets are intercepted; the cloud API is real, with an invalid
synthetic token. No inference or account usage is permitted by this test.
"""
from pathlib import Path
from urllib.parse import urlsplit
import mimetypes
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
url="https://pgerges83-rgb.github.io/apex-reality/"
api="https://everymind-cloud-pilot-095b66c5.floot.app/_api/cloud-chat"
files={"index.html","sw.js","manifest.webmanifest","icon.svg","icon-192.png","icon-512.png","local-ai.mjs","pretrained.mjs","cloud-client.mjs","cloud-config.mjs"}
def serve(route):
    name=urlsplit(route.request.url).path.removeprefix("/apex-reality/") or "index.html"
    if name not in files:
        route.fulfill(status=404,body="Not found")
        return
    content_type="application/javascript" if name.endswith(".mjs") or name.endswith(".js") else mimetypes.guess_type(name)[0] or "application/octet-stream"
    route.fulfill(status=200,content_type=content_type,body=(root/name).read_bytes())
with sync_playwright() as p:
    browser=p.chromium.launch(headless=True)
    page=browser.new_page(viewport={"width":390,"height":844},is_mobile=True,has_touch=True,service_workers="block")
    page.route(url+"**",serve)
    page.goto(url)
    page.wait_for_function("!document.getElementById('cloudmode').disabled")
    assert page.evaluate("location.origin")=="https://pgerges83-rgb.github.io"
    page.locator('#cloudmode').check()
    page.locator('#cloudcode').fill('A'*43)
    page.locator('#cloudconsent').check()
    page.locator('#question').fill('Unauthorized synthetic test')
    with page.expect_response(lambda r:r.url==api and r.request.method=="POST",timeout=45000) as response:
        page.locator('#ask button.primary').click()
    assert response.value.status==401
    page.get_by_text("Private beta code invalid or expired",exact=False).wait_for()
    assert page.locator('#cloudcode').is_enabled()
    assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
    print("PASS: mobile release candidate, real production cross-origin HTTPS POST, CSP, authentication rejection, no inference",flush=True)
    browser.close()
