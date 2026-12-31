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
  # The previous design needs the original Wix files, kept in the original Git tree.
  wix_files=git('ls-tree','-r','--name-only',ref,'--','assets/wix/').decode().splitlines()
  missing=[name for name in wix_files if not (ROOT/name).exists()]
  if missing:git('restore','--source='+ref,'--worktree','--',*missing)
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

# Wix sitemap paths matched to archived post metadata (including reused slugs).
LEGACY_ROUTES={
  "guide": "guidelines.html",
  "복제-guidelines": "payment.html",
  "about": "contact.html#studio",
  "blog-1": "projects.html",
  "archtecture": "architecture.html",
  "post/부천시-역곡동-246-13-일대-근린생활시설-및-공동주택-아파트-신축공사-투시도-제작": "project-44.html",
  "post/vip동물병원-아이소메트릭-제작": "project-24.html",
  "post/태안-당암리-태양광-플랜트-조감도-및-레이아웃-디자인-제작": "project-22.html",
  "post/단위세대-아이소메트릭-제작": "project-23.html",
  "post/부산광역시-광안동-201-9-생활숙박시설-실내투시도-제작": "project-26.html",
  "post/관광휴양지-전원주택-및-온천스파-개발-기획용-조감도-제작": "project-25.html",
  "post/경상북도-경주-토지개발-조감도-및-배치도-제작": "project-27.html",
  "post/제주도-서귀포시-표선면-세베스트-분양-광고-및-광역도-조감도-제작-1": "project-21.html",
  "post/인천-제물포-르네상스-광역도-및-조감도-결과물": "project-28.html",
  "post/에어돔-조감도-제작": "project-30.html",
  "post/vr-전시관-파노라마-렌더링-제작": "project-33.html",
  "post/안산-장상-3기-신도시-조감도-제작-및-vr용-모델링-데이터-제작": "project-31.html",
  "post/영종국제도시-오피스텔-분양-광고-광역도-및-조감도-제작": "project-34.html",
  "post/경상남도-양산시-유산동-455-공장-조감도-제작": "project-29.html",
  "post/울산-북구-중산동-지역주택조합아파트-신축공사-조감도-제작": "project-32.html",
  "post/씨젠-사옥-외부-경관-투시도-제작": "project-37.html",
  "post/한옥-호텔-조감도-제작": "project-40.html",
  "post/전라남도-나주시-도모센터-타운하우스-분양광고-조감도-제작": "project-35.html",
  "post/경기도-광주시-삼동-233-3-일원-개발사업-조감도-및-투시도-제작": "project-41.html",
  "post/경기도-파주시-동패동-단독주택-단지-개발-조성-사업-이미지-제작": "project-38.html",
  "post/cj-햇반-생산-신공장-vr-ar-소프트웨어-호환-3d모델링-납품": "project-36.html",
  "post/부산-광역도-파노라마": "project-39.html",
  "post/구리갈매-지구-3기-신도시-광역도-제작": "project-46.html",
  "post/풍력발전소-전체-조감도-및-진입도로-관리도로-종평면도-제작": "project-45.html",
  "post/온라인-커뮤니티-구축": "project-48.html",
  "post/해외-항만-개발-조감도-제작-과정-소개": "project-42.html",
  "post/제주도-타운하우스-조감도-투시도-및-실내투시도-제작": "project-43.html",
  "post/한산도-교량-제작-방식-제안-비교-드론-조감도-제작": "project-47.html",
  "post/부산-강동지구-조감도-제작": "project-52.html",
  "post/공공기관-태양광사업-대상지-조감도-제작": "project-55.html",
  "post/brea-canyon-business-park-조감도-제작": "project-51.html",
  "post/수소-충전소-아이소메트릭-일러스트-제작": "project-53.html",
  "post/제-2공장-투시도-및-조감도-제작": "project-49.html",
  "post/제주도-서귀포시-표선면-세베스트-분양-광고-및-광역도-조감도-제작": "project-54.html",
  "post/제주도-서귀포시-표선면-세베스트-분양-광고-및-광역도-조감도-제작-2": "project-50.html",
  "post/강릉-녹색도시-체험센터-및-강릉-컬링-하키센터-실내-모델링-제작": "project-57.html",
  "post/잠실-호스텔베네-롯데타워점-투시도-제작": "project-56.html"
}

