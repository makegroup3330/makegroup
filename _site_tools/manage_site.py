"""Build GitHub Pages, or switch the reviewed design and original content."""
import argparse,json,re,shutil,subprocess
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit,unquote

ROOT=Path(__file__).resolve().parents[1]
CONTROL=ROOT/'_site_tools'
BASE='https://makegroup.co.kr/'
GOOGLE_TAG_MARKER='<!-- Google tag (gtag.js) AW-828540777 -->'
MEASUREMENT_SCRIPT_OLD='assets/ads-measurement.js?v=20261127-naver'
MEASUREMENT_SCRIPT_NEW='assets/ads-measurement.js?v=20261226-home-idle'
GOOGLE_TAG_SNIPPET=GOOGLE_TAG_MARKER+"""\n<script async src="https://www.googletagmanager.com/gtag/js?id=AW-828540777"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('js', new Date());
  gtag('config', 'AW-828540777');
</script>"""
def git(*args):return subprocess.check_output(['git','-C',str(ROOT),*args])
def original_files():
 ref=(CONTROL/'original-ref.txt').read_text().strip()
 names=git('ls-tree','--name-only',ref).decode().splitlines()
 return ref,[n for n in names if n.endswith('.html') or n in ['robots.txt','sitemap.xml','.nojekyll','CNAME']]
def candidate_files():return list((ROOT/'preview').glob('*.html'))
def live_html(text,name):
 text=re.sub(r'(<meta\b[^>]*name="robots"[^>]*content=")[^"]*',r'\1index,follow,max-image-preview:large',text)
 # BeautifulSoup serializes content before name; handle either attribute order.
 text=re.sub(r'<meta\b(?=[^>]*name="robots")[^>]*>', '<meta name="robots" content="index,follow,max-image-preview:large"/>',text)
 text=text.replace(BASE+'preview/assets/',BASE+'assets/').replace('href="/preview/"','href="/"')
 if name=='404.html':text=re.sub(r'<meta\b(?=[^>]*name="robots")[^>]*>','<meta name="robots" content="noindex"/>',text)
 return text
def sitemap(names):
 return '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+''.join('<url><loc>'+BASE+('' if n=='index.html' else n)+'</loc></url>' for n in names if n.endswith('.html') and n!='404.html')+'</urlset>'
def switch(mode):
 if mode=='keep':return
 if mode=='apply_design':
  files=candidate_files()
  assert len(files)==44,'Expected 43 content pages and one error page'
  for f in files:(ROOT/f.name).write_text(live_html(f.read_text(encoding='utf-8'),f.name),encoding='utf-8')
  shutil.copytree(ROOT/'preview/assets',ROOT/'assets',dirs_exist_ok=True)
  (ROOT/'sitemap.xml').write_text(sitemap([f.name for f in files]),encoding='utf-8')
  (ROOT/'robots.txt').write_text('User-agent: *\nAllow: /\nDisallow: /preview/\nSitemap: '+BASE+'sitemap.xml\n',encoding='utf-8')
  active='redesign'
 elif mode=='restore_original':
  ref,names=original_files()
  for name in names:(ROOT/name).write_bytes(git('show',ref+':'+name))
  if '404.html' not in names:(ROOT/'404.html').unlink(missing_ok=True)
  robots=ROOT/'robots.txt';text=robots.read_text(encoding='utf-8')
  if 'Disallow: /preview/' not in text:text=text.replace('User-agent: *','User-agent: *\nDisallow: /preview/')
  robots.write_text(text,encoding='utf-8');active='original'
 else:raise ValueError(mode)
 if (ROOT/'CNAME').read_text().strip()!='makegroup.co.kr':(ROOT/'CNAME').write_text('makegroup.co.kr\n')
 (CONTROL/'active-site.txt').write_text(active+'\n')
class Links(HTMLParser):
 def __init__(self):super().__init__();self.urls=[];self.noindex=False;self.h1=0
 def handle_starttag(self,tag,attrs):
  a=dict(attrs)
  if tag=='h1':self.h1+=1
  if tag=='meta' and a.get('name')=='robots':self.noindex='noindex' in a.get('content','')
  for key in ['href','src','data-image']:
   if a.get(key):self.urls.append(a[key])
  if a.get('srcset'):self.urls.extend(part.strip().split()[0] for part in a['srcset'].split(','))
def validate():
 errors=[];count=0
 for directory in [ROOT,ROOT/'preview']:
  for p in directory.glob('*.html'):
   text=p.read_text(encoding='utf-8');parser=Links();parser.feed(text);count+=1
   if directory.name=='preview' and not parser.noindex:errors.append(str(p)+': missing preview noindex')
   for url in parser.urls:
    if url.startswith(('#','http:','https:','mailto:','tel:','data:','javascript:','/')):continue
    if not (directory/unquote(urlsplit(url).path)).exists():errors.append(str(p)+': missing '+url)
 assert not errors,'\n'.join(errors[:20])
 print(json.dumps({'checkedPages':count,'active':(CONTROL/'active-site.txt').read_text().strip(),'errors':errors}))
