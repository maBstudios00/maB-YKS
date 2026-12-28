function clone(x) { return JSON.parse(JSON.stringify(x)); }
function defaults() {
  return {version:2,updated:0,topics:{},items:{},extraTopics:{},practiceAnswers:{},practiceResults:{},target:'2027-06-19',workMinutes:50,breakMinutes:10,dailyGoal:180,weeklyGoal:1260,soundEffects:true,visualEffects:true};
}
function equal(a,b) { return JSON.stringify(a)===JSON.stringify(b); }
function normalize(input) {
  var s=Object.assign(defaults(),input||{});
  s.version=2;
  s.soundEffects=s.soundEffects!==false;s.visualEffects=s.visualEffects!==false;
  ['topics','items','extraTopics','practiceAnswers','practiceResults'].forEach(function(k){if(!s[k] || typeof s[k]!=='object' || Array.isArray(s[k])) s[k]={};});
  Object.keys(s.items).forEach(function(day){
    if(!Array.isArray(s.items[day])) {delete s.items[day];return;}
    s.items[day]=s.items[day].filter(function(r){return r && typeof r==='object';}).map(function(r,i){
      return Object.assign({},r,{id:r.id||('legacy-'+day+'-'+i),t:String(r.t||'Diğer'),k:String(r.k||''),b:String(r.b||''),d:!!r.d,sec:Math.max(0,Number(r.sec)||0),at:Number(r.at)||0,goalSec:Math.max(60,Math.min(86400,Number(r.goalSec)||Number(s.workMinutes)*60||3000)),goalNotified:!!r.goalNotified});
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
  ['topics','extraTopics','practiceAnswers','practiceResults'].forEach(function(group){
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
        const nativeChanged=typeof applyNativeEvent==='function'&&applyNativeEvent();
        const reconciled=typeof reconcileWatches==='function'&&reconcileWatches();
        let cached=true;
        try{localStorage.setItem('yks',JSON.stringify(S));localStorage.setItem(CLOUD_BASE_KEY,JSON.stringify(cloudBase));}catch(e){cached=false;}
        cloudBusy=false;status(cached?'Google bulutu ile eşitlendi':'Google bulutu ile eşitlendi · yerel kayıt kullanılamıyor',!cached);
        if(changed||reconciled||nativeChanged)render();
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

const NATIONAL_DAYS={
  '01-01':'Yılbaşı','04-23':'Ulusal Egemenlik ve Çocuk Bayramı','05-01':'Emek ve Dayanışma Günü',
  '05-19':'Atatürk’ü Anma, Gençlik ve Spor Bayramı','07-15':'Demokrasi ve Millî Birlik Günü',
  '08-30':'Zafer Bayramı','10-28':'Cumhuriyet Bayramı arifesi','10-29':'Cumhuriyet Bayramı'
};
// 2027 dates follow the published Turkish holiday and religious calendar.
const RELIGIOUS_DAYS={
  '2027-01-04':'Miraç Kandili','2027-01-22':'Berat Kandili','2027-02-08':'Ramazan başlangıcı',
  '2027-03-05':'Kadir Gecesi','2027-03-08':'Ramazan Bayramı arifesi',
  '2027-03-09':'Ramazan Bayramı','2027-03-10':'Ramazan Bayramı','2027-03-11':'Ramazan Bayramı',
  '2027-05-15':'Kurban Bayramı arifesi','2027-05-16':'Kurban Bayramı','2027-05-17':'Kurban Bayramı',
  '2027-05-18':'Kurban Bayramı','2027-05-19':'Kurban Bayramı','2027-06-06':'Hicrî yılbaşı',
  '2027-06-15':'Aşure Günü','2027-08-13':'Mevlid Kandili','2027-11-29':'Üç ayların başlangıcı',
  '2027-12-02':'Regaib Kandili','2027-12-24':'Miraç Kandili'
};
function specialDays(day){
  return [NATIONAL_DAYS[day.slice(5)],RELIGIOUS_DAYS[day]].filter(Boolean);
}

// Versioned daily sets. Dates and question IDs stay stable for saved answers.
const PRACTICE_START='2026-12-28';
const FIRST_SET=[
  ['Biyoloji','TYT','Enzimler','Kolay','Sıcaklık ve pH sabitken substrat miktarı artırılıyor. Enzim miktarı sabittir. Tepkime hızı nasıl değişir?',['Sürekli azalır','Önce artar, sonra maksimum değerde sabitlenir','Enzimler tükendiği için durur','Enzim yapısı zorunlu olarak bozulur','Substrattan bağımsızdır'],1,'Enzimlerin aktif bölgeleri doldukça hız doygunluğa ulaşır.'],
  ['Kimya','TYT','Periyodik özellikler','Kolay','Atom numaraları X = 11, Y = 16 ve Z = 17 olan atomların yarıçapları nasıl sıralanır?',['X > Y > Z','Z > Y > X','Y > X > Z','X > Z > Y','Y > Z > X'],0,'Aynı periyotta soldan sağa etkin çekirdek yükü artar ve yarıçap küçülür.'],
  ['Fizik','TYT','Düzgün çembersel hareket','Orta','Sürtünmesiz yatay düzlemde sabit süratle çembersel hareket yapan cisim için hangi ifadeler doğrudur? I. Sürat sabittir. II. Hız vektörü sabittir. III. Net kuvvet sıfırdan farklıdır.',['Yalnız I','Yalnız II','I ve II','I ve III','I, II ve III'],3,'Hızın yönü değişir. Merkezcil net kuvvet sıfır değildir.'],
  ['Matematik','TYT','Denklemler','Orta','x ve y pozitif tam sayılar olmak üzere 2x + 3y = 19 denklemini sağlayan kaç sıralı ikili vardır?',['1','2','3','4','5'],2,'y = 1, 3, 5 için sırasıyla x = 8, 5, 2 bulunur.'],
  ['Biyoloji','AYT','Bağlı genler','Orta-zor','AB/ab dizilişindeki iki bağlı gen için test çaprazlamasında 1000 yavrunun 410’u AB, 390’ı ab, 100’ü Ab ve 100’ü aB fenotipindedir. Genler arası uzaklık yaklaşık kaç harita birimidir?',['10','15','20','40','50'],2,'Rekombinant oranı (100 + 100) / 1000 = %20 olduğundan uzaklık yaklaşık 20 harita birimidir.'],
  ['Kimya','AYT','Elektrokimya','Zor','Zn ve Cu elektrotlu galvanik pilde indirgenme potansiyelleri sırasıyla −0,76 V ve +0,34 V’tur. I. Zn anottur. II. Elektronlar Zn’den Cu’ya gider. III. Cu elektrodun kütlesi artar. Hangileri doğrudur?',['Yalnız I','I ve II','I ve III','II ve III','I, II ve III'],4,'Zn yükseltgenir, Cu²⁺ indirgenir. Elektronlar anottan katoda gider ve bakır birikir.'],
  ['Fizik','AYT','Momentum','Zor','2 kg kütleli cisim 6 m/s hızla giderken duran 1 kg kütleli cisme tek boyutta esnek çarpıyor. İkinci cismin son hızı kaç m/s olur?',['2','4','6','8','10'],3,'Esnek çarpışmada v₂ = 2m₁v₁ / (m₁ + m₂) = 24/3 = 8 m/s.'],
  ['Matematik','AYT','Trigonometri','Zor','sin(2x) = cos(x) denkleminin [0, 2π) aralığında kaç farklı gerçek çözümü vardır?',['1','2','3','4','5'],3,'cos(x)(2sin(x) − 1) = 0. cos(x) = 0 ve sin(x) = 1/2 denklemleri ikişer farklı çözüm verir.']
];
function practiceSeed(day){
  return Math.round((Date.parse(day+'T12:00:00Z')-Date.parse(PRACTICE_START+'T12:00:00Z'))/86400000);
}
function practiceChoice(answer,wrong,seed){
  const opts=[answer,...wrong].map(String);
  seed=Number.isInteger(seed)?seed:Math.round(seed*1000);
  for(let i=opts.length-1;i>0;i--){const j=((seed*(i+3)+i*7)% (i+1)+i+1)%(i+1);[opts[i],opts[j]]=[opts[j],opts[i]];}
  return {options:opts,correct:opts.indexOf(String(answer))};
}
function dailyQuestions(day){
  const n=practiceSeed(day);
  if(n===0)return FIRST_SET.map((q,i)=>({id:'v1-'+i,subject:q[0],level:q[1],topic:q[2],difficulty:q[3],text:q[4],options:q[5],correct:q[6],explanation:q[7]}));
  const s=Math.max(1,n),v=2+(s%89),w=3+(s%17),z=1+(s%11);
  const numeric=(sub,level,topic,diff,text,answer,explain,unit='')=>{
    const offsets=answer>=0&&answer<2?[1,2,3,4]:[-2,-1,1,2];
    const rounded=n=>Math.round(n*1000000)/1000000;
    const opts=practiceChoice(rounded(answer)+unit,offsets.map(d=>rounded(answer+d)+unit),s+answer);
    return [sub,level,topic,diff,text,opts.options,opts.correct,explain];
  };
  const concept=(sub,level,topic,diff,variants)=>{
    const a=variants[s%variants.length],o=practiceChoice(a[1],a[2],s+topic.length);
    return [sub,level,topic,diff,a[0],o.options,o.correct,a[3]];
  };
  const pairs=[];
  for(let y=1;y<=v+2;y++)if((v+5-3*y)>0&&(v+5-3*y)%2===0)pairs.push(y);
  const mol=v+2,volume=w,rate=10+5*(s%8),m1=z+1,m2=w+1,speed=(m1+m2)*(1+s%3);
  const fractionOpts=practiceChoice('1/'+volume,['1/'+(volume+1),'1/'+(volume+2),String(volume),String(volume+1)],s);
  const qs=[
    concept('Biyoloji','TYT','Hücre ve enzim','Kolay',[
      ['Bir enzim aynı ortamda art arda tepkimelere katılabilir. Bunun temel nedeni nedir?','Tepkimede net olarak harcanmaması',['Ürüne dönüşmesi','Sıcaklığı artırması','Her tepkimede tüketilmesi','Substrat olması'],'Enzimler katalizördür ve tepkime sonunda yeniden kullanılabilir.'],
      ['Bitki hücresinin yoğun tuz çözeltisine konulmasıyla ilk olarak ne beklenir?','Hücreden su çıkması',['Hücreye su girmesi','Çeperin kaybolması','Tüm enzimlerin durması','Tuzun suya dönüşmesi'],'Su, su potansiyeli yüksek ortamdan düşük ortama geçer.'],
      ['Ribozomun doğrudan görevi hangisidir?','Protein sentezi',['Yağ sindirimi','ATP depolama','Fotosentez','DNA eşlenmesi'],'Ribozomlarda protein sentezi gerçekleşir.']
    ]),
    concept('Kimya','TYT','Atom ve periyodik sistem','Kolay',[
      ['Aynı elementin izotop atomlarında hangisi kesinlikle aynıdır?','Proton sayısı',['Nötron sayısı','Kütle numarası','Nötron/proton oranı','Atom kütlesi'],'İzotopların proton sayısı aynı, nötron sayıları farklıdır.'],
      ['Aynı periyotta soldan sağa gidildikçe genel olarak ne olur?','Atom yarıçapı küçülür',['Proton sayısı azalır','Katman sayısı artar','Etkin çekirdek yükü azalır','Metalik özellik artar'],'Etkin çekirdek yükü arttığı için yarıçap genellikle küçülür.'],
      ['Elektron alan nötr bir atom neye dönüşür?','Anyon',['Katyon','İzotop','Nötron','Nötr molekül'],'Elektron alan atom negatif yüklü olur.']
    ]),
    numeric('Fizik','TYT','Hareket','Orta',`Bir araç sabit ${v+5} m/s süratle ${w} saniye gidiyor. Aldığı yol kaç metredir?`,(v+5)*w,`Yol = sürat × zaman = ${v+5} × ${w} = ${(v+5)*w} m.`,' m'),
    numeric('Matematik','TYT','Denklemler','Orta',`x ve y pozitif tam sayılar olmak üzere 2x + 3y = ${v+5} denkleminin kaç sıralı çözümü vardır?`,pairs.length,`y için uygun değerler ${pairs.join(', ')||'yok'} olur. Her biri tek bir pozitif x verir.`),
    numeric('Biyoloji','AYT','Bağlı genler','Orta-zor',`Test çaprazlamasında 1000 yavrunun ${5*rate} ve ${5*rate} tanesi iki rekombinant fenotiptedir. Genler arası uzaklık yaklaşık kaç harita birimidir?`,rate,`Rekombinant oranı (2 × ${5*rate}) / 1000 = %${rate} olur.`),
    ['Kimya','AYT','Derişim','Orta-zor',`${mol} mol çözünen içeren ${mol} L çözeltinin hacmi ${volume} katına çıkarılıyor. Son molar derişim kaç mol/L olur?`,fractionOpts.options,fractionOpts.correct,`Başlangıç derişimi 1 mol/L’dir. Hacim ${volume} katına çıkınca derişim 1/${volume} mol/L olur.`],
    numeric('Fizik','AYT','Esnek çarpışma','Zor',`${m1} kg cisim ${speed} m/s hızla duran ${m2} kg cisme tek boyutta esnek çarpıyor. İkinci cismin son hızı kaç m/s olur?`,2*m1*speed/(m1+m2),`v₂ = 2m₁v₁ / (m₁ + m₂) = ${2*m1*speed/(m1+m2)} m/s.`,' m/s'),
    numeric('Matematik','AYT','Türev','Zor',`f(x) = ${z}x³ − ${w}x² + ${v}x için f′(1) kaçtır?`,3*z-2*w+v,`f′(x) = ${3*z}x² − ${2*w}x + ${v}. x = 1 yazılırsa ${3*z-2*w+v} bulunur.`)
  ];
  const single=(sub,level,topic,diff,text,answer,wrong,explain)=>{
    const o=practiceChoice(answer,wrong,s+topic.length);
    return [sub,level,topic,diff,text,o.options,o.correct,explain];
  };
  const rotations={
    1:()=>[
      single('Biyoloji','TYT','Hücre zarı','Kolay','Seçici geçirgen hücre zarı için hangisi doğrudur?','Maddelerin geçişini düzenler',['Tüm maddeleri geçirir','Yalnız DNA’yı geçirir','Hücre duvarıyla aynıdır','Her zaman su geçişini engeller'],'Hücre zarı madde alışverişini seçici biçimde düzenler.'),
      single('Kimya','TYT','Kimyasal bağlar','Kolay','NaCl bileşiğinde baskın bağ türü hangisidir?','İyonik bağ',['Apolar kovalent bağ','Metalik bağ','Hidrojen bağı','London etkileşimi'],'Na⁺ ve Cl⁻ iyonları arasındaki elektrostatik çekim iyonik bağı oluşturur.'),
      numeric('Fizik','TYT','Newton yasaları','Orta',`${w} kg kütleli cisme ${w*(z+1)} N net kuvvet uygulanıyor. İvmesi kaç m/s² olur?`,z+1,`a = F/m = ${w*(z+1)}/${w} = ${z+1} m/s².`,' m/s²'),
      numeric('Matematik','TYT','Yüzde problemleri','Orta',`${20*w} TL’lik ürünün fiyatına %${10*z} indirim yapılıyor. İndirim tutarı kaç TL’dir?`,2*w*z,`İndirim = ${20*w} × ${10*z}/100 = ${2*w*z} TL.`,' TL'),
      numeric('Biyoloji','AYT','Protein sentezi','Orta-zor',`${w} amino asitli bir proteinin sentezinde, durdurma kodonu da sayılırsa mRNA’da en az kaç kodon gerekir?`,w+1,`Her amino asit için bir kodon ve ayrıca bir durdurma kodonu gerekir. Toplam ${w+1}.`),
      single('Kimya','AYT','İdeal gazlar','Orta-zor',`${w} mol ideal gazın sıcaklığı sabitken basıncı ${z+1} katına çıkıyor. Son hacim ilk hacmin kaçta kaçı olur?`,'1/'+(z+1),['1/'+(z+2),'1/'+(z+3),String(z+1),String(z+2)],`Boyle yasasına göre son hacim ilk hacmin 1/${z+1}’idir.`),
      numeric('Fizik','AYT','İş ve enerji','Zor',`${w} kg kütleli cismin sürati 2 m/s’den ${2*z+2} m/s’ye çıkıyor. Kinetik enerji değişimi kaç joule olur?`,w*((2*z+2)**2-4)/2,`ΔE = m(v² − v₀²)/2 = ${w} × (${(2*z+2)**2} − 4)/2 = ${w*((2*z+2)**2-4)/2} J.`,' J'),
      numeric('Matematik','AYT','İntegral','Zor',`f(x) = ${3*z}x² için 0 ile ${w} arasında belirli integral kaçtır?`,z*w**3,`Bir asal fonksiyon z·x³ biçimindedir. Sonuç ${z} × ${w}³ = ${z*w**3}.`)
    ],
    2:()=>[
      numeric('Biyoloji','TYT','Hücre bölünmesi','Kolay',`2n = ${2*w} kromozomlu bir hücre mitozu tamamlıyor. Oluşan her hücrede kaç kromozom bulunur?`,2*w,'Mitozda kromozom sayısı korunur.'),
      single('Kimya','TYT','Mol kavramı','Kolay','Bir mol herhangi bir saf maddede tanecik sayısı hangisidir?','Avogadro sayısı',['Atom numarası','Kütle numarası','Proton sayısı','Yoğunluk'],'Bir mol, Avogadro sayısı kadar tanecik içerir.'),
      numeric('Fizik','TYT','Basınç','Orta',`${w*10} N kuvvet ${w} m² yüzeye dik uygulanıyor. Basınç kaç Pa olur?`,10,'Basınç = kuvvet / alan = 10 Pa.',' Pa'),
      numeric('Matematik','TYT','Sayı örüntüleri','Orta',`İlk sayısı ${z} olan örüntüde her adımda ${w} ekleniyor. Örüntünün ${v}. terimi kaçtır?`,z+(v-1)*w,`İlk sayıdan sonra ${v-1} kez ${w} eklenir. Sonuç ${z+(v-1)*w}.`),
      single('Biyoloji','AYT','Kalıtım','Orta-zor','Tam baskınlıkta Aa × Aa çaprazlamasında çekinik fenotipli yavru olasılığı nedir?','%25',['%0','%50','%75','%100'],'Genotipler AA, Aa, Aa ve aa olur. Dört olasılıktan biri aa’dır.'),
      single('Kimya','AYT','Kimyasal denge','Orta-zor','Ekzotermik bir tepkimede sıcaklık artırılırsa denge hangi yöne kayar?','Girenler yönüne',['Ürünler yönüne','Her zaman değişmeden kalır','Yalnız katalizöre bağlıdır','Tepkime durur'],'Sistem eklenen ısıyı azaltacak yönde, yani endotermik yöne kayar.'),
      numeric('Fizik','AYT','Elektriksel kuvvet','Zor',`İki noktasal yük arasındaki kuvvet ${z*z} N’dur. Yükler sabitken aralarındaki uzaklık ${z} katına çıkarılırsa yeni kuvvet kaç N olur?`,1,`Coulomb kuvveti uzaklığın karesiyle ters orantılıdır. ${z*z}/${z*z} = 1 N.`,' N'),
      numeric('Matematik','AYT','Logaritma','Zor',`log₂(${2**z}) + log₂(${2**w}) kaçtır?`,z+w,`Logaritmalar sırasıyla ${z} ve ${w} olduğundan toplam ${z+w} olur.`)
    ],
    3:()=>[
      single('Biyoloji','TYT','Ekosistem','Kolay','Ekosistemde üreticilerin temel görevi hangisidir?','İnorganik maddelerden organik madde üretmek',['Tüm oksijeni tüketmek','Yalnız hayvanları parçalamak','Mineralleri yok etmek','Her zaman etçil beslenmek'],'Üreticiler fotosentez veya kemosentezle organik madde sentezleyebilir.'),
      numeric('Kimya','TYT','Çözeltiler','Kolay',`${w*10} g tuz ile ${w*90} g su karıştırılıyor. Kütlece yüzde derişim kaçtır?`,10,'Tuzun kütlesi toplam çözeltinin %10’udur.',' %'),
      numeric('Fizik','TYT','Isı','Orta',`${w} g suyun sıcaklığı ${z} °C artırılıyor. Öz ısı 4,2 J/(g·°C) ise alınan ısı kaç J olur?`,Math.round(w*z*42)/10,`Q = m·c·ΔT = ${w} × 4,2 × ${z} = ${Math.round(w*z*42)/10} J.`,' J'),
      numeric('Matematik','TYT','Üçgende alan','Orta',`Tabanı ${2*w} cm, bu tabana ait yüksekliği ${z} cm olan üçgenin alanı kaç cm²’dir?`,w*z,`Alan = taban × yükseklik / 2 = ${w*z} cm².`,' cm²'),
      numeric('Biyoloji','AYT','DNA eşlenmesi','Orta-zor',`Çift zincirli bir DNA molekülü art arda ${z} kez eşleniyor. Başlangıçta bir molekül varsa sonunda kaç DNA molekülü oluşur?`,2**z,`Her eşlenmede sayı iki katına çıkar. 2^${z} = ${2**z}.`),
      numeric('Kimya','AYT','Asit ve bazlar','Orta-zor',`Tam iyonlaşan kuvvetli tek protonlu bir asit çözeltisinde [H⁺] = 10^−${1+z%4} mol/L. pH kaçtır?`,1+z%4,`pH = −log[H⁺] = ${1+z%4}.`),
      numeric('Fizik','AYT','Mekanik enerji','Zor',`${w} kg cisim yerden ${z} m yüksektedir. g = 10 m/s² alınırsa yere göre potansiyel enerjisi kaç J’dür?`,10*w*z,`Eₚ = mgh = ${w} × 10 × ${z} = ${10*w*z} J.`,' J'),
      numeric('Matematik','AYT','Kombinasyon','Zor',`${z+2} kişilik bir gruptan 2 kişi kaç farklı şekilde seçilebilir?`,(z+2)*(z+1)/2,`C(n,2) = n(n−1)/2 = ${(z+2)*(z+1)/2}.`)
    ]
  };
  const rotation=s%4;
  return (rotation?rotations[rotation]():qs).map((q,i)=>({id:'v1-'+i,subject:q[0],level:q[1],topic:q[2],difficulty:q[3],text:q[4],options:q[5],correct:q[6],explanation:q[7]}));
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
let focusTaskId='';
let nativeEnabled=false;
try{nativeEnabled=localStorage.getItem('mab-yks-native-live')==='on';}catch(e){}
function nativeURL(action,r){
  const p=new URLSearchParams({task:r.id,title:r.t+(r.k?' · '+r.k:''),started:String(r.at||0),goal:String(goalSeconds(r)),sound:S.soundEffects?'1':'0'});
  return 'mabyks://'+action+'?'+p.toString();
}
function openNative(action,r){
  if(!nativeEnabled||!r)return;
  const a=E('a');a.href=nativeURL(action,r);a.target='_top';document.body.append(a);a.click();a.remove();
}
function applyNativeEvent(){
  const ev=window.MAB_NATIVE_EVENT;
  if(!ev||!Number.isFinite(ev.started)||!Number.isFinite(ev.ended)||ev.ended<ev.started||ev.ended>Date.now()+60000)return false;
  const f=findTask(ev.task);if(!f||!f.row.at||Math.abs(f.row.at-ev.started)>1000)return false;
  pauseWatch(f.row,ev.ended);window.MAB_NATIVE_EVENT=null;persist();return true;
}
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
function switchView(v){
  view=v;render();
  try{
    window.scrollTo(0,0);
    if(window.matchMedia&&window.matchMedia('(max-width: 760px)').matches){
      if(document.body.scrollIntoView)document.body.scrollIntoView({block:'start',behavior:'auto'});
    }
  }catch(e){}
}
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
  focusTaskId=r.id;
  if(r.at){checkSessionGoals();pauseWatch(r);playCue('stop');save();toast('Kronometre durduruldu');if(nativeEnabled)openNative('stop',{...r,at:0});return;}
  if(timer.started)pauseTimer();
  pauseWatches();r.at=Date.now();playCue('start');save();toast('Kronometre başladı');
  if(nativeEnabled){if(typeof syncNow==='function'&&cloudReady&&!cloudBusy)syncNow();openNative('start',r);}
}
function newTask(day,existing,thenStart){
  if(timer.started&&existing&&timer.task===existing.id)pauseTimer();
  const initialGoal=existing?Number(existing.goalSec)||S.workMinutes*60:S.workMinutes*60;
  const f=E('form'),grid=E('div','fields');f.append(grid);
  const d=field(grid,'Gün',input('date',day,{required:true}));
  const t=field(grid,'Ders',input('text',existing?existing.t:'Matematik',{required:true,maxLength:80}));
  const k=field(f,'Konu',input('text',existing?existing.k:'',{maxLength:160}));
  const book=field(f,'Kaynak / not',input('text',existing?existing.b:'',{maxLength:200}));
  f.append(E('h3','','Oturum hedefi'));
  const goalGrid=E('div','fields');f.append(goalGrid);
  const hours=field(goalGrid,'Saat',input('number',Math.floor(initialGoal/3600),{min:0,max:24,step:1,required:true}));
  const mins=field(goalGrid,'Dakika',input('number',Math.floor(initialGoal%3600/60),{min:0,max:59,step:1,required:true}));
  formActions(f,existing?'Değişiklikleri kaydet':'Planı ekle',()=>{
    const goal=(Number(hours.value)*60+Number(mins.value))*60;
    if(!validDay(d.value)||!t.value.trim())return;
    if(goal<60||goal>86400){toast('Hedef 1 dakika ile 24 saat arasında olmalı.');return;}
    let row=existing;
    if(row){const old=findTask(row.id);if(old){S.items[old.day]=rows(old.day).filter(r=>r.id!==row.id);}}
    else row={id:uid(),d:false,at:0};
    Object.assign(row,{t:t.value.trim(),k:k.value.trim(),b:book.value.trim(),sec:existing?Number(existing.sec)||0:0,at:existing?Number(existing.at)||0:0,goalSec:goal,goalNotified:existing&&goal===initialGoal?!!existing.goalNotified:false});
    (S.items[d.value]||(S.items[d.value]=[])).push(row);
    $('dialog').close();save();toast('Plan kaydedildi');
    if(thenStart){focusTaskId=row.id;toggleWatch(row);switchView('focus');}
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
  info.append(goalProgress(r));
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
  n.append(badge);
  const holidays=specialDays(k);if(holidays.length)n.append(E('div','holiday-tag today-holiday',holidays.join(' · ')));
  return n;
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
      if(!rows(dest).some(x=>x.t===r.t&&x.k===r.k&&x.b===r.b)){(S.items[dest]||(S.items[dest]=[])).push({id:uid(),t:r.t,k:r.k,b:r.b,d:false,sec:0,at:0,goalSec:r.goalSec||S.workMinutes*60,goalNotified:false});n++;}
    });}save();toast(n+' çalışma kopyalandı');
  },'Kopyala')));m.append(a,E('div','divider'));
  const grid=E('div','week-grid');
  for(let i=0;i<7;i++){
    const k=shift(weekStart,i),d=E('section','day'+(k===today()?' current':''));
    const h=E('div','section-head');append(h,E('h3','',dateLabel(k,{weekday:'long',day:'numeric'})),B('+','iconbtn',()=>newTask(k,null,false)));d.append(h);
    const holidays=specialDays(k);if(holidays.length)d.append(E('div','holiday-tag',holidays.join(' · ')));
    d.append(E('small','',duration(daySeconds(k))));if(!rows(k).length)d.append(E('div','empty','Plan yok'));else rows(k).forEach(r=>d.append(taskNode(r,k,true)));
    grid.append(d);
  }m.append(grid);
}
function goalSeconds(r){return Math.max(60,Number(r.goalSec)||S.workMinutes*60);}
function goalProgress(r){
  const total=goalSeconds(r),elapsed=rowSeconds(r),box=E('div','goal-progress');
  const label=E('small','',elapsed>=total?'Hedef tamamlandı':'Kalan '+watchText(total-elapsed));
  label.dataset.goalRemaining=r.id;
  const meter=E('div','meter'),fill=E('span');fill.dataset.goalFill=r.id;fill.style.width=Math.min(100,elapsed/total*100)+'%';meter.append(fill);
  return append(box,label,meter);
}
function checkSessionGoals(){
  let changed=false;
  runningWatches().forEach(r=>{
    if(!r.goalNotified&&rowSeconds(r)>=goalSeconds(r)){
      r.goalNotified=true;changed=true;playCue('done');toast('Oturum hedefine ulaştın ✓');
    }
  });
  if(changed)persist();
}
function refreshGoals(){
  document.querySelectorAll('[data-goal-remaining]').forEach(n=>{
    const f=findTask(n.dataset.goalRemaining);if(f){const left=goalSeconds(f.row)-rowSeconds(f.row);n.textContent=left<=0?'Hedef tamamlandı':'Kalan '+watchText(left);}
  });
  document.querySelectorAll('[data-goal-fill]').forEach(n=>{
    const f=findTask(n.dataset.goalFill);if(f)n.style.width=Math.min(100,rowSeconds(f.row)/goalSeconds(f.row)*100)+'%';
  });
}
function focusView(m){
  m.append(intro('Odak seansı','Çalışmanı seç, hedefini gör ve kronometreyi başlat.','Zamanlayıcı'));
  const active=runningWatches()[0];if(active)focusTaskId=active.id;
  if(!findTask(focusTaskId))focusTaskId=timer.task&&findTask(timer.task)?timer.task:'';
  const card=E('section','card timer'),f=E('div','field');append(f,E('label','','Çalışma seç'));
  const sel=E('select'),blank=E('option','','Çalışma seç');blank.value='';sel.append(blank);
  Object.keys(S.items).sort().reverse().forEach(day=>rows(day).forEach(r=>{const o=E('option','',dateLabel(day,{day:'numeric',month:'short'})+' · '+r.t+' '+r.k);o.value=r.id;sel.append(o);}));
  sel.value=focusTaskId;sel.onchange=()=>{
    if(active&&active.id!==sel.value){checkSessionGoals();pauseWatch(active);persist();}
    focusTaskId=sel.value;render();
  };f.append(sel);card.append(f);
  const found=findTask(focusTaskId),r=found&&found.row;
  const face=E('div','clockface'),time=E('strong','',watchText(r?rowSeconds(r):0));
  if(r)time.dataset.watchId=r.id;
  append(face,time,E('small','','Geçen süre'));card.append(face);
  if(r){card.append(E('p','hint','Oturum hedefi · '+watchText(goalSeconds(r))),goalProgress(r));}
  const actions=E('div','actions');
  const start=B(r&&r.at?'Durdur':'Başlat','primary',()=>{if(r)toggleWatch(r);});start.disabled=!r;
  append(actions,start,B('+ Çalışma','ghost',()=>newTask(today(),null,true)));card.append(actions);m.append(card);
  if(r&&r.at&&nativeEnabled){
    const link=E('a','ghost','Kilit ekranında göster');link.href=nativeURL('start',r);link.target='_top';card.append(link);
  }
  const rest=E('section','card');append(rest,heading('Mola'),E('p','hint',S.breakMinutes+' dakikalık mola'));
  rest.append(B(timer.mode==='break'&&timer.started?'Molayı duraklat':'Molayı başlat','ghost',()=>{
    if(timer.mode==='break'&&timer.started){pauseTimer();render();return;}
    if(timer.started)pauseTimer();timer={mode:'break',remaining:S.breakMinutes*60,started:0,task:''};startTimer();
  }));
  if(timer.mode==='break') {const clock=E('strong','break-clock',clockText(liveRemaining()));clock.id='clock';rest.append(clock);}
  m.append(rest);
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
let practiceDay='';
function practiceView(m){
  const now=today(),day=validDay(practiceDay)&&practiceDay>=PRACTICE_START&&practiceDay<=now?practiceDay:now;
  const qs=dailyQuestions(day),submitted=!!S.practiceResults[day];
  m.append(intro('Günün soru seti','Her gün 4 TYT ve 4 AYT sayısal soru.','Günlük antrenman'));
  const nav=E('div','card practice-nav'),date=input('date',day,{min:PRACTICE_START,max:now});
  date.onchange=()=>{if(validDay(date.value)&&date.value>=PRACTICE_START&&date.value<=now){practiceDay=date.value;render();}};
  append(nav,E('strong','',dateLabel(day)),date,B('Bugüne dön','ghost',()=>{practiceDay=now;render();}));
  m.append(nav);
  let correct=0,wrong=0,blank=0;
  qs.forEach((q,i)=>{
    const key=day+'|'+q.id,answer=S.practiceAnswers[key],has=Number.isInteger(answer)&&answer>=0&&answer<q.options.length;
    if(submitted){if(!has)blank++;else if(answer===q.correct)correct++;else wrong++;}
    const card=E('section','card question-card');
    append(card,E('div','eyebrow',q.level+' · '+q.subject+' · '+q.difficulty),E('h3','',i+1+'. '+q.topic),E('p','question-text',q.text));
    const options=E('div','question-options');
    q.options.forEach((v,j)=>{
      const selected=has&&answer===j,cls='answer-option'+(selected?' selected':'')+(submitted&&j===q.correct?' correct':'')+(submitted&&selected&&j!==q.correct?' incorrect':'');
      const b=B(String.fromCharCode(65+j)+') '+v,cls,()=>{if(submitted)return;S.practiceAnswers[key]=j;save();});
      b.disabled=submitted;b.setAttribute('aria-pressed',String(selected));options.append(b);
    });card.append(options);
    if(!submitted&&has)card.append(B('Boş bırak','ghost',()=>{delete S.practiceAnswers[key];save();}));
    if(submitted)card.append(E('p','answer-explanation','Doğru cevap '+String.fromCharCode(65+q.correct)+' · '+q.explanation));
    m.append(card);
  });
  const end=E('section','card');
  if(submitted){
    append(end,heading('Sonuç'),E('p','hint',correct+' doğru · '+wrong+' yanlış · '+blank+' boş'));
    end.append(B('Seti yeniden çöz','ghost',()=>ask('Seti yeniden çöz','Bu günün önceki cevapları ve sonucu temizlenecek.',()=>{
      qs.forEach(q=>delete S.practiceAnswers[day+'|'+q.id]);delete S.practiceResults[day];save();
    },'Yeniden çöz')));
  }else end.append(B('Cevaplarımı değerlendir','primary',()=>{
    const count=qs.filter(q=>Number.isInteger(S.practiceAnswers[day+'|'+q.id])).length;
    ask('Cevapları değerlendir',(qs.length-count)+' soru boş kalacak. Çözümler gösterilecek.',()=>{S.practiceResults[day]=true;save();playCue('done');},'Değerlendir');
  }));
  m.append(end);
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
  const native=effectOption('iOS canlı etkinlik uygulamasını kullan',nativeEnabled);
  effects.append(E('p','hint','Kilit ekranı ve Dynamic Island için maB YKS iOS eşlikçi uygulamasının kurulu olması gerekir.'));
  formActions(f,'Ayarları kaydet',()=>{
    if(!validDay(target.value))return;
    Object.assign(S,{target:target.value,workMinutes:+work.value,breakMinutes:+rest.value,dailyGoal:+daily.value,weeklyGoal:+weekly.value,soundEffects:sound.checked,visualEffects:visual.checked});
    applyEffectSettings();
    nativeEnabled=native.checked;try{localStorage.setItem('mab-yks-native-live',nativeEnabled?'on':'off');}catch(e){}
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
  const m=$('main');
  while(m.firstChild)m.removeChild(m.firstChild);
  document.querySelectorAll('[data-view]').forEach(b=>{b.classList.toggle('active',b.dataset.view===view);b.setAttribute('aria-current',b.dataset.view===view?'page':'false');});
  try{
    ({today:todayView,week:weekView,focus:focusView,track:trackView,practice:practiceView,stats:statsView}[view])(m);
  }catch(e){
    while(m.firstChild)m.removeChild(m.firstChild);
    const card=E('section','card startup-message');
    append(card,E('h1','',view==='today'?'Bugün':'Ekran açılamadı'),E('p','hint','Bu ekran görüntülenirken bir sorun oluştu.'));
    if(view==='today'){
      const k=today();
      try{
        card.append(E('p','',k));
        rows(k).forEach(r=>card.append(E('p','',String(r.t||'Çalışma')+(r.k?' · '+r.k:''))));
        card.append(B('+ Çalışma ekle','primary',()=>newTask(k,null,false)));
      }catch(ignored){}
    }
    card.append(B('Tekrar dene','ghost',()=>render()));m.append(card);
  }
  m.setAttribute('data-ready','yes');
}
function setMobileMenu(open,restoreFocus){
  const btn=$('mobileMenuBtn'),panel=$('mobilePanel');
  if(!btn||!panel)return;
  panel.hidden=!open;btn.setAttribute('aria-expanded',String(open));
  btn.setAttribute('aria-label',open?'Bölüm menüsünü kapat':'Bölüm menüsünü aç');
  if(restoreFocus)btn.focus();
}
$('mobileMenuBtn').onclick=()=>setMobileMenu($('mobilePanel').hidden,false);
document.addEventListener('click',e=>{if(!$('mobileMenu').contains(e.target))setMobileMenu(false,false);});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('mobilePanel').hidden)setMobileMenu(false,true);});
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{setMobileMenu(false,false);switchView(b.dataset.view);});
$('settingsBtn').onclick=settings;
$('designBtn').onclick=designPicker;
applyEffectSettings();
if(timer.started&&timer.mode==='work'){
  const old=findTask(timer.task),finished=liveRemaining()<=0;
  pauseTimer();
  if(old&&!old.row.at&&!finished)old.row.at=Date.now();
  focusTaskId=old?old.row.id:'';timer={mode:'work',remaining:S.workMinutes*60,started:0,task:focusTaskId};saveTimer();persist();
}
if(reconcileWatches())persist();
render();
setInterval(()=>{
  if(timer.started&&liveRemaining()<=0){finishTimer();return;}
  checkSessionGoals();refreshGoals();
  const clock=$('clock');if(clock)clock.textContent=clockText(liveRemaining());
  document.querySelectorAll('[data-watch-id]').forEach(n=>{
    const f=findTask(n.dataset.watchId);if(f)n.textContent=watchText(rowSeconds(f.row));
  });
  document.querySelectorAll('[data-total-day]').forEach(n=>{n.textContent=studyTotalText(daySeconds(n.dataset.totalDay));});
},1000);
if(typeof startCloud==='function')startCloud();
if(typeof cloudAvailable!=='function'||!cloudAvailable())applyNativeEvent();
if('serviceWorker' in navigator && (location.hostname.endsWith('.github.io')||location.hostname==='127.0.0.1')){
  navigator.serviceWorker.register('./sw.js').catch(()=>{});
}
