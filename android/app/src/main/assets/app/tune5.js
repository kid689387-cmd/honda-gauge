// Tune menus organised the way a tuner works:
//  File manager (open/save/save as, original backups, modified BINs, recent files,
//  file compare, file information, ECU definition, ECU read), tools, and the ECU
//  menus A Fuel / B Ignition / C Engine / D Advanced.
// ECU menus only list parameters that the loaded definition (XDF) really has:
// matched by name, or assigned by hand in "ECU Definition". Nothing is invented,
// and hand-made items are never matched automatically.

// ================================================================ catalogue
function R(){return [].slice.call(arguments)}
var TBL2=function(o){return o.k=='table'&&o.rows>1&&o.cols>1};
var FUELW=/fuel|inj(ection)?\b|inj\.? ?time|น้ำมัน|ฉีด|\bve\b/i, IGNW=/ign|spark|timing|advance|องศาไฟ|ไฟจุด|จุดระเบิด/i, NW=/\bN\b|neutral|ว่าง/i;
var CATS=[
 {id:'A',name:'Fuel',th:'A · Fuel Tuning',items:[
  {id:'fuel14',n:'Fuel 1-4',th:'ตารางน้ำมันแต่ละช่วงการทำงาน',m:function(o,s){return TBL2(o)&&FUELW.test(s)&&!NW.test(s)&&!/crank|start|สตาร์|accel|decel|เร่ง|ผ่อน|batt|volt|แรงดัน|comp|corr|ชดเชย|afr|lambda|target|soi|องศาการทำงาน/i.test(s)}},
  {id:'fuelN',n:'Fuel N',th:'ตารางน้ำมันเกียร์ว่าง',m:function(o,s){return o.k=='table'&&FUELW.test(s)&&NW.test(s)}},
  {id:'afr',n:'AFR Target',th:'เป้าหมายอัตราส่วนอากาศต่อน้ำมัน',m:function(o,s){return /afr|lambda|a\/f|air.?fuel|อัตราส่วน/i.test(s)}},
  {id:'inj',n:'Injector Settings',th:'ข้อมูลหัวฉีด',m:function(o,s){return /injector|หัวฉีด|cc\/?min|flow|inj.*(size|scale|const|gain)/i.test(s)&&!/องศาการทำงาน|soi/i.test(s)}},
  {id:'fcomp',n:'Fuel Compensation',th:'ค่าชดเชยน้ำมัน',m:function(o,s){return FUELW.test(s)&&/comp|corr|trim|adj|ชดเชย/i.test(s)&&!/crank|start|สตาร์|accel|decel|เร่ง|ผ่อน|batt|volt|แรงดัน|gear|เกียร์/i.test(s)}},
  {id:'accel',n:'Acceleration Fuel',th:'ชดเชยช่วงเร่ง',m:function(o,s){return /accel|tip.?in|transient|เร่ง/i.test(s)&&!/decel|ผ่อน/i.test(s)}},
  {id:'decel',n:'Deceleration Fuel',th:'น้ำมันช่วงผ่อนคันเร่ง',m:function(o,s){return /decel|fuel.?cut|over.?run|tip.?out|ผ่อน|ตัดน้ำมัน/i.test(s)}}]},
 {id:'B',name:'Ignition',th:'B · Ignition Tuning',items:[
  {id:'ign14',n:'Ignition 1-4',th:'องศาไฟเกียร์ 1-4',m:function(o,s){return TBL2(o)&&IGNW.test(s)&&!NW.test(s)&&!/comp|corr|ชดเชย|retard|soi|องศาการทำงาน/i.test(s)}},
  {id:'ignN',n:'Ignition N',th:'องศาไฟเกียร์ว่าง',m:function(o,s){return o.k=='table'&&IGNW.test(s)&&NW.test(s)}},
  {id:'icomp',n:'Ignition Compensation',th:'ค่าชดเชยองศาไฟ',m:function(o,s){return IGNW.test(s)&&/comp|corr|retard|trim|ชดเชย|temp|ect|iat|อุณหภูมิ/i.test(s)&&!/soi|องศาการทำงาน/i.test(s)}},
  {id:'soiH',n:'SOI High Temp',th:'SOI อุณหภูมิสูง',m:function(o,s){return /soi|start of inj|inj.*timing|องศาการทำงาน/i.test(s)&&/high|hot|warm|สูง|ร้อน/i.test(s)}},
  {id:'soiL',n:'SOI Low Temp',th:'SOI อุณหภูมิต่ำ',m:function(o,s){return /soi|start of inj|inj.*timing|องศาการทำงาน/i.test(s)&&/low|cold|ต่ำ|เย็น/i.test(s)}}]},
 {id:'C',name:'Engine',th:'C · Engine Management',items:[
  {id:'rev',n:'Rev Limiter',th:'จำกัดรอบเครื่องยนต์',m:function(o,s){return /rev.?lim|rpm.?(lim|cut)|limiter|ตัดรอบ|รอบตัด|จำกัดรอบ/i.test(s)}},
  {id:'idle',n:'Idle Control',th:'ควบคุมรอบเดินเบา',m:function(o,s){return /idle|เดินเบา|iacv|\bisc\b|stepper|bypass/i.test(s)}},
  {id:'temp',n:'Temperature Compensation',th:'ชดเชยอุณหภูมิ',m:function(o,s){return /\b(ect|eot|iat)\b|coolant|oil.?temp|air.?temp|อุณหภูมิ|temp/i.test(s)&&/comp|corr|ชดเชย|vs|enrich/i.test(s)}},
  {id:'tps',n:'TPS Calibration',th:'ตั้งค่าเซ็นเซอร์ TPS',m:function(o,s){return /\btps\b|throttle.?pos|ลิ้นเร่ง/i.test(s)&&/cal|min|max|offset|scale|volt|idle|ปรับ|ตั้ง|ศูนย์/i.test(s)}},
  {id:'mapS',n:'MAP Sensor',th:'ตั้งค่าเซ็นเซอร์ MAP',m:function(o,s){return /map.?sensor|manifold|baro|\bkpa\b|ความดัน/i.test(s)&&/sensor|cal|offset|scale|volt|ปรับ|ตั้ง/i.test(s)}},
  {id:'prot',n:'Engine Protection',th:'ระบบป้องกันเครื่องยนต์',m:function(o,s){return /protect|limp|fail.?safe|over.?heat|over.?temp|knock|ป้องกัน|ร้อนจัด/i.test(s)}},
  {id:'sens',n:'Sensor Calibration',th:'ปรับเทียบเซ็นเซอร์',m:function(o,s){return /sensor|เซ็นเซอร์|เซนเซอร์|ปรับเทียบ/i.test(s)||(/cal(ib)?/i.test(s)&&/volt|offset|scale/i.test(s))}}]},
 {id:'D',name:'Advanced',th:'D · Advanced Tuning',items:[
  {id:'dtc',n:'DTC Management',th:'จัดการรหัสข้อผิดพลาด',m:function(o,s){return /dtc|fault|\bmil\b|diag|malfunction|check.?engine|รหัส|ผิดพลาด/i.test(s)}},
  {id:'gear',n:'Gear Compensation',th:'ค่าชดเชยตามเกียร์',m:function(o,s){return /gear|เกียร์/i.test(s)&&/comp|corr|ชดเชย|ratio|%/i.test(s)}},
  {id:'crank',n:'Cranking Fuel',th:'น้ำมันขณะสตาร์ต',m:function(o,s){return /crank|cranking|prime|after.?start|สตาร์|ติดเครื่อง/i.test(s)}},
  {id:'volt',n:'Voltage Compensation',th:'ชดเชยแรงดันไฟฟ้า',m:function(o,s){return /volt|batt|dead.?time|latency|invalid|แรงดัน|แบต/i.test(s)&&!/sensor|tps|map.?sensor|o2/i.test(s)}}]}];
