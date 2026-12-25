"""Unauthenticated browser-origin smoke test of the actual production cloud API.
No secrets, no billable inference, no updates to the live PWA.
"""
from playwright.sync_api import sync_playwright
import urllib.request, urllib.error, json
origin="https://pgerges83-rgb.github.io"
api="https://everymind-cloud-pilot-095b66c5.floot.app/_api/cloud-chat"
req=urllib.request.Request(api,method="OPTIONS",headers={"Origin":origin,"Access-Control-Request-Method":"POST","Access-Control-Request-Headers":"authorization,content-type"})
try:
    with urllib.request.urlopen(req, timeout=25) as r:
        status, cors, body=r.status,r.headers.get("access-control-allow-origin"),r.read().decode()
except urllib.error.HTTPError as e:
    status,cors,body=e.code,e.headers.get("access-control-allow-origin"),e.read().decode()
print("Independent HTTP preflight",json.dumps({"status":status,"allowOrigin":cors,"body":body[:120]}),flush=True)
with sync_playwright() as p:
    b=p.chromium.launch(headless=True)
    page=b.new_page()
    # Local test document has the real approved GitHub origin, but never changes public content.
    url=origin+"/apex-reality/__cloud-origin-smoke"
    page.route(url,lambda r:r.fulfill(status=200,content_type="text/html",body="<html><body>Cross-origin API smoke test</body></html>"))
    responses=[]
    page.on("response",lambda r:responses.append((r.status,r.url)) if api in r.url else None)
    page.goto(url)
    result=page.evaluate("""async ({api})=>{try{const r=await fetch(api,{method:"POST",mode:"cors",credentials:"omit",headers:{"Content-Type":"application/json","Authorization":"Bearer "+"A".repeat(43)},body:JSON.stringify({consent:true,tone:"casual",messages:[{role:"user",content:"Unauthorized synthetic smoke"}]})});return {status:r.status,body:await r.text()}}catch(e){return {error:String(e)}}}""",{"api":api})
    print("Actual browser origin",page.evaluate("location.origin"),"result",json.dumps(result),"network",responses,flush=True)
    b.close()
assert status==204 and cors==origin and result.get("status")==401, "Production cross-origin API is not usable yet; keep original PWA unchanged"
