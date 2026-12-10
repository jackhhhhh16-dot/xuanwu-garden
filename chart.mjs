const labels={temp:'温度',humi:'湿度',light_avg:'光照'};
const units={temp:'℃',humi:'%RH',light_avg:'ADC'};
const colors={temp:'#006b5b',humi:'#576b7c',light_avg:'#995328'};
const time=s=>new Date(s).toLocaleTimeString('zh-CN',{hour12:false});
export function createChart($){
  const canvas=$('chart'),tip=$('chart-tooltip');
  let rows=[],series='temp',limit=60,hover=-1,geometry=null,paused=false,frozen=[];
  function draw(){
    const r=canvas.getBoundingClientRect(),dpr=window.devicePixelRatio||1;
    if(!r.width)return;
    canvas.width=Math.round(r.width*dpr);canvas.height=Math.round(r.height*dpr);
    const ctx=canvas.getContext('2d');ctx.scale(dpr,dpr);
    const data=(paused?frozen:rows).slice(-limit),values=data.map(s=>s[series]);
    const valid=values.filter(Number.isFinite),w=r.width,h=r.height,L=46,R=12,T=18,B=30,iw=w-L-R,ih=h-T-B;
    $('chart-latest').textContent=valid.length?`${valid.at(-1)} ${units[series]}`:'—';
    $('chart-min').textContent=valid.length?`${Math.min(...valid)} ${units[series]}`:'—';
    $('chart-max').textContent=valid.length?`${Math.max(...valid)} ${units[series]}`:'—';
    $('chart-valid').textContent=`${valid.length} / ${data.length}`;
    $('chart-empty').hidden=valid.length>0;canvas.parentElement.classList.toggle('is-empty',valid.length===0);$('series-label').textContent=labels[series];
    document.documentElement.style.setProperty('--chart-color',colors[series]);
    if(!valid.length&&data.length){$('chart-empty').querySelector('strong').textContent=`当前窗口没有有效${labels[series]}数据`;$('chart-empty').querySelector('span').textContent='请检查对应传感器，其他控制仍可使用';}
    else{$('chart-empty').querySelector('strong').textContent='等待第一条有效数据';$('chart-empty').querySelector('span').textContent='连接开发板后，在这里观察环境变化';}
    let min=0,max=series==='humi'?100:series==='light_avg'?4095:50;
    if(valid.length&&series==='temp'){min=Math.max(0,Math.floor((Math.min(...valid)-5)/5)*5);max=Math.max(min+10,Math.ceil((Math.max(...valid)+5)/5)*5);}
    ctx.font='12px Consolas,"Microsoft YaHei UI",sans-serif';ctx.fillStyle='#536862';ctx.textAlign='right';ctx.textBaseline='middle';ctx.lineWidth=1;
    if(valid.length)for(let i=0;i<=4;i++){const y=T+ih*i/4;ctx.strokeStyle='#dce6df';ctx.setLineDash([3,5]);ctx.beginPath();ctx.moveTo(L,y);ctx.lineTo(w-R,y);ctx.stroke();ctx.fillText(String(Math.round(max-(max-min)*i/4)),L-10,y);}ctx.setLineDash([]);ctx.textBaseline='alphabetic';
    const x=i=>L+(data.length===1?iw/2:i*iw/(data.length-1)),y=v=>T+(max-v)/(max-min)*ih;
    geometry={L,iw,data};
    // Separate each valid run: neither fill nor stroke bridges missing sensor data.
    const runs=[];let run=[];
    values.forEach((v,i)=>{if(Number.isFinite(v))run.push([x(i),y(v)]);else if(run.length){runs.push(run);run=[];}});if(run.length)runs.push(run);
    for(const points of runs){
      const fill=ctx.createLinearGradient(0,T,0,T+ih);fill.addColorStop(0,colors[series]+'29');fill.addColorStop(1,colors[series]+'00');
      ctx.beginPath();ctx.moveTo(points[0][0],T+ih);points.forEach(p=>ctx.lineTo(...p));ctx.lineTo(points.at(-1)[0],T+ih);ctx.closePath();ctx.fillStyle=fill;ctx.fill();
      ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.strokeStyle=colors[series];ctx.lineWidth=2;ctx.shadowColor=colors[series]+'44';ctx.shadowBlur=0;ctx.stroke();ctx.shadowBlur=0;
      if(points.length===1){ctx.beginPath();ctx.arc(...points[0],3,0,Math.PI*2);ctx.fillStyle=colors[series];ctx.fill();}
    }
    if(valid.length){ctx.fillStyle='#536862';ctx.textAlign='center';[...new Set([0,Math.floor((data.length-1)/2),data.length-1])].forEach(i=>ctx.fillText(time(data[i].received),Math.max(L+23,Math.min(w-R-23,x(i))),h-8));}
    tip.hidden=hover<0||!data.length;
    if(!tip.hidden){
      hover=Math.min(hover,data.length-1);const s=data[hover],v=s[series],px=x(hover);
      ctx.strokeStyle='#647e9ebb';ctx.lineWidth=1;ctx.setLineDash([3,4]);ctx.beginPath();ctx.moveTo(px,T);ctx.lineTo(px,T+ih);ctx.stroke();ctx.setLineDash([]);
      if(Number.isFinite(v)){ctx.beginPath();ctx.arc(px,y(v),4,0,2*Math.PI);ctx.fillStyle=colors[series];ctx.fill();ctx.strokeStyle='#ffffff';ctx.lineWidth=2;ctx.stroke();}
      const text=`${time(s.received)} · 第 ${s.seq} 帧\n${labels[series]} ${Number.isFinite(v)?v+' '+units[series]:'无有效数据'}`;
      tip.textContent=text;tip.style.left=`${Math.max(0,Math.min(w-tip.offsetWidth,px+12))}px`;
      $('chart-readout').textContent=text.replace('\n','　');
    }else{$('chart-readout').textContent=data.length?`当前显示 ${data.length} 帧 · 移动指针或用方向键查看读数`:'移动指针、轻触曲线，或用方向键查看采样值';}
  }
  function point(e){if(!geometry?.data.length)return;const {L,iw,data}=geometry;hover=Math.max(0,Math.min(data.length-1,Math.round((e.clientX-canvas.getBoundingClientRect().left-L)/iw*(data.length-1))));draw();}
  canvas.addEventListener('pointermove',point);canvas.addEventListener('pointerdown',point);
  canvas.addEventListener('pointerleave',()=>{hover=-1;draw();});canvas.addEventListener('blur',()=>{hover=-1;draw();});
  canvas.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','Escape'].includes(e.key))return;e.preventDefault();const n=Math.min((paused?frozen:rows).length,limit);hover=e.key==='Escape'?-1:hover<0?n-1:Math.max(0,Math.min(n-1,hover+(e.key==='ArrowRight'?1:-1)));draw();});
  $('chart-range').addEventListener('change',()=>{limit=Number($('chart-range').value);hover=-1;draw();});
  new ResizeObserver(draw).observe(canvas);
  $('chart-pause').addEventListener('click',()=>{paused=!paused;if(paused)frozen=rows.slice();hover=-1;$('chart-pause').setAttribute('aria-pressed',String(paused));$('chart-pause').textContent=paused?'恢复实时':'暂停查看';$('chart-pause-note').hidden=!paused;draw();});
  return {update(next,key){if(series!==key||next.length===0)hover=-1;if(!next.length){paused=false;frozen=[];$('chart-pause').setAttribute('aria-pressed','false');$('chart-pause').textContent='暂停查看';$('chart-pause-note').hidden=true;}rows=next;series=key;$('chart-pause').disabled=!rows.length;draw();}};
}