var ITEMS={};CATS.forEach(function(c){c.items.forEach(function(it){it.cat=c.id;ITEMS[it.id]=it})});
function oText(o){var X=T.xdf,cat=(o.cats||[]).map(function(c){return X.cats[c]||''}).join(' ');return o.title+' '+(o.desc||'')+' '+cat}
function defKey(){return 'defMap:'+((T.xdfName||'').replace(' (จำไว้ล่าสุด)',''))}
function defMap(){return ls(defKey())||{}}
// index: item id -> object indexes (hand mapping wins over name matching)
function catIndex(){var X=T.xdf;if(!X)return {};if(X._ci)return X._ci;var M=defMap(),ci={};
 Object.keys(ITEMS).forEach(function(id){var it=ITEMS[id],r=[];
  if(M[id])X.objs.forEach(function(o,i){if(M[id].indexOf(o.title)>=0)r.push(i)});
  else X.objs.forEach(function(o,i){if(o.custom==null&&it.m(o,oText(o)))r.push(i)});ci[id]=r});
 return X._ci=ci}
function catCount(c){var ci=catIndex(),n=0;c.items.forEach(function(it){if(ci[it.id].length)n++});return n}
var _mc5=mergeCustom;mergeCustom=function(){_mc5();if(T.xdf)T.xdf._ci=null};

// ================================================================ category menus
function catBtns(){var h='';if(T.xdf)CATS.forEach(function(c){var n=catCount(c);if(n)h+='<button class="g" data-cat="'+c.id+'">'+c.name+'<small>'+n+'</small></button>'});
 $('eCats').innerHTML=h;
 var sc=$('sCat'),v=sc.value;sc.innerHTML='<option value="">ทุกหมวด</option>'+CATS.map(function(c){var ci=catIndex();return c.items.filter(function(it){return ci[it.id]&&ci[it.id].length}).map(function(it){return '<option value="'+it.id+'">'+c.id+' · '+it.n+'</option>'}).join('')}).join('');
 sc.value=v;if(sc.value!=v)sc.value=''}
$('eCats').onclick=function(e){var b=e.target.closest('[data-cat]');if(b)catSheet(b.dataset.cat)};
function catSheet(cid){var c=CATS.filter(function(x){return x.id==cid})[0],ci=catIndex(),h='';
 c.items.forEach(function(it){var n=ci[it.id].length;if(!n)return;h+='<div class="it" data-it="'+it.id+'"><span class="ic">'+c.id+'</span><span class="t">'+it.n+'<small>'+it.th+' · '+n+' รายการ</small></span></div>'});
 var miss=c.items.filter(function(it){return !ci[it.id].length}).map(function(it){return it.n});
 h=h||'<div class="msg">XDF นี้ไม่มีรายการในหมวดนี้</div>';
 if(miss.length)h+='<div class="msg">ไม่พบใน XDF นี้: '+miss.join(', ')+' · ถ้า XDF มีแต่ตั้งชื่อต่างไป จับคู่เองได้ที่ ECU Definition</div>';
 iOpen(c.th,h);$('iB').onclick=function(e){var it=e.target.closest('[data-it]');if(it)itemSheet(it.dataset.it)}}
