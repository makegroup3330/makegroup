(() => {
 const menu=document.querySelector('.service-menu');
 if(!menu)return;
 const summary=menu.querySelector('summary');
 const hover=matchMedia('(min-width:701px) and (hover:hover)');
 let auto=false;
 menu.addEventListener('pointerenter',e=>{
   if(hover.matches && e.pointerType==='mouse' && !menu.open){auto=true;menu.open=true;}
 });
 summary.addEventListener('click',e=>{
   if(auto && menu.open && e.detail){e.preventDefault();auto=false;}
 });
 menu.addEventListener('pointerleave',()=>{if(auto && !menu.matches(':focus-within'))menu.open=false;auto=false;});
 document.addEventListener('click',e=>{if(!menu.contains(e.target))menu.open=false;});
 document.addEventListener('focusin',e=>{if(!menu.contains(e.target))menu.open=false;});
 menu.addEventListener('keydown',e=>{
   if(e.key==='Escape' && menu.open){e.stopPropagation();menu.open=false;summary.focus();}
 });
})();