import {LineDecoder,parseSample,command,csv,manualControl,controlConfirmed} from './protocol.mjs';
import {createChart} from './chart.mjs';
import {setupNavigation} from './shell.mjs';
const $=id=>document.getElementById(id);
const chart=createChart($);
setupNavigation($);
let port=null,reader=null,readTask=null,closing=false,ready=false,pending=null;
let rows=[],series='temp',lastReceived=0,currentPeriod=3000,led=0,frameCount=0;
let controlReady=false,controlState=null,thresholdDirty=false,modeDirty=false,controlRevision=0,actionButton=null;
let periodDirty=false,toastTimer=null;
const logs=[];
let clearedLogs=null,firmwareVersion='';
let motorConfigSupported=false,motorSettingsDirty=false,actionSequence=0,writeTail=Promise.resolve();
const commandLabels={ping:'连接确认',period:'采样间隔',led:'LED 控制',sample:'立即采样',control:'联动设置','motor-config':'电机设置'};
function toast(text,kind=''){$('undo-clear-log').hidden=true;clearTimeout(toastTimer);$('toast-text').textContent=text;$('toast').className=`toast ${kind}`;$('toast').hidden=false;toastTimer=setTimeout(()=>$('toast').hidden=true,5000);}
function commandStatus(text,busy=false){$('command-status').querySelector('span').textContent=text;$('command-status').dataset.busy=String(busy);if(pending?.name==='control'||actionButton){$('automation-feedback').textContent=text;$('automation-feedback').dataset.busy=String(busy);$('automation-feedback').dataset.tone='';}}
function syncLed(){const on=led===1;$('led').setAttribute('aria-checked',String(on));$('led-bulb').classList.toggle('on',on);$('led-status').textContent=on?'已开启':'已关闭';}
function syncPeriod(){if(!periodDirty)$('period').value=String(currentPeriod);$('period-status').textContent=`当前间隔：${currentPeriod/1000} 秒${periodDirty?' · 草稿未应用':''}`;$('reset-period').hidden=!periodDirty;}
function meter(key,value,max){$(key+'-meter').style.width=`${Number.isFinite(value)?Math.max(0,Math.min(100,value/max*100)):0}%`;document.querySelector(`[data-metric="${key}"]`).dataset.valid=String(Number.isFinite(value));}
function notice(text,kind=''){ $('notice').textContent=text;$('notice').className=`notice ${kind}`; }
function renderLog(){const filter=$('log-filter').value,query=$('log-search').value.toLowerCase();const result=logs.filter(e=>(filter==='all'||e.kind===filter)&&e.line.toLowerCase().includes(query));$('log').textContent=result.map(e=>e.line).join('\n')||(logs.length?'没有匹配的日志，请调整筛选或搜索词。':'');$('log-count').textContent=`显示 ${result.length} / ${logs.length} 条记录`;$('copy-log').disabled=!result.length;return result.map(e=>e.line).join('\n');}
function log(text){const kind=/"ok":false|失败|中断|关闭：/.test(text)?'error':text.startsWith('发送')?'sent':'received';logs.push({kind,line:`${new Date().toLocaleTimeString('zh-CN',{hour12:false})}  ${text}`});if(logs.length>80)logs.shift();const nearBottom=$('log').scrollHeight-$('log').scrollTop-$('log').clientHeight<40;renderLog();if(nearBottom)$('log').scrollTop=$('log').scrollHeight;}
const labIds=['mode','apply-mode','light-low','light-high','apply-thresholds','curtain-open','curtain-close','curtain-stop','motor-steps','motor-speed','apply-motor-settings'];
function validMotorSettings(){const value=$('motor-steps').value,steps=Number(value);return value!==''&&Number.isInteger(steps)&&steps>=1&&steps<=4096;}
function syncMotorSettings(){
 if(!controlState)return;
 const steps=controlState.step_count,ms=controlState.step_ms;
 if(Number.isInteger(steps)&&Number.isInteger(ms)){
  if(!motorSettingsDirty){$('motor-steps').value=steps;$('motor-speed').value=ms;}
  $('motor-settings-status').textContent=`设备设置：${steps} 半步 · ${ms} ms / 半步${motorSettingsDirty?' · 草稿未应用':''}`;
 }else $('motor-settings-status').textContent='升级到 USB 2.11 后可设置速度与单次步数';
 $('reset-motor-settings').hidden=!motorSettingsDirty;
}
function validateThresholds(show=true){const low=Number($('light-low').value),high=Number($('light-high').value);const valid=$('light-low').value!==''&&$('light-high').value!==''&&Number.isInteger(low)&&Number.isInteger(high)&&low>=0&&high<=4095&&low<high;
 const error=show&&thresholdDirty&&!valid;for(const id of ['light-low','light-high'])$(id).setAttribute('aria-invalid',String(error));$('threshold-error').hidden=!error;$('threshold-error').textContent=error?'请输入 0–4095 的整数，下限必须小于上限。':'';return valid;}
