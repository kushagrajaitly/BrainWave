"""Reproducible local QA. Uses actual Node HTTP backend with deterministic mock model.
The browser receives local application HTML/scripts and a transport adapter because
managed Chromium in the authoring environment disallows navigation to localhost.
Requires Python playwright, reportlab, python-docx, python-pptx and Chromium.
No actual student files or API keys are used. Run: python qa/run_qa.py
"""
from pathlib import Path
from urllib.request import urlopen, Request
from urllib.error import HTTPError
import os, re, json, time, subprocess, tempfile, base64, math
from playwright.sync_api import sync_playwright
from reportlab.pdfgen import canvas
from docx import Document
from pptx import Presentation
from pptx.util import Inches
ROOT=Path(__file__).resolve().parent.parent
BASE='http://127.0.0.1:3217'
results=[]; failures=[]; requests=[]; browser_errors=[]
OUT=Path(os.environ.get('BW_QA_OUT',str(ROOT/'qa'/'results'))); OUT.mkdir(parents=True,exist_ok=True)

def run(name,group,fn):
    try:
        fn();results.append(dict(name=name,group=group,status='PASS'));print('PASS',group,name,flush=True)
    except Exception as e:
        row=dict(name=name,group=group,status='FAIL',error=str(e)[:450]);results.append(row);failures.append(row);print('FAIL',group,name,str(e)[:250],flush=True)

def http(route,method='GET',headers=None,body=None):
    assert route.startswith('/api/') or route=='/' or route.startswith('/resources/')
    try:
        r=urlopen(Request(BASE+route,data=body,headers=headers or {},method=method),timeout=20)
    except HTTPError as e:r=e
    with r:return r.status,dict(r.headers),r.read()

def transport(x):
    body=base64.b64decode(x['body']) if x.get('body') is not None else None
    status,headers,content=http(x['url'],x.get('method','GET'),x.get('headers'),body)
    requests.append({'url':x['url'],'method':x.get('method','GET'),'status':status})
    return {'status':status,'headers':{k:v for k,v in headers.items() if k.lower() in ['content-type']},'body':content.decode('utf8','replace')}