function itemSheet(id){var it=ITEMS[id],ids=catIndex()[id];
 if(ids.length==1&&id!='dtc'){iClose();openObj(ids[0]);return}
 var h='<div class="msg">'+it.th+(defMap()[id]?' · จับคู่เองไว้':' · จับคู่จากชื่อใน XDF')+'</div>';
 if(id=='dtc')h+='<div class="mg"><b>รหัสในกล่องตอนนี้ (ผ่านเกจ)</b><button class="g" id="fdR">อ่านรหัส</button><button class="g" id="fdP">รหัสในอดีต</button><button class="r" id="fdC">ล้างรหัส</button><div class="codes" id="fdL"></div><div class="msg" id="fdM"></div></div>';
 h+=ids.map(function(i){var o=T.xdf.objs[i],on=o.k=='flag'&&(rdRaw(T.bin,o.e.addr,o.e)&o.mask),sub=o.k=='table'?o.cols+'×'+o.rows:KN[o.k];
  return '<div class="it" data-o="'+i+'"><span class="ic">'+KI[o.k]+'</span><span class="t">'+esc(o.title)+'<small>'+sub+'</small></span>'+(o.k=='flag'?'<button class="'+(on?'on':'g')+'" data-fl="'+i+'" style="margin:0;padding:6px 10px">'+(on?'ON':'OFF')+'</button>':'')+'</div>'}).join('');
 if(id=='dtc')h+='<div class="msg">ปิดการตรวจรหัส = ซ่อนอาการ ไม่ได้แก้ปัญหา ใช้เมื่อถอดอุปกรณ์นั้นออกจริงเท่านั้น</div>';
 iOpen(it.n+' · '+it.th,h);
 $('iB').onclick=function(e){var fl=e.target.closest('[data-fl]');if(fl){var o=T.xdf.objs[+fl.dataset.fl];T.undo.push({lo:o.e.addr,d:T.bin.slice(o.e.addr,o.e.addr+o.e.bits/8)});T.redo=[];
   wrRaw(T.bin,o.e.addr,Object.assign({},o.e,{signed:false}),rdRaw(T.bin,o.e.addr,o.e)^o.mask);itemSheet(id);return}
  var r=e.target.closest('.it[data-o]');if(r){iClose();openObj(+r.dataset.o)}};
 if(id=='dtc'){var rd=function(p){$('fdM').textContent='กำลังอ่าน...';$('fdL').innerHTML='';fetch('/api/dtc?past='+p).then(function(r){return r.ok?r.json():r.text().then(function(t){throw t})}).then(function(j){
   $('fdL').innerHTML=j.codes.map(function(c){return '<span>'+esc(c)+'</span>'}).join('');$('fdM').textContent=j.n<0?'อ่านไม่ได้: '+j.msg:j.n?'พบ '+j.n+' รหัส':'ไม่มีรหัสเสีย'}).catch(function(e){$('fdM').textContent=typeof e=='string'?e:'ยังไม่ได้ต่อเกจ'})};
  $('fdR').onclick=function(){rd(0)};$('fdP').onclick=function(){rd(1)};
  $('fdC').onclick=function(){if(confirm('ล้างรหัสเสียในกล่อง ECU?'))post('/api/dtc/clear').then(function(t){$('fdM').textContent=t;$('fdL').innerHTML='';hist('ล้างรหัสปัญหา: '+t)})}}}

// side list with a category filter
sList=function(){if(!T.xdf)return;var q=($('sQ').value||'').toLowerCase(),f=$('sCat').value,keep=f?catIndex()[f]||[]:null,h='';
 T.xdf.objs.forEach(function(o,i){if(keep&&keep.indexOf(i)<0)return;if(q&&o.title.toLowerCase().indexOf(q)<0)return;
  var sub=o.k=='table'?o.cols+'×'+o.rows:KN[o.k];if(o.custom!=null)sub+=' · เพิ่มเอง (ยังไม่ยืนยัน)';
  h+='<div class="it'+(i==T.idx?' cur':'')+'" data-i="'+i+'"><span class="ic">'+KI[o.k]+'</span><span class="t">'+esc(o.title)+'<small>'+sub+'</small></span></div>'});
 $('sL').innerHTML=h||'<div class="msg" style="padding:8px">ไม่มีรายการ</div>';var c=$('sL').querySelector('.cur');if(c&&$('tSide').offsetParent)c.scrollIntoView({block:'nearest'})};
$('sCat').onchange=sList;$('sQ').oninput=sList;
var _oo5=openObj;openObj=function(i){_oo5(i);catBtns();sList()};

// ================================================================ ECU Definition manager
function defSheet(){var X=T.xdf||emptyX(),c={table:0,const:0,flag:0,patch:0},cu=custDefs(),M=defMap(),ci=catIndex(),out=0;
 X.objs.forEach(function(o){c[o.k]++;if(o.custom==null&&T.bin&&objRange(o).some(function(q){return q[1]>T.bin.length}))out++});
 var h='<div class="kv"><b>XDF</b><span>'+esc((T.xdfName||'ยังไม่มี').replace(' (จำไว้ล่าสุด)',''))+'</span><b>ชื่อ / ผู้ทำ</b><span>'+esc(X.title||'-')+' / '+esc(X.author||'-')+'</span>'+
  '<b>รายการ</b><span>ตาราง '+c.table+' · ค่าเดียว '+c.const+' · FLAG '+c.flag+' · แพตช์ '+c.patch+'</span><b>Base offset</b><span>'+hex(X.base||0)+'</span></div>'+
  (out?'<div class="msg" style="color:var(--bad)">✗ มี '+out+' รายการอยู่นอกขนาดไฟล์ BIN · XDF นี้อาจไม่ใช่ของกล่องรุ่นนี้</div>':'')+
  '<div class="row"><button class="g" id="dfO">เปิด XDF อื่น</button><button class="g" id="dfP">ดูรายละเอียดรายการ</button></div>';
 h+='<div class="mg"><b>เมนู ECU ↔ รายการใน XDF</b>'+CATS.map(function(cc){return cc.items.map(function(it){var n=ci[it.id].length;
  return '<div class="it" data-map="'+it.id+'"><span class="ic">'+cc.id+'</span><span class="t">'+it.n+'<small>'+(n?n+' รายการ':'ไม่มี (ซ่อนเมนู)')+(M[it.id]?' · จับคู่เอง':'')+'</small></span></div>'}).join('')}).join('')+
  '<button class="g" id="dfR">คืนการจับคู่ทั้งหมดเป็นอัตโนมัติ</button></div>';
 h+='<div class="mg"><b>รายการที่เพิ่มเอง ('+cu.length+') · ยังไม่ยืนยันกับ ECU</b><div class="msg">ใช้ตอนรู้ตำแหน่งในรอมแน่นอนแล้วเท่านั้น ไม่ถูกนำไปจับคู่กับเมนู ECU อัตโนมัติ</div>'+
  cu.map(function(d,i){return '<div class="it" data-cu="'+i+'"><span class="ic">✎</span><span class="t">'+esc(d.title)+'<small>'+hex(d.addr)+' · '+(d.k=='table'?d.cols+'×'+d.rows:'ค่าเดียว')+'</small></span></div>'}).join('')+
  '<button class="g" id="dfA">+ เพิ่มรายการเอง</button><button class="g" id="dfE"'+(cu.length?'':' disabled')+'>ส่งออกเป็น XDF</button></div>';
 iOpen('ECU Definition',h);
 $('dfO').onclick=function(){iClose();pick('tXdfF')};$('dfP').onclick=defList;
 $('dfR').onclick=function(){if(!confirm('ลบการจับคู่เองทั้งหมดของ XDF นี้?'))return;try{localStorage.removeItem(defKey())}catch(e){}T.xdf._ci=null;catBtns();defSheet()};
 $('dfA').onclick=function(){iClose();custForm(-1)};$('dfE').onclick=function(){$('eExp').onclick()};
 $('iB').onclick=function(e){var m=e.target.closest('[data-map]');if(m){mapEdit(m.dataset.map);return}var u=e.target.closest('[data-cu]');if(u){iClose();custForm(+u.dataset.cu)}}}