def write_legacy_routes(target):
 for route,destination in LEGACY_ROUTES.items():
  if not (target/destination.split('#')[0]).is_file():
   raise FileNotFoundError(destination)
  folder=target/route
  folder.mkdir(parents=True,exist_ok=True)
  dest=BASE+destination
  with (folder/'index.html').open('x',encoding='utf-8') as page:
   page.write(f"""<!doctype html>
<html lang="ko"><head><meta charset="utf-8">
<title>메이크그룹 | 페이지 이동</title>
<link rel="canonical" href="{dest}">
<script>
const next = new URL("{dest}");
next.search = location.search;
if (!next.hash) next.hash = location.hash;
location.replace(next.href);
</script>
<meta http-equiv="refresh" content="0;url={dest}">
</head><body><a href="{dest}">메이크그룹 새 페이지로 이동</a></body></html>""")

def service_navigation(text, filename):
 menu='<details class="service-menu"><summary>제작 분야</summary><div>'
 for path,label in [('aerial-view.html','조감도 제작'),('perspective.html','건축 투시도 제작'),('interior.html','실내 투시도 제작'),('isometric.html','아이소메트릭 제작')]:
  current=' aria-current="page"' if path==filename else ''
  menu+=f'<a href="{path}"{current}>{label}</a>'
 menu+='</div></details>'
 nav=re.search(r'<nav[^>]*id="navigation"[^>]*>',text)
 if not nav:return text
 text=text[:nav.end()]+menu+text[nav.end():]
 css=(ROOT/'assets/service-nav.css').read_text(encoding='utf-8')
 js=(ROOT/'assets/service-nav.js').read_text(encoding='utf-8')
 return text.replace('</head>',f'<style>{css}</style></head>',1).replace('</body>',f'<script>{js}</script></body>',1)

def project_links(text, filename):
 match=re.fullmatch(r'project-(\d+)\.html',filename)
 if not match:return text
 n=int(match[1])
 if not 21<=n<=105:return text
 aerial=('aerial-view','조감도 제작 범위와 견적 안내')
 exterior=('perspective','건축 외관 투시도 제작 비용과 일정')
 interior=('interior','실내 투시도 제작 비용과 일정')
 if n in (21,41,49,59,60,72):links=[aerial,exterior]
 elif n==43:links=[exterior,interior]
 elif n==74:links=[aerial]
 elif n in (62,70,71,87,104):links=[exterior,interior]
 elif n in (37,44,56,65,103):links=[exterior]
 elif n in (23,24,36,53,85):links=[('guidelines','제작 과정과 의뢰 안내')]
 elif n in (26,33,57,63,64,68,69,105) or 73<=n<=92 or 94<=n<=102:links=[interior]
 else:links=[aerial]
 if n in (23,24,32,34,35,38,41,43,53,54,58,61,67,74,76,80,85,87,89,93,101):
  links.append(('isometric','아이소메트릭 제작 사례와 견적'))
 anchors=' · '.join(f'<a class="text-link" href="{path}.html">{label} ↗</a>' for path,label in links)
 text=text.replace('<!--project-guides-->',f'<p>{anchors}</p>',1)
 empty='<div class="project-grid"></div>'
 if n==85 and empty in text:
  catalog=(ROOT/'projects.html').read_text(encoding='utf-8')
  cards=[]
  for other in (23,24):
   card=re.search(fr'<article class="project-card"><a href="project-{other}.html">.*?</article>',catalog,re.S)
   if card:cards.append(card.group())
  text=text.replace(empty,'<div class="project-grid">'+''.join(cards)+'</div>',1)
 return text

