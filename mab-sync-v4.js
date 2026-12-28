function clone(x) { return JSON.parse(JSON.stringify(x)); }
function defaults() {
  return {version:2,updated:0,topics:{},items:{},extraTopics:{},target:'2027-06-19',workMinutes:50,breakMinutes:10,dailyGoal:180,weeklyGoal:1260,soundEffects:true,visualEffects:true};
}
function equal(a,b) { return JSON.stringify(a)===JSON.stringify(b); }
function normalize(input) {
  var s=Object.assign(defaults(),input||{});
  s.version=2;
  s.soundEffects=s.soundEffects!==false;s.visualEffects=s.visualEffects!==false;
  ['topics','items','extraTopics'].forEach(function(k){if(!s[k] || typeof s[k]!=='object' || Array.isArray(s[k])) s[k]={};});
  Object.keys(s.items).forEach(function(day){
    if(!Array.isArray(s.items[day])) {delete s.items[day];return;}
    s.items[day]=s.items[day].filter(function(r){return r && typeof r==='object';}).map(function(r,i){
      return Object.assign({},r,{id:r.id||('legacy-'+day+'-'+i),t:String(r.t||'Diğer'),k:String(r.k||''),b:String(r.b||''),d:!!r.d,sec:Math.max(0,Number(r.sec)||0),at:Number(r.at)||0});
    });
  });
  return s;
}
function flatRows(items) {
  var result={};
  Object.keys(items||{}).sort().forEach(function(day){
    (items[day]||[]).forEach(function(row,i){var id=row.id||('legacy-'+day+'-'+i);result[id]={day:day,row:Object.assign({},row,{id:id})};});
  });
  return result;
}
function mergeStudy(remote,base,local) {
  remote=normalize(remote);base=normalize(base);local=normalize(local);
  var result=clone(remote);
  ['target','workMinutes','breakMinutes','dailyGoal','weeklyGoal','soundEffects','visualEffects'].forEach(function(k){if(!equal(local[k],base[k])) result[k]=local[k];});
  ['topics','extraTopics'].forEach(function(group){
    var r=remote[group],b=base[group],l=local[group];
    Object.keys(Object.assign({},b,l)).forEach(function(k){
      if(!equal(l[k],b[k])) {if(l[k]==null) delete result[group][k];else result[group][k]=clone(l[k]);}
    });
  });
  var r=flatRows(remote.items),b=flatRows(base.items),l=flatRows(local.items);
  Object.keys(Object.assign({},b,l)).forEach(function(id){
    if(equal(l[id],b[id])) return;
    if(!l[id]) {delete r[id];return;}
    if(!b[id] || !r[id]) {r[id]=clone(l[id]);return;}
    if(l[id].day!==b[id].day) r[id].day=l[id].day;
    Object.keys(l[id].row).forEach(function(k){if(!equal(l[id].row[k],b[id].row[k])) r[id].row[k]=l[id].row[k];});
  });
  result.items={};
  Object.keys(r).forEach(function(id){var item=r[id];(result.items[item.day]||(result.items[item.day]=[])).push(item.row);});
  result.updated=Math.max(Number(remote.updated)||0,Number(local.updated)||0);
  return result;
}

