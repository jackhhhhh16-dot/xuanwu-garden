export class LineDecoder {
  constructor(max=1024){this.max=max;this.buffer='';this.dropping=false;}
  push(text){const lines=[];for(const c of text){if(c==='\n'){if(!this.dropping){const s=this.buffer.replace(/\r$/,'');if(s)lines.push(s);}this.buffer='';this.dropping=false;}else if(!this.dropping){this.buffer+=c;if(this.buffer.length>this.max){this.buffer='';this.dropping=true;}}}return lines;}
}
function integer(v,min,max){return Number.isInteger(v)&&v>=min&&v<=max;}
export function parseSample(p){
  if(p?.type!=='sample'||!integer(p.seq,0,0xffffffff)||!integer(p.uptime_ms,0,0xffffffff)||!integer(p.period_ms,1000,10000)||![0,1].includes(p.led)||typeof p.dht_ok!=='boolean'||typeof p.adc_ok!=='boolean')throw Error('数据帧格式错误');
  const s={...p,received:new Date().toISOString()};
  if(!p.dht_ok){s.temp=null;s.humi=null;}else if(!integer(p.temp,0,80)||!integer(p.humi,0,100))throw Error('温湿度数据超出范围');
  if(!p.adc_ok||p.light_connected===false){s.light=null;s.light_avg=null;}else if(!integer(p.light,0,4095)||!integer(p.light_avg,0,4095))throw Error('光照数据超出范围');
  return s;
}
export function command(name,value){
  if(name==='motor-config'){
    if(!integer(value?.steps,1,4096)||!integer(value?.stepMs,2,10))throw Error('步数需为1–4096，半步间隔需为2–10 ms的整数');
    return `MOTORCONFIG ${value.steps} ${value.stepMs}\n`;
  }
  if(name==='control'){
    const limits={MODE:1,LED:1,CURTAIN:2,LIGHT_LOW:4095,LIGHT_HIGH:4095};
    if(!value||typeof value!=='object'||Array.isArray(value)||!Object.keys(value).length)throw Error('控制参数无效');
    for(const [key,v] of Object.entries(value))if(!(key in limits)||!integer(v,0,limits[key]))throw Error('控制参数无效');
    if('LIGHT_LOW'in value&&'LIGHT_HIGH'in value&&value.LIGHT_LOW>=value.LIGHT_HIGH)throw Error('光照下限必须小于上限');
    return JSON.stringify(value)+'\n';
  }
  if(name==='period'&&integer(value,1000,10000))return `PERIOD ${value}\n`;
  if(name==='led'&&[0,1].includes(value))return `LED ${value}\n`;
  if(name==='sample')return 'SAMPLE\n';
  if(name==='ping')return 'PING\n';
  throw Error('控制参数无效');
}
export function manualControl(direction){
  if(!integer(direction,0,2))throw Error('电机方向无效');
  return {MODE:1,CURTAIN:direction};
}
export function controlConfirmed(pending,state,revision){
  if(!pending?.ack||revision<=pending.revision)return false;
  const expected=pending.expected;
  if(!Object.entries(expected).every(([key,value])=>key==='CURTAIN'||state[key]===value))return false;
  if(!('CURTAIN'in expected))return true;
  if(Number.isInteger(pending.requestId)&&Number.isInteger(state.request_id)&&
     (state.request_id<=pending.requestId||state.requested_curtain!==expected.CURTAIN))return false;
  if(expected.CURTAIN===0)return state.CURTAIN===0&&state.busy===false;
  return state.MODE===1&&state.motor_enabled===true;
}
export function csv(rows){
  const keys=['received','seq','temp','humi','light','light_avg','dht_ok','adc_ok','period_ms','led'];
  const cell=v=>v==null?'':typeof v==='boolean'?Number(v):`"${String(v).replaceAll('"','""')}"`;
  return '\uFEFF'+keys.join(',')+'\r\n'+rows.map(r=>keys.map(k=>typeof r[k]==='number'?r[k]:cell(r[k])).join(',')).join('\r\n');
}