function mapEdit(id){var it=ITEMS[id],X=T.xdf,cur=catIndex()[id];
 iOpen('จับคู่: '+it.n,'<div class="msg">ติ๊กรายการใน XDF ที่เป็น "'+it.th+'" · บันทึกแยกตามไฟล์ XDF</div><input type="search" id="meQ" placeholder="ค้นหา" style="width:100%;margin:6px 0"><div id="meL"></div><div class="row"><button id="meS">บันทึก</button><button class="g" id="meA">ใช้แบบอัตโนมัติ</button></div>');
 var sel={};cur.forEach(function(i){sel[X.objs[i].title]=1});
 function list(){var q=$('meQ').value.toLowerCase();$('meL').innerHTML=X.objs.map(function(o,i){if(o.custom!=null&&!sel[o.title]&&q=='')return '';if(q&&o.title.toLowerCase().indexOf(q)<0)return '';
  return '<label class="it"><input type="checkbox" data-t="'+esc(o.title)+'"'+(sel[o.title]?' checked':'')+'><span class="t">'+esc(o.title)+'<small>'+(o.k=='table'?o.cols+'×'+o.rows:KN[o.k])+(o.custom!=null?' · เพิ่มเอง':'')+'</small></span></label>'}).join('')}
 $('meQ').oninput=list;$('meL').onchange=function(e){var t=e.target.dataset.t;if(t!=null){if(e.target.checked)sel[t]=1;else delete sel[t]}};list();
 $('meS').onclick=function(){var M=defMap();M[id]=Object.keys(sel);ls(defKey(),M);T.xdf._ci=null;catBtns();defSheet()};
 $('meA').onclick=function(){var M=defMap();delete M[id];ls(defKey(),M);T.xdf._ci=null;catBtns();defSheet()}}
function defList(){var X=T.xdf||emptyX();
 iOpen('รายละเอียดรายการใน XDF',X.objs.map(function(o){var a=o.k=='table'?o.ax.z.e:o.e,eq=o.k=='table'?o.ax.z.f:o.f;
  return '<div class="vr i"><i>'+KI[o.k]+'</i><span><b>'+esc(o.title)+'</b>'+(o.custom!=null?' <small style="color:var(--warn)">เพิ่มเอง</small>':'')+'<br><small style="color:var(--dim)">'+
   (a?hex(a.addr)+' · '+a.bits+'bit'+(a.signed?' signed':'')+(a.lsb?' LE':' BE'):o.en?o.en.length+' จุดแพตช์':'')+(o.k=='table'?' · '+o.cols+'×'+o.rows+(o.ax.z.units?' · '+esc(o.ax.z.units):''):'')+(eq&&eq.bad?' · สูตร '+esc(eq.bad):'')+'</small></span></div>'}).join('')||'<div class="msg">ไม่มี</div>')}

// ================================================================ file store (IndexedDB)
var FDB=null;
function fdb(){return FDB||(FDB=new Promise(function(ok,no){try{var r=indexedDB.open('watshop-files',1);r.onupgradeneeded=function(){r.result.createObjectStore('files',{keyPath:'id',autoIncrement:true})};
 r.onsuccess=function(){ok(r.result)};r.onerror=function(){no(r.error)}}catch(e){no(e)}}))}