const CATALOG={"Matematik":["Fonksiyonlar","Polinomlar","İkinci dereceden denklemler","Parabol","Eşitsizlikler","Trigonometri","Logaritma","Diziler","Limit ve süreklilik","Türev","İntegral","Permütasyon, kombinasyon, olasılık"],"Fizik":["Vektörler","Bağıl hareket","Newton'un hareket yasaları","Sabit ivmeli hareket","Atışlar","İş, güç ve enerji","İtme ve momentum","Tork ve denge","Elektrik alan ve potansiyel","Paralel levhalar ve sığa","Manyetizma ve elektromanyetik indüksiyon","Alternatif akım ve transformatörler","Çembersel hareket","Kütle çekimi ve Kepler yasaları","Basit harmonik hareket","Dalga mekaniği","Atom fiziği ve radyoaktivite","Modern fizik","Modern fiziğin teknolojideki uygulamaları"],"Kimya":["Modern atom teorisi","Gazlar","Sıvı çözeltiler ve çözünürlük","Tepkimelerde enerji","Tepkimelerde hız","Kimyasal denge","Kimya ve elektrik","Karbon kimyasına giriş","Organik bileşikler","Enerji kaynakları ve bilimsel gelişmeler"],"Biyoloji":["Sinir sistemi","Endokrin sistem","Duyu organları","Destek ve hareket sistemi","Sindirim sistemi","Dolaşım ve bağışıklık sistemi","Solunum sistemi","Üriner sistem","Üreme sistemi ve embriyonik gelişim","Komünite ve popülasyon ekolojisi","Genden proteine","Fotosentez ve kemosentez","Hücresel solunum","Bitki biyolojisi","Canlılar ve çevre"]};
let cloudReady=false,cloudBusy=false,cloudDirty=false,cloudDelay,cloudBase=defaults();
const CLOUD_BASE_KEY='mab-yks-cloud-base-v2';
function cloudAvailable(){return typeof google!=='undefined'&&google.script&&google.script.run;}
function scheduleCloud(){
  if(!cloudReady)return;
  cloudDirty=true;clearTimeout(cloudDelay);cloudDelay=setTimeout(syncNow,1200);
}
function syncNow(){
  if(!cloudReady||cloudBusy)return;
  cloudBusy=true;cloudDirty=false;status('Eşitleniyor…');
  const sent=clone(S),base=clone(cloudBase);
  google.script.run.withSuccessHandler(function(text){
    try{
      const remote=normalize(JSON.parse(text));
      const apply=function(){
        const merged=mergeStudy(remote,sent,S);
        const changed=!equal(merged,S);
        S=merged;cloudBase=remote;
        const reconciled=typeof reconcileWatches==='function'&&reconcileWatches();
        let cached=true;
        try{localStorage.setItem('yks',JSON.stringify(S));localStorage.setItem(CLOUD_BASE_KEY,JSON.stringify(cloudBase));}catch(e){cached=false;}
        cloudBusy=false;status(cached?'Google bulutu ile eşitlendi':'Google bulutu ile eşitlendi · yerel kayıt kullanılamıyor',!cached);
        if(changed||reconciled)render();
        if(cloudDirty||reconciled||!equal(S,remote))scheduleCloud();
      };
      if($('dialog').open){$('dialog').addEventListener('close',apply,{once:true});}else apply();
    }catch(e){cloudBusy=false;status('Eşitleme tamamlanamadı · tekrar denenecek',true);}
  }).withFailureHandler(function(){
    cloudBusy=false;cloudDirty=true;status('Bağlantı yok · kayıt bu cihazda',true);
  }).syncCloud(JSON.stringify(base),JSON.stringify(sent));
}
function startCloud(){
  if(!cloudAvailable()){status('Bu cihazda kayıtlı · eşitleme kapalı',true);return;}
  try{cloudBase=normalize(JSON.parse(localStorage.getItem(CLOUD_BASE_KEY)||'{}'));}catch(e){cloudBase=defaults();}
  cloudReady=true;syncNow();
  setInterval(function(){if(!document.hidden)syncNow();},60000);
  window.addEventListener('focus',syncNow);
  document.addEventListener('visibilitychange',function(){if(!document.hidden)syncNow();});
}

