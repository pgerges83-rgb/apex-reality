from playwright.sync_api import sync_playwright,expect
import http.server,threading,os,json
class Handler(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
 def do_GET(self):
  
  if 'If-Modified-Since' in self.headers:del self.headers['If-Modified-Since']
  if old and self.path in ['/','/index.html','/sw.js']:self.path='/old-'+(self.path[1:] or 'index.html')
  if self.path=='/':self.path='/index.html'
  super().do_GET()
old=False
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),Handler)
threading.Thread(target=srv.serve_forever,daemon=True).start()
url='http://127.0.0.1:%d/'%srv.server_port
with sync_playwright() as pw:
 b=pw.webkit.launch()
 p=b.new_page(**pw.devices['iPhone 13 Pro'])
 p.set_default_timeout(5000)
 errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.set_default_timeout(15000)
 requests=[]
 def check(r):
  requests.append(r.request.url)
  r.abort()
 p.on('request',lambda r:requests.append(r.url) if 'floot.app' in r.url or 'huggingface' in r.url or 'jsdelivr' in r.url else None)
 p.route('**/_api/cloud-chat',check)
 p.goto(url)
 expect(p.locator('#cloudcode')).to_be_visible()
 assert not p.is_visible('#pretrained') and not p.is_visible('#localmode')
 assert not p.is_checked('#cloudconsent')
 p.fill('#question','draft')
 for btn in p.locator('#agents button').all():
  btn.tap()
  assert p.inner_text('#chosen')==btn.inner_text()
 assert p.locator('#agents button').count()==20
 p.locator('#agents button').first.tap()
 p.tap('#send')
 expect(p.locator('#cloudcode')).to_be_focused()
 p.fill('#cloudcode','X'*43)
 p.tap('#send')
 assert not requests and not p.is_checked('#cloudconsent')
 p.check('#cloudconsent')
 with p.expect_request('**/_api/cloud-chat') as req:
  p.tap('#send')
 expect(p.locator('#results article')).to_be_visible()
 expect(p.locator('#cloudcode')).to_be_disabled()
 expect(p.locator('#results article')).not_to_contain_text('thinking')
 print(requests,errors,p.inner_text('#results'))
 assert req.value.url.endswith('/_api/cloud-chat')
 assert requests and all(x.endswith('/_api/cloud-chat') for x in requests),requests
 assert p.input_value('#question')=='draft'
 assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
 p.get_by_text('Disconnect and forget code').click()
 assert not p.input_value('#cloudcode') and not p.is_checked('#cloudconsent')
 for i in range(3):
  p.reload()
  expect(p.locator('#cloudcode')).to_be_visible()
  assert not p.is_visible('#pretrained')
 assert not errors,errors
 print('iPhone WebKit passed')

# Exercise actual worker replacement, offline shell and rollback on the same origin.
import subprocess
for name in ['index.html','sw.js']:
 with open('old-'+name,'wb') as out:
  subprocess.run(['git','show','b42f8892b8d357f627b0b207998a2fccd12fc4d6:'+name],stdout=out,check=True)
with sync_playwright() as pw:
 b=pw.webkit.launch()
 ctx=b.new_context(**pw.devices['iPhone 13 Pro'])
 p=ctx.new_page()
 p.set_default_timeout(30000)
 old=True
 p.goto(url)
 p.wait_for_function("navigator.serviceWorker.controller !== null")
 def cached(version):
  p.wait_for_function("v => caches.keys().then(keys => keys.includes('everymind-shell-v'+v+'-apex-reality'))",arg=version)
 cached(35)
 saved={'tone':'direct','remember':True,'adapt':False}
 p.evaluate("(v)=>localStorage.setItem('everymind.preferences',JSON.stringify(v))",saved)
 p.fill('#question','unsent upgrade draft')
 def switch(to_old,version):
  global old
  old=to_old
  p.evaluate("""() => { window.workerChanged=false; navigator.serviceWorker.addEventListener('controllerchange',()=>window.workerChanged=true,{once:true}); }""")
  p.evaluate("navigator.serviceWorker.getRegistration().then(r=>r.update()).then(()=>true)")
  p.wait_for_function("window.workerChanged === true")
  cached(version)
  assert p.input_value('#question')=='unsent upgrade draft'
  assert p.evaluate("JSON.parse(localStorage.getItem('everymind.preferences'))")==saved
 switch(False,36)
 p.reload()
 expect(p.locator('#cloudcode')).to_be_visible()
 assert not p.is_visible('#pretrained')
 ctx.set_offline(True)
 p.reload()
 expect(p.locator('#cloudcode')).to_be_visible()
 assert not p.is_visible('#pretrained')
 assert p.evaluate("JSON.parse(localStorage.getItem('everymind.preferences'))")==saved
 ctx.set_offline(False)
 p.fill('#question','unsent upgrade draft')
 switch(True,35)
 p.reload()
 assert p.evaluate("JSON.parse(localStorage.getItem('everymind.preferences'))")==saved
 print('Worker upgrade, offline reload and rollback passed')
 b.close()
