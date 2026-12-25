"""UI/security fixture test only; hosted real AI was validated separately."""
from pathlib import Path
import functools, http.server, json, shutil, tempfile, threading
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parents[1]
fake="https://everymind-test.floot.app"
with tempfile.TemporaryDirectory() as temp:
    d=Path(temp)
    for name in ['index.html','sw.js','manifest.webmanifest','icon.svg','icon-192.png','icon-512.png','local-ai.mjs','pretrained.mjs','cloud-client.mjs','cloud-config.mjs']:
        shutil.copy(root/name,d/name)
    # Test fail-closed as a fixture, then a fake provider; never alter the release config.
    (d/'cloud-config.mjs').write_text("export const CLOUD_ENDPOINT='';export const CLOUD_PAIRING_URL='';")
    server=http.server.ThreadingHTTPServer(("127.0.0.1",0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=temp))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    url=f"http://127.0.0.1:{server.server_port}/"
    try:
        with sync_playwright() as p:
            browser=p.chromium.launch(headless=True)
            context=browser.new_context(viewport={"width":390,"height":844},is_mobile=True,has_touch=True,service_workers="block")
            page=context.new_page()
            page.goto(url)
            page.wait_for_timeout(200)
            assert page.locator('#cloudmode').is_disabled()
            assert not page.locator('#cloudpanel').is_visible()
            page.close()
            # Fixture config solely for UI testing, never shipped in candidate.
            (d/'cloud-config.mjs').write_text(f"export const CLOUD_ENDPOINT='{fake}/_api/cloud-chat';export const CLOUD_PAIRING_URL='{fake}/';")
            html=(d/'index.html').read_text()
            (d/'index.html').write_text(html.replace("connect-src 'self'","connect-src 'self' "+fake))
            page=context.new_page()
            calls=[]
            def intercept(route):
                req=route.request
                headers={'access-control-allow-origin':url.rstrip('/'),'access-control-allow-methods':'POST, OPTIONS','access-control-allow-headers':'authorization,content-type','content-type':'application/json'}
                if req.method=="OPTIONS":
                    route.fulfill(status=204,headers=headers,body="")
                else:
                    calls.append({"body":req.post_data_json,"authorization":req.headers.get("authorization")})
                    route.fulfill(status=200,headers=headers,body=json.dumps({"answer":"Fixture answer","model":"gpt-6-luna","durationMs":7,"requestId":"fixture"}))
            page.route(fake+'/**',intercept)
            page.goto(url)
            page.wait_for_function("!document.getElementById('cloudmode').disabled")
            page.locator('#cloudmode').check()
            page.locator('#cloudcode').fill('A'*43)
            page.locator('#question').fill('Test without consent')
            page.locator('#ask button.primary').click()
            page.get_by_text('Cloud processing requires your consent.',exact=False).wait_for()
            assert calls==[]
            page.locator('#cloudconsent').check()
            page.locator('#question').fill('First prompt')
            page.locator('#ask button.primary').click()
            page.get_by_text('Fixture answer',exact=False).wait_for()
            assert len(calls)==1 and calls[0]['authorization']=='Bearer '+'A'*43
            assert calls[0]['body']['messages']==[{'role':'user','content':'First prompt'}]
            assert page.locator('#cloudcode').input_value()=='' and page.locator('#cloudcode').is_disabled()
            page.locator('#question').fill('Follow-up')
            page.locator('#ask button.primary').click()
            page.wait_for_function("document.getElementById('results').textContent.includes('Fixture answer')")
            page.wait_for_timeout(350)
            assert len(calls)==2 and len(calls[1]['body']['messages'])==3
            page.locator('#erase').click()
            page.locator('#question').fill('After clear')
            page.locator('#ask button.primary').click()
            page.wait_for_timeout(350)
            assert len(calls)==3 and len(calls[2]['body']['messages'])==1
            assert not page.evaluate("JSON.stringify(localStorage).includes('AAAAAAAAAAAAAAAA') || JSON.stringify(sessionStorage).includes('AAAAAAAAAAAAAAAA')")
            page.locator('#cloudmode').uncheck()
            assert not page.locator('#cloudpanel').is_visible()
            assert page.locator('#cloudcode').input_value()==''
            assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
            browser.close()
            print('PASS: disabled configuration, consent, token clearing, actual client network shape, context, erase, disconnect, no persistent token, mobile layout (mock provider fixture only)')
    finally:
        server.shutdown()