def optimize_home(text):
 # Reuse the exact mobile AVIF candidates so the browser shares the request.
 photo=re.search(r'<picture class="hero-picture">\s*<source ([^>]+)>',text)
 if photo and 'image/avif' in photo[1]:
  candidates=re.search(r'srcset="([^"]+)"',photo[1])
  if candidates:
   preload=f'<link rel="preload" as="image" type="image/avif" media="(max-width: 700px)" imagesrcset="{candidates[1]}" imagesizes="100vw" fetchpriority="high"/>'
   text=text.replace('<link href="assets/modern.css"',preload+'\n<link href="assets/modern.css"',1)
 text=text.replace('</head>',"""<style>
.agency-home .footer .footer-top p,.agency-home .footer .footer-bottom {color:#50595b}
.agency-home .footer-bottom a {display:inline-flex;align-items:center;min-height:32px}
@media(max-width:700px){
 .agency-home .footer-bottom a {min-height:44px}

}
</style></head>""",1)
 # On narrow phones avoid jumping straight from a 640px thumbnail to
 # 1600px. Retain all candidates for high-density screens and larger views.
 text=text.replace('sizes="(max-width: 700px) 100vw, 65vw"',
                   'sizes="(max-width: 440px) min(100vw, 320px), (max-width: 700px) 100vw, 65vw"')
 # Keep the preload and picture selection identical, including on slide changes.
 mobile_sizes='(max-width: 440px) min(100vw, 360px), 100vw'
 text=text.replace('media="(max-width: 700px)" sizes="100vw"',
                   f'media="(max-width: 700px)" sizes="{mobile_sizes}"')
 text=text.replace('imagesizes="100vw"',f'imagesizes="{mobile_sizes}"')

 # Embed the four small render-blocking stylesheets in cascade order.
 # If new relative dependencies appear, retain the external stylesheet.
 def embed_css(match):
  css=(ROOT/'assets'/match[1]).read_text(encoding='utf-8')
  css=css.replace("url('studio-atmosphere.svg')","url('assets/studio-atmosphere.svg')")
  rest=css.replace("url('assets/studio-atmosphere.svg')",'')
  if re.search(r'url\s*\(|@import|</style',rest,re.I):return match[0]
  return '<style>'+css+'</style>'
 text=re.sub(r'<link href="assets/((?:modern|agency|refinements|hero-media)\.css)(?:\?[^"]*)?" rel="stylesheet"\s*/?>',embed_css,text)
 # Queue Google config immediately. Keep the local phone listener and
 # attribution script intact. Schedule the external Google library separately.
 tag='<script async src="https://www.googletagmanager.com/gtag/js?id=AW-828540777"></script>'
 if tag in text and 'class="agency-home"' in text:
  text=text.replace(tag,"""<script>
(() => {
  const directHome = !location.search && ['/', '/index.html'].includes(location.pathname);
  let started = false;
  function start() {
    if (started) return;
    started = true;
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://www.googletagmanager.com/gtag/js?id=AW-828540777';
    document.head.appendChild(script);
  }
  if (!directHome) return start();
  for (const event of ['pointerdown', 'keydown', 'click', 'pagehide']) {
    window.addEventListener(event, start, {once:true, capture:true});
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) start();
  });
  document.addEventListener('DOMContentLoaded', () => {
    const hero = document.querySelector('.hero-art');
    function schedule() {
      if (window.requestIdleCallback) window.requestIdleCallback(start, {timeout:600});
      else setTimeout(start, 50);
    }
    if (!hero || hero.complete) schedule();
    else {
      hero.addEventListener('load', schedule, {once:true});
      hero.addEventListener('error', schedule, {once:true});
    }
  }, {once:true});
  setTimeout(start, 2500);
})();
</script>""",1)
 return text

def build(destination):
 target=Path(destination).resolve()
 assert target.parent==ROOT and target.name=='_site_build','Build destination must be checkout/_site_build'
 assert not target.exists(),'Use a fresh build destination'
 target.mkdir()
 for p in ROOT.iterdir():
  if p.is_file() and (p.suffix in ['.html','.xml'] or p.name in ['robots.txt','CNAME','.nojekyll']):
   if p.suffix=='.html' and p.name!='404.html':
    text=p.read_text(encoding='utf-8')
    text=text.replace(MEASUREMENT_SCRIPT_OLD,MEASUREMENT_SCRIPT_NEW)
    # Keep attribution on the entry page even when the form is opened later.
    if p.name!='inquiry-complete.html':
     script='assets/ad-inquiry-source.js?v=20261225-source'
     text=re.sub(r'assets/ad-inquiry-source\.js(?:\?v=[\w.-]+)?',script,text)
     if 'assets/ad-inquiry-source.js' not in text:
      text=text.replace('</head>',f'<script defer src="{script}"></script>\n</head>',1)
    else:
     # Clear the receipt first. Then queue the verified conversion immediately
     # after Google config, without waiting for the CSS or other pixel loaders.
     receipt='<script src="assets/inquiry-conversion.js?v=20261225-ready"></script>'
     text=re.sub(r'<script src="assets/inquiry-conversion\.js(?:\?v=[\w.-]+)?"></script>',receipt,text)
     assert text.count(receipt)==1 and GOOGLE_TAG_MARKER not in text
     tag=GOOGLE_TAG_SNIPPET.removesuffix('</script>')+'  window.dispatchEvent(new Event("makegroup:google-ready"));\n</script>'
     text=text.replace(receipt,receipt+'\n'+tag,1)
    if GOOGLE_TAG_MARKER not in text:
     assert '</head>' in text, f'Missing </head> in {p.name}'
     text=text.replace('</head>',GOOGLE_TAG_SNIPPET+'\n</head>',1)
    if p.name=="index.html":text=optimize_home(text)
    (target/p.name).write_text(text,encoding='utf-8')
   else:shutil.copy2(p,target/p.name)
 for name in ['assets','preview']:shutil.copytree(ROOT/name,target/name)
 print('Pages artifact ready: '+str(target))
if __name__=='__main__':
 parser=argparse.ArgumentParser();parser.add_argument('--mode',choices=['keep','apply_design','restore_original'],default='keep');parser.add_argument('--build');args=parser.parse_args()
 switch(args.mode);validate()
 if args.build:build(args.build)
