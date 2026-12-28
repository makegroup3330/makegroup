const art=document.querySelector('.hero-art');
const heroSlides=[{src:'assets/optimized/013',alt:'인천 제물포 르네상스 전체 개발 계획 광역도',name:'인천 제물포 르네상스',href:'project-28.html'},{src:'assets/optimized/007',alt:'도시와 수변 경관을 담은 주거 건축 조감도',name:'주거 건축 시각화',href:'architecture.html'},{src:'assets/optimized/026',alt:'빛과 재료를 표현한 오피스 인테리어 시각화',name:'인테리어 시각화',href:'architecture.html'}];
document.querySelectorAll('[data-slide]').forEach(button=>button.addEventListener('click',()=>{const i=Number(button.dataset.slide),slide=heroSlides[i];art.srcset=slide.src+'-640.webp 640w, '+slide.src+'-1600.webp 1600w';art.src=slide.src+'-1600.webp';art.alt=slide.alt;document.querySelector('#hero-number').textContent=String(i+1).padStart(2,'0');document.querySelector('#hero-name').textContent=slide.name;const link=document.querySelector('.hero-explore');link.href=slide.href;link.setAttribute('aria-label',slide.name+' 프로젝트 보기');document.querySelectorAll('[data-slide]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));}));

;(() => {
 const body = document.querySelector('.project-body.wrap');
 if (!body) return;
 body.querySelectorAll(':scope > h2').forEach(heading => {
   if (heading.textContent.trim().length > 40 && heading.textContent.trim().endsWith('다.')) heading.classList.add('article-copy');
 });
 body.querySelectorAll(':scope > p').forEach(line => {
   const text = line.textContent.trim();
   if (!/^\d+[.)]\s+/.test(text) && text !== '프로젝트의 진행과정') return;
   const title = document.createElement('h2');
   title.className = 'project-step';
   title.append(...line.childNodes);
   line.replaceWith(title);
 });
 const sets = {
  21:[[6,7]],25:[[2,3]],29:[[2,3]],30:[[2,3]],31:[[2,4],[5,6]],
  36:[[2,3],[4,5],[6,8]],37:[[1,2],[3,6],[7,10],[11,14],[15,18],[19,21]],
  42:[[2,3]],45:[[1,4],[6,7]],47:[[1,3]],48:[[4,5],[6,7],[8,9]],
  49:[[3,4]],50:[[4,5],[6,7],[8,9]],51:[[1,2],[3,5]],
  54:[[6,8],[9,11]],57:[[3,5]]
 };
 const id = Number(location.pathname.match(/project-([0-9]+)/)?.[1]);
 if (!sets[id]) return;
 const photos = [...body.querySelectorAll(':scope > figure')];
 const viewer = document.createElement('dialog');
 viewer.className = 'process-view';
 viewer.setAttribute('aria-label','사진 확대');
 viewer.innerHTML = '<img><button type="button" aria-label="닫기">×</button>';
 document.body.append(viewer);
 viewer.onclick = () => viewer.close();
 for (const [start,end] of sets[id]) {
   const group = photos.slice(start-1,end);
   if (group.length !== end-start+1) continue;
   const grid = document.createElement('div');
   grid.className = 'process-grid';
   const first = group[0], prev = first.previousElementSibling;
   const anchor = prev?.matches('p') && prev.textContent.trim() === first.textContent.trim() ? prev : first;
   anchor.before(grid);
   const notes = document.createDocumentFragment();
   for (const fig of group) {
     const cell = document.createElement('div');
     grid.append(cell);
     while (grid.nextElementSibling && grid.nextElementSibling !== fig) {
       const node = grid.nextElementSibling;
       if (node.matches('p') && node.textContent.trim() === fig.textContent.trim()) node.hidden = true;
       notes.append(node);
     }
     cell.append(fig);
     const img = fig.querySelector('img');
     img.tabIndex = 0;
     img.setAttribute('role','button');
     img.setAttribute('aria-label',(img.alt || fig.textContent) + ' 확대');
     img.onclick = () => {
       const desktop = img.closest('picture')?.querySelector('source[data-full]');
       viewer.firstChild.src = desktop && matchMedia(desktop.media).matches ? desktop.dataset.full : img.src;
       viewer.firstChild.alt = img.alt;
       viewer.showModal();
     };
     img.onkeydown = e => {
       if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); img.click(); }
     };
   }
   grid.after(notes);
 }
})();
