const pages={overview:['环境总览','玄武 · 环境总览'],devices:['设备控制','玄武 · 设备控制'],trends:['采样趋势','玄武 · 采样趋势'],garden:['微型生态舱','玄武 · 微型生态舱'],logs:['通信日志','玄武 · 通信日志']};
export function setupNavigation($){
  let current='',frame=0;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const navigations=[...document.querySelectorAll('.rail nav,.bottom-nav')].map(nav=>{
    const capsule=document.createElement('span');
    capsule.className='nav-capsule';capsule.setAttribute('aria-hidden','true');
    nav.prepend(capsule);
    return {nav,capsule,placed:false};
  });
  function positionCapsules(){
    for(const state of navigations){
      const {nav,capsule}=state,active=nav.querySelector('.nav-item.active');
      if(!active||!nav.getClientRects().length){state.placed=false;nav.classList.remove('capsule-ready');continue;}
      if(!state.placed||reduced.matches)nav.classList.remove('capsule-ready');
      capsule.style.width=active.offsetWidth+'px';
      capsule.style.height=active.offsetHeight+'px';
      capsule.style.transform='translate3d('+active.offsetLeft+'px,'+active.offsetTop+'px,0)';
      if(!state.placed){void capsule.offsetWidth;state.placed=true;}
      nav.classList.add('capsule-ready');
    }
  }
  function schedulePosition(){cancelAnimationFrame(frame);frame=requestAnimationFrame(positionCapsules);}
  function show(route,focus=false){
    if(!pages[route])route='overview';
    const changed=current!==route;current=route;
    document.querySelectorAll('section[data-view]').forEach(e=>e.hidden=e.dataset.view!==route);
    document.querySelectorAll('[data-route]').forEach(e=>{const active=e.dataset.route===route;e.classList.toggle('active',active);if(active)e.setAttribute('aria-current','page');else e.removeAttribute('aria-current');});
    $('page-title').textContent=pages[route][0];$('route-caption').textContent=pages[route][0];document.title=pages[route][1];
    document.body.dataset.view=route;
    positionCapsules();
    if(changed){
      window.scrollTo({top:0,behavior:'instant'});
      if(focus){
        $('page-title').focus({preventScroll:true});
        if(!reduced.matches)document.querySelector('section[data-view="'+route+'"]').animate(
          [{opacity:.55,transform:'translateY(5px)'},{opacity:1,transform:'none'}],
          {duration:190,easing:'ease-out'});
      }
    }
  }
  document.querySelectorAll('[data-route],.brand').forEach(a=>a.addEventListener('click',e=>{
    if(e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
    e.preventDefault();const route=a.dataset.route||'overview';
    if(location.hash!==`#${route}`)history.pushState(null,'',`#${route}`);
    show(route,true);
  }));
  window.addEventListener('popstate',()=>show(location.hash.slice(1),true));
  window.addEventListener('hashchange',()=>show(location.hash.slice(1),true));
  window.addEventListener('resize',schedulePosition);
  reduced.addEventListener('change',schedulePosition);
  const observer=new ResizeObserver(schedulePosition);
  for(const {nav} of navigations){observer.observe(nav);nav.querySelectorAll('.nav-item').forEach(a=>observer.observe(a));}
  document.fonts.ready.then(schedulePosition);
  show(location.hash.slice(1));
  return {show};
}
