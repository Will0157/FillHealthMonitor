const DB_NAME="FillHealthMonitor", DB_VERSION=1;
const STORES=["daily","activities","glucose","labs","journal","meta"];
let db;
const $=id=>document.getElementById(id);
const num=v=>v===null||v===undefined||v===""||!Number.isFinite(Number(v))?null:Number(v);
const avg=a=>{const v=a.map(num).filter(x=>x!==null);return v.length?v.reduce((s,x)=>s+x,0)/v.length:null};
const fmt=(v,d=1)=>v===null||v===undefined?"—":Number(v).toFixed(d);
const dateNow=()=>new Date().toISOString().slice(0,10);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function openDB(){return new Promise((resolve,reject)=>{const r=indexedDB.open(DB_NAME,DB_VERSION);r.onupgradeneeded=()=>{const d=r.result;for(const s of STORES){if(!d.objectStoreNames.contains(s))d.createObjectStore(s,{keyPath:"id"});}};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
function all(store){return new Promise((resolve,reject)=>{const r=db.transaction(store).objectStore(store).getAll();r.onsuccess=()=>resolve(r.result||[]);r.onerror=()=>reject(r.error);});}
function putMany(store,items){return new Promise((resolve,reject)=>{const tx=db.transaction(store,"readwrite"),os=tx.objectStore(store);items.forEach(x=>os.put(x));tx.oncomplete=()=>resolve(items.length);tx.onerror=()=>reject(tx.error);});}
function clearAll(){return new Promise((resolve,reject)=>{const tx=db.transaction(STORES,"readwrite");STORES.forEach(s=>tx.objectStore(s).clear());tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});}
function toast(msg){const t=$("toast");t.textContent=msg;t.classList.add("show");setTimeout(()=>t.classList.remove("show"),2400);}
function dateRange(){const n=$("rangeSelect").value;if(n==="all")return null;const d=new Date();d.setDate(d.getDate()-Number(n)+1);return d.toISOString().slice(0,10);}
function inRange(date,from){return !from||date>=from;}
function sortDate(a,b){return (a.date||"").localeCompare(b.date||"");}
function hours(sec){return num(sec)===null?null:sec/3600;}
function localDate(ms){if(!ms)return null;const d=new Date(ms);return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");}
function extractGarmin(obj){
  if(obj && obj.format==="fill-health-import-v1")return {daily:obj.daily||[],activities:obj.activities||[]};
  const root=obj?.data&&obj.data.daily?obj.data:obj;
  if(!root||!Array.isArray(root.activities)||!root.daily)throw new Error("找不到 Garmin 匯出資料結構（需要 daily 與 activities）。");
  const daily=[];
  for(const [date,d] of Object.entries(root.daily)){
    const sl=d.sleep?.dailySleepDTO||{},hr=d.heart_rate||{},hrv=d.hrv?.hrvSummary||{},spo=d.spo2||{},resp=d.respiration||{},stats=d.stats||{},stress=d.stress||{};
    const scores=sl.sleepScores||{};
    daily.push({id:date,date,steps:num(stats.totalSteps),distance_m:num(stats.totalDistanceMeters),resting_hr:num(hr.restingHeartRate??stats.restingHeartRate),max_hr:num(hr.maxHeartRate),hrv_last_night:num(hrv.lastNightAvg),hrv_weekly_avg:num(hrv.weeklyAvg),hrv_status:hrv.status||null,spo2_avg:num(spo.averageSpO2),spo2_sleep_avg:num(spo.avgSleepSpO2),resp_sleep_avg:num(resp.avgSleepRespirationValue),resp_waking_avg:num(resp.avgWakingRespirationValue),stress_avg:num(stress.avgStressLevel),body_battery_change:num(sl.bodyBatteryChange),sleep:{start_local_ms:sl.sleepStartTimestampLocal,end_local_ms:sl.sleepEndTimestampLocal,duration_sec:num(sl.sleepTimeSeconds),deep_sec:num(sl.deepSleepSeconds),light_sec:num(sl.lightSleepSeconds),rem_sec:num(sl.remSleepSeconds),awake_sec:num(sl.awakeSleepSeconds),awake_count:num(sl.awakeCount),avg_hr:num(sl.avgHeartRate),avg_stress:num(sl.avgSleepStress),spo2_avg:num(sl.averageSpO2Value),resp_avg:num(sl.averageRespirationValue),sleep_score:num(scores.overall?.value)}});
  }
  const activities=(root.activities||[]).map((a,i)=>{const s=a.list_summary||a.full||a;const typ=s.activityType?.typeKey||s.typeKey||"unknown";return {id:String(s.activityId??s.beginTimestamp??`${s.startTimeLocal||"activity"}-${i}`),date:(s.startTimeLocal||"").slice(0,10),start_local:s.startTimeLocal||null,name:s.activityName||typ,type:typ,distance_m:num(s.distance),duration_sec:num(s.duration),moving_duration_sec:num(s.movingDuration),avg_hr:num(s.averageHR),max_hr:num(s.maxHR),calories:num(s.calories),steps:num(s.steps),training_load:num(s.activityTrainingLoad),aerobic_effect:num(s.aerobicTrainingEffect),anaerobic_effect:num(s.anaerobicTrainingEffect)};});
  return {daily,activities};
}
async function unzipDataJson(buf){
  const v=new DataView(buf);let eocd=-1;
  for(let i=buf.byteLength-22;i>=Math.max(0,buf.byteLength-65558);i--){if(v.getUint32(i,true)===0x06054b50){eocd=i;break;}}
  if(eocd<0)throw new Error("無法辨識 ZIP 檔案。");
  const count=v.getUint16(eocd+10,true),cdOffset=v.getUint32(eocd+16,true);let p=cdOffset,entry=null;
  for(let i=0;i<count;i++){if(v.getUint32(p,true)!==0x02014b50)break;const method=v.getUint16(p+10,true),csize=v.getUint32(p+20,true),nlen=v.getUint16(p+28,true),elen=v.getUint16(p+30,true),clen=v.getUint16(p+32,true),local=v.getUint32(p+42,true);const name=new TextDecoder().decode(new Uint8Array(buf,p+46,nlen));if(name.toLowerCase().endsWith("data.json")){entry={method,csize,local};break;}p+=46+nlen+elen+clen;}
  if(!entry)throw new Error("ZIP 內找不到 data.json。");
  const lp=entry.local,nlen=v.getUint16(lp+26,true),elen=v.getUint16(lp+28,true),start=lp+30+nlen+elen,compressed=buf.slice(start,start+entry.csize);
  if(entry.method===0)return JSON.parse(new TextDecoder().decode(compressed));
  if(entry.method!==8)throw new Error("此 ZIP 使用不支援的壓縮方式。");
  if(typeof DecompressionStream==="undefined")throw new Error("此瀏覽器不支援 ZIP 解壓。請在電腦或其他工具中解壓出 data.json，再匯入 JSON。");
  const stream=new Blob([compressed]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return JSON.parse(await new Response(stream).text());
}
async function importPayload(payload){
  const normalized=extractGarmin(payload);
  const d=normalized.daily.map(x=>({...x,id:x.id||x.date}));
  const a=normalized.activities.map(x=>({...x,id:String(x.id),date:x.date||x.start_local?.slice(0,10)}));
  await putMany("daily",d);await putMany("activities",a);
  return {daily:d.length,activities:a.length};
}
function lineChart(el,values,{color="#477b6d",unit="",digits=1,labels=true,zero=false}={}){
  const vals=values.filter(x=>num(x.value)!==null);
  if(!vals.length){el.innerHTML='<div class="chart-empty">目前沒有資料，請先匯入 Garmin 記錄。</div>';return;}
  const W=620,H=160,L=36,R=12,T=14,B=30,plotH=H-T-B,plotW=W-L-R;
  let min=Math.min(...vals.map(x=>Number(x.value))),max=Math.max(...vals.map(x=>Number(x.value)));
  if(zero)min=Math.min(0,min);if(min===max){min-=1;max+=1;}
  const pad=(max-min)*.12;min-=pad;max+=pad;
  const x=i=>L+(vals.length===1?plotW/2:i/(vals.length-1)*plotW),y=v=>T+(max-v)/(max-min)*plotH;
  const pts=vals.map((v,i)=>`${x(i)},${y(Number(v.value))}`).join(" ");
  const grid=[0,.5,1].map(t=>{const yy=T+t*plotH,val=max-t*(max-min);return `<line x1="${L}" y1="${yy}" x2="${W-R}" y2="${yy}" stroke="#e8ece8" stroke-dasharray="3 4"/><text x="${L-7}" y="${yy+4}" text-anchor="end" font-size="10" fill="#87938c">${val.toFixed(digits)}</text>`}).join("");
  const area=`${L},${H-B} ${pts} ${W-R},${H-B}`;
  const lab=(i)=>vals[i].label||vals[i].date?.slice(5)||"";
  const idxs=[0,Math.floor((vals.length-1)/2),vals.length-1].filter((v,i,a)=>a.indexOf(v)===i);
  el.innerHTML=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="趨勢圖">${grid}<polygon points="${area}" fill="${color}" opacity=".08"/><polyline points="${pts}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>${vals.map((v,i)=>`<circle cx="${x(i)}" cy="${y(Number(v.value))}" r="2.7" fill="${color}"><title>${esc(v.date||"")}：${Number(v.value).toFixed(digits)} ${unit}</title></circle>`).join("")}${idxs.map(i=>`<text x="${x(i)}" y="${H-8}" text-anchor="${i===0?"start":i===vals.length-1?"end":"middle"}" font-size="10" fill="#87938c">${esc(lab(i))}</text>`).join("")}</svg>`;
}
function barChart(el,rows,{series=["deep","light","rem","awake"],colors=["#416f62","#9ab7a7","#c8a36b","#d88a7e"]}={}){
  const good=rows.filter(r=>series.some(k=>num(r[k])!==null));
  if(!good.length){el.innerHTML='<div class="chart-empty">目前沒有睡眠階段資料。</div>';return;}
  const W=620,H=170,L=36,R=12,T=12,B=34,ph=H-T-B,pw=W-L-R,max=Math.max(8,...good.map(r=>series.reduce((s,k)=>s+(num(r[k])||0),0)))/3600*1.12;
  const slot=pw/good.length,bw=Math.max(2,Math.min(18,slot*.58));
  const bars=good.map((r,i)=>{let y0=H-B;return series.map((k,j)=>{const h=(num(r[k])||0)/3600/max*ph;y0-=h;return `<rect x="${L+i*slot+(slot-bw)/2}" y="${y0}" width="${bw}" height="${Math.max(0,h)}" fill="${colors[j]}" rx="2"/>`;}).join("")+((i%Math.ceil(good.length/6)===0||i===good.length-1)?`<text x="${L+i*slot+slot/2}" y="${H-8}" text-anchor="middle" font-size="10" fill="#87938c">${r.date.slice(5)}</text>`:"");}).join("");
  el.innerHTML=`<svg viewBox="0 0 ${W} ${H}"><line x1="${L}" y1="${H-B}" x2="${W-R}" y2="${H-B}" stroke="#e8ece8"/>${bars}</svg><div class="legend">${series.map((s,i)=>`<span style="font-size:10px;margin-right:10px;color:#78847d"><i style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${colors[i]};margin-right:4px"></i>${({deep:"深睡",light:"淺睡",rem:"REM",awake:"清醒"})[s]}</span>`).join("")}</div>`;
}
function table(el,headers,rows){if(!rows.length){el.innerHTML='<div class="empty">尚無記錄</div>';return;}el.innerHTML=`<table><thead><tr>${headers.map(h=>`<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table>`;}
function row(cells){return `<tr>${cells.map((c,i)=>`<td class="${i?"num":""}">${c??"—"}</td>`).join("")}</tr>`;}
function renderAll(){
  Promise.all(STORES.map(s=>all(s))).then(([daily,activities,glucose,labs,journal])=>{
    const from=dateRange(),ds=daily.filter(x=>inRange(x.date,from)).sort(sortDate),as=activities.filter(x=>inRange(x.date,from)).sort(sortDate);
    const run=as.filter(x=>/running|treadmill_running|trail_running/i.test(x.type||""));
    const sleep=ds.map(x=>x.sleep||{}).filter(x=>num(x.duration_sec)!==null);
    $("kpiSleep").textContent=fmt(avg(sleep.map(x=>hours(x.duration_sec))),1);
    $("kpiHrv").textContent=fmt(avg(ds.map(x=>x.hrv_last_night)),0);
    $("kpiRhr").textContent=fmt(avg(ds.map(x=>x.resting_hr)),0);
    $("kpiRun").textContent=fmt(run.reduce((s,x)=>s+(num(x.distance_m)||0),0)/1000,1);
    $("sleepChart").innerHTML="";lineChart($("sleepChart"),ds.map(x=>({date:x.date,label:x.date.slice(5),value:hours(x.sleep?.duration_sec)})),{unit:"h",digits:1,color:"#4d806f"});
    lineChart($("hrvChart"),ds.map(x=>({date:x.date,value:x.hrv_last_night})),{unit:"ms",digits:0,color:"#7296a7"});
    lineChart($("rhrChart"),ds.map(x=>({date:x.date,value:x.resting_hr})),{unit:"bpm",digits:0,color:"#c28a67"});
    const insights=[];
    if(ds.length){const recent=ds.slice(-7),older=ds.slice(-35,-7);const rh=avg(recent.map(x=>x.hrv_last_night)),oh=avg(older.map(x=>x.hrv_last_night));if(rh!==null&&oh!==null)insights.push(`最近 7 日夜間 HRV 平均 ${rh.toFixed(0)} ms；此前 28 日平均 ${oh.toFixed(0)} ms。這是個人時間比較，需結合主觀狀態解讀。`);const sr=avg(recent.map(x=>hours(x.sleep?.duration_sec)));if(sr!==null)insights.push(`最近 7 日有睡眠資料的夜晚，平均睡眠約 ${sr.toFixed(1)} 小時。`);const fasting=glucose.filter(x=>x.kind==="fasting").sort(sortDate);if(fasting.length)insights.push(`目前有 ${fasting.length} 筆空腹血糖記錄；最新一筆 ${fasting[fasting.length-1].value} mmol/L（${fasting[fasting.length-1].date}）。`);}
    if(!insights.length)insights.push("匯入 Garmin 資料或新增血糖與生活記錄後，這裡會顯示基於個人資料的趨勢摘要。");
    $("insights").innerHTML=insights.map(t=>`<div class="insight"><i class="insight-mark"></i><span>${esc(t)}</span></div>`).join("");
    $("dataNotice").classList.toggle("hidden",daily.length>0);
    if(!daily.length)$("dataNotice").textContent="目前資料庫尚無 Garmin 資料。請前往「資料」匯入 Garmin ZIP / JSON，或匯入隨附的初始資料檔。";
    $("sleepAvg").textContent=fmt(avg(sleep.map(x=>hours(x.duration_sec))),1);
    $("awakeAvg").textContent=fmt(avg(sleep.map(x=>num(x.awake_sec)===null?null:x.awake_sec/60)),0);
    $("awakeCountAvg").textContent=fmt(avg(sleep.map(x=>x.awake_count)),1);
    barChart($("stagesChart"),ds.map(x=>({date:x.date,deep:x.sleep?.deep_sec,light:x.sleep?.light_sec,rem:x.sleep?.rem_sec,awake:x.sleep?.awake_sec})));
    lineChart($("awakeChart"),ds.map(x=>({date:x.date,value:x.sleep?.awake_sec==null?null:x.sleep.awake_sec/60})),{unit:"min",digits:0,color:"#c27f72"});
    table($("sleepTable"),["日期","總睡眠","深睡","REM","清醒","次數"],ds.slice().reverse().slice(0,25).map(x=>row([x.date,fmt(hours(x.sleep?.duration_sec),1)+" h",fmt(hours(x.sleep?.deep_sec),1),fmt(hours(x.sleep?.rem_sec),1),fmt(num(x.sleep?.awake_sec)===null?null:x.sleep.awake_sec/60,0)+" min",x.sleep?.awake_count??"—"])));
    $("activityCount").textContent=as.length;
    $("runDistance").textContent=fmt(run.reduce((s,x)=>s+(num(x.distance_m)||0),0)/1000,1);
    $("runHr").textContent=fmt(avg(run.map(x=>x.avg_hr)),0);
    const weekly={};run.forEach(x=>{if(!x.date)return;const d=new Date(x.date+"T12:00:00");d.setDate(d.getDate()-((d.getDay()+6)%7));const k=d.toISOString().slice(0,10);weekly[k]=(weekly[k]||0)+(num(x.distance_m)||0)/1000;});
    lineChart($("runChart"),Object.entries(weekly).sort().map(([date,value])=>({date,label:date.slice(5),value})),{unit:"km",digits:1,color:"#4d806f",zero:true});
    table($("activityTable"),["日期","活動","距離","時長","平均心率"],as.slice().reverse().slice(0,35).map(x=>row([x.date,esc(x.type||x.name),x.distance_m==null?"—":fmt(x.distance_m/1000,2)+" km",x.duration_sec==null?"—":fmt(x.duration_sec/60,0)+" min",x.avg_hr??"—"])));
    const gs=glucose.sort(sortDate),fast=gs.filter(x=>x.kind==="fasting"),post=gs.filter(x=>x.kind==="post2");
    $("latestFasting").textContent=fast.length?fmt(fast[fast.length-1].value,1):"—";
    $("latestPost").textContent=post.length?fmt(post[post.length-1].value,1):"—";
    $("glucoseCount").textContent=gs.length;
    lineChart($("glucoseChart"),gs.map(x=>({date:x.date,label:x.date.slice(5),value:x.value})),{unit:"mmol/L",digits:1,color:"#bd8751"});
    table($("glucoseTable"),["日期","類型","血糖","時間","備註"],gs.slice().reverse().map(x=>row([x.date,({fasting:"空腹",post1:"餐後 1h",post2:"餐後 2h",random:"隨機"})[x.kind]||x.kind,fmt(x.value,1),x.time||"—",esc(x.note||"—")])));
    table($("labTable"),["日期","項目","結果","單位","備註"],labs.sort(sortDate).reverse().map(x=>row([x.date,esc(x.name),fmt(x.value,2),esc(x.unit),esc(x.note||"—")])));
    table($("journalTable"),["日期","臥室溫度","疲勞","睡眠感受","生活備註"],journal.sort(sortDate).reverse().map(x=>row([x.date,x.temperature==null?"—":x.temperature+" °C",esc(x.fatigue||"—"),esc(x.sleep_quality||"—"),esc(x.note||"—")])));
    $("dbStats").innerHTML=[["每日健康",daily.length],["運動",activities.length],["血糖",glucose.length],["化驗",labs.length],["日誌",journal.length]].map(([l,n])=>`<div class="data-stat"><strong>${n}</strong><span>${l}</span></div>`).join("");
  }).catch(e=>console.error(e));
}
function showPage(name){document.querySelectorAll(".page").forEach(p=>p.classList.toggle("active",p.id==="page-"+name));document.querySelectorAll(".tab").forEach(t=>t.classList.toggle("active",t.dataset.page===name));window.scrollTo(0,0);}
document.querySelectorAll(".tab").forEach(b=>b.addEventListener("click",()=>showPage(b.dataset.page)));
$("rangeSelect").addEventListener("change",renderAll);
let modalType=null;
function openModal(type){modalType=type;$("modalFields").innerHTML="";const configs={
 glucose:{title:"新增血糖記錄",fields:[["date","日期","date",dateNow()],["time","測量時間","time",""],["kind","測量類型","select","fasting",[["fasting","空腹"],["post1","餐後 1 小時"],["post2","餐後 2 小時"],["random","隨機"]]],["value","血糖（mmol/L）","number",""],["note","備註","text",""]]},
 lab:{title:"新增化驗結果",fields:[["date","檢驗日期","date",dateNow()],["name","檢驗項目","text",""],["value","結果","number",""],["unit","單位","text",""],["note","備註","text",""]]},
 journal:{title:"新增每日生活記錄",fields:[["date","日期","date",dateNow()],["temperature","臥室溫度（°C）","number",""],["fatigue","疲勞程度","select","中",[["低","低"],["中","中"],["高","高"]]],["sleep_quality","主觀睡眠質量","select","一般",[["很好","很好"],["一般","一般"],["較差","較差"]]],["note","生活備註（晚餐、咖啡因、酒精、壓力、運動等）","textarea",""]]}
 };const c=configs[type];$("modalTitle").textContent=c.title;$("modalFields").innerHTML=c.fields.map(([name,label,kind,val,opts])=>`<div class="field"><label for="f_${name}">${label}</label>${kind==="select"?`<select id="f_${name}">${opts.map(([v,l])=>`<option value="${v}" ${v===val?"selected":""}>${l}</option>`).join("")}</select>`:kind==="textarea"?`<textarea id="f_${name}" placeholder="可記錄用餐時間、咖啡因、飲酒、壓力等"></textarea>`:`<input id="f_${name}" type="${kind}" value="${val}" ${kind==="number"?'step="any"':''} ${name==="value"||name==="name"?"required":""}>`}</div>`).join("");$("modalBackdrop").classList.remove("hidden");}
function closeModal(){$("modalBackdrop").classList.add("hidden");}
$("closeModal").onclick=$("cancelModal").onclick=closeModal;
$("addGlucose").onclick=()=>openModal("glucose");$("addLab").onclick=()=>openModal("lab");$("addJournal").onclick=()=>openModal("journal");
$("modalForm").addEventListener("submit",async e=>{e.preventDefault();const get=n=>$("f_"+n)?.value||null;let rec;if(modalType==="glucose")rec={id:crypto.randomUUID(),date:get("date"),time:get("time"),kind:get("kind"),value:Number(get("value")),note:get("note")};if(modalType==="lab")rec={id:crypto.randomUUID(),date:get("date"),name:get("name"),value:Number(get("value")),unit:get("unit"),note:get("note")};if(modalType==="journal")rec={id:get("date"),date:get("date"),temperature:num(get("temperature")),fatigue:get("fatigue"),sleep_quality:get("sleep_quality"),note:get("note")};await putMany(modalType==="glucose"?"glucose":modalType==="lab"?"labs":"journal",[rec]);closeModal();renderAll();toast("記錄已儲存至本機裝置。");});
async function handleImport(file){$("importStatus").textContent="正在讀取檔案…";try{let payload;if(file.name.toLowerCase().endsWith(".zip"))payload=await unzipDataJson(await file.arrayBuffer());else payload=JSON.parse(await file.text());const r=await importPayload(payload);$("importStatus").textContent=`匯入完成：${r.daily} 筆每日健康記錄、${r.activities} 筆活動記錄。`;renderAll();toast("Garmin 資料已匯入。");}catch(e){$("importStatus").textContent="匯入失敗："+e.message;}}
$("importFile").addEventListener("change",e=>{if(e.target.files[0])handleImport(e.target.files[0]);e.target.value="";});
async function downloadJSON(obj,name){const blob=new Blob([JSON.stringify(obj)],{type:"application/json"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),3000);}
async function backup(){const data={format:"fill-health-backup-v1",created_at:new Date().toISOString(),stores:{}};for(const s of STORES)data.stores[s]=await all(s);await downloadJSON(data,`FillHealth_backup_${dateNow()}.json`);$("backupStatus").textContent="備份檔已產生，請在分享／下載選單中儲存到「檔案」。";toast("備份檔已準備。");}
$("exportBackup").onclick=backup;$("backupQuick").onclick=()=>{showPage("data");backup();};
$("restoreFile").addEventListener("change",async e=>{const f=e.target.files[0];if(!f)return;try{const obj=JSON.parse(await f.text());if(obj.format!=="fill-health-backup-v1"||!obj.stores)throw new Error("不是 Fill Health 備份檔");await clearAll();for(const s of STORES)if((obj.stores[s]||[]).length)await putMany(s,obj.stores[s]);$("backupStatus").textContent="備份還原完成。";renderAll();toast("備份已還原。");}catch(err){$("backupStatus").textContent="還原失敗："+err.message;}e.target.value="";});
$("clearData").onclick=async()=>{if(confirm("確定清除本裝置全部健康資料？此操作無法復原，請先匯出備份。")){await clearAll();renderAll();toast("本機資料已清除。");}};
(async()=>{try{db=await openDB();if(navigator.storage?.persist)navigator.storage.persist().catch(()=>{});renderAll();if("serviceWorker" in navigator && location.protocol.startsWith("http"))navigator.serviceWorker.register("./sw.js").catch(()=>{});}catch(e){$("dataNotice").classList.remove("hidden");$("dataNotice").textContent="無法開啟本機資料庫："+e.message;}})();