function updateLabControls(){const stale=document.body.dataset.link==='stale';for(const id of labIds)$(id).disabled=!ready||!controlReady||!!pending||stale;
 for(const id of ['curtain-open','curtain-close'])$(id).disabled=!ready||!controlReady||!!pending||stale||controlState?.motor_enabled!==true;
 $('curtain-stop').disabled=!ready||!controlReady;
 for(const id of ['motor-steps','motor-speed','apply-motor-settings'])$(id).disabled=!ready||!controlReady||!motorConfigSupported||!!pending||stale;
 $('apply-motor-settings').disabled=$('apply-motor-settings').disabled||!validMotorSettings();
 $('apply-thresholds').disabled=$('apply-thresholds').disabled||!validateThresholds();
 $('reset-mode').hidden=!modeDirty;$('reset-thresholds').hidden=!thresholdDirty;
 $('reset-mode').disabled=!!pending;$('reset-thresholds').disabled=!!pending;
 const reason=!ready?'连接设备后解锁':!controlReady?(firmwareVersion.startsWith('DAY02_')?'当前固件仅支持基础控制':'等待设备回报联动状态'):stale?'采样过期 · 仍可停止电机':pending?'指令确认中 · 可优先停止':'已就绪 · 可直接手动接管';
 $('device-lock-reason').textContent=reason;
 if(!ready)$('motor-state').textContent='连接后读取电机状态';
}
function controlFrame(p){
 if(![0,1].includes(p.MODE)||![0,1,2].includes(p.CURTAIN)||!Number.isInteger(p.LIGHT_LOW)||!Number.isInteger(p.LIGHT_HIGH)||p.LIGHT_LOW<0||p.LIGHT_HIGH>4095||p.LIGHT_LOW>=p.LIGHT_HIGH||typeof p.motor_enabled!=='boolean'||typeof p.busy!=='boolean')return;
 if(Number.isInteger(p.request_id)&&Number.isInteger(controlState?.request_id)&&p.request_id<controlState.request_id)return;
 controlReady=true;controlState=p;controlRevision++;
 $('automation-state').textContent='已收到设备状态';$('automation-state').className='status online';
 $('mode-state').textContent=`设备模式：${p.MODE?'手动':'自动'}${modeDirty?' · 草稿未应用':''}`;
 if(!modeDirty)$('mode').value=String(p.MODE);
 if(!thresholdDirty){$('light-low').value=p.LIGHT_LOW;$('light-high').value=p.LIGHT_HIGH;}
 $('threshold-state').textContent=`当前阈值：${p.LIGHT_LOW} / ${p.LIGHT_HIGH}${thresholdDirty?' · 修改尚未应用':''}`;
 $('motor-state').textContent=p.motor_enabled?(p.busy?`正在执行${p.CURTAIN===1?'开':'关'}方向`:'已停止（无到位检测）'):'电机输出禁用 · 等待实物联调';
 $('motor-notice').textContent=p.motor_enabled?'正转、反转会直接切换为手动模式。停止可打断等待中的操作，并保持手动停止；自动联动需主动重新开启。步数是电机半步数，软件状态不表示机械到位。':'当前固件未开放电机输出，请烧录创新 USB 版；模式、LED 和采样设置仍可使用。';
 syncMotorSettings();
 updateLabControls();
 if(pending?.name==='control'&&controlConfirmed(pending,p,controlRevision))settle(null,p);
}
function updateControls(){updateLabControls();for(const id of ['apply-period','led','sample','period'])$(id).disabled=!ready||!!pending;$('reset-period').disabled=!!pending;$('export').disabled=rows.length===0;for(const [id,name] of [['apply-period','period'],['led','led'],['sample','sample']])$(id).setAttribute('aria-busy',String(pending?.name===name));for(const id of labIds.filter(id=>$(id).tagName==='BUTTON'))$(id).setAttribute('aria-busy',String(!!pending&&actionButton===id));$('control-hint').textContent=ready?'设置等待回执，读数来自设备':'先连接开发板，再调整设置';}
function setStatus(text,online=false){$('connection-state').textContent=text;$('connection-state').className=`status${online?' online':''}`;document.body.dataset.link=online?'online':text==='数据已过期'?'stale':text==='未连接'?'offline':'connecting';$('rail-status').textContent=text;$('stream-state').textContent=online?'数据链路已建立':text==='未连接'?'等待建立数据链路':text;$('quick-connect').querySelector('span').textContent=online?'设备已连接':text==='未连接'?'连接设备':text;$('quick-connect').disabled=!online&&text!=='未连接'&&text!=='数据已过期';$('session-badge').textContent=text;$('dialog-state').textContent=text;$('dialog-disconnect').hidden=!port;$('dialog-connect').hidden=!!port;updateLabControls();}
function syncSession(){const time=rows.at(-1)?.received;$('session-count').textContent=String(frameCount);$('session-period').textContent=ready?`${currentPeriod/1000} 秒`:'—';$('session-time').textContent=time?new Date(time).toLocaleTimeString('zh-CN',{hour12:false}):'—';$('overview-dht').textContent=$('dht-health').textContent;$('overview-light').textContent=$('light-health').textContent;$('history-state').textContent=rows.length?(ready?'正在接收新数据':'保留本次历史'):'等待数据';$('next-step').textContent=ready?'设备已连接，查看趋势或调整设置':'连接开发板，开始一次环境观测';$('dialog-last').textContent=time?`接收于 ${new Date(time).toLocaleTimeString('zh-CN',{hour12:false})}`:'尚未收到采样';}
function clearValues(){for(const k of ['temp','humi','light']){$(k).textContent='—';meter(k,null,1);}$('temp-state').textContent='等待有效采样';$('humi-state').textContent='等待有效采样';$('light-state').textContent='等待接线确认';}
function settle(error,value){if(!pending)return;clearTimeout(pending.timer);const p=pending;pending=null;updateControls();error?p.reject(error):p.resolve(value);}
async function send(name,value,priority=false){
  if(!port?.writable)throw Error('请先连接开发板');
  if(pending){if(priority)settle(Error('已被优先停止指令中断'));else throw Error('请等待上一条指令完成');}
  const text=command(name,value);
  let ticket;
  const response=new Promise((resolve,reject)=>{ticket=pending={name,resolve,reject,ack:false,expected:value,requestId:controlState?.request_id,revision:controlRevision,timer:setTimeout(()=>{if(pending===ticket)settle(Object.assign(Error(ticket.ack?'未收到匹配的设备状态，请重试':'开发板未确认指令'),{code:'ACK_TIMEOUT'}));},2500)};});
  updateControls();
  commandStatus(`正在等待${commandLabels[name]}回执…`,true);
  const targetPort=port;
  writeTail=writeTail.catch(()=>{}).then(async()=>{
   if(pending!==ticket)return;
   if(targetPort!==port||closing)throw Error('连接已断开');
   const writer=targetPort.writable.getWriter();try{await writer.write(new TextEncoder().encode(text));log(`发送 ${text.trim()}`);}finally{writer.releaseLock();}
  });
  writeTail.catch(e=>{if(pending===ticket)settle(e);});
  return response;
}
function frame(line){
  log(`接收 ${line}`);
  let p;try{p=JSON.parse(line);}catch{return;}
  if(p===null || typeof p!=='object' || Array.isArray(p))return;
  if(p.type==='control'){if(ready)controlFrame(p);return;}
  if(p.type==='ack'){
    if(!pending)return;
    if(p.cmd!==pending.name&&p.cmd!=='error')return;
    if(p.cmd==='control'&&pending.name==='control'&&
       ((motorConfigSupported&&!p.request)||(p.request&&JSON.stringify(p.request)!==JSON.stringify(pending.expected))))return;
    if(p.ok===false){const reasons={invalid_command:'设备不支持此设置或参数无效',rx_overflow:'接收繁忙，请稍后重试',line_too_long:'指令长度超出设备限制'};settle(Error(`指令被拒绝：${reasons[p.error]||'设备未接受此设置，请重试'}`));return;}
    if(pending&&p.cmd===pending.name){
      if(p.cmd==='ping'){
        if(typeof p.firmware!=='string'||!/^DAY0[234]_USB_/.test(p.firmware)){settle(Error(p.firmware?.includes('_CLASS_')?'当前是课堂文本版固件，请烧录创新 USB 版后连接':'固件不支持此控制台'));return;}
        firmwareVersion=p.firmware;motorConfigSupported=p.motor_config===true;motorSettingsDirty=false;controlReady=false;controlState=null;thresholdDirty=false;modeDirty=false;ready=true;$('firmware').textContent=`固件 ${p.firmware}`;if(firmwareVersion.startsWith('DAY02_'))$('motor-notice').textContent='当前固件支持采样和 LED 控制；光照联动需使用支持状态回报的新版固件。';$('dialog-firmware').textContent=p.firmware;setStatus('已连接',true);
      }
      if(p.cmd==='period'){currentPeriod=p.period_ms;periodDirty=false;syncPeriod();}
      if(p.cmd==='led'){led=p.led;syncLed();}
      if(p.cmd==='motor-config'&&(p.steps!==pending.expected.steps||p.step_ms!==pending.expected.stepMs)){settle(Error('电机参数回报不匹配'));return;}
      if(p.cmd==='control'){pending.ack=true;commandStatus('设备已接收，正在核对状态回报…',true);return;}
      settle(null,p);
    }return;
  }
  if(p.type==='sample'){
    let s;try{s=parseSample(p);}catch(e){notice(e.message,'error');return;}
    lastReceived=Date.now();currentPeriod=s.period_ms;led=s.led;frameCount++;
    rows.push(s);if(rows.length>300)rows.shift();
    $('temp').textContent=s.temp??'—';$('humi').textContent=s.humi??'—';$('light').textContent=s.light_avg??'—';
    meter('temp',s.temp,80);meter('humi',s.humi,100);meter('light',s.light_avg,4095);
    $('temp-state').textContent=s.dht_ok?'本次采样有效':'无有效数据，请检查 DHT11';
    $('humi-state').textContent=s.dht_ok?'本次采样有效':'无有效数据，请检查 DHT11';
    $('light-state').textContent=s.light_connected===false?'未确认接线':s.adc_ok?`原始读数 ${s.light}`:'ADC 采集失败';
    $('dht-health').textContent=s.dht_ok?'有效':'未响应或校验失败';$('dht-health').className=s.dht_ok?'':'bad';
    $('light-health').textContent=s.light_connected===false?'未确认':s.adc_ok?'有效':'采集失败';$('light-health').className=s.light_connected===false||!s.adc_ok?'bad':'';
    $('frame-count').textContent=String(frameCount);$('uptime').textContent=`${Math.floor(s.uptime_ms/60000)} 分 ${Math.floor(s.uptime_ms/1000)%60} 秒`;
    syncPeriod();syncLed();
    $('point-count').textContent=`${rows.length} 次采样`;$('last-update').textContent=`接收于 ${new Date(s.received).toLocaleTimeString('zh-CN',{hour12:false})}`;
    if(ready){setStatus('已连接',true);notice(s.dht_ok&&s.light_connected!==false&&s.adc_ok?'采样正常，数据来自开发板。':'通信正常；部分传感器尚无有效数据，LED 和采样周期控制可继续使用。',s.dht_ok&&s.light_connected!==false&&s.adc_ok?'':'warn');}
    updateControls();syncSession();draw();
    if(ready)window.dispatchEvent(new CustomEvent('xuanwu:telemetry',{detail:{data:p,receivedAt:lastReceived}}));
  }
}
async function readLoop(){
  const localReader=port.readable.getReader();reader=localReader;const decoder=new TextDecoder();const lines=new LineDecoder();
  try{while(true){const {value,done}=await localReader.read();if(done)break;for(const line of lines.push(decoder.decode(value,{stream:true})))frame(line);}}
  catch(e){if(!closing)notice(`串口读取中断：${e.message}`,'error');}
  finally{localReader.releaseLock();if(reader===localReader)reader=null;if(!closing)void disconnect('连接已中断，请检查 USB 后重新连接。');}
}
async function disconnect(message='已断开连接，串口已释放。'){
  if(closing)return;closing=true;ready=false;controlReady=false;controlState=null;$('automation-state').textContent='等待兼容固件';$('automation-state').className='status';$('motor-state').textContent='电机状态未知';$('mode-state').textContent='连接新版固件后可用';$('threshold-state').textContent='当前阈值：等待设备';settle(Error('连接已断开'));updateControls();
  try{if(reader)await reader.cancel();if(readTask)await readTask;if(port)await port.close();}catch(e){log(`关闭：${e.message}`);}
  finally{port=null;reader=null;readTask=null;closing=false;periodDirty=false;$('connect').hidden=false;$('connect').disabled=false;$('connect').setAttribute('aria-busy','false');$('disconnect').hidden=true;setStatus('未连接');clearValues();$('led').setAttribute('aria-checked','false');$('led-bulb').classList.remove('on');$('led-status').textContent='等待设备状态';$('period-status').textContent='当前间隔：等待设备';$('dht-health').textContent='待检测';$('light-health').textContent='待确认';$('uptime').textContent='—';$('firmware').textContent='等待 USB 固件回应';commandStatus('等待设备连接');$('automation-feedback').textContent='连接已断开，草稿不会发送。';$('dialog-firmware').textContent='尚未确认';modeDirty=false;thresholdDirty=false;$('dht-health').className='';$('light-health').className='';validateThresholds();syncSession();notice(message);}
}
async function connect(){
  if(!navigator.serial){notice('此浏览器不支持串口。请使用电脑上的 Chrome 或 Edge，并通过 localhost 打开。','error');return;}
  $('connect').disabled=true;
  $('connect').setAttribute('aria-busy','true');setStatus('选择串口');
  try{
    const selected=await navigator.serial.requestPort({filters:[{usbVendorId:0x1a86}]});
    await selected.open({baudRate:115200,dataBits:8,stopBits:1,parity:'none',flowControl:'none',bufferSize:4096});port=selected;
    setStatus('正在连接');notice('串口已打开，正在启动开发板并确认连接…');
    // Xuanwu F103: assert reset first, select Flash, then release reset.
    // Setting both signals false after open can release reset before boot
    // selection has changed, leaving the MCU in the ROM downloader.
    await port.setSignals({dataTerminalReady:true});
    await port.setSignals({requestToSend:false});
    await new Promise(resolve=>setTimeout(resolve,80));
    await port.setSignals({dataTerminalReady:false});
    await new Promise(resolve=>setTimeout(resolve,350));
    rows=[];frameCount=0;lastReceived=0;clearValues();draw();$('frame-count').textContent='0';$('point-count').textContent='0 次采样';$('last-update').textContent='尚未收到数据';
    $('connect').hidden=true;$('disconnect').hidden=false;setStatus('等待固件');notice('串口已打开，正在确认设备固件…');readTask=readLoop();
    await send('ping');$('connect').setAttribute('aria-busy','false');commandStatus('连接确认成功，可以发送指令');toast('开发板连接成功');if(!lastReceived)notice('开发板已回应，正在等待采样数据。');
  }catch(e){
    if(port)await disconnect();else{$('connect').disabled=false;$('connect').setAttribute('aria-busy','false');setStatus('未连接');}
    if(e.name==='NotFoundError')notice('未选择串口。准备好后可再次连接。','error');
    else if(e.code==='ACK_TIMEOUT')notice('串口已打开，但开发板没有回应。请确认连接的是玄武开发板，并按复位键后重试。','error');
    else notice(`连接失败：${e.message}。如果串口被占用，请断开串口助手或下载器后重试。`,'error');
  }
}
async function action(name,value,source=null){
 const sequence=++actionSequence;actionButton=source;const start=performance.now();
 try{
  await send(name,value,source==='curtain-stop');
  if(sequence!==actionSequence)return false;
  if(name==='control'){
   if('MODE'in value)modeDirty=false;
   if('LIGHT_LOW'in value)thresholdDirty=false;
   if(controlState)controlFrame(controlState);
  }
  if(name==='motor-config'){motorSettingsDirty=false;syncMotorSettings();}
  const message=name==='control'?('CURTAIN'in value?(value.CURTAIN===0?'电机已停止 · 保持手动模式':'手动动作已接受 · 执行进度以设备回报为准'):'设置已由设备回报确认'):name==='motor-config'?'电机速度与步数已由设备确认':name==='period'?`采样间隔已设为 ${currentPeriod/1000} 秒`:name==='led'?`LED0 已${led?'开启':'关闭'}`:'采样指令已确认，等待数据返回';
  commandStatus(`${message} · ${Math.round(performance.now()-start)} ms`);toast(message);syncSession();
  return true;
 }catch(e){if(sequence!==actionSequence)return false;commandStatus(e.message);if(source)$('automation-feedback').dataset.tone='error';toast(e.message,'error');log(`失败 ${commandLabels[name]}：${e.message}`);return false;}
 finally{if(sequence===actionSequence){actionButton=null;updateControls();}}
}
function draw(){chart.update(rows,series);}
$('apply-mode').addEventListener('click',()=>action('control',{MODE:Number($('mode').value)},'apply-mode'));
$('mode').addEventListener('change',()=>{modeDirty=Number($('mode').value)!==controlState?.MODE;if(controlState)controlFrame(controlState);updateLabControls();});
for(const [id,value] of [['curtain-open',1],['curtain-close',2],['curtain-stop',0]])$(id).addEventListener('click',()=>action('control',manualControl(value),id));
for(const id of ['motor-steps','motor-speed'])$(id).addEventListener('input',()=>{motorSettingsDirty=true;syncMotorSettings();$('motor-steps').setAttribute('aria-invalid',String(!validMotorSettings()));updateLabControls();});
$('reset-motor-settings').addEventListener('click',()=>{motorSettingsDirty=false;$('motor-steps').setAttribute('aria-invalid','false');syncMotorSettings();updateLabControls();});
$('apply-motor-settings').addEventListener('click',async()=>{
 if(!validMotorSettings())return;
 const value={steps:Number($('motor-steps').value),stepMs:Number($('motor-speed').value)};
 if(await action('control',manualControl(0),'apply-motor-settings'))await action('motor-config',value,'apply-motor-settings');
});
for(const id of ['light-low','light-high'])$(id).addEventListener('input',()=>{thresholdDirty=true;$('threshold-state').textContent=`设备阈值：${controlState?.LIGHT_LOW??'—'} / ${controlState?.LIGHT_HIGH??'—'} · 草稿未应用`;validateThresholds();updateLabControls();});
$('apply-thresholds').addEventListener('click',()=>{if(validateThresholds())void action('control',{LIGHT_LOW:Number($('light-low').value),LIGHT_HIGH:Number($('light-high').value)},'apply-thresholds');});
$('reset-mode').addEventListener('click',()=>{modeDirty=false;if(controlState)controlFrame(controlState);});
$('reset-thresholds').addEventListener('click',()=>{thresholdDirty=false;if(controlState)controlFrame(controlState);validateThresholds();});
$('reset-period').addEventListener('click',()=>{periodDirty=false;syncPeriod();});
$('quick-connect').addEventListener('click',()=>{if(port){$('connection-dialog').showModal();}else void connect();});
$('close-connection').addEventListener('click',()=>$('connection-dialog').close());
$('dialog-connect').addEventListener('click',()=>{$('connection-dialog').close();void connect();});
$('dialog-disconnect').addEventListener('click',()=>{$('connection-dialog').close();void disconnect();});
$('undo-clear-log').addEventListener('click',()=>{if(clearedLogs){const merged=[...clearedLogs,...logs].slice(-80);logs.splice(0,logs.length,...merged);clearedLogs=null;renderLog();toast('已恢复清空前的日志');}});
$('dismiss-toast').addEventListener('click',()=>{clearTimeout(toastTimer);$('toast').hidden=true;});
$('log-filter').addEventListener('change',renderLog);$('log-search').addEventListener('input',renderLog);
$('copy-log').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(renderLog());toast('已复制当前日志结果');}catch{toast('复制失败，请在日志中选择文字后复制','error');}});
$('connect').addEventListener('click',connect);$('disconnect').addEventListener('click',()=>disconnect());
$('apply-period').addEventListener('click',()=>action('period',Number($('period').value)));
$('led').addEventListener('click',()=>action('led',led?0:1));$('sample').addEventListener('click',()=>action('sample'));
$('export').addEventListener('click',()=>{const url=URL.createObjectURL(new Blob([csv(rows)],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=`玄武采样记录-${new Date().toISOString().replaceAll(':','-')}.csv`;a.click();toast(`已导出 ${rows.length} 条采样记录`);setTimeout(()=>URL.revokeObjectURL(url),1000);});
$('clear-log').addEventListener('click',()=>{clearedLogs=logs.slice();logs.length=0;renderLog();toast('通信日志已清空');$('undo-clear-log').hidden=!clearedLogs.length;});
document.querySelectorAll('[data-series]').forEach(b=>b.addEventListener('click',()=>{series=b.dataset.series;document.querySelectorAll('[data-series]').forEach(t=>{t.classList.toggle('active',t===b);t.setAttribute('aria-pressed',String(t===b));});draw();}));
$('period').addEventListener('change',()=>{periodDirty=Number($('period').value)!==currentPeriod;syncPeriod();});
function tickClock(){$('clock').textContent=new Date().toLocaleTimeString('zh-CN',{hour12:false});}tickClock();setInterval(tickClock,1000);

setInterval(()=>{if(ready&&lastReceived&&Date.now()-lastReceived>Math.max(6000,currentPeriod*2+1500)){setStatus('数据已过期');clearValues();$('temp-state').textContent='数据已过期';$('humi-state').textContent='数据已过期';$('light-state').textContent='数据已过期';$('dht-health').textContent='等待新数据';$('light-health').textContent='等待新数据';$('led-bulb').classList.remove('on');$('led-status').textContent='状态待更新';$('overview-dht').textContent='等待新数据';$('overview-light').textContent='等待新数据';$('history-state').textContent='数据已过期，保留历史';$('mode-state').textContent='设备模式：等待新状态';$('threshold-state').textContent='设备状态已过期，草稿保留';$('motor-state').textContent='动作状态待更新';updateControls();notice('一段时间未收到新采样。请检查开发板运行状态；页面不会把历史值当作实时值。','warn');}},1000);
window.addEventListener('pagehide',()=>{if(reader)reader.cancel().catch(()=>{});});
if(navigator.serial)navigator.serial.addEventListener('disconnect',e=>{if(e.target===port)void disconnect('USB 已拔出，请重新连接开发板。');});
if(!navigator.serial)notice('此浏览器不支持 USB 串口，请用电脑上的 Chrome 或 Edge 打开此本地地址。','warn');
draw();
renderLog();updateControls();syncSession();
