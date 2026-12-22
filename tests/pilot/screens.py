from playwright.sync_api import sync_playwright
import json,time,os
from urllib.parse import urlparse
env=dict(x.strip().split('=',1) for x in open('.env') if '=' in x)
host=urlparse(env['VITE_SUPABASE_URL'].strip('"')).hostname
user=dict(id="test",email="team@example.test",user_metadata={},app_metadata={},aud="authenticated",role="authenticated")
session=dict(access_token="fixture",refresh_token="fixture",expires_at=int(time.time())+3600,token_type="bearer",user=user)
restaurant=dict(id="cafe",name="Juniper Café",slug="juniper",currency="GBP",plan="pro",published=True)
branch=dict(id="main",name="Lahore",timezone="Asia/Karachi",opening_hours={},sort=0)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
 p=b.new_page(viewport={'width':390,'height':850})
 p.set_default_timeout(14000)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)[:150]))
 def route(r):
  u=urlparse(r.request.url)
  if u.hostname=='127.0.0.1':return r.continue_()
  if u.hostname!=host:return r.abort()
  data={'user':user,'restaurant_members':[{'role':role,'restaurants':restaurant}],'branches':[branch],'till_day':{'day':'2026-12-22','entries':[],'unpaid':0},'overview_totals':dict(orders=0,revenue=0,byStatus=dict(new=0,preparing=0,served=0,cancelled=0),waiter=0,bill=0,tables=0)}.get(u.path.split('/')[-1],[])
  r.fulfill(json=data)
 p.route('**/*',route)
 p.route_web_socket('wss://**', lambda ws: ws.close())
 role="owner"
 def visit(path,match):
  p.goto('http://127.0.0.1:8080'+path,wait_until="domcontentloaded")
  try:p.get_by_text(match,exact=False).first.wait_for(state="visible")
  except:print(p.locator('body').inner_text()[:350]);raise
  p.wait_for_timeout(7000 if path=='/login' else 800)
  assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
  print(path,match,p.evaluate('document.documentElement.scrollWidth'),p.url,flush=True)
 visit('/login','Forgot password?')
 p.get_by_text('Forgot password?').click()
 p.get_by_text('Send reset link').wait_for()
 visit('/login?reset=1','Save password')
 p.evaluate('([key,val])=>localStorage.setItem(key,val)',['sb-'+host.split('.')[0]+'-auth-token',json.dumps(session)])
 visit('/dashboard/profile','Kitchen team')
 visit('/dashboard/billing','Account & support')
 visit('/dashboard/orders','Counter reconciliation')
 p.get_by_text('Counter reconciliation',exact=False).first.click()
 p.get_by_text('Export this day').wait_for()
 p.set_viewport_size({'width':1320,'height':960})
 visit('/dashboard','Juniper')
 role='staff'
 visit('/dashboard/profile','Kitchen orders')
 assert p.url.endswith('/dashboard/orders')
 assert not p.get_by_text('Counter reconciliation',exact=False).count()
 assert not errors,errors
 print('PASS')
 b.close()
