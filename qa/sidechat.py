from playwright.sync_api import sync_playwright
import json
with sync_playwright() as pw:
 b=pw.chromium.launch(args=['--no-sandbox'])
 p=b.new_page(viewport={'width':1440,'height':960});p.set_default_timeout(3200);errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.goto('http://127.0.0.1:3000');p.wait_for_timeout(500)
 req=[]
 def answer(r):
  req.append(r.request.post_data_json['messages'])
  r.fulfill(body=json.dumps(dict(type='text',text=['It compares inertia with viscosity at that distance from the leading edge.','Yes. Doubling x doubles the local Reynolds number if speed and viscosity stay constant.'][min(len(req)-1,1)])))
 p.route('**/api/chat',answer)
 p.evaluate(r"""()=>{document.body.classList.remove('home');welcome.hidden=true;const {content}=message('assistant');showLesson(content,'## Laminar boundary layer\n\nMeasure the distance from the leading edge. The local Reynolds number \\(Re_x = \\frac{U_\\infty x}{\\nu}\\) changes along the flat plate.\n\n## Velocity profile (laminar)\n\n```brainwave\n{invalid}\n```\n\n## Key formulas\n\n```brainwave\n{"type":"formulas"}\n```\n\n## Guided practice\n\n```brainwave\n{invalid}\n```','flat plate')}""")
 p.wait_for_timeout(2400);print(errors,p.locator('.visual-error').count(),p.locator('section.visual-card').count(),flush=True)
 assert p.locator('section.visual-card svg').count() and p.locator('section.visual-card details').count()==2
 pt=p.locator('.assistant p').first.bounding_box();x,y=pt['x'],pt['y']+14
 p.mouse.move(x+160,y);p.mouse.down();p.mouse.move(x+35,y,steps=16);p.mouse.up();p.wait_for_timeout(150);print(p.evaluate('getSelection().toString()'))
 p.click('#clarify');p.click('#detach');p.click('#exit')
 p.evaluate("""()=>{let n=document.querySelector(".assistant p"),r=document.createRange();r.selectNodeContents(n);getSelection().removeAllRanges();getSelection().addRange(r)}""");p.wait_for_timeout(120);assert "frac" in p.evaluate("selectionText");p.evaluate("getSelection().removeAllRanges()")
 p.evaluate('getSelection().removeAllRanges()');p.locator('.assistant [data-tex]').first.click()
 for q in ['What does this ratio tell me?','So does it double if x doubles?']:
  p.fill('#doubt',q);p.press('#doubt','Enter');p.wait_for_timeout(350)
 print(errors,len(req),p.inner_text('#reply'),flush=True)
 assert len(req[1])==3 and 'frac' in req[1][0]['content'] and 'Selected:' not in req[1][-1]['content']
 p.click('#exit');p.click('#resume');assert p.locator('.my-doubt').count()==2
 assert not p.locator('#tabs').count()
 p.locator('#reply summary').first.click();p.wait_for_timeout(300);p.screenshot(path='qa/BrainWave-SideChat.png')
 p.evaluate('''()=>{let n=document.querySelector(".assistant p"),r=document.createRange();r.selectNodeContents(n);getSelection().removeAllRanges();getSelection().addRange(r)}''');p.wait_for_timeout(150);p.click('#clarify');p.fill('#doubt','Why?');p.press('#doubt','Enter');p.wait_for_timeout(400)
 assert len(req[2])==5 and 'Measure' in req[2][-1]['content'] and p.locator('.my-doubt').count()==3
 p.evaluate('clearThreads()');p.click('#resume');p.fill('#doubt','How do I start?');p.press('#doubt','Enter');p.wait_for_timeout(400);assert len(req[3])==1 and 'Selected:' not in req[3][0]['content']
 p.set_viewport_size({'width':390,'height':850});print(p.evaluate('document.body.scrollWidth'),errors);assert not errors
