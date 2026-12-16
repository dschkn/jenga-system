import os
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROME'),args=['--disable-gpu','--no-sandbox'])
 p=b.new_page(viewport=dict(width=1440,height=900))
 p.set_default_timeout(4500)
 errors=[]
 p.on('pageerror',lambda e: errors.append(str(e)))
 p.on('console',lambda m:print(m.text[:140]) if m.type=='error' else None)
 p.on('response', lambda r:errors.append(str(r.status)+r.url) if r.status>=400 else None)
 p.goto('http://127.0.0.1:3300/')
 p.get_by_text('Открыть локальное демо').click()
 p.wait_for_selector('aside')
 links=p.locator('nav a').evaluate_all('(links)=>links.map(a=>a.getAttribute("href"))')
 for href in links:
  if href=='/teacher':continue
  p.locator('nav a[href="'+href+'"]').first.click()
  p.wait_for_timeout(360)
  p.evaluate("document.fonts.ready")
  print(href,p.evaluate('document.documentElement.scrollWidth'),p.inner_text('main')[:95],flush=True)
  if href in ('/groups','/teacher-schedule','/tasks','/'):
   p.screenshot(path='artifacts/Jenga-'+(href[1:] or 'home')+'.png')
  assert not errors,errors
 b.close()
