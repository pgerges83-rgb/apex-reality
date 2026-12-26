from playwright.sync_api import sync_playwright
import http.server,threading,os,json
class Handler(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
 def do_GET(self):
  
  if old and self.path in ['/','/index.html','/sw.js']:self.path='/old-'+(self.path[1:] or 'index.html')
  super().do_GET()
old=True
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),Handler)
threading.Thread(target=srv.serve_forever,daemon=True).start()
url='http://127.0.0.1:%d/'%srv.server_port
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
 p=b.new_page(viewport={'width':375,'height':812},has_touch=True)
 p.set_default_timeout(5000)
 errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto(url);p.evaluate('navigator.serviceWorker.ready.then(()=>true)')
 p.evaluate("""localStorage.setItem('everymind.preferences',JSON.stringify({remember:true,tone:'direct'}))""")
 def update(version):
  p.evaluate("navigator.serviceWorker.getRegistration().then(r=>r.update()).then(()=>true)")
  p.wait_for_function("document.body.innerText.includes('V0.'+%d)"%version)
  p.wait_for_function("document.querySelector('#tone').value==='direct'")
 old=False;update(33)
 print('upgraded')
 calls=[]
 def block(r):
  calls.append(r.request.post_data_json);r.abort()
 p.route('https://everymind-cloud-pilot-095b66c5.floot.app/**',block)
 p.fill('#question','test draft')
 buttons=p.locator('#agents button')
 assert buttons.count()==20
 for i in range(20):
  btn=buttons.nth(i);btn.tap()
  assert p.inner_text('#chosen')==btn.inner_text() and p.input_value('#question')=='test draft'
 assert not calls and not p.is_checked('#cloudmode')
 p.click('#send');assert p.input_value('#question')=='test draft'
 p.check('#cloudmode');p.fill('#cloudcode','X'*43);p.click('#send');assert not calls
 p.check('#cloudconsent')
 for i in range(20):
  btn=buttons.nth(i);name=btn.inner_text();btn.tap();assert len(calls)==i
  p.click('#send');p.wait_for_function('pending.size===0')
  assert calls[-1]['messages']==[{'role':'user','content':'Topic: '+name+'\ntest draft'}]
  assert p.input_value('#question')=='test draft'
 assert len(calls)==20 and not errors,errors
 assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
 p.click('#erase');assert not p.input_value('#question') and not p.is_visible('#topic')
 p.uncheck('#cloudmode');p.context.set_offline(True);p.reload();assert 'V0.33' in p.inner_text('body')
 print('20 categories / consent / draft / offline passed')
 p.context.set_offline(False);old=True;update(32);print('rollback passed')