function fTx(mode,fn){return fdb().then(function(db){return new Promise(function(ok,no){var tx=db.transaction('files',mode),st=tx.objectStore('files'),res=fn(st);tx.oncomplete=function(){ok(res&&res.result!==undefined?res.result:res)};tx.onerror=function(){no(tx.error)}})})}
function fAll(){return fTx('readonly',function(s){return s.getAll()})}
function fPut(r){return fTx('readwrite',function(s){return s.put(r)})}
function fDel(id){return fTx('readwrite',function(s){return s.delete(id)})}
function fGet(id){return fTx('readonly',function(s){return s.get(id)})}
var CRCT=null;function crc32(b){if(!CRCT){CRCT=[];for(var n=0;n<256;n++){var c=n;for(var k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;CRCT[n]=c>>>0}}
 var c=0xFFFFFFFF;for(var i=0;i<b.length;i++)c=CRCT[(c^b[i])&255]^(c>>>8);return ((c^0xFFFFFFFF)>>>0).toString(16).toUpperCase().padStart(8,'0')}
// every BIN / XDF opened goes to "recent"; a BIN seen for the first time is kept as an original backup
function fRecord(kind,name,buf){var u=new Uint8Array(buf),crc=crc32(u),now=Date.now();
 fAll().then(function(all){var p=[],rec=all.filter(function(r){return r.role=='recent'}).sort(function(a,b){return b.t-a.t});
  rec.filter(function(r){return r.kind==kind&&r.name==name&&r.crc==crc}).forEach(function(r){p.push(fDel(r.id))});
  rec.filter(function(r){return !(r.kind==kind&&r.name==name&&r.crc==crc)}).slice(11).forEach(function(r){p.push(fDel(r.id))});
  p.push(fPut({kind:kind,role:'recent',name:name,size:u.length,crc:crc,t:now,data:buf.slice(0)}));
  if(kind=='bin'&&!all.some(function(r){return r.kind=='bin'&&(r.role=='orig'||r.role=='mod')&&r.crc==crc}))p.push(fPut({kind:'bin',role:'orig',name:name,size:u.length,crc:crc,t:now,data:buf.slice(0)}));
  return Promise.all(p)}).catch(function(){})}
var _sb5=setBin;setBin=function(buf,name){_sb5(buf,name);if(T.bin&&T.binName==name){T.saveName='';fRecord('bin',name,T.orig.slice().buffer)}catBtns()};
var _ox5=openXdf;openXdf=function(b,name){_ox5(b,name);if(T.xdf&&T.xdfName==name)fRecord('xdf',name,b);setTimeout(catBtns,50)};
function fmtT(t){var d=new Date(t),z=function(n){return('0'+n).slice(-2)};return z(d.getDate())+'/'+z(d.getMonth()+1)+' '+z(d.getHours())+':'+z(d.getMinutes())}
var ROLE={recent:'Recent Files · ไฟล์ล่าสุด',orig:'Original Backup · ต้นฉบับ',mod:'Modified BIN · ไฟล์ที่แก้'};
function filesSheet(role){iOpen(ROLE[role],'<div class="msg">กำลังโหลด...</div>');
 fAll().then(function(all){var L=all.filter(function(r){return r.role==role}).sort(function(a,b){return b.t-a.t});
  var note=role=='orig'?'เก็บอัตโนมัติตอนเปิดไฟล์ BIN ครั้งแรก (เก็บในมือถือ ไม่ลบเอง)':role=='mod'?'เก็บทุกครั้งที่กด Save / Save As':'BIN และ XDF ที่เปิดล่าสุด 12 ไฟล์';
  $('iB').innerHTML='<div class="msg">'+note+'</div>'+(L.length?L.map(function(r){return '<div class="it"><span class="ic">'+(r.kind=='xdf'?'▤':'▦')+'</span><span class="t">'+esc(r.name)+'<small>'+r.kind.toUpperCase()+' · '+kb(r.size)+' · '+fmtT(r.t)+' · CRC '+r.crc+'</small></span>'+
   '<button class="g" data-fo="'+r.id+'" style="margin:0 4px 0 0;padding:6px 9px">เปิด</button>'+(r.kind=='bin'?'<button class="g" data-fc="'+r.id+'" style="margin:0 4px 0 0;padding:6px 9px">เทียบ</button>':'')+
   '<button class="g" data-fs="'+r.id+'" style="margin:0 4px 0 0;padding:6px 9px">⤓</button><button class="g" data-fd="'+r.id+'" style="margin:0;padding:6px 9px">🗑</button></div>'}).join(''):'<div class="msg">ยังไม่มีไฟล์</div>')});
 $('iB').onclick=function(e){var b=e.target.closest('button');if(!b)return;var id=+(b.dataset.fo||b.dataset.fc||b.dataset.fs||b.dataset.fd);if(!id)return;
  if(b.dataset.fd){if(confirm('ลบไฟล์นี้ออกจากมือถือ?'))fDel(id).then(function(){filesSheet(role)});return}
  fGet(id).then(function(r){if(!r)return;if(b.dataset.fs){save(new Blob([r.data]),r.name);return}iClose();
   if(b.dataset.fc){setCmp(r.data.slice(0),r.name);return}
   if(r.kind=='xdf')openXdf(r.data.slice(0),r.name);else{setBin(r.data.slice(0),r.name);if(!edOpen()&&T.bin)startEd()}})}}

// ================================================================ save with validation
function lv(l,t,o){return {l:l,t:t,o:o}}
function validate(){var out=[],b=T.bin,O=T.orig,X=T.xdf||emptyX();if(!b)return out;
 var bad=X.objs.filter(function(o){return o.custom==null&&objRange(o).some(function(q){return q[1]>b.length})}).length;
 if(bad)out.push(lv('x','XDF มี '+bad+' รายการอยู่นอกขนาดไฟล์ · XDF อาจไม่ใช่ของกล่องรุ่นนี้'));
 var rs=diffRanges(b,O),nb=rs.reduce(function(s,r){return s+r[1]-r[0]},0);
 if(!nb){out.push(lv('i','ยังไม่ได้แก้อะไรจากไฟล์ต้นฉบับ'));}
 else out.push(lv('i','แก้ไป '+nb+' ไบต์ '+rs.length+' ช่วง'));
 var covered=function(a){return X.objs.some(function(o){return objRange(o).some(function(q){return a>=q[0]&&a<q[1]})})};
 var loose=rs.filter(function(r){return !covered(r[0])}).length;if(loose)out.push(lv('w','แก้ '+loose+' ช่วงที่ไม่อยู่ในรายการ XDF (เช่น จาก Hex editor) · ตรวจให้แน่ใจ'));
 X.objs.forEach(function(o,i){var ch=objRange(o).some(function(q){for(var a=q[0];a<q[1]&&a<b.length;a++)if(b[a]!=O[a])return true;return false});if(!ch)return;
  if(o.custom!=null)out.push(lv('w','"'+o.title+'" เป็นรายการเพิ่มเอง ยังไม่ยืนยันกับ ECU',i));
  if(o.k=='table'){var z=o.ax.z,e=z.e,V=tblVals(o,b),OV=tblVals(o,O),mn=z.min!==''&&z.min!=null?parseFloat(z.min):NaN,mx=z.max!==''&&z.max!=null?parseFloat(z.max):NaN,
    rmax=Math.pow(2,e.bits)-1,lo=Math.min.apply(0,OV),hi=Math.max.apply(0,OV),span=(hi-lo)||Math.abs(hi)||1,c={rng:0,sat:0,big:0,spk:0};
   V.forEach(function(v,k){if(v===OV[k])return;var r=k/o.cols|0,cc=k%o.cols,raw=rdRaw(b,elAddr(e,r,cc),Object.assign({},e,{signed:false}));
    if((!isNaN(mn)&&v<mn)||(!isNaN(mx)&&v>mx))c.rng++;
    if(!e.flt&&(raw==0||raw==rmax))c.sat++;
    if(OV[k]&&Math.abs(v-OV[k])/Math.abs(OV[k])>0.25)c.big++;
    var nb2=[],add=function(rr,c2){if(rr>=0&&c2>=0&&rr<o.rows&&c2<o.cols)nb2.push(V[rr*o.cols+c2])};add(r-1,cc);add(r+1,cc);add(r,cc-1);add(r,cc+1);
    if(nb2.length){var av=nb2.reduce(function(s,x){return s+x},0)/nb2.length;if(Math.abs(v-av)>0.25*span)c.spk++}});
   if(c.rng)out.push(lv('x','"'+o.title+'" '+c.rng+' ช่องเกินช่วงที่ XDF กำหนด ('+z.min+' – '+z.max+')',i));
   if(c.sat)out.push(lv('x','"'+o.title+'" '+c.sat+' ช่องชนขอบค่าที่เก็บได้ (ค่าตัน)',i));
   if(c.spk)out.push(lv('w','"'+o.title+'" '+c.spk+' ช่องกระโดดต่างจากช่องรอบข้างมาก',i));
   if(c.big)out.push(lv('w','"'+o.title+'" '+c.big+' ช่องเปลี่ยนเกิน 25% จากต้นฉบับ',i));
   ['x','y'].forEach(function(id){var a=o.ax[id];if(!a||!a.e||!a.e.addr)return;var v=axisVals(o,id),up=0,dn=0;for(var k=1;k<v.length;k++){if(v[k]>v[k-1])up++;else if(v[k]<v[k-1])dn++}
    if(up&&dn)out.push(lv('x','"'+o.title+'" แกน '+id.toUpperCase()+' ไม่เรียงลำดับ',i))});
   if(!c.rng&&!c.sat&&!c.spk&&!c.big)out.push(lv('ok','"'+o.title+'" แก้แล้ว ไม่พบค่าผิดปกติ',i))}
  else if(o.k=='const'){var v1=toEng(o.f,rdRaw(b,o.e.addr,o.e)),v0=toEng(o.f,rdRaw(O,o.e.addr,o.e));if(v0&&Math.abs(v1-v0)/Math.abs(v0)>0.5)out.push(lv('w','"'+o.title+'" เปลี่ยนจาก '+fmt(v0,o.dec)+' เป็น '+fmt(v1,o.dec),i));else out.push(lv('ok','"'+o.title+'" '+fmt(v0,o.dec)+' → '+fmt(v1,o.dec),i))}
  else out.push(lv('i','"'+o.title+'" ('+KN[o.k]+') ถูกเปลี่ยน',i))});
 if(CK.at)out.push(ckOk(CK)?lv('ok','Checksum ตรง'):lv('x','Checksum ไม่ตรง (ตั้งค่าไว้ที่ '+CK.at+')'));
 else out.push(lv('w','ยังไม่ได้ตั้งค่า Checksum ของกล่องรุ่นนี้ · ไฟล์อาจใช้กับกล่องไม่ได้'));
 return out}
var LVI={x:'✗',w:'⚠',ok:'✓',i:'ℹ'};
function valHtml(L){var o={x:0,w:1,ok:3,i:2};return L.slice().sort(function(a,b){return o[a.l]-o[b.l]}).map(function(r){return '<div class="vr '+r.l+'"'+(r.o!=null?' data-o="'+r.o+'"':'')+'><i>'+LVI[r.l]+'</i><span>'+esc(r.t)+'</span></div>'}).join('')}
function valSheet(then){var L=validate(),nx=L.filter(function(r){return r.l=='x'}).length,nw=L.filter(function(r){return r.l=='w'}).length,ckBad=CK.at&&!ckOk(CK);
 iOpen('Data Validation · ตรวจค่าก่อนบันทึก','<div class="msg" style="color:var(--tx)">'+(nx?'พบปัญหา '+nx+' จุด':'ไม่พบปัญหาร้ายแรง')+(nw?' · ข้อควรระวัง '+nw+' จุด':'')+'</div>'+valHtml(L)+
  (then?'<div class="row">'+(ckBad?'<button id="vCk">แก้ Checksum แล้วบันทึก</button>':'')+'<button class="'+(nx?'r':'')+'" id="vGo">'+(nx?'บันทึกทั้งที่มีปัญหา':'บันทึก')+'</button><button class="g" id="vBack">กลับไปแก้</button></div>':''));
 $('iB').onclick=function(e){var r=e.target.closest('.vr[data-o]');if(r){iClose();openObj(+r.dataset.o)}};
 if(then){$('vBack').onclick=iClose;$('vGo').onclick=function(){if(nx&&!confirm('ยังมีปัญหา '+nx+' จุด บันทึกต่อไหม?'))return;iClose();then()};
  if($('vCk'))$('vCk').onclick=function(){var er=ckFix(CK);if(er){alert(er);return}iClose();then()}}}
function baseName(){return (T.binName||'ecu.bin').replace(/\.bin$/i,'').replace(/_mod\d*$/,'')}
function doSave(name){var blob=new Blob([T.bin],{type:'application/octet-stream'});save(blob,name);T.saveName=name;
 fPut({kind:'bin',role:'mod',name:name,size:T.bin.length,crc:crc32(T.bin),t:Date.now(),data:T.bin.slice().buffer}).catch(function(){});
 var fd=new FormData();fd.append('f',blob,name);$('tMsg').textContent='บันทึก '+name+' ลงมือถือแล้ว · กำลังเซฟลงการ์ดเกจ...';
 fetch('/api/upload',{method:'POST',body:fd}).then(function(r){return r.text()}).then(function(t){$('tMsg').textContent='บันทึก '+name+' แล้ว (มือถือ + การ์ดเกจ /ecu)'}).catch(function(){$('tMsg').textContent='บันทึก '+name+' ลงมือถือแล้ว (ไม่ได้ต่อเกจ)'});
 hist('บันทึกไฟล์จูน '+name)}
function saveBin(asNew){if(!T.bin)return;var name=T.saveName;
 if(asNew||!name){var n=prompt(asNew?'Save As · ชื่อไฟล์ใหม่':'ชื่อไฟล์ที่จะบันทึก',name||baseName()+'_mod.bin');if(!n)return;n=n.replace(/[^A-Za-z0-9._-]/g,'_');if(!/\.bin$/i.test(n))n+='.bin';name=n}
 valSheet(function(){doSave(name)})}
$('tSaveB').onclick=function(){saveBin(false)};$('eSave').onclick=function(){saveBin(false)};

// ================================================================ file info / compare / ECU read
function guessEcu(){var s=(T.binName||'')+' ',m=s.match(/38770-?[A-Z0-9]{3}(-?[A-Z0-9]{3})?/i);if(m)return m[0].toUpperCase()+' (จากชื่อไฟล์)';
 var t='';for(var i=0;i<T.bin.length;i++){var c=T.bin[i];t+=c>=32&&c<127?String.fromCharCode(c):'\n'}m=t.match(/38770-?[A-Z0-9]{3}[-A-Z0-9]*/i)||t.match(/\b[A-Z0-9]{3}-[A-Z0-9]{3}\b/);
 return m?m[0]+' (พบข้อความในไฟล์)':'ไม่ทราบ'}
function fileInfo2(){if(!T.bin)return;var rs=diffRanges(T.bin,T.orig),nb=rs.reduce(function(s,r){return s+r[1]-r[0]},0),X=T.xdf||emptyX();
 var out=X.objs.filter(function(o){return o.custom==null&&objRange(o).some(function(q){return q[1]>T.bin.length})}).length;
 iOpen('File Information','<div class="kv"><b>ไฟล์</b><span>'+esc(T.binName)+'</span><b>ขนาด</b><span>'+kb(T.bin.length)+' ('+hex(T.bin.length)+' ไบต์)</span>'+
  '<b>รุ่นกล่อง</b><span>'+esc(guessEcu())+'</span><b>CRC32 ต้นฉบับ</b><span>'+crc32(T.orig)+'</span><b>CRC32 ตอนนี้</b><span>'+crc32(T.bin)+'</span>'+
  '<b>แก้แล้ว</b><span>'+nb+' ไบต์ '+rs.length+' ช่วง</span><b>Checksum</b><span>'+(CK.at?(ckOk(CK)?'✓ ตรง':'✗ ไม่ตรง'):'ยังไม่ได้ตั้งค่า')+'</span>'+
  '<b>XDF</b><span>'+esc((T.xdfName||'ไม่มี').replace(' (จำไว้ล่าสุด)',''))+(out?' · <span style="color:var(--bad)">'+out+' รายการอยู่นอกไฟล์</span>':'')+'</span>'+
  '<b>ไฟล์เทียบ</b><span>'+esc(T.cmpName||'ไม่มี')+'</span></div>')}
function fileCompare(){iOpen('File Compare','<div class="msg">เปิดไฟล์ BIN อีกไฟล์มาเทียบ ช่องที่ต่างจะมีมุมสีส้ม ใช้มุมมอง "ผลต่าง" ได้</div><div class="row"><button id="fcP">เลือกไฟล์จากมือถือ</button><button class="g" id="fcR">จากไฟล์ล่าสุด/ต้นฉบับ</button>'+
  (T.cmp?'<button class="g" id="fcD">ดูความต่าง</button><button class="g" id="fcX">ปิดไฟล์เทียบ</button>':'')+'</div><div class="msg">'+(T.cmp?'เทียบอยู่กับ '+esc(T.cmpName):'')+'</div>'+
  '<div class="mg"><b>Compare Original / Modified</b><button class="g" id="fcO">ดูความต่างจากต้นฉบับ</button></div>');
 $('fcP').onclick=function(){iClose();pick('tCmpF')};$('fcR').onclick=function(){filesSheet('orig')};$('fcO').onclick=function(){var k=T.cmp,kn=T.cmpName;T.cmp=null;findDiff();T.cmp=k;T.cmpName=kn};
 if($('fcD')){$('fcD').onclick=findDiff;$('fcX').onclick=function(){T.cmp=null;T.cmpName='';redraw();iClose()}}}
function romSheet(){iOpen('ECU Read / Write','<div class="fx">อ่านรอมจากกล่องผ่านเกจ เก็บเป็น .bin ใน /rom <b>ไม่เขียนอะไรลงกล่อง</b> · เลือกขนาดตามรุ่นกล่อง ไม่แน่ใจเริ่ม 256 KB</div>'+
  '<div class="row">ขนาดรอม <select id="rmS"><option value="65536">64 KB</option><option value="131072">128 KB</option><option value="262144" selected>256 KB</option><option value="524288">512 KB</option><option value="1048576">1 MB</option></select></div>'+
  '<div class="prog"><i id="rmP"></i></div><div class="row"><button id="rmB">เริ่มอ่านรอม</button><button class="r" id="rmX">หยุด</button><button class="g" id="rmO" style="display:none">เปิดไฟล์ที่ได้</button></div><div class="msg" id="rmM"></div>'+
  '<div class="mg"><b>เขียนลงกล่อง (ECU Write)</b><div class="msg">ยังปิดไว้ ต้องยืนยันขั้นตอนปลดล็อกและเขียนของกล่องรุ่นนั้นกับกล่องสำรองบนโต๊ะก่อน และต้องแก้ Checksum ให้ถูก ถ้าพลาดกล่องอาจเสีย</div><button class="g" disabled>เขียนลงกล่อง (ยังไม่เปิดใช้)</button></div>');
 $('rmB').onclick=function(){post('/api/rom?size='+$('rmS').value).then(function(t){$('rmM').textContent=t})};$('rmX').onclick=function(){post('/api/rom/stop').then(function(t){$('rmM').textContent=t})};
 var was=false,tm=setInterval(function(){if(!$('rmP')||!$('iM').classList.contains('on')){clearInterval(tm);return}var r=last&&last.rom;if(!r){$('rmM').textContent=last?'เฟิร์มแวร์เกจนี้ไม่มีข้อมูลการอ่านรอม':'ยังไม่ได้ต่อเกจ';return}
  $('rmP').style.width=r.pct+'%';$('rmB').disabled=r.on;$('rmM').textContent=r.on?'กำลังอ่าน... '+r.pct+'% ('+Math.round(r.addr/1024)+' / '+Math.round(r.size/1024)+' KB)':r.msg||'';
  if(!r.on&&r.file&&r.pct>=100){$('rmO').style.display='';$('rmO').onclick=function(){var n=r.file.split('/').pop();fetchSd(r.file).then(function(b){iClose();setBin(b,n);if(!edOpen()&&T.bin)startEd()})}}
  if(was&&!r.on)hist('ดูดไฟล์รอม: '+r.msg);was=r.on},500)}

// ================================================================ whole-map copy / paste, highlight
function mapCopy(){var o=T.cur;if(!o||o.k!='table')return;T.mapClip={rows:o.rows,cols:o.cols,v:tblVals(o,T.bin),title:o.title};$('tMsg').textContent='คัดลอกทั้งตาราง "'+o.title+'" แล้ว'}
function mapPaste(){var o=T.cur,c=T.mapClip;if(!o||o.k!='table'||!c)return;if(c.rows!=o.rows||c.cols!=o.cols){alert('ขนาดตารางไม่เท่ากัน ('+c.cols+'×'+c.rows+' กับ '+o.cols+'×'+o.rows+')');return}
 if(!confirm('วางค่าจาก "'+c.title+'" ทับทั้งตาราง "'+o.title+'"?'))return;snap(o);c.v.forEach(function(v,i){setCell(o,i,v)});drawMap()}
T.hlc=ls('hlc')!==false;var _dm5=drawMap;drawMap=function(){_dm5();$('tMap').classList.toggle('hlc',!!T.hlc)};

// ================================================================ main menu
tmenu=function(){var t=T.cur&&T.cur.k=='table',ck=CK.at?(ckOk(CK)?' ✓':' ✗'):'',ci=catIndex(),vb=Object.keys(VN).map(function(k){return '<button class="'+(T.view==k?'on':'g')+'" data-v="'+k+'">'+VN[k]+'</button>'}).join('');
 var cats=T.xdf?CATS.map(function(c){var b=c.items.filter(function(it){return ci[it.id]&&ci[it.id].length}).map(function(it){return '<button class="g" data-c="'+it.id+'">'+it.n+'</button>'}).join('');
  return b?'<div class="mg"><b>'+c.th+'</b>'+b+'</div>':''}).join(''):'';
 $('tmB').innerHTML=
  '<div class="mg"><b>ECU File Manager</b><button class="g" data-m="bin">Open BIN</button><button class="g" data-m="xdf">Open XDF</button><button class="g" data-m="sd">จากเกจ</button><button data-n="save">💾 Save BIN</button><button class="g" data-n="saveas">Save As</button>'+
   '<button class="g" data-n="orig">Original Backup</button><button class="g" data-n="mod">Modified BIN</button><button class="g" data-n="recent">Recent Files</button><button class="g" data-n="fcmp">File Compare</button><button class="g" data-n="finfo">File Information</button><button class="g" data-n="def">ECU Definition</button><button class="g" data-n="rom">ECU Read / Write</button></div>'+
  (cats||'<div class="mg"><b>เมนู ECU</b><div class="msg">'+(T.xdf&&T.xdf.objs.length?'XDF นี้ไม่มีรายการที่ตรงกับเมนู Fuel / Ignition / Engine / Advanced · จับคู่เองได้ที่ ECU Definition':'ต้องเปิด XDF ของกล่องรุ่นนี้ก่อน เมนูจะแสดงเฉพาะที่ XDF รองรับ')+'</div></div>')+
  '<div class="mg"><b>Map Tools</b><button class="g" data-m="list">Map Editor (รายการทั้งหมด)</button><button class="g" data-m="g2"'+(t?'':' disabled')+'>2D Map View</button><button class="g" data-m="g3"'+(t?'':' disabled')+'>3D Map View</button>'+
   '<button class="g" data-f="cmpm"'+(t?'':' disabled')+'>Map Compare</button><button class="g" data-f="intp"'+(t?'':' disabled')+'>Map Interpolation</button><button class="g" data-n="valid">Data Validation</button>'+
   '<button class="g" data-m="hex">HEX Editor</button><button class="g" data-m="ck">Checksum'+ck+'</button><button class="g" data-m="diff">ค้นหาความต่าง</button></div>'+
  '<div class="mg"><b>แก้ไข</b><button class="g" data-m="undo"'+(T.undo.length?'':' disabled')+'>↶ Undo</button><button class="g" data-m="redo"'+(T.redo.length?'':' disabled')+'>↷ Redo</button>'+
   (t?'<button class="g" data-n="mcopy">Copy Map</button><button class="g" data-n="mpaste"'+(T.mapClip?'':' disabled')+'>Paste Map</button><button class="g" data-m="mul">× คูณ</button><button class="g" data-m="fill">เติมค่า</button><button class="g" data-m="smooth">ปรับให้เรียบ</button><button class="g" data-m="fromcmp"'+(T.cmp?'':' disabled')+'>ใช้ค่าจากไฟล์เทียบ</button><button class="g" data-m="revtbl">คืนค่าเดิมทั้งตาราง</button><button class="g" data-m="ctext">คัดลอกเป็นข้อความ</button><button class="g" data-m="ptext">วางจากข้อความ</button>':'')+
   '<button class="g" data-m="revall">คืนค่าเดิมทั้งไฟล์</button></div>'+
  (t?'<div class="mg"><b>มุมมอง · Compare Original / Modified</b>'+vb+'<br><button class="'+(T.hlc?'on':'g')+'" data-n="hlc">Highlight Changed Cells</button><button class="'+(T.fit?'on':'g')+'" data-m="fit">พอดีจอ</button></div>':'');
 $('tmM').classList.add('on')};
$('eMenu').onclick=tmenu;
$('tmB').addEventListener('click',function(e){var b=e.target.closest('[data-n],[data-c]');if(!b||b.disabled)return;$('tmM').classList.remove('on');
 if(b.dataset.c){itemSheet(b.dataset.c);return}
 var A={save:function(){saveBin(false)},saveas:function(){saveBin(true)},orig:function(){filesSheet('orig')},mod:function(){filesSheet('mod')},recent:function(){filesSheet('recent')},
  fcmp:fileCompare,finfo:fileInfo2,def:defSheet,rom:romSheet,valid:function(){valSheet(null)},mcopy:mapCopy,mpaste:mapPaste,
  hlc:function(){T.hlc=!T.hlc;ls('hlc',T.hlc);drawMap()}};
 if(A[b.dataset.n])A[b.dataset.n]()});
// Recent files also on the load screen
$('tSdB').insertAdjacentHTML('afterend','<button class="g" id="tRecB">🕘 ไฟล์ล่าสุด / ต้นฉบับ</button>');
$('tRecB').onclick=function(){filesSheet('recent')};
catBtns();
