import os,sys,pathlib
from playwright.sync_api import sync_playwright
out=pathlib.Path('artifacts');out.mkdir(exist_ok=True)
url='http://127.0.0.1:3300'
with sync_playwright() as w:
 engine=sys.argv[1] if len(sys.argv)>1 else 'chromium'
 b=getattr(w,engine).launch(**(dict(executable_path=os.environ['CHROME'],args=['--disable-gpu']) if engine=='chromium' and 'CHROME' in os.environ else {}))
 errors=[]
 def login(user,width):
  p=b.new_page(viewport={'width':width,'height':900})
  p.on('pageerror',lambda e: errors.append(str(e)))
  p.on('console',lambda e: print(e.text[:140]) if e.type=='error' else None)
  p.set_default_timeout(6500)
  p.goto(url+('/teacher' if user=='anna' else '/server'))
  p.fill('[name=email]',user+'@example.test');p.fill('[name=password]','Jenga-demo-10');p.click('form button')
  p.wait_for_selector('header')
  return p
 c=login('owner',1440);t=login('anna',390)
 def snap(p,name):
  p.screenshot(path=out/(engine+'-'+name+'.png'))
  assert p.evaluate('document.documentElement.scrollWidth <= innerWidth'),name
 snap(c,'dashboard');snap(t,'today')
 print(t.inner_text('body')[:600],flush=True)
 def click(p,n):p.get_by_role('button',name=n,exact=True).first.click()
 assert '6 из 10' in t.inner_text('body')
 click(t,'Был')
 c.wait_for_selector('[data-lesson=first] .yes')
 t.wait_for_selector('[data-lesson=first] .yes')
 assert 'Осталось 4' in c.locator('[data-lesson=first]').inner_text()
 click(t,'Не был') if not t.locator('[data-lesson=second] button').count() else t.locator('[data-lesson=second]').get_by_text('Не был',exact=True).click()
 c.wait_for_selector('[data-lesson=second] .no')
 task=c.locator('[data-task]').filter(has_text='Не проведено')
 assert task.count()==1
 key=task.get_attribute('data-task')
 t.on('dialog',lambda dialog:dialog.accept());click(t,'Закрыть смену');t.get_by_text('Смена закрыта').wait_for()
 t.reload();t.get_by_text('Смена закрыта').wait_for();snap(t,'closed');snap(c,'results')
 click(c,'Задачи');assert c.locator('[data-task="'+key+'"]').count()==1;snap(c,'board')
 t.fill('[name=text]','Материалы получены');t.click('.composer button');click(c,'Чаты')
 c.get_by_text('Материалы получены',exact=True).wait_for()
 c.fill('[name=text]','Спасибо!');c.click('.composer button');click(t,'Чаты');t.get_by_text('Спасибо!',exact=True).wait_for();snap(t,'chat')
 for name in c.locator('nav button').all_text_contents():
  click(c,name);c.wait_for_timeout(80);assert c.locator('h1').inner_text()==name,name
  if name=='Расписание':snap(c,'schedule')
 click(c,'Главное')
 for width,height in [(1024,768),(1280,800),(1440,900),(1920,1080),(640,400)]:
  c.set_viewport_size(dict(width=width,height=height));snap(c,str(width))
 click(t,'Расписание')
 for width in [320,360,375,390,412,430,768,844]:
  t.set_viewport_size(dict(width=width,height=390 if width==844 else 800));snap(t,str(width))
 assert not errors,errors
 print(engine,b.version,'PASS')
