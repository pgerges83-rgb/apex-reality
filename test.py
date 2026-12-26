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
