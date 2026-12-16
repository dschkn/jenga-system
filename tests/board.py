import os,json,pathlib
from playwright.sync_api import sync_playwright
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.environ.get('CHROME'),args=['--disable-gpu'])
 p=b.new_page(viewport={'width':1440,'height':900})
 p.goto('http://127.0.0.1:3300/server')
 p.fill('[name=email]','owner@example.test');p.fill('[name=password]','Jenga-demo-10');p.click('form button')
 p.wait_for_selector('header')
 p.get_by_role('button',name='Задачи',exact=True).click()
 first=p.locator('article').first
 key=first.get_attribute('data-task')
 first.drag_to(p.locator('.board>div').nth(1))
 p.wait_for_selector('.board>div:nth-child(2) article')
 p.reload();p.get_by_role('button',name='Задачи',exact=True).click()
 assert p.locator('.board>div:nth-child(2) article').first.get_attribute('data-task')==key
 print('DB drag/reload PASS')
 p.locator('.board>div:nth-child(2) article button').last.focus()
 p.keyboard.press('Enter');p.select_option('select[name=stage]','Готово');p.get_by_role('button',name='Сохранить').click()
 p.wait_for_selector('.board>div:nth-child(4) article')
 print('Keyboard move PASS')
 session=p.context.new_cdp_session(p)
 session.send('Performance.enable')
 baseline=p.locator('.board').bounding_box()['height']
 def simulate(route):
  req=route.request.post_data_json
  response=route.fetch()
  data=response.json()
  if req['op']=='state' and 'tasks' in data:
   data['tasks']=[dict(id=str(i),title='Задача '+str(i)+' · '+'Длинное описание '*8,stage='Неразобранное') for i in range(n)]
   data['revision']+=1000+n
  route.fulfill(json=data)
 p.route('**/api',simulate)
 logs=[]
 for n in [0,1,100,500,1000]:
  p.evaluate("window.dispatchEvent(new Event('focus'))")
  p.wait_for_function('(n)=>document.querySelectorAll("article").length===n',arg=n)
  assert p.locator('.board').bounding_box()['height']==baseline
  duration=p.evaluate('''async()=>{let x=document.querySelector(".board>div"),start=performance.now();for(let i=0;i<30;i++){x.scrollTop=x.scrollHeight*i/30;await new Promise(requestAnimationFrame)}return performance.now()-start}''')
  logs.append(dict(tasks=n,height=baseline,scroll30ms=round(duration),metrics=session.send('Performance.getMetrics')['metrics']))
  print(n,baseline,round(duration))
 pathlib.Path('artifacts/board.json').write_text(json.dumps(logs))
