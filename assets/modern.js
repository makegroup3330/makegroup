const toggle=document.querySelector('.menu-toggle');
const nav=document.querySelector('#navigation');
toggle?.addEventListener('click',()=>{const open=toggle.getAttribute('aria-expanded')!=='true';toggle.setAttribute('aria-expanded',String(open));nav.classList.toggle('is-open',open);toggle.querySelector('span').textContent=open?'−':'＋';});
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&nav?.classList.contains('is-open')){toggle.setAttribute('aria-expanded','false');nav.classList.remove('is-open');toggle.querySelector('span').textContent='＋';toggle.focus();}});
const filters=[...document.querySelectorAll('[data-filter]')],search=document.querySelector('#project-search');
let active='전체';
function filterProjects(){const term=(search?.value||'').trim().toLocaleLowerCase('ko');let count=0;document.querySelectorAll('#project-list>[data-category]').forEach(card=>{const match=(active==='전체'||(card.dataset.categories||card.dataset.category).split('|').includes(active))&&card.dataset.title.toLocaleLowerCase('ko').includes(term);card.hidden=!match;if(match)count++;});const total=document.querySelector('.result-count');if(total)total.textContent=(term||active!=='전체'?'검색 결과 ':'전체 ')+count+'개 프로젝트';const empty=document.querySelector('#empty-results');if(empty)empty.hidden=count!==0;}
filters.forEach(button=>button.addEventListener('click',()=>{active=button.dataset.filter;filters.forEach(b=>b.setAttribute('aria-pressed',String(b===button)));filterProjects();}));
search?.addEventListener('input',filterProjects);
const viewer=document.querySelector('#viewer');let origin;
document.querySelectorAll('[data-image]').forEach(button=>button.addEventListener('click',()=>{origin=button;viewer.querySelector('img').src=(matchMedia('(min-width: 861px)').matches && button.querySelector('source[data-full]')?.dataset.full) || button.dataset.image;viewer.querySelector('img').alt=button.dataset.caption;viewer.querySelector('p').textContent=button.dataset.caption;viewer.showModal();}));
viewer?.querySelector('.close-viewer').addEventListener('click',()=>viewer.close());
viewer?.addEventListener('click',event=>{if(event.target===viewer)viewer.close();});
viewer?.addEventListener('close',()=>origin?.focus());

// Upgrade only opted-in desktop cards after the page has loaded.
(() => {
  const cards = document.querySelectorAll('.project-card picture source[data-card-detail]');
  if (!cards.length) return;
  const desktop = matchMedia('(min-width: 861px)');
  const upgrade = async source => {
    const connection = navigator.connection;
    if (!desktop.matches || connection?.saveData || /(^|-)2g$/.test(connection?.effectiveType)) return;
    const detail = new Image();
    detail.fetchPriority = 'low';
    detail.sizes = source.sizes;
    detail.srcset = source.dataset.cardDetail;
    try {
      await detail.decode();
      if (desktop.matches && source.isConnected) source.srcset = detail.srcset;
    } catch {
      // The preview is still usable when the higher-resolution request fails.
    }
  };
  function start() {
    if (!desktop.matches) {
      desktop.addEventListener('change', start, {once:true});
      return;
    }
    if (!('IntersectionObserver' in window)) {
      cards.forEach(upgrade);
      return;
    }
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting || !desktop.matches) continue;
        observer.unobserve(entry.target);
        upgrade(entry.target.parentElement.querySelector('source[data-card-detail]'));
      }
    }, {rootMargin:'200px 0px'});
    cards.forEach(source => observer.observe(source.parentElement.querySelector('img')));
    desktop.addEventListener('change', () => {
      observer.disconnect();
      start();
    }, {once:true});
  }
  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start, {once:true});
})();