def copy_pages_assets(target):
 """Share identical resources in the published tree only. Keep the source reversible."""
 import hashlib
 assets=ROOT/'assets'
 preview=ROOT/'preview'
 desktop={}
 by_size={}
 for p in sorted((assets/'desktop').glob('*.webp')):
  by_size.setdefault(p.stat().st_size,[]).append(p)
 # Do not rename files linked directly by sitemaps, scripts or other data.
 protected='\n'.join(p.read_text(encoding='utf-8') for p in
  [*ROOT.glob('*.xml'),*(f for f in assets.rglob('*') if f.suffix in ('.js','.css','.json'))])
 for group in by_size.values():
  if len(group)<2:continue
  originals={}
  for p in group:
   name=p.relative_to(ROOT).as_posix()
   original=originals.setdefault(hashlib.sha256(p.read_bytes()).digest(),name)
   if original!=name and p.name not in protected and p.read_bytes()==(ROOT/original).read_bytes():
    desktop[name]=original

 shared={}
 # Two archived PDFs had different numbering before migration.
 aliases={'assets/wix/054.pdf':'assets/wix/146.pdf','assets/wix/055.pdf':'assets/wix/147.pdf'}
 for p in (preview/'assets').rglob('*'):
  if not p.is_file():continue
  name=p.relative_to(preview).as_posix()
  if p.suffix not in ('.webp','.avif','.jpg','.png','.ico','.svg','.pdf') and name not in (
    'assets/hero-media.css','assets/hero-slider.js'):continue
  other=aliases.get(name,name)
  other=desktop.get(other,other)
  original=ROOT/other
  if original.is_file() and p.stat().st_size==original.stat().st_size and p.read_bytes()==original.read_bytes():
   shared[name]=other

 # The preview slider assembles both filenames from a single stem.
 slider='assets/agency.js'
 theme='assets/refinements.css'
 edits={}
 for name in (slider,theme):
  if not (preview/name).is_file():continue
  before=(preview/name).read_bytes().decode('utf-8')
  after=before
  if name==slider:
   for stem in set(re.findall(r"""['"](assets/optimized/\d+)['"]""",before)):
    pair=[stem+'-640.webp',stem+'-1600.webp']
    if all(shared.get(p)==p for p in pair):
     after=re.sub(r"""(?<=['"])"""+re.escape(stem)+r"""(?=['"])""",'/'+stem,after)
    else:
     for p in pair:shared.pop(p,None)
  elif 'assets/studio-atmosphere.svg' in shared:
   after=after.replace("url('studio-atmosphere.svg')","url('/assets/studio-atmosphere.svg')")
  if after!=before:edits[name]=after.encode('utf-8')

 omitted=set(desktop)|{'preview/'+name for name in shared}
 def skip(folder,files):
  parent=Path(folder).relative_to(ROOT)
  return [f for f in files if (parent/f).as_posix() in omitted]
 for name in ('assets','preview'):shutil.copytree(ROOT/name,target/name,ignore=skip)
 for name,data in edits.items():(target/'preview'/name).write_bytes(data)
 for name in set(desktop.values())|set(shared.values()):
  if not (target/name).is_file():raise FileNotFoundError(name)

 # Match complete URLs, including inline JSON, srcset and full-size image attributes.
 url=re.compile(r'(?<![\w./-])(?:(https://makegroup\.co\.kr/|/)(preview/)?)?(assets/[\w./-]+\.\w+)(?![\w./-])')
 for page in (*target.glob('*.html'),*(target/'preview').glob('*.html')):
  is_preview=page.parent==target/'preview'
  def rewrite(m):
   prefix,scope,name=m.groups()
   if scope or (is_preview and not prefix):
    if name in shared:return (prefix or '/')+shared[name]
   elif name in desktop:return (prefix or '')+desktop[name]
   return m[0]
  before=page.read_bytes().decode('utf-8')
  after=url.sub(rewrite,before)
  if is_preview:
   for name,data in edits.items():
    version=hashlib.sha256(data).hexdigest()[:12]
    after=re.sub(r"""(?<=['"])"""+re.escape(name)+r"""(?:\?v=[\w.-]+)?(?=['"])""",name+'?v='+version,after)
  if after!=before:page.write_bytes(after.encode('utf-8'))
 print(f'Pages shared files: preview={len(shared)}, desktop={len(desktop)}')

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
     script='assets/ad-inquiry-source.js?v=20261228-isometric'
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
    text=project_links(text,p.name)
    text=service_navigation(text,p.name)
    (target/p.name).write_text(text,encoding='utf-8')
   else:shutil.copy2(p,target/p.name)
 copy_pages_assets(target)
 write_legacy_routes(target)
 print('Pages artifact ready: '+str(target))
if __name__=='__main__':
 parser=argparse.ArgumentParser();parser.add_argument('--mode',choices=['keep','apply_design','restore_original'],default='keep');parser.add_argument('--build');args=parser.parse_args()
 switch(args.mode);validate()
 if args.build:build(args.build)
