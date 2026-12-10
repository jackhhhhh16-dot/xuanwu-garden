import {PLANTS,getAchievements} from './garden-model.mjs';

const icons={
 drop:'<path d="M12 3S5.5 10.2 5.5 15a6.5 6.5 0 0 0 13 0C18.5 10.2 12 3 12 3Z"/><path d="M9 15a3 3 0 0 0 3 3"/>',
 leaf:'<path d="M20 4C9 2 3 8 5 15s15 6 15-11Z"/><path d="M4 21 15 10"/>',
 heart:'<path d="M20.8 5.6a5.5 5.5 0 0 0-7.8 0L12 6.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 22l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/>',
 sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
 seed:'<path d="M12 21V10M12 14C3 15 3 6 3 6s9-1 9 8Zm0-4c0-7 8-8 8-8s2 8-8 8Z"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',
 snow:'<path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M8 4l4 4 4-4M8 20l4-4 4 4"/>',
 check:'<path d="m5 12 4 4L20 5"/>',
 cat:'<path d="m4 12 1-8 6 4h2l6-4 1 8c2 9-18 9-16 0Z"/><path d="M8 13h.01M16 13h.01m-6 3 2 1 2-1"/>',
 book:'<path d="M12 5c-4-3-9-2-9-2v16s5-1 9 2c4-3 9-2 9-2V3s-5-1-9 2Zm0 0v16"/>'
};
export const gardenIcon=(name)=>`<svg viewBox="0 0 24 24" aria-hidden="true">${icons[name]||icons.leaf}</svg>`;

function plantSVG(kind){
 let leaves='';
 if(kind==='fern'){
  leaves='<path d="M90 170C84 120 96 85 92 36" fill="none" stroke="#3d7151" stroke-width="5" stroke-linecap="round"/>';
  for(let i=0;i<7;i++){
   const y=58+i*15,x=89+(i%2?3:0),w=17+i*1.8;
   leaves+=`<ellipse cx="${x-w/1.7}" cy="${y}" rx="${w}" ry="8" fill="${i%2?'#81a96b':'#5d8d57'}" transform="rotate(29 ${x-w/1.7} ${y})"/><ellipse cx="${x+w/1.7}" cy="${y-5}" rx="${w}" ry="8" fill="${i%2?'#a0bc83':'#70965b'}" transform="rotate(-29 ${x+w/1.7} ${y-5})"/>`;
  }
 }else if(kind==='flower'){
  leaves='<path d="M90 171V75m0 65c-30 0-36-23-36-23s31-4 36 23Zm0-18c29 0 32-25 32-25s-27-1-32 25Z" fill="#83a477" stroke="#4a795c" stroke-width="3" stroke-linejoin="round"/>';
  for(let i=0;i<6;i++)leaves+=`<ellipse cx="90" cy="48" rx="15" ry="25" fill="${i%2?'#f7e6cf':'#fff3dd'}" stroke="#e5c9a4" stroke-width="1.5" transform="rotate(${i*60} 90 72)"/>`;
  leaves+='<circle cx="90" cy="72" r="14" fill="#dfb269"/><circle cx="86" cy="68" r="3" fill="#f5d498"/>';
 }else{
  for(const [x,y,rot] of [[73,96,-18],[110,70,25],[111,132,38]]){
   leaves+=`<path d="M90 170Q${x-4} ${y+28} ${x} ${y}" fill="none" stroke="#527e5f" stroke-width="3"/><g transform="translate(${x} ${y}) rotate(${rot})">`;
   for(let i=0;i<3;i++)leaves+=`<path d="M0 0C-32-3-21-33-7-20 4-38 25-16 0 0Z" fill="${i%2?'#a4bb7d':'#719763'}" stroke="#5b8257" stroke-width="1" transform="rotate(${i*120})"/>`;
   leaves+='</g>';
  }
 }
 return `<svg class="garden-plant-svg" viewBox="0 0 180 228" aria-hidden="true"><ellipse cx="90" cy="214" rx="60" ry="9" fill="#26483615"/><g class="garden-foliage">${leaves}</g><path d="M43 170h94l-10 35c-2 12-72 12-74 0Z" fill="#e0e7df" stroke="#acbfb3" stroke-width="1.5"/><ellipse cx="90" cy="170" rx="47" ry="12" fill="#f7f7ef" stroke="#acbfb3" stroke-width="1.5"/><ellipse cx="90" cy="170" rx="37" ry="7" fill="#847565"/><path d="M55 185c15 5 56 5 70 0" fill="none" stroke="#f5f8f2" stroke-width="4"/><rect x="80" y="185" width="20" height="15" rx="4" fill="#006b5b"/><path d="m87 196 6-8" stroke="#d8eadb" stroke-width="1.5"/></svg>`;
}