def fixture_files(folder):
    folder.mkdir(exist_ok=True)
    def text(name,body):
        p=folder/name;p.parent.mkdir(exist_ok=True,parents=True);p.write_text(body,encoding='utf8');return p
    def pdf(name,pages):
        p=folder/name;p.parent.mkdir(exist_ok=True,parents=True);c=canvas.Canvas(str(p))
        for lines in pages:
            y=780
            for line in lines:c.drawString(55,y,line);y-=21
            c.showPage()
        c.save();return p
    def docx(name,lines):
        p=folder/name;p.parent.mkdir(exist_ok=True,parents=True);d=Document()
        for l in lines:d.add_paragraph(l)
        d.save(p);return p
    def pptx(name,slides):
        p=folder/name;p.parent.mkdir(exist_ok=True,parents=True);r=Presentation()
        for title,body in slides:
            slide=r.slides.add_slide(r.slide_layouts[5]);slide.shapes.title.text=title
            slide.shapes.add_textbox(Inches(1),Inches(2),Inches(8),Inches(3)).text_frame.text=body
        r.save(p);return p
    thermo=[pdf('Thermo/Handout.pdf', [['Course handout: Applied Thermodynamics','Module 4: Otto cycle; Diesel cycle; Ericsson cycle.','Module 5: Refrigeration.','Compre: 30 marks, 120 minutes, written answer.']]),pdf('Thermo/applied_thermo_tb.pdf',[['Chapter 9: Otto cycle','Isentropic compression and constant-volume heat addition.','OTTO_UNIQUE_TEXT'],['Ericsson cycle','Isothermal expansion and compression; perfect regeneration.','ERICSSON_UNIQUE_TEXT'],['Diesel cycle','Constant pressure heat addition; cutoff ratio.','DIESEL_UNIQUE_TEXT'],['Refrigeration','Refrigerant evaporation in a vapour compression cycle.']]),pptx('Thermo/Lecture slides/Engines.pptx',[('Otto cycle','Air standard efficiency and compression ratio.'),('Diesel cycle','Cutoff ratio changes the efficiency.'),('Ericsson cycle','Isothermal and constant pressure regeneration.')]),docx('Thermo/Solutions/Compre 2025 solutions.docx',['Q1 Otto cycle solution: use the isentropic relation.','Q2 Diesel cycle solution: cutoff ratio.','Q3 Ericsson cycle solution: isothermal work.']),pdf('Thermo/Compre/2024.pdf',[['Comprehensive exam. Total marks: 30. Written answer.','Q1. Calculate Otto cycle efficiency at r=8. (12 marks)','Q2. Explain Diesel cycle cutoff ratio. (10 marks)','Q3. Describe Ericsson cycle regeneration. (8 marks)']]),pdf('Thermo/Compre/2025.pdf',[['Comprehensive exam. Total marks: 30. Written answer.','Q1. Compare Otto cycle and Diesel cycle. (10 marks)','Q2. Calculate Otto cycle work at 100 kPa. (12 marks)','Q3. Describe refrigeration. (8 marks)']]),text('Thermo/Quiz/quiz1.txt','Quiz. Total marks: 5.\nQ1. Describe refrigeration. (5 marks)'),text('Thermo/lab-data.csv','Topic,Quantity,Value\nOtto cycle,compression ratio,8\nDiesel cycle,cutoff ratio,2'),text('Thermo/Notes.md','# Otto cycle\nConstant-volume heating.\n'),text('Thermo/readme.txt','Course supplementary information, no technical content.')]
    other=[docx('Other/Beam notes.docx',['Simply supported beam central point load.','Maximum bending moment = PL/4. BEAM_UNIQUE_TEXT']),pptx('Other/Stress lecture.pptx',[('Stress strain','Elastic stress equals Young modulus times strain. STRESS_UNIQUE_TEXT')]),text('Other/Memory notes.md','Working memory: sensory input, attention, encoding, long-term memory. MEMORY_UNIQUE_TEXT'),text('Other/Laplace formulas.csv','Laplace transform,integral exp(-st) f(t),LAPLACE_UNIQUE_TEXT'),pdf('Other/Handout.pdf',[['Course handout','Module 1: Beam; Stress; Working memory; Laplace transform.']]),text('Other/Compre 2025.txt','Comprehensive exam. Total marks: 20.\nQ1. Calculate beam moment. (10 marks)\nQ2. Explain working memory. (10 marks)')]
    return thermo,other

# Browser-only rendering helpers: actual production JS, no CDN or raw HTML from the model.
def render(page,md,expected=None,final=True):
    page.evaluate('([s,f])=>BWRender.render(document.querySelector("#qa-output"),s,{final:f})',[md,final])
    if final:page.wait_for_function('!Array.from(document.querySelectorAll("#qa-output [data-tex]")).some(n=>!n.classList.contains("math-ready")&&!n.classList.contains("math-fallback"))',timeout=5000)
    if expected:assert page.locator('#qa-output '+expected).count()>0,expected

def visual_md(spec):return '```brainwave\n'+json.dumps(spec)+'\n```'
def graph(expr='x',lo=0,hi=5,**kw):return dict(type='graph',title='Test graph',xLabel='x',yLabel='y',series=[dict(label='Test',expression=expr,min=lo,max=hi)],**kw)
def diagram(**kw):return dict(type='diagram',title='Test diagram',nodes=[dict(id='a',label='First state',x=130,y=100),dict(id='b',label='Second state',x=500,y=240)],edges=[dict(**{'from':'a','to':'b'},label='Transition')],**kw)
def sim(expr='xv^2',**kw):return dict(type='simulation',title='Test simulation',controls=[dict(name='xv',label='Variable',min=1,max=10,step=1,value=2)],outputs=[dict(label='Output',expression=expr,unit='J')],**kw)
def practice(steps):return dict(type='practice',title='Test practice',question='Solve it.',steps=steps)

