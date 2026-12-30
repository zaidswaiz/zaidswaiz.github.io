// Plays each silent clip while it is on screen. The still picture shows until then, and always if motion is turned off.
{
const calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
for(const box of document.querySelectorAll('.clip')){
  const v=box.querySelector('video'),b=box.querySelector('button'),band=box.closest('.band');
  let want=!calm,seen=false;
  const ready=()=>!document.documentElement.classList.contains('wait')||band.classList.contains('built');   // wait for the ants
  const sync=()=>{if(want&&seen&&ready())v.play().catch(()=>{});else v.pause();b.textContent=want?'Pause':'Play clip'};
  v.muted=true;b.hidden=false;
  v.addEventListener('playing',()=>v.classList.add('on'));
  v.addEventListener('error',()=>{b.hidden=true;v.classList.remove('on')});
  b.addEventListener('click',()=>{want=!want;sync()});
  new IntersectionObserver(es=>{seen=es[es.length-1].isIntersecting;sync()},{threshold:.3}).observe(box);
  new MutationObserver(sync).observe(band,{attributes:true,attributeFilter:['class']});
  sync();
}
}