export function setupGarden(store){
 const root=document.getElementById('garden-root');if(!root)return;
 root.innerHTML=`
 <div class="garden-opening"><div><p class="garden-eyebrow">和团团一起，慢慢长大</p><h2>把今天的环境，<br>养成一座小森林。</h2><p>种下一点绿意，照料一会儿，也让自己休息一会儿。</p></div><div class="garden-wallet">${gardenIcon('leaf')}<span><strong id="garden-leaves">14</strong><small>叶币</small></span></div></div>
 <div class="garden-layout"><div class="garden-main-column">
 <div class="garden-stage" id="garden-stage"><div class="garden-sunlight"></div><div class="garden-stage-top"><span class="garden-source-badge" id="garden-source-badge">模拟环境</span><span id="garden-forest-count">1 / 3 种植物</span></div>
 <svg class="garden-glass" viewBox="0 0 700 500" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="garden-glass-fill" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff" stop-opacity=".67"/><stop offset="1" stop-color="#d5e6dc" stop-opacity=".12"/></linearGradient></defs><path d="M54 417V225C54 8 646 8 646 225v192Z" fill="url(#garden-glass-fill)" stroke="#a9c7b7" stroke-opacity=".65" stroke-width="1.4"/><path d="M76 405V225C76 42 624 42 624 225v180" fill="none" stroke="#fff" stroke-width="2" stroke-opacity=".8"/><path d="M106 223C104 135 208 89 275 82" fill="none" stroke="#fff" stroke-linecap="round" stroke-width="13" stroke-opacity=".54"/><ellipse cx="350" cy="417" rx="297" ry="38" fill="#b8cfc0" fill-opacity=".24" stroke="#acc7b7" stroke-width="1.4"/><path d="M53 418v17c0 48 594 48 594 0v-17" fill="#d8e3d9" stroke="#a5bcae" stroke-width="1.4"/><ellipse cx="350" cy="418" rx="297" ry="37" fill="#edf1e7" stroke="#bdcec1" stroke-width="1.3"/></svg>
 <div class="garden-cloud"></div><span class="garden-butterfly butterfly-one" aria-hidden="true"></span><span class="garden-butterfly butterfly-two" aria-hidden="true"></span><div class="garden-soil-specks" aria-hidden="true"></div>
 <div class="garden-plots">${PLANTS.map((p,i)=>`<button class="garden-plot ${i?'is-locked':'is-selected'}" data-plot="${i}" aria-label="${p.name}" aria-pressed="${i===0}"><span class="garden-lock">${gardenIcon('plus')}<small>${p.cost} 叶币解锁</small></span><span class="garden-plant-art">${plantSVG(p.kind)}</span><span class="garden-plot-label">${p.name}</span><span class="garden-growth-dot"></span></button>`).join('')}</div>
 <div class="garden-stage-caption"><span class="garden-stage-line"></span><p id="garden-weather-caption">微风、绿叶，和一点点好心情。</p><span class="garden-stage-line"></span></div></div>
 <div class="garden-conditions"><div>${gardenIcon('sun')}<span>舱内温度<strong id="garden-env-temp">24°</strong></span></div><div>${gardenIcon('drop')}<span>空气湿度<strong id="garden-env-humi">62%</strong></span></div><div>${gardenIcon('leaf')}<span id="garden-light-label">模拟光照<strong id="garden-env-light">70%</strong></span></div></div>
 <p class="garden-source-note" id="garden-source-note">当前为模拟环境；下方可以调整场景条件。</p>
 </div><aside class="garden-care-column">
 <section class="garden-care-panel"><div class="garden-panel-heading"><span class="garden-plant-number">${gardenIcon('seed')}</span><div><h3 id="garden-selected-name">小山蕨</h3><p id="garden-selected-caption">先给小叶子一点耐心。</p></div><span class="garden-growth-score" id="garden-growth-score">18%</span></div><div class="garden-progress"><span id="garden-growth-bar"></span></div><div class="garden-water-row"><span>虚拟水分</span><strong id="garden-water-value">56%</strong></div><div class="garden-water-meter"><span id="garden-water-bar"></span></div>
 <div class="garden-actions"><button data-garden-action="water">${gardenIcon('drop')}<span>浇点水</span></button><button data-garden-action="care">${gardenIcon('leaf')}<span>细心照料</span></button></div><button class="garden-harvest" data-garden-action="harvest">${gardenIcon('seed')}<span>成熟后收集种子</span></button><button class="garden-unlock" data-garden-action="unlock" hidden>${gardenIcon('plus')}<span>解锁种植位</span></button>
 <p class="garden-feedback" id="garden-feedback" role="status" aria-live="polite">选一盆植物，开始今天的小小照料。</p></section>
 <section class="garden-environment-panel"><div class="garden-subheading"><h3>环境来源</h3><span class="garden-data-dot" id="garden-env-dot"></span></div><div class="garden-source-tabs" role="group" aria-label="生态舱环境来源"><button data-garden-source="demo" aria-pressed="true">模拟环境</button><button data-garden-source="device" aria-pressed="false">开发板实测</button></div>
 <div id="garden-demo-controls">${[['temp','温度',-10,45,'°C'],['humi','空气湿度',0,100,'%'],['light','光照',0,100,'%']].map(([key,label,min,max,unit])=>`<label class="garden-slider-label" for="garden-demo-${key}"><span>${label}</span><output id="garden-demo-${key}-value">—</output></label><input id="garden-demo-${key}" data-garden-slider="${key}" type="range" min="${min}" max="${max}" step="1" aria-label="模拟${label}" data-unit="${unit}">`).join('')}</div>
 <div id="garden-device-controls" hidden><p id="garden-device-status">连接开发板后，使用真实采样改变舱内氛围。</p><label class="garden-map-label">光照视觉映射<select id="garden-light-direction"><option value="reverse">原始值较低时更明亮</option><option value="normal">原始值较高时更明亮</option></select></label><p class="garden-mini-note">显示 ADC 原始值；映射方向只改变游戏画面。</p></div></section>
 <section class="garden-companion-note">${gardenIcon('cat')}<div><h3>团团也在这里</h3><p id="garden-cat-description">摸摸脑袋，或者给它一份小点心。</p><button id="garden-find-cat">和团团玩一会儿</button></div></section>
 </aside></div>
 <section class="garden-journal"><div class="garden-subheading"><div><h3>我的小小植物志</h3><p>每一个种植位，都有自己的生长节奏。</p></div><span id="garden-journal-count">已发现 1 种</span></div><div class="garden-journal-grid">${PLANTS.map((p,i)=>`<button class="garden-species-card" data-journal-plot="${i}"><span class="garden-species-art">${plantSVG(p.kind)}</span><span><strong>${p.name}</strong><small>${p.description}</small><em data-species-state="${i}">尚未解锁</em></span></button>`).join('')}</div></section>
 <section class="garden-achievements"><div class="garden-subheading"><div><h3>值得记住的小事</h3><p>照料和陪伴，会慢慢留下痕迹。</p></div><span id="garden-achievement-count">0 / 6</span></div><div class="garden-achievement-grid" id="garden-achievement-grid"></div></section>
 <div class="garden-storage-row"><span id="garden-storage-state">养成进度保存在这台浏览器。</span><button id="garden-reset">重新开始养成</button></div>
 <section class="garden-cloud-panel"><div class="garden-subheading"><div><h3>云存档</h3><p>填同步码和服务器地址，换浏览器或设备也能找回进度。</p></div><span id="garden-cloud-status" class="garden-cloud-status" data-status="off">仅本机保存</span></div><div class="garden-cloud-form"><label for="garden-sync-code"><span>同步码</span><input id="garden-sync-code" type="text" maxlength="64" placeholder="如：20251418106" autocomplete="off"></label><label for="garden-sync-url"><span>服务器地址</span><input id="garden-sync-url" type="text" maxlength="200" placeholder="https://你的项目.workers.dev" autocomplete="off" inputmode="url"></label><button id="garden-sync-apply">保存并同步</button></div><p id="garden-cloud-note" class="garden-mini-note">同一同步码在各设备加载同一份进度；不填则仅保存在本机浏览器。</p></section>
 <dialog id="garden-reset-dialog" class="garden-reset-dialog"><h3>重新开始这座小森林？</h3><p>这会清除植物、叶币和团团的养成进度。</p><div><button id="garden-reset-cancel">继续照料</button><button id="garden-reset-confirm">重新开始</button></div></dialog>`;
 const $=id=>document.getElementById(id);let activeIndex=-1,achievementKey='',fxTimer=0;
 function select(index){store.setPrefs({activePlot:index});}
 root.addEventListener('click',event=>{
  const plot=event.target.closest('[data-plot],[data-journal-plot]');if(plot){select(Number(plot.dataset.plot??plot.dataset.journalPlot));return;}
  const action=event.target.closest('[data-garden-action]');if(action)store.act({type:action.dataset.gardenAction,index:store.preferences.activePlot});
  const source=event.target.closest('[data-garden-source]');if(source)store.setPrefs({mode:source.dataset.gardenSource});
 });
 root.querySelectorAll('[data-garden-slider]').forEach(input=>input.addEventListener('input',()=>store.setPrefs({demo:{...store.preferences.demo,[input.dataset.gardenSlider]:Number(input.value)}})));
 $('garden-light-direction').addEventListener('change',e=>store.setPrefs({reverseLight:e.target.value==='reverse'}));
 $('garden-find-cat').addEventListener('click',()=>{store.setPrefs({petMinimized:false,petPanel:true});document.getElementById('pet-panel')?.querySelector('button')?.focus({preventScroll:true});});
 $('garden-sync-apply').addEventListener('click',()=>{store.setPrefs({syncCode:$('garden-sync-code').value.trim(),syncUrl:$('garden-sync-url').value.trim()});store.sync();});
 const dialog=$('garden-reset-dialog');$('garden-reset').addEventListener('click',()=>dialog.showModal());$('garden-reset-cancel').addEventListener('click',()=>dialog.close());$('garden-reset-confirm').addEventListener('click',()=>{dialog.close();store.reset();$('garden-feedback').textContent='新的一天，从一片小叶子开始。';});
 function render({state,prefs,env,storageAvailable,remote,event}){
  const index=prefs.activePlot,plot=state.plots[index],species=PLANTS[index];
  $('garden-leaves').textContent=state.leaves;
  const unlocked=state.plots.filter(p=>p.unlocked).length;$('garden-forest-count').textContent=`${unlocked} / 3 种植物`;$('garden-journal-count').textContent=`已发现 ${unlocked} 种`;
  root.querySelectorAll('[data-plot]').forEach(button=>{
   const i=Number(button.dataset.plot),p=state.plots[i];button.classList.toggle('is-locked',!p.unlocked);button.classList.toggle('is-selected',i===index);button.setAttribute('aria-pressed',String(i===index));button.setAttribute('aria-label',`${PLANTS[i].name}，${p.unlocked?`成长${Math.floor(p.growth)}%`:`${PLANTS[i].cost}叶币解锁`}`);button.style.setProperty('--plant-growth',String(.52+p.growth/180));button.classList.toggle('is-mature',p.growth>=100);
   const journal=root.querySelector(`[data-journal-plot="${i}"]`);journal.classList.toggle('is-locked',!p.unlocked);root.querySelector(`[data-species-state="${i}"]`).textContent=p.unlocked?(p.growth>=100?'可以收集种子':`正在生长 · ${Math.floor(p.growth)}%`):`${PLANTS[i].cost} 叶币解锁`;
  });
  $('garden-selected-name').textContent=species.name;$('garden-selected-caption').textContent=plot.unlocked?(plot.growth>=100?'成熟啦，收集种子再育一盆新苗。':plot.moisture<25?'小叶子有些渴了。':plot.moisture>85?'水分很充足，等一会儿再浇水。':'先给小叶子一点耐心。'):'这里还能住进一位新朋友。';
  $('garden-growth-score').textContent=plot.unlocked?`${Math.floor(plot.growth)}%`:'待解锁';$('garden-growth-bar').style.width=`${plot.growth}%`;$('garden-water-bar').style.width=`${plot.moisture}%`;$('garden-water-value').textContent=plot.unlocked?`${Math.round(plot.moisture)}%`:'—';
  for(const [type,cooldown] of [['water',8000],['care',10000]]){
   const button=root.querySelector(`[data-garden-action="${type}"]`),last=plot[type==='water'?'lastWater':'lastCare'],remaining=last===null?0:Math.max(0,Math.ceil((cooldown-(Date.now()-last))/1000));
   button.disabled=!plot.unlocked||remaining>0||(type==='water'&&plot.moisture>=90);button.querySelector('span').textContent=remaining?`${remaining} 秒后再来`:type==='water'?'浇点水':'细心照料';button.hidden=!plot.unlocked;
  }
  const harvest=root.querySelector('[data-garden-action="harvest"]');harvest.hidden=!plot.unlocked;harvest.disabled=plot.growth<100;harvest.querySelector('span').textContent=plot.growth>=100?`收集种子 +${species.reward}叶币`:'成熟后收集种子';
  const unlock=root.querySelector('[data-garden-action="unlock"]');unlock.hidden=plot.unlocked;unlock.disabled=state.leaves<species.cost;unlock.querySelector('span').textContent=`${species.cost} 叶币解锁种植位`;
  const badge=$('garden-source-badge');badge.textContent=env.source==='demo'?'模拟环境':env.valid?'开发板实测':'等待实测数据';badge.dataset.source=env.source;badge.dataset.valid=String(env.valid);$('garden-env-dot').dataset.valid=String(env.valid);
  $('garden-env-temp').textContent=env.valid?`${Math.round(env.temp)}°`:'—';$('garden-env-humi').textContent=env.valid?`${Math.round(env.humi)}%`:'—';$('garden-env-light').textContent=env.valid?(env.source==='device'?String(env.rawLight):`${Math.round(env.light)}%`):'—';
  const lightLabel=$('garden-light-label');lightLabel.firstChild.textContent=env.source==='device'?'光照 ADC':'模拟光照';
  $('garden-source-note').textContent=env.source==='demo'?'模拟环境只影响虚拟植物；可切换开发板实测。':env.valid?'氛围来自开发板采样，植物水分为独立的虚拟养成状态。':`${env.reason}，环境生长已暂停。照料和陪伴仍可继续。`;
  $('garden-weather-caption').textContent=!env.valid?'等一束来自开发板的光。':env.light<25?'光线柔和，适合安静地待一会儿。':env.humi>75?'水汽轻轻浮起，小森林正在呼吸。':'微风、绿叶，和一点点好心情。';
  $('garden-stage').style.setProperty('--garden-light',env.valid?String(env.light/100):'.35');$('garden-stage').style.setProperty('--garden-mist',env.valid?String(env.humi/130):'.2');
  root.querySelectorAll('[data-garden-source]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.gardenSource===prefs.mode)));
  $('garden-demo-controls').hidden=prefs.mode!=='demo';$('garden-device-controls').hidden=prefs.mode!=='device';$('garden-device-status').textContent=env.valid?'正在使用有效的新采样。':env.reason;
  for(const [key,value] of Object.entries(prefs.demo)){const input=$(`garden-demo-${key}`);if(document.activeElement!==input)input.value=value;$(`garden-demo-${key}-value`).textContent=`${Math.round(value)}${input.dataset.unit}`;}
  $('garden-light-direction').value=prefs.reverseLight?'reverse':'normal';
  $('garden-cat-description').textContent=state.pet.sleeping?'团团睡着了，正在攒一点精神。':state.pet.hunger<35?'团团有点饿了，给它一份小点心吧。':`已经一起留下 ${state.pet.pats} 次温柔的摸摸。`;
  const achievements=getAchievements(state);const newKey=achievements.map(a=>`${a.id}:${a.done}:${a.claimed}`).join('|');
  if(newKey!==achievementKey){achievementKey=newKey;$('garden-achievement-grid').innerHTML=achievements.map(a=>`<div class="garden-badge ${a.done?'is-earned':''}"><span>${gardenIcon(a.done?'check':'seed')}</span><div><strong>${a.title}</strong><small>${a.description}</small></div><em>${a.done?'已记下':`+${a.reward}叶币`}</em></div>`).join('');}
  $('garden-achievement-count').textContent=`${achievements.filter(a=>a.done).length} / ${achievements.length}`;
  const cloudStatus=$('garden-cloud-status');
  const cloudText=!remote.enabled?'仅本机保存':remote.status==='syncing'?'同步中…':remote.status==='pulled'?'已载入云端进度':remote.status==='synced'?(remote.lastSync?`已同步 ${new Date(remote.lastSync).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'})}`:'已同步'):'同步失败，请检查地址';
  cloudStatus.textContent=cloudText;cloudStatus.dataset.status=!remote.enabled?'off':remote.status;
  for(const [id,key] of [['garden-sync-code','syncCode'],['garden-sync-url','syncUrl']]){const input=$(id);if(document.activeElement!==input)input.value=prefs[key];}
  $('garden-storage-state').textContent=!storageAvailable?'浏览器暂时无法保存，当前仍可玩；关闭页面后进度可能丢失。':remote.enabled?'进度已同步到云端；离开时最多累计两小时虚拟生长。':'养成进度保存在这台浏览器；填云存档可跨设备同步。';
  if(activeIndex!==index){activeIndex=index;$('garden-feedback').textContent=plot.unlocked?`正在照料${species.name}。`:`攒够 ${species.cost} 叶币，就可以种下${species.name}。`;}
  if(event?.kind==='action'){
   const {result,action}=event;$('garden-feedback').textContent=result.message+(result.rewards?.length?` ${result.rewards.map(a=>`${a.title} +${a.reward}叶币`).join('，')}`:'');$('garden-feedback').dataset.tone=result.ok?'success':'waiting';
   if(result.ok&&['water','care','harvest','unlock'].includes(action.type)){
    const button=root.querySelector(`[data-plot="${index}"]`);clearTimeout(fxTimer);button.dataset.effect='';void button.offsetWidth;button.dataset.effect=action.type;fxTimer=setTimeout(()=>delete button.dataset.effect,1200);
   }
  }
 }
 store.subscribe(render);
}