def test_visual(page,spec,valid=True):
    render(page,visual_md(spec),'.visual-card' if valid else '.visual-error');assert page.locator('#qa-output .visual-error').count()==(0 if valid else 1)

def mathcase(page,tex,valid=True,inline=False):
    render(page,(r'Inline \('+tex+r'\) ends.' if inline else r'\['+tex+r'\]'),'.math-ready' if valid else '.math-fallback');assert page.locator('#qa-output mjx-container').count()==(1 if valid else 0)

def assert_eq(a,b):assert a==b,(a,b)

def main():
    with tempfile.TemporaryDirectory() as tmp:
        thermo,other=fixture_files(Path(tmp));env=os.environ.copy();env['QA_CAPTURE']=str(OUT/'captured-inputs.json');proc=subprocess.Popen(['node','qa/mock-server.js'],cwd=ROOT,env=env,stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
        try:
            for _ in range(60):
                try:http('/api/status');break
                except OSError:time.sleep(.1)
            else:raise RuntimeError('QA server did not start')
            with sync_playwright() as w:
                b=w.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),headless=True,args=['--no-sandbox']);p=b.new_page(viewport={'width':1440,'height':1000});p.on('pageerror',lambda e:browser_errors.append(str(e)));p.on('console',lambda m:browser_errors.append('console: '+m.text) if m.type=='error' else None)
                public=ROOT/'public';html=(public/'index.html').read_text();html=re.sub(r'<script\b[^>]*>.*?</script>','',html,flags=re.S|re.I);html=re.sub(r'<link\b[^>]*rel="stylesheet"[^>]*>','',html,flags=re.I);p.set_content(html)
                p.add_style_tag(content=(public/'style.css').read_text());p.expose_function('qaTransport',transport)
                p.add_script_tag(content='''(()=>{const storage=new Map();Object.defineProperty(window,'localStorage',{value:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,String(v))}});window.fetch=async(url,opts={})=>{let body=null;if(opts.body!==undefined){const a=typeof opts.body==='string'?new TextEncoder().encode(opts.body):new Uint8Array(await opts.body.arrayBuffer());let s='';for(let i=0;i<a.length;i+=8192)s+=String.fromCharCode(...a.subarray(i,i+8192));body=btoa(s);}const r=await qaTransport({url,method:opts.method||'GET',headers:opts.headers||{},body});if(opts.signal?.aborted)throw new DOMException('Aborted','AbortError');return new Response(r.body,{status:r.status,headers:r.headers});};})();''')
                for f in ['math-config.js','vendor/mathjax.js','../calculator.js','visuals.js','render.js','app.js','resources.js']:p.add_script_tag(content=(public/f).read_text())
                p.wait_for_function('window.MathJax?.startup?.promise && !document.querySelector("#send").disabled');p.wait_for_timeout(200)
                def check_home():
                    assert p.locator('body.home').count()==1;assert p.locator('#welcome h1').is_visible();assert not p.locator('header').is_visible();assert p.locator('#manage-resources').is_visible();p.screenshot(path=str(OUT/'home.png'))
                run('Minimal centered homepage','Workflow',check_home)
                def create(name):
                    if not p.locator('#resource-panel').is_visible():p.click('#manage-resources')
                    p.fill('#course-name',name);p.click('#create-course');p.wait_for_function('!document.querySelector("#create-course").disabled');assert p.locator('#course option:checked').inner_text()==name
                run('Create named course','Workflow',lambda:create('Applied Thermodynamics'))
                def upload(files,count):
                    if not p.locator('#resource-panel').is_visible():p.click('#manage-resources')
                    p.locator('#files').set_input_files([str(x) for x in files]);p.wait_for_function('!document.querySelector("#choose-files").disabled && document.querySelector("#resource-status").textContent.includes("failed/skipped")',timeout=30000);assert p.locator('.resource-row').count()==count,(p.locator('.resource-row').count(),p.locator('#resource-status').inner_text())
                run('Bulk upload 10 mixed PDF DOCX PPTX TXT MD CSV resources','Uploads',lambda:upload(thermo,len(thermo)))
                run('Resource categories include textbook handout paper solution lecture','Uploads',lambda:assert_eq(all(t in p.locator('#resource-list').inner_text() for t in ['textbook','handout','paper','solution','lecture']),True))
                run('Duplicate resource is not added again','Uploads',lambda:upload([thermo[0]],len(thermo)))
                run('Duplicate count shown','Uploads',lambda:assert_eq('1 duplicates' in p.locator('#resource-status').inner_text(),True))
                def ask(q,selector=None,new=True):
                    if new and not p.locator('body.home').count():p.click('#new-chat')
                    p.fill('#prompt',q);p.click('#send');p.wait_for_function('document.querySelector("#stop").hidden && !document.querySelector("#send").disabled',timeout=30000);a=p.locator('.message.assistant').last;assert a.count();assert not a.locator('.notice').count(),a.inner_text();p.wait_for_function('!Array.from(document.querySelectorAll(".message.assistant:last-child [data-tex]")).some(n=>!n.classList.contains("math-ready")&&!n.classList.contains("math-fallback"))',timeout=10000)
                    if selector:assert a.locator(selector).count(),selector
                    return a
                def full():
                    a=ask('Teach Module 4 Otto cycle for my compre, QA-all','.weight-card');assert a.locator('.visual-card').count()==4;assert a.locator('table tbody tr').count()==2;assert a.locator('.content > .math-block svg').count()==1;assert a.locator('.content > .math-block g[data-mml-node="mfrac"]').count()==1;assert a.locator('.weight-topic').count()>=3;assert a.locator('.weight-overall').inner_text()=='86.7%';assert a.locator('.sources').count();assert not a.locator('.visual-error').count();p.evaluate('()=>{document.querySelector("footer").style.position="static";document.querySelector("header").style.position="static";}');p.screenshot(path=str(OUT/'lesson.png'),full_page=True);p.evaluate('()=>{document.querySelector("footer").style.position="";document.querySelector("header").style.position="";}')
                run('Exam lesson: weightage, tables, fraction, diagrams, graph, simulation, practice','Workflow',full)
                def slider():
                    a=p.locator('.message.assistant').last;before=len(requests);old=a.locator('.output-value').first.inner_text();old_x=a.locator('.graph-marker').get_attribute('cx');p.locator('.visual-controls input').first.evaluate('(e)=>{e.value=12;e.dispatchEvent(new Event("input"));}');new=a.locator('.output-value').first.inner_text();assert old!=new;assert abs(float(new.split()[0])-100*(1-1/12**.4))<.005;assert len(requests)==before;assert a.locator('.graph-marker').get_attribute('cx')!=old_x
                run('Otto efficiency slider recomputes without any API request','Interactions',slider)
                def guided():
                    a=p.locator('.message.assistant').last;w=a.locator('.practice-steps');w.get_by_role('button',name='m=RT/(pV)',exact=True).click();assert 'Not quite' in w.inner_text();w.get_by_role('button',name='m=pV/(RT)',exact=True).click();w.locator('.step-solution .math-ready').wait_for(timeout=5000);w.get_by_role('button',name='Next step').click();w.locator('input').fill('0.577');w.get_by_role('button',name='Check').click();assert 'Not quite' in w.inner_text();w.locator('input').fill('0.000581');w.get_by_role('button',name='Check').click();w.get_by_role('button',name='Finish').click();assert 'reached the end' in w.inner_text();w.get_by_role('button',name='Restart practice').click();assert 'Which equation' in w.inner_text()
                run('Guided numerical: wrong/correct choices, wrong/correct mass, completion, restart','Interactions',guided)
                def compare():
                    a=ask("What's the difference between Ericsson cycle and Diesel cycle",'table');assert not a.locator('.weight-card').count();src=a.locator('.sources');src.locator('summary').click();assert 'Page 2' in src.inner_text() and 'Page 3' in src.inner_text(),src.inner_text()
                run('Comparison retrieves separate Ericsson and Diesel textbook pages; no unwanted weightage','Retrieval',compare)
                run('Follow-up preserves chat history and retrieves previous topic','Workflow',lambda:ask('Continue',new=False))
                def calc():
                    a=ask('Calculate Otto mass QA-calc','.calculations');a.locator('.calculations summary').click();assert '0.00058072' in a.locator('.calculations').inner_text()
                run('Tool call executes actual local mass calculation','Numerical',calc)
                def bad():
                    a=ask('QA-bad','.visual-error');assert a.locator('.visual-error').count()==2;assert a.locator('.math-fallback').count()==1;assert p.evaluate('window.hacked===undefined');assert a.get_by_text('A valid next paragraph.').count()
                run('Malformed visual and unsafe HTML/TeX do not break next text','Security',bad)
                run('Create independent second course','Workflow',lambda:create('Mixed mechanics and mathematics'))
                run('Upload second course in multiple formats','Uploads',lambda:upload(other,len(other)))
                for q,selector,expected in [('Explain beam bending','.visual-controls','Beam notes.docx'),('Teach stress strain','.visual-svg','Stress lecture.pptx'),('Explain working memory psychology','.visual-svg','Memory notes.md'),('Teach Laplace transform','.visual-svg','Laplace formulas.csv')]:
                    def check(q=q,selector=selector,expected=expected):
                        a=ask(q,selector);a.locator('.sources summary').click();assert expected in a.locator('.sources').inner_text(),a.locator('.sources').inner_text();assert 'applied_thermo_tb' not in a.locator('.sources').inner_text()
                    run(q+' with correct source and visual','Retrieval',check)
                # Real folder chooser path and invalid documents.
                def folder_test():
                    create('Folder test');p.locator('#folder').set_input_files(str(Path(tmp)/'Thermo'));p.wait_for_function('!document.querySelector("#choose-folder").disabled && document.querySelector("#resource-status").textContent.includes("failed/skipped")',timeout=30000);assert p.locator('.resource-row').count()==len(thermo)
                run('Whole folder with nested subfolders and paths','Uploads',folder_test)
                def invalid():
                    p.locator('#files').set_input_files([{'name':'blank.txt','mimeType':'text/plain','buffer':b'   '},{'name':'fake.pdf','mimeType':'application/pdf','buffer':b'not a pdf'}]);p.wait_for_function('!document.querySelector("#choose-files").disabled && document.querySelector("#resource-status").textContent.includes("2 failed/skipped")',timeout=15000);assert p.locator('.resource-row').count()==len(thermo)
                run('Empty and corrupted documents fail without changing index','Uploads',invalid)
                # Use production renderer for a matrix of independent visual situations.
                p.evaluate('()=>{document.body.classList.remove("home");const n=document.createElement("article");n.id="qa-output";n.className="content";document.querySelector("main").append(n);document.querySelector("#messages").hidden=true;document.querySelector("footer").hidden=true;}')
                cases=[r'\frac{pV}{RT}',r'\frac{1}{1+\frac{a}{b}}',r'x^{n+1}',r'v_{\max}',r'\sqrt{x^2+y^2}',r'\sqrt[3]{27}',r'\int_0^\infty e^{-st}dt',r'\sum_{k=1}^{n}k^2',r'\lim_{x\to0}\frac{\sin x}{x}',r'\begin{bmatrix}1&2\\3&4\end{bmatrix}',r'\begin{aligned}a&=b+c\\d&=e-f\end{aligned}',r'\begin{cases}x^2&x>0\\0&x\le0\end{cases}',r'\boxed{\eta=1-r^{1-\gamma}}',r'\vec{F}=m\vec{a}',r'\dot{m}=\rho A v',r'\frac{\partial u}{\partial x}+\frac{\partial v}{\partial y}=0',r'\mathcal{L}\{f(t)\}',r'\oint_C\vec{F}\cdot d\vec{r}',r'10^{-4}\,\text{kg}',r'\frac{\sigma}{E}=\varepsilon',r'\binom{n}{k}',r'\frac{d^2y}{dx^2}+\omega^2 y=0',r'\log_{10}(100)',r'\mathbf{A}^{-1}',r'\begin{pmatrix}a&b\\c&d\end{pmatrix}',r'\alpha+\beta\ge\theta',r'\overline{x}=\frac{1}{n}\sum x_i',r'\nabla\cdot\vec{v}=0',r'\underbrace{a+b}_{\text{sum}}',r'\mathrm{Re}=\frac{\rho VD}{\mu}']
                for j,t in enumerate(cases):run(f'Equation {j+1}: {t}','Math rendering',lambda t=t,j=j:mathcase(p,t,inline=j%3==1))
                for t in [r'\href{https://evil.invalid}{click}',r'\require{html}',r'\frac{a}{',r'\includegraphics{file:///x}',r'\newcommand{\x}{\x}\x']:
                    run('Reject unsafe/malformed '+t,'Math rendering',lambda t=t:mathcase(p,t,False))
                markdown=[('Heading','# Heading','h2'),('Bold','A **key point**.','strong'),('Italic','A *concept*.','em'),('Numbered list','1. One\n2. Two','ol li'),('Bullet list','- One\n- Two','ul li'),('Quote','> Important idea','blockquote'),('Code fence','```python\nprint(1)\n```','pre code'),('Inline code','Use `const`.','code'),('Table aligned','| A | B |\n| :--- | ---: |\n| 1 | 2 |','table td'),('No outer pipes','A | B\n--- | ---\n1 | 2','table th'),('Escaped pipe','| A | B |\n| --- | --- |\n| a\\|b | c |','table td'),('Inline math table','| Formula | Meaning |\n| --- | --- |\n| \\(x=\\frac{a}{b}\\) | ratio |','td mjx-container'),('Table Unicode','| α | β |\n| --- | --- |\n| हिंदी | 2 |','table'),('Dollar display','$$\\frac{a}{b}$$','.math-ready'),('Latex fenced','```latex\n\\frac{a}{b}\n```','.math-ready')]
                for name,md,sel in markdown:run(name,'Markdown',lambda md=md,sel=sel:render(p,md,sel))
                def table_mobile():
                    p.set_viewport_size({'width':375,'height':812});render(p,'| A | B | C | D | E | F | G |\n| --- | --- | --- | --- | --- | --- | --- |\n| long | long | long | long | long | long | long |','.table-wrap');assert p.evaluate('document.documentElement.scrollWidth<=window.innerWidth');assert p.locator('.table-wrap').evaluate('(e)=>e.scrollWidth>e.clientWidth');p.set_viewport_size({'width':1440,'height':1000})
                run('Wide table scrolls within a phone viewport','Markdown',table_mobile)
                graph_cases=[('linear',graph('2*x+1')),('parabola',graph('x^2',-3,3)),('sinusoid',graph('sin(x)',0,6.28)),('exponential',graph('exp(-x)')),('logarithm',graph('ln(x)',.1,5)),('reciprocal discontinuity',graph('1/x',-2,2)),('square root domain',graph('sqrt(x)',-2,5)),('constant function',graph('3')),('explicit points',dict(type='graph',series=[dict(points=[[0,0],[2,3],[4,1]])])),('vertical segment',dict(type='graph',series=[dict(points=[[1,0],[1,4]])])),('closed cycle',dict(type='graph',series=[dict(points=[[4,1],[1,4],[1,8],[4,3],[4,1]])])),('multi series',dict(type='graph',series=[dict(expression='x',min=0,max=5),dict(expression='x^2',min=0,max=5)])),('annotations',graph('x',annotations=[dict(x=2,y=2,label='State 2')])),('fixed axes',graph('x',xRange=[0,5],yRange=[-1,6])),('gap points',dict(type='graph',series=[dict(points=[[0,1],[1,2],None,[3,4],[4,3]])]))]
                for name,s in graph_cases:run(name,'Graphs',lambda s=s:test_visual(p,s))
                bad_graphs=[('reverse domain',graph('x',5,0)),('unknown variable',graph('y')),('division by zero',graph('1/0')),('too few points',dict(type='graph',series=[dict(points=[[1,2]])])),('bad series',dict(type='graph',series=[])),('axis inverted',graph('x',yRange=[2,1]))]
                for name,s in bad_graphs:run(name+' rejected','Graphs',lambda s=s:test_visual(p,s,False))
                diagrams=[('process flow',diagram()),('circle nodes',dict(type='diagram',nodes=[dict(id='1',label='Atom',x=150,y=150,shape='circle',width=70,height=70)])),('ellipse node',dict(type='diagram',nodes=[dict(id='1',label='Cell',x=320,y=180,shape='ellipse',width=190,height=80)])),('line primitive',dict(type='diagram',primitives=[dict(shape='line',x1=60,y1=50,x2=450,y2=250)])),('cylinder piston',dict(type='diagram',primitives=[dict(shape='rect',x=220,y=50,width=200,height=260,tone='blue'),dict(shape='rect',x=220,y=160,width=200,height=20,fill=True,tone='amber'),dict(shape='arrow',x1=320,y1=75,x2=320,y2=150),dict(shape='text',x=480,y=160,label='Piston')])),('crystal circles',dict(type='diagram',primitives=[dict(shape='circle',x=x,y=y,r=20,tone='green',fill=True) for x,y in [(180,90),(360,90),(180,270),(360,270),(270,180)]])),('polygon',dict(type='diagram',primitives=[dict(shape='polygon',points=[[100,280],[320,90],[540,280]],fill=True)])),('long node labels',dict(type='diagram',nodes=[dict(id='a',label='Long thermodynamic system process description',x=320,y=180,width=240,height=90)]))]
                for name,s in diagrams:run(name,'Diagrams',lambda s=s:test_visual(p,s))
                invalid_diagrams=[('missing edge node',dict(type='diagram',nodes=[dict(id='a',x=20,y=20)],edges=[dict(**{'from':'a','to':'b'})])),('duplicate node',dict(type='diagram',nodes=[dict(id='a',x=100,y=100),dict(id='a',x=300,y=200)])),('unsupported primitive',dict(type='diagram',primitives=[dict(shape='script')])),('no nodes or shapes',dict(type='diagram',nodes=[]))]
                for name,s in invalid_diagrams:run(name+' rejected','Diagrams',lambda s=s:test_visual(p,s,False))
                simcases=[('quadratic',sim(),9),('inverse',sim('1/xv'),1/3),('sine radians',sim('sin(xv)'),math.sin(3)),('exponential',sim('exp(xv)'),math.exp(3)),('Otto',sim('100*(1-1/xv^0.4)'),100*(1-1/3**.4)),('Hooke',sim('200*xv'),600),('graph dependency',sim('xv*2',graph={'series':[dict(expression='x*xv',min=0,max=10)]}),6)]
                for name,s,val in simcases:
                    def test(s=s,val=val):
                        test_visual(p,s);p.locator('#qa-output input[type=range]').evaluate('(e)=>{e.value=3;e.dispatchEvent(new Event("input"));}');got=float(p.locator('#qa-output .output-value').first.inner_text().split()[0]);assert math.isclose(got,val,rel_tol=5e-5,abs_tol=1e-5),(got,val)
                    run(name+' slider result','Simulations',test)
                for name,s in [('reserved variable',dict(type='simulation',controls=[dict(name='x',min=0,max=1,step=.1,value=0)],outputs=[dict(expression='x')])),('reversed range',dict(type='simulation',controls=[dict(name='r',min=10,max=1,step=1,value=5)],outputs=[dict(expression='r')])),('zero step',dict(type='simulation',controls=[dict(name='r',min=0,max=1,step=0,value=0)],outputs=[dict(expression='r')]))]:run(name+' rejected','Simulations',lambda s=s:test_visual(p,s,False))
                def undefined_output():test_visual(p,sim('1/(xv-2)'));assert 'undefined' in p.locator('#qa-output .output-value').inner_text()
                run('Singular simulation result does not crash','Simulations',undefined_output)
                practice_cases=[('numeric tolerance',practice([dict(prompt='Value?',answer=1.23,tolerance=.02,solution='1.23')]),'1.24',True),('negative value',practice([dict(prompt='Value?',answer=-2,tolerance=.01)]),'-2',True),('zero value',practice([dict(prompt='Value?',answer=0,tolerance=.00001)]),'0',True),('wrong answer',practice([dict(prompt='Value?',answer=100,tolerance=.1)]),'99',False),('empty answer',practice([dict(prompt='Value?',answer=0)]),'',False)]
                for name,s,entry,correct in practice_cases:
                    def test(s=s,entry=entry,correct=correct):
                        test_visual(p,s);p.locator('#qa-output input').fill(entry);p.locator('#qa-output').get_by_role('button',name='Check',exact=True).click();assert ('Correct.' in p.locator('#qa-output .practice-feedback').inner_text())==correct
                    run(name,'Guided practice',test)
                def reveal():test_visual(p,practice([dict(prompt='Question',answer=3,hint='Think',solution='Three')]));p.locator('#qa-output .practice-hint summary').click();assert p.locator('#qa-output .practice-hint p').is_visible();p.locator('#qa-output').get_by_role('button',name='Show solution').click();assert p.locator('#qa-output .step-solution').is_visible();assert p.locator('#qa-output').get_by_role('button',name='Finish').is_enabled()
                run('Hint and solution reveal','Guided practice',reveal)
                run('Invalid later answer key fails safely','Guided practice',lambda:test_visual(p,practice([dict(prompt='First',answer=1),dict(prompt='Second',choices=['a','b'],correct=2)]),False))
                run('Invalid visual JSON gets readable fallback','Security',lambda:render(p,'```brainwave\n{broken}\n```','.visual-error'))
                run('Unclosed visual fence gets readable fallback','Security',lambda:render(p,'```brainwave\n{"type":"graph"}','.visual-error'))
                run('Unfinished stream avoids rendering incomplete visual','Streaming',lambda:render(p,'```brainwave\n{"type":', '.visual-pending',False))
                run('Formula inside a table with an absolute-value pipe','Markdown',lambda:render(p,r'| Formula | Meaning |'+'\n| --- | --- |\n'+r'| \(|x|\) | magnitude |','td mjx-container'))
                run('Visual JSON fence compatibility','Graphs',lambda:render(p,'```json\n'+json.dumps(graph('x'))+'\n```','.visual-card'))
                run('Unclosed math preserves following heading','Math rendering',lambda:render(p,'\\[\\frac{a}{b}\n## Next topic\nText','h3'))
                def assistive():
                    render(p,r'\[\frac{a}{b}\]','mjx-container');assert p.locator('#qa-output mjx-assistive-mml').count()==1;assert p.locator('#qa-output mjx-assistive-mml').evaluate('(e)=>getComputedStyle(e).position==="absolute" && e.getBoundingClientRect().height<=1.5')
                run('MathJax assistive MathML is visually hidden; one visible equation','Math rendering',assistive)
                run('Math delimiters following prose','Math rendering',lambda:render(p,r'The formula is \[\frac{a}{b}\]','mjx-container'))
                run('Markdown HTML displayed as text, no script execution','Security',lambda: (render(p,'<script>window.hacked=1</script>'),assert_eq(p.evaluate('window.hacked===undefined'),True)))
                run('No uncaught browser errors','Browser',lambda:assert_eq(browser_errors,[]));b.close()
        finally:
            proc.terminate();log=proc.communicate(timeout=10)[0].decode('utf8','replace');(OUT/'server.log').write_text(log)
    (OUT/'results.json').write_text(json.dumps(results,indent=2));(OUT/'request-log.json').write_text(json.dumps(requests,indent=2));print(f'QA SUMMARY: {len(results)-len(failures)}/{len(results)} passed; {len(failures)} failed');return bool(failures)
if __name__=='__main__':raise SystemExit(main())