const $=id=>document.getElementById(id);
const dateKey=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const fromKey=k=>{const a=k.split('-').map(Number);return new Date(a[0],a[1]-1,a[2],12);};
const shift=(k,n)=>{const d=fromKey(k);d.setDate(d.getDate()+n);return dateKey(d);};
const today=()=>dateKey(new Date());
const monday=k=>shift(k,-((fromKey(k).getDay()+6)%7));
const dateLabel=(k,opt)=>fromKey(k).toLocaleDateString('tr-TR',opt||{day:'numeric',month:'long',weekday:'long'});
const uid=()=>Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,11);
const validDay=k=>/^\d{4}-\d{2}-\d{2}$/.test(k)&&dateKey(fromKey(k))===k;
let S;
try{S=normalize(JSON.parse(localStorage.getItem('yks')||'{}'));}catch(e){S=defaults();}
let view='today',weekStart=monday(today()),subject='Matematik',timer={mode:'work',remaining:S.workMinutes*60,started:0,task:''};
const DESIGNS={
  obsidian:{name:'Obsidian Gold',desc:'Siyah ve altın · dengeli kontrol paneli'},
  aurora:{name:'Aurora Flow',desc:'Turkuaz ve mor · odak merkezli görünüm'},
  paper:{name:'Studio Paper',desc:'Açık tonlar · ajanda ve okuma düzeni'}
};
let design='obsidian';
try{const q=new URLSearchParams(location.search).get('design'),stored=localStorage.getItem('mab-yks-design'),initial=document.documentElement.dataset.defaultDesign;design=DESIGNS[q]?q:location.protocol==='file:'&&DESIGNS[initial]?initial:DESIGNS[stored]?stored:DESIGNS[initial]?initial:'obsidian';}catch(e){}
document.documentElement.dataset.theme=design;
function setDesign(v){
  if(!DESIGNS[v])return;design=v;document.documentElement.dataset.theme=v;
  try{localStorage.setItem('mab-yks-design',v);}catch(e){}
  $('dialog').close();render();toast(DESIGNS[v].name+' açıldı');
}
function designPicker(){
  const box=E('div','design-list');
  Object.keys(DESIGNS).forEach(k=>{
    const card=B('','design-option',()=>setDesign(k));card.dataset.preview=k;
    const sw=E('span','swatch'),text=E('span','design-copy');append(text,E('strong','',DESIGNS[k].name),E('small','',DESIGNS[k].desc));
    append(card,sw,text,E('span','',design===k?'✓':'›'));box.append(card);
  });openDialog('Tasarım stüdyosu',box);
}
try{const t=JSON.parse(localStorage.getItem('mab-yks-timer-v2')||'null');if(t&&['work','break'].includes(t.mode))timer=t;}catch(e){}
let toastHandle,editing=false;
let soundContext;
function applyEffectSettings(){
  document.documentElement.dataset.effects=S.visualEffects?'on':'off';
}
function playCue(kind){
  if(!S.soundEffects)return;
  try{
    const AudioContextClass=window.AudioContext||window.webkitAudioContext;
    if(!AudioContextClass)return;
    if(!soundContext)soundContext=new AudioContextClass();
    if(soundContext.state==='suspended')soundContext.resume().catch(()=>{});
    const now=soundContext.currentTime,osc=soundContext.createOscillator(),gain=soundContext.createGain();
    const tones={start:520,stop:390,done:740};
    osc.type='sine';osc.frequency.setValueAtTime(tones[kind]||520,now);
    gain.gain.setValueAtTime(0.0001,now);
    gain.gain.exponentialRampToValueAtTime(0.045,now+0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001,now+0.16);
    osc.connect(gain);gain.connect(soundContext.destination);osc.start(now);osc.stop(now+0.17);
    osc.onended=()=>{osc.disconnect();gain.disconnect();};
  }catch(e){}
}
function E(tag,cls,txt){const n=document.createElement(tag);if(cls)n.className=cls;if(txt!=null)n.textContent=txt;return n;}
function B(txt,cls,fn){const b=E('button',cls,txt);b.type='button';b.onclick=fn;return b;}
function append(parent,...nodes){nodes.forEach(n=>{if(n)parent.append(n);});return parent;}
function toast(msg){$('toast').textContent=msg;$('toast').classList.add('show');clearTimeout(toastHandle);toastHandle=setTimeout(()=>$('toast').classList.remove('show'),2600);}
function status(msg,warn){$('status').textContent=msg;$('status').classList.toggle('warn',!!warn);}
function persist(){
  S.updated=Date.now();
  try{localStorage.setItem('yks',JSON.stringify(S));status('Bu cihazda kaydedildi');}
  catch(e){status('Kayıt yapılamadı · yedek al',true);toast('Kayıt alanı dolu olabilir. Yedek al.');}
  if(typeof scheduleCloud==='function')scheduleCloud();
}
function save(){persist();render();}
function saveTimer(){try{localStorage.setItem('mab-yks-timer-v2',JSON.stringify(timer));}catch(e){}}
function findTask(id){for(const day of Object.keys(S.items)){const row=S.items[day].find(r=>r.id===id);if(row)return {day,row};}return null;}
function rows(day){return S.items[day]||[];}
function liveRemaining(){return Math.max(0,Math.ceil(timer.remaining-(timer.started?(Date.now()-timer.started)/1000:0)));}
function rowSeconds(r){return (Number(r.sec)||0)+(r.at?Math.max(0,Math.floor((Date.now()-r.at)/1000)):0);}
function daySeconds(k){let total=rows(k).reduce((n,r)=>n+rowSeconds(r),0);if(timer.started&&timer.mode==='work'){const f=findTask(timer.task);if(f&&f.day===k)total+=Math.max(0,timer.remaining-liveRemaining());}return total;}
function duration(s){s=Math.max(0,Math.floor(s||0));const h=Math.floor(s/3600),m=Math.floor(s%3600/60);return h?(h+' sa '+String(m).padStart(2,'0')+' dk'):m+' dk';}
function studyTotalText(s){
  s=Math.max(0,Math.floor(s||0));
  return Math.floor(s/3600)+' sa '+String(Math.floor(s%3600/60)).padStart(2,'0')+' dk '+String(s%60).padStart(2,'0')+' sn';
}
function studyTotalNode(day,tag,cls){
  const n=E(tag,cls,studyTotalText(daySeconds(day)));n.dataset.totalDay=day;return n;
}
function clockText(s){s=Math.max(0,Math.ceil(s));return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');}
function openDialog(title,content){
  const d=$('dialog'),body=$('dialogBody');body.replaceChildren();
  const head=E('div','section-head');append(head,E('h2','',title),B('✕','iconbtn',()=>d.close()));append(body,head,content);
  if(!d.open)d.showModal();
}
function field(form,label,control){const wrap=E('div','field');const l=E('label','',label);control.id='field-'+uid();l.htmlFor=control.id;append(wrap,l,control);form.append(wrap);return control;}
function input(type,value,attrs){const n=E('input');n.type=type;n.value=value==null?'':value;Object.assign(n,attrs||{});return n;}
function select(values,value){const n=E('select');values.forEach(v=>{const o=E('option','',v);o.value=v;n.append(o);});n.value=value;return n;}
function formActions(form,label,fn){const a=E('div','actions');const submit=E('button','primary',label);submit.type='submit';append(a,submit,B('Vazgeç','ghost',()=>$('dialog').close()));form.append(a);form.onsubmit=e=>{e.preventDefault();fn();};}
function ask(title,message,action,label){
  const box=E('div');append(box,E('p','hint',message),E('div','divider'));
  const a=E('div','actions');append(a,B(label||'Onayla','danger',()=>{$('dialog').close();action();}),B('Vazgeç','ghost',()=>$('dialog').close()));box.append(a);openDialog(title,box);
}
function intro(title,sub,kicker){const n=E('div','intro');append(n,E('div','eyebrow',kicker||'maB çalışma alanı'),E('h1','',title),E('p','',sub));return n;}
function heading(title,action){const h=E('div','section-head');append(h,E('h2','',title),action);return h;}
function metric(label,value){const m=E('div','metric');append(m,E('small','',label),E('strong','',value));return m;}
function switchView(v){view=v;render();window.scrollTo(0,0);}
function pauseTimer(){
  if(!timer.started)return;
  const left=liveRemaining(),spent=Math.max(0,timer.remaining-left);
  if(timer.mode==='work'){const f=findTask(timer.task);if(f)f.row.sec=(Number(f.row.sec)||0)+spent;}
  timer.remaining=left;timer.started=0;saveTimer();persist();
}
function finishTimer(){
  const was=timer.mode;pauseTimer();
  playCue('done');
  timer={mode:was==='work'?'break':'work',remaining:(was==='work'?S.breakMinutes:S.workMinutes)*60,started:0,task:timer.task};
  saveTimer();toast(was==='work'?'Odak süresi tamamlandı. Molaya hazırsın.':'Mola bitti. Yeni oturuma hazırsın.');render();
}
function startTimer(id){
  if(timer.started)pauseTimer();
  if(pauseWatches())persist();
  if(id){const changed=timer.task!==id;timer.task=id;if(changed||timer.mode!=='work'||timer.remaining<=0){timer.mode='work';timer.remaining=S.workMinutes*60;}}
  if(timer.mode==='work'&&!findTask(timer.task)){newTask(today(),null,true);return;}
  if(timer.remaining<=0)timer.remaining=(timer.mode==='work'?S.workMinutes:S.breakMinutes)*60;
  timer.started=Date.now();saveTimer();playCue('start');switchView('focus');
}
function watchText(seconds){
  const s=Math.max(0,Math.floor(seconds||0)),h=Math.floor(s/3600),m=Math.floor(s%3600/60),v=s%60;
  return (h?String(h).padStart(2,'0')+':':'')+String(m).padStart(2,'0')+':'+String(v).padStart(2,'0');
}
function runningWatches(){
  return Object.values(S.items).reduce((all,list)=>all.concat(list.filter(r=>r.at)),[]);
}
function pauseWatch(r,when){
  if(!r.at)return false;
  r.sec=(Number(r.sec)||0)+Math.max(0,Math.floor(((when||Date.now())-r.at)/1000));
  r.at=0;return true;
}
function pauseWatches(){
  let changed=false;runningWatches().forEach(r=>{if(pauseWatch(r))changed=true;});return changed;
}
function reconcileWatches(){
  const active=runningWatches().sort((a,b)=>b.at-a.at);
  if(active.length<2)return false;
  const latest=active[0].at;
  active.slice(1).forEach(r=>pauseWatch(r,latest));return true;
}
function toggleWatch(r){
  if(r.at){pauseWatch(r);playCue('stop');save();toast('Kronometre durduruldu');return;}
  if(timer.started)pauseTimer();
  pauseWatches();r.at=Date.now();playCue('start');save();toast('Kronometre başladı');
}
function newTask(day,existing,thenStart){
  if(timer.started&&existing&&timer.task===existing.id)pauseTimer();
  const initialMinutes=existing?Math.floor(rowSeconds(existing)/60):0;
  const f=E('form'),grid=E('div','fields');f.append(grid);
  const d=field(grid,'Gün',input('date',day,{required:true}));
  const t=field(grid,'Ders',input('text',existing?existing.t:'Matematik',{required:true,maxLength:80}));
  const k=field(f,'Konu',input('text',existing?existing.k:'',{maxLength:160}));
  const book=field(f,'Kaynak / not',input('text',existing?existing.b:'',{maxLength:200}));
  const mins=field(f,'Çalışılan süre (dakika)',input('number',initialMinutes,{min:0,max:100000,step:1,required:true}));
  formActions(f,existing?'Değişiklikleri kaydet':'Planı ekle',()=>{
    if(!validDay(d.value)||!t.value.trim())return;
    let row=existing;
    if(row){const old=findTask(row.id);if(old){S.items[old.day]=rows(old.day).filter(r=>r.id!==row.id);}}
    else row={id:uid(),d:false,at:0};
    Object.assign(row,{t:t.value.trim(),k:k.value.trim(),b:book.value.trim(),sec:existing&&Number(mins.value)===initialMinutes?rowSeconds(existing):Number(mins.value)*60,at:0});
    (S.items[d.value]||(S.items[d.value]=[])).push(row);
    $('dialog').close();save();toast('Plan kaydedildi');
    if(thenStart){if(timer.started)pauseTimer();timer={mode:'work',remaining:S.workMinutes*60,started:0,task:row.id};startTimer(row.id);}
  });
  openDialog(existing?'Planı düzenle':'Yeni çalışma',f);
}
function removeTask(id){
  const f=findTask(id);if(!f)return;
  ask('Planı sil','Bu çalışma ve kaydedilen süresi silinecek.',()=>{
    if(timer.task===id){pauseTimer();timer={mode:'work',remaining:S.workMinutes*60,started:0,task:''};saveTimer();}
    S.items[f.day]=rows(f.day).filter(r=>r.id!==id);save();toast('Plan silindi');
  },'Sil');
}
function taskNode(r,day,compact){
  const n=E('div','task'+(r.d?' done':''));
  const check=B(r.d?'✓':'','check',()=>{if(timer.task===r.id&&timer.started)pauseTimer();if(r.at)pauseWatch(r);r.d=!r.d;if(r.d){playCue('done');toast('Çalışma tamamlandı ✓');}save();});
  check.setAttribute('aria-label',r.d?'Tamamlanmadı olarak işaretle':'Tamamlandı olarak işaretle');
  const info=E('div','task-info'),meta=E('div','task-meta');
  if(r.b)meta.append(E('span','',r.b+' · '));
  const watch=E('span','stopwatch'+(r.at?' running':''),watchText(rowSeconds(r)));
  watch.dataset.watchId=r.id;watch.setAttribute('aria-label','Oturum süresi');meta.append(watch);
  append(info,E('div','task-title',r.t+(r.k?' · '+r.k:'')),meta);
  const a=E('div','task-actions');
  const go=B(r.at?'Durdur':rowSeconds(r)>0?'Devam':'Başlat',r.at?'watch-stop':'watch-start',()=>toggleWatch(r));
  append(a,go,B('Düzenle','ghost',()=>newTask(day,r,false)));
  if(!compact)a.append(B('Sil','ghost',()=>removeTask(r.id)));
  return append(n,check,info,a);
}
function todayIntro(title,sub){
  const k=today(),n=intro(title,sub,dateLabel(k));n.classList.add('today-intro');
  const days=validDay(S.target)?Math.round((fromKey(S.target)-fromKey(k))/86400000):null;
  const badge=E('div','exam-countdown');
  append(badge,E('small','','YKS'),E('strong','',days==null?'Tarih seç':days>=0?days+' gün':'Tarih geçti'));
  if(days==null)badge.title='Ayarlar bölümünden hedef tarihini seç';
  else badge.title=dateLabel(S.target);
  n.append(badge);return n;
}
function goldToday(m){
  const k=today(),done=rows(k).filter(r=>r.d).length;
  m.append(todayIntro('Bugün','Gününü planla, odaklan ve ilerlemeni gör.'));
  const hero=E('div','study-summary');
  append(hero,E('h3','','Bugün toplam çalışma'),studyTotalNode(k,'strong','today-total'));m.append(hero);
  const metrics=E('div','metrics');append(metrics,metric('Oturum',rows(k).length),metric('Tamamlanan',done+'/'+rows(k).length),metric('Seri',streak()+' gün'));m.append(metrics);
  const card=E('section','card');card.append(heading('Günün planı',B('+ Çalışma ekle','primary',()=>newTask(k,null,false))));
  if(!rows(k).length){const empty=E('div','empty','Bugün için henüz çalışma eklenmedi.');empty.append(B('İlk çalışmanı ekle','ghost',()=>newTask(k,null,false)));card.append(empty);}
  else rows(k).forEach(r=>card.append(taskNode(r,k,false)));
  m.append(card);
}
function agendaCard(k){
  const card=E('section','card agenda-card');card.append(heading('Günün planı',B('+ Ekle','primary',()=>newTask(k,null,false))));
  if(!rows(k).length){const e=E('div','empty','Bugün için çalışma ekle.');e.append(B('Plan oluştur','ghost',()=>newTask(k,null,false)));card.append(e);}
  else rows(k).forEach(r=>card.append(taskNode(r,k,false)));
  return card;
}
function progressCard(k){
  const c=E('section','card');
  append(c,heading('Bugün toplam çalışma'),studyTotalNode(k,'strong','today-total'));return c;
}
function auroraToday(m){
  const k=today(),done=rows(k).filter(r=>r.d).length;
  m.append(todayIntro('Odak alanın','Çalışma ritmini tek ekrandan yönet.'));
  const hero=E('section','flow-hero'),copy=E('div'),orb=E('div','flow-orb');
  append(copy,E('div','eyebrow','Odak seansı'),E('h2','',S.workMinutes+' dakikalık çalışma'),E('p','','Bir plan seçerek zamanlayıcıyı başlat.'),B('Odak alanına git →','primary',()=>switchView('focus')));
  append(orb,E('strong','',done+'/'+rows(k).length),E('small','','Tamamlanan'));append(hero,copy,orb);m.append(hero);
  const pair=E('div','flow-grid');pair.append(agendaCard(k),progressCard(k));m.append(pair);
  const metrics=E('div','metrics');append(metrics,metric('Oturum',rows(k).length),metric('Tamamlanan',done+'/'+rows(k).length),metric('Seri',streak()+' gün'));m.append(metrics);
}
function paperToday(m){
  const k=today();m.append(todayIntro('Günlük ajanda','Bugünün çalışmalarını sıraya koy ve tamamladıklarını işaretle.'));
  const layout=E('div','paper-grid'),left=E('div'),right=E('div');
  const note=E('section','card paper-note');append(note,E('div','eyebrow','Bugün toplam çalışma'),studyTotalNode(k,'h2','today-total'),E('div','divider'),E('h3','',rows(k).filter(r=>r.d).length+' / '+rows(k).length+' tamamlandı'));
  left.append(agendaCard(k));right.append(note);
  const next=E('section','card');next.append(heading('Yarın',B('+','iconbtn',()=>newTask(shift(k,1),null,false))));
  const tomorrow=rows(shift(k,1));if(!tomorrow.length)next.append(E('p','hint','Henüz plan yok.'));else tomorrow.forEach(r=>next.append(E('p','hint',r.t+(r.k?' · '+r.k:''))));
  right.append(next);layout.append(left,right);m.append(layout);
}
function todayView(m){({obsidian:goldToday,aurora:auroraToday,paper:paperToday}[design]||goldToday)(m);}
function weekView(m){
  const end=shift(weekStart,6);
  m.append(intro('Haftalık plan',dateLabel(weekStart,{day:'numeric',month:'short'})+' – '+dateLabel(end,{day:'numeric',month:'short',year:'numeric'}),'Planlama'));
  const a=E('div','actions');append(a,B('‹ Önceki','ghost',()=>{weekStart=shift(weekStart,-7);render();}),B('Bu hafta','ghost',()=>{weekStart=monday(today());render();}),B('Sonraki ›','ghost',()=>{weekStart=shift(weekStart,7);render();}),B('Önceki haftayı kopyala','primary',()=>ask('Haftayı kopyala','Önceki haftanın çalışmaları bu haftaya eklenir. Aynı ders, konu ve kaynak tekrar eklenmez.',()=>{
    let n=0;for(let i=0;i<7;i++){const dest=shift(weekStart,i),src=shift(weekStart,i-7);rows(src).forEach(r=>{
      if(!rows(dest).some(x=>x.t===r.t&&x.k===r.k&&x.b===r.b)){(S.items[dest]||(S.items[dest]=[])).push({id:uid(),t:r.t,k:r.k,b:r.b,d:false,sec:0,at:0});n++;}
    });}save();toast(n+' çalışma kopyalandı');
  },'Kopyala')));m.append(a,E('div','divider'));
  const grid=E('div','week-grid');
  for(let i=0;i<7;i++){
    const k=shift(weekStart,i),d=E('section','day'+(k===today()?' current':''));
    const h=E('div','section-head');append(h,E('h3','',dateLabel(k,{weekday:'long',day:'numeric'})),B('+','iconbtn',()=>newTask(k,null,false)));d.append(h);
    d.append(E('small','',duration(daySeconds(k))));if(!rows(k).length)d.append(E('div','empty','Plan yok'));else rows(k).forEach(r=>d.append(taskNode(r,k,true)));
    grid.append(d);
  }m.append(grid);
}
function focusView(m){
  m.append(intro('Odak seansı','Bir çalışmayı seç, süreyi başlat ve molalarını takip et.','Zamanlayıcı'));
  const card=E('section','card timer'),mode=E('div','filters');
  ['work','break'].forEach(v=>mode.append(B(v==='work'?'Çalışma':'Mola','chip'+(timer.mode===v?' active':''),()=>{
    if(timer.started)pauseTimer();timer.mode=v;timer.remaining=(v==='work'?S.workMinutes:S.breakMinutes)*60;saveTimer();render();
  })));mode.style.justifyContent='center';card.append(mode);
  const face=E('div','clockface'),time=E('strong','',clockText(liveRemaining()));time.id='clock';append(face,time,E('small','',timer.mode==='work'?'Çalışma':'Mola'));card.append(face);
  if(timer.mode==='work'){
    const f=E('div','field');append(f,E('label','','Çalışma seç'));
    const sel=E('select');const blank=E('option','','Çalışma seç veya yeni ekle');blank.value='';sel.append(blank);
    Object.keys(S.items).sort().reverse().forEach(day=>rows(day).forEach(r=>{const o=E('option','',dateLabel(day,{day:'numeric',month:'short'})+' · '+r.t+' '+r.k);o.value=r.id;sel.append(o);}));
    sel.value=timer.task||'';sel.disabled=!!timer.started;sel.onchange=()=>{if(timer.task!==sel.value)timer.remaining=S.workMinutes*60;timer.task=sel.value;saveTimer();render();};f.append(sel);card.append(f);
  }
  const a=E('div','actions');append(a,B(timer.started?'Duraklat':'Başlat','primary',()=>{if(timer.started){pauseTimer();render();}else startTimer();}),
    B('Sıfırla','ghost',()=>{if(timer.started)pauseTimer();timer.remaining=(timer.mode==='work'?S.workMinutes:S.breakMinutes)*60;saveTimer();render();}),
    B('+ Çalışma','ghost',()=>newTask(today(),null,true)));card.append(a);m.append(card);
}
function topicList(sub){return [...(CATALOG[sub]||[]),...(S.extraTopics[sub]||[])];}
const GEO_TOPICS={
  TYT:['Temel kavramlar ve doğruda açılar','Üçgende açılar','Özel üçgenler','Dik üçgen','Açıortay','Kenarortay','Üçgende alan','Benzerlik ve eşlik','Üçgende açı-kenar bağıntıları','Çokgenler','Dörtgenler','Yamuk','Paralelkenar','Dikdörtgen ve kare','Eşkenar dörtgen ve deltoid','Çember ve daire','Çemberde açılar','Dairede alan ve çevre','Katı cisimler'],
  AYT:['Üçgende ileri problemler','Üçgende alan ve benzerlik','Çokgenler ve özel dörtgenler','Çemberde açılar ve uzunluklar','Dairede alan','Analitik düzlem ve nokta','Doğrunun analitiği','Çemberin analitiği','Doğru ve çember ilişkisi','Dönüşüm geometrisi','Prizma ve piramit','Silindir, koni ve küre']
};
function geometryView(m){
  const groups=Object.keys(GEO_TOPICS),all=groups.flatMap(g=>[...GEO_TOPICS[g],...(S.extraTopics['Geometri '+g]||[])].map(t=>({g,t})));
  const total=all.filter(x=>S.topics['Geometri '+x.g+': '+x.t]).length;
  const summary=E('section','card');append(summary,heading('Geometri'),E('p','hint',total+' / '+all.length+' konu tamamlandı'));
  const meter=E('div','meter'),fill=E('span');fill.style.width=(all.length?total/all.length*100:0)+'%';meter.append(fill);summary.append(meter);m.append(summary);
  groups.forEach(g=>{
    const key='Geometri '+g,list=[...GEO_TOPICS[g],...(S.extraTopics[key]||[])],prefix=key+': ';
    const card=E('section','card');
    card.append(heading(g+' Geometri',B('+ Konu ekle','ghost',()=>{
      const f=E('form'),name=field(f,'Konu adı',input('text','',{required:true,maxLength:120}));
      formActions(f,'Ekle',()=>{const v=name.value.trim();if(!v)return;if(!list.includes(v)){(S.extraTopics[key]||(S.extraTopics[key]=[])).push(v);save();}$('dialog').close();});
      openDialog(g+' geometri konusu',f);
    })));
    card.append(E('p','hint',list.filter(t=>S.topics[prefix+t]).length+' / '+list.length+' konu tamamlandı'));
    list.forEach(t=>{const l=E('label','topic'),c=input('checkbox','');c.checked=!!S.topics[prefix+t];c.onchange=()=>{S.topics[prefix+t]=c.checked;save();};append(l,c,E('span','',t));card.append(l);});
    m.append(card);
  });
}
function trackView(m){
  m.append(intro('Konu takibi','Bitirdiğin konuları işaretle ve eksiklerini gör.','Dersler ve konular'));
  const filters=E('div','filters');[...Object.keys(CATALOG),'Geometri'].forEach(s=>filters.append(B(s,'chip'+(subject===s?' active':''),()=>{subject=s;render();})));m.append(filters);
  if(subject==='Geometri'){geometryView(m);return;}
  const list=topicList(subject),prefix=subject==='Matematik'?'':'AYT '+subject+': ';
  const count=list.filter(t=>S.topics[prefix+t]).length,card=E('section','card');
  card.append(heading(subject,B('+ Konu ekle','primary',()=>{
    const form=E('form'),name=field(form,'Konu adı',input('text','',{required:true,maxLength:120}));
    formActions(form,'Ekle',()=>{const v=name.value.trim();if(!v)return;if(!list.includes(v)){(S.extraTopics[subject]||(S.extraTopics[subject]=[])).push(v);save();} $('dialog').close();});
    openDialog('Yeni konu',form);
  })));
  card.append(E('p','hint',count+' / '+list.length+' konu tamamlandı'));
  const meter=E('div','meter'),fill=E('span');fill.style.width=(list.length?count/list.length*100:0)+'%';meter.append(fill);card.append(meter);
  list.forEach(t=>{const l=E('label','topic'),c=input('checkbox','');c.checked=!!S.topics[prefix+t];c.onchange=()=>{S.topics[prefix+t]=c.checked;save();};append(l,c,E('span','',t));card.append(l);});m.append(card);
}
function streak(){let n=0,k=today();if(!daySeconds(k))k=shift(k,-1);while(daySeconds(k)>0&&n<10000){n++;k=shift(k,-1);}return n;}
function statsView(m){
  m.append(intro('İstatistikler','Son yedi gündeki çalışma süren ve hedeflerin.','İlerleme'));
  const days=Array.from({length:7},(_,i)=>shift(today(),i-6)),secs=days.map(daySeconds),sum=secs.reduce((a,b)=>a+b,0);
  const metrics=E('div','metrics');append(metrics,metric('Son 7 gün',duration(sum)),metric('Günlük ortalama',duration(sum/7)),metric('Seri',streak()+' gün'));m.append(metrics);
  const card=E('section','card');append(card,heading('Çalışma süresi'),E('p','hint','Son 7 gün · günlük toplam'));
  const chart=E('div','chart'),max=Math.max(3600,...secs);
  days.forEach((k,i)=>{const col=E('div','bar-col'),bar=E('div','bar');bar.style.height=Math.max(2,secs[i]/max*120)+'px';bar.title=duration(secs[i]);append(col,E('b','',Math.round(secs[i]/60)+' dk'),bar,E('small','',dateLabel(k,{weekday:'short'})));chart.append(col);});card.append(chart);m.append(card);
  const goal=Math.max(1,Number(S.weeklyGoal)||1260)*60,c=E('section','card');append(c,heading('7 günlük hedef'),E('p','hint',duration(sum)+' / '+duration(goal)));
  const meter=E('div','meter'),fill=E('span');fill.style.width=Math.min(100,sum/goal*100)+'%';meter.append(fill);c.append(meter);m.append(c);
}
function downloadBackup(){
  const blob=new Blob([JSON.stringify(S,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=E('a');
  a.href=url;a.download='maB-YKS-'+today()+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function settings(){
  const f=E('form'),target=field(f,'YKS hedef tarihi',input('date',S.target,{required:true}));
  const grid=E('div','fields');f.append(grid);
  const work=field(grid,'Odak (dakika)',input('number',S.workMinutes,{min:1,max:240,required:true}));
  const rest=field(grid,'Mola (dakika)',input('number',S.breakMinutes,{min:1,max:120,required:true}));
  const daily=field(grid,'Günlük hedef (dakika)',input('number',S.dailyGoal,{min:1,max:1440,required:true}));
  const weekly=field(grid,'7 günlük hedef (dakika)',input('number',S.weeklyGoal,{min:1,max:10080,required:true}));
  const effects=E('div','effect-settings');f.append(effects);
  function effectOption(label,checked){const l=E('label','topic'),c=input('checkbox','');c.checked=checked;append(l,c,E('span','',label));effects.append(l);return c;}
  const sound=effectOption('Ses efektleri',S.soundEffects),visual=effectOption('Görsel efektler',S.visualEffects);
  formActions(f,'Ayarları kaydet',()=>{
    if(!validDay(target.value))return;
    Object.assign(S,{target:target.value,workMinutes:+work.value,breakMinutes:+rest.value,dailyGoal:+daily.value,weeklyGoal:+weekly.value,soundEffects:sound.checked,visualEffects:visual.checked});
    applyEffectSettings();
    if(!timer.started){timer.remaining=(timer.mode==='work'?S.workMinutes:S.breakMinutes)*60;saveTimer();}
    $('dialog').close();save();toast('Ayarlar kaydedildi');
  });
  const box=E('div');box.append(f,E('div','divider'),E('h3','','Yedek ve aktarım'),E('p','hint','Kayıtlarını JSON dosyası olarak indir veya eski bir yedeği geri yükle.'));
  const a=E('div','actions'),file=input('file','',{accept:'.json,application/json'});file.hidden=true;
  file.onchange=async()=>{
    const chosen=file.files[0];if(!chosen)return;
    try{
      const data=JSON.parse(await chosen.text());
      if(!data||typeof data.items!=='object'||typeof data.topics!=='object'||Array.isArray(data.items))throw Error();
      const restored=normalize(data);
      if(Object.keys(restored.items).some(k=>!validDay(k)))throw Error();
      ask('Yedeği geri yükle','Mevcut kayıtlar bu yedekle değiştirilecek. Önce mevcut yedeğin indirilecek.',()=>{
        downloadBackup();if(timer.started)pauseTimer();S=restored;applyEffectSettings();timer={mode:'work',remaining:S.workMinutes*60,started:0,task:''};saveTimer();save();toast('Yedek geri yüklendi');
      },'Yükle');
    }catch(e){toast('Bu dosya geçerli bir çalışma yedeği değil.');}
  };
  append(a,B('Yedek indir','ghost',downloadBackup),B('Yedek yükle','ghost',()=>file.click()));append(box,a,file,E('div','divider'),E('p','hint','Otomatik eşitleme yalnızca bağlı Google uygulaması üzerinden açıldığında çalışır. Diğer açılışlarda kayıtlar bu cihazda kalır.'));
  openDialog('Ayarlar',box);
}
function render(){
  applyEffectSettings();
  const m=$('main');m.replaceChildren();
  document.querySelectorAll('[data-view]').forEach(b=>{b.classList.toggle('active',b.dataset.view===view);b.setAttribute('aria-current',b.dataset.view===view?'page':'false');});
  ({today:todayView,week:weekView,focus:focusView,track:trackView,stats:statsView}[view])(m);
}
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>switchView(b.dataset.view));
$('settingsBtn').onclick=settings;
$('designBtn').onclick=designPicker;
applyEffectSettings();
if(reconcileWatches())persist();
render();
setInterval(()=>{
  if(timer.started&&liveRemaining()<=0){finishTimer();return;}
  const clock=$('clock');if(clock)clock.textContent=clockText(liveRemaining());
  document.querySelectorAll('[data-watch-id]').forEach(n=>{
    const f=findTask(n.dataset.watchId);if(f)n.textContent=watchText(rowSeconds(f.row));
  });
  document.querySelectorAll('[data-total-day]').forEach(n=>{n.textContent=studyTotalText(daySeconds(n.dataset.totalDay));});
},1000);
if(typeof startCloud==='function')startCloud();
if('serviceWorker' in navigator && (location.hostname.endsWith('.github.io')||location.hostname==='127.0.0.1')){
  navigator.serviceWorker.register('./sw.js').catch(()=>{});
}
