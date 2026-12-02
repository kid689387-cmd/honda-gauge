// The phone web app page, served at http://192.168.4.1/ by webapp.cpp.
// Plain HTML + JS, no outside files (the phone has no internet on the gauge WiFi).
#pragma once
#include <pgmspace.h>

static const char webPage[] PROGMEM = R"HTML(<!DOCTYPE html>
<html lang="th"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#0b1119">
<title>อู่ช่างวัตร ฟรีดอม</title>
<style>
:root{--bg:#0b1119;--p:#18233a;--p2:#22314d;--ln:#425c7a;--tx:#e8eff6;--dim:#889eb6;--ac:#5c92c4;--teal:#3cc8c0;--ok:#4cc76a;--warn:#f0b43c;--bad:#e8484e}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
body{margin:0;background:var(--bg);color:var(--tx);font:15px/1.4 system-ui,sans-serif;padding-bottom:76px}
header{position:sticky;top:0;z-index:5;background:#0e1725;border-bottom:1px solid var(--ln);padding:8px 12px;display:flex;align-items:center;gap:8px}
header b{font-size:16px;white-space:nowrap}
.dot{width:10px;height:10px;border-radius:50%;background:var(--bad);display:inline-block}
.dot.ok{background:var(--ok)}.dot.demo{background:var(--warn)}
#st{flex:1;font-size:12px;color:var(--dim);text-align:right;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
main{padding:10px;max-width:640px;margin:auto}
.tab{display:none}.tab.on{display:block}
.card{background:var(--p);border:1px solid var(--ln);border-radius:12px;padding:12px;margin:0 0 10px}
.card h3{margin:0 0 8px;font-size:15px;color:var(--ac)}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px}
.v{background:var(--p);border:1px solid var(--ln);border-radius:10px;padding:8px 10px;position:relative;overflow:hidden}
.v.sel{border-color:var(--teal);box-shadow:0 0 0 1px var(--teal) inset}
.v .n{font-size:12px;color:var(--dim)}
.v .x{font-size:26px;font-weight:700;font-variant-numeric:tabular-nums}
.v .x small{font-size:12px;color:var(--dim);font-weight:400;margin-left:3px}
.v .mm{font-size:11px;color:var(--dim)}
.v .bar{position:absolute;left:0;bottom:0;height:3px;background:var(--teal)}
.v.na .x{color:var(--ln)}
.big{grid-column:1/3}.big .x{font-size:40px}
canvas{width:100%;display:block;border-radius:8px;background:#0e1725}
button,.btn{background:var(--ac);color:#0b1119;border:0;border-radius:9px;padding:11px 14px;font-size:15px;font-weight:600;margin:4px 4px 0 0;text-decoration:none;display:inline-block}
button.g{background:var(--p2);color:var(--tx);border:1px solid var(--ln)}
button.r{background:var(--bad);color:#fff}button.ok{background:var(--ok)}
button:disabled{opacity:.45}
.row{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.msg{color:var(--dim);font-size:13px;margin-top:6px;min-height:18px}
.prog{height:12px;background:var(--p2);border-radius:6px;overflow:hidden;margin:8px 0}
.prog i{display:block;height:100%;width:0;background:var(--ok);transition:width .3s}
.f{display:flex;align-items:center;gap:6px;padding:8px 0;border-top:1px solid var(--p2)}
.f span{flex:1;word-break:break-all;font-size:14px}.f small{color:var(--dim)}
.f button,.f .btn{padding:7px 10px;font-size:13px;margin:0}
table{width:100%;border-collapse:collapse;font:13px ui-monospace,monospace}
td,th{padding:3px 4px;border-bottom:1px solid var(--p2);text-align:center}th{color:var(--dim);font-weight:400}
.hex{font:12px ui-monospace,monospace;word-break:break-all;color:var(--teal)}
.warn{border-color:var(--warn)}.warn h3{color:var(--warn)}
.codes span{display:inline-block;background:var(--bad);color:#fff;border-radius:6px;padding:4px 8px;margin:3px;font:600 15px ui-monospace,monospace}
nav{position:fixed;bottom:0;left:0;right:0;display:flex;background:#0e1725;border-top:1px solid var(--ln);padding-bottom:env(safe-area-inset-bottom)}
nav a{flex:1;text-align:center;padding:8px 0 10px;color:var(--dim);text-decoration:none;font-size:12px}
nav a i{display:block;font-style:normal;font-size:20px}
nav a.on{color:var(--teal)}
input[type=file]{color:var(--dim);margin:6px 0;max-width:100%}
select{background:var(--p2);color:var(--tx);border:1px solid var(--ln);border-radius:6px;padding:6px}
.kv{display:grid;grid-template-columns:auto 1fr;gap:4px 12px;font-size:14px}.kv b{color:var(--dim);font-weight:400}
</style></head><body>
<header><span class="dot" id="dot"></span><b>อู่ช่างวัตร ฟรีดอม</b><div id="st">กำลังเชื่อมต่อ...</div></header>
<main>

<!-- ================= LIVE ================= -->
<section class="tab on" id="t-live">
 <div class="grid" id="cards"></div>
 <div class="card"><h3 id="chT">กราฟ</h3><canvas id="ch" height="170"></canvas>
  <div class="row" style="margin-top:6px"><button class="g" id="pause">หยุดชั่วคราว</button><button class="g" id="rst">ล้างค่าต่ำ/สูงสุด</button></div>
  <div class="msg">แตะช่องค่าด้านบนเพื่อเปลี่ยนกราฟ</div></div>
 <div class="card"><h3>ข้อมูลดิบ ตาราง 0x11</h3><div class="hex" id="rawF">--</div>
  <table id="rawT"></table></div>
 <div class="card"><h3>รหัสเสีย (DTC)</h3>
  <div class="row"><button id="dR">อ่านรหัสปัจจุบัน</button><button class="g" id="dP">อ่านรหัสในอดีต</button><button class="r" id="dC">ล้างรหัส</button></div>
  <div class="codes" id="dL"></div><div class="msg" id="dM"></div></div>
</section>

<!-- ================= RECORD ================= -->
<section class="tab" id="t-rec">
 <div class="card"><h3>บันทึกลงการ์ด SD ในเกจ</h3>
  <div id="lgS" class="msg"></div>
  <div class="row"><button id="lgB">เริ่มบันทึก</button></div>
  <div class="msg">บันทึก 5 ครั้ง/วินาที เป็นไฟล์ logNNN.csv ขี่ได้โดยไม่ต้องเปิดมือถือ</div></div>
 <div class="card"><h3>บันทึกลงมือถือ</h3>
  <div id="phS" class="msg">ยังไม่ได้บันทึก</div>
  <div class="row"><button id="phB">เริ่มบันทึก</button><button class="g" id="phD" disabled>บันทึกไฟล์ CSV</button></div>
  <div class="msg">ใช้ได้แม้ไม่มีการ์ด ต้องเปิดหน้านี้ค้างไว้ระหว่างบันทึก</div></div>
 <div class="card"><h3>ไฟล์ log ในการ์ด</h3><div class="row"><button class="g" onclick="files('log')">รีเฟรช</button></div><div id="fl-log"></div></div>
</section>

<!-- ================= BACKUP ================= -->
<section class="tab" id="t-bk">
 <div class="card"><h3>สำรองข้อมูลจากกล่อง ECU</h3>
  <div class="msg" style="color:var(--tx)">อ่านตารางข้อมูลทุกตาราง (0x00–0xFF) จากกล่องผ่าน K-Line แล้วเก็บลงการ์ดในโฟลเดอร์ /backup <b>อ่านอย่างเดียว ไม่เขียนอะไรลงกล่อง</b> ใช้เวลาประมาณ 1–2 นาที ระหว่างนี้หน้าเกจจะไม่อัปเดตค่า</div>
  <div class="msg">หมายเหตุ: นี่คือการสำรองตารางวินิจฉัย ยังไม่ใช่การดูดไฟล์แมพเต็มกล่อง (ต้องใช้โปรโตคอลโปรแกรมกล่องซึ่งยังไม่ได้ทดสอบ)</div>
  <div class="prog"><i id="bkP"></i></div>
  <div class="row"><button id="bkB">เริ่มสำรอง</button><a class="btn g" id="bkDl" style="display:none">ดาวน์โหลดไฟล์ล่าสุด</a></div>
  <div class="msg" id="bkM"></div></div>
 <div class="card"><h3>ไฟล์สำรองในการ์ด</h3><div class="row"><button class="g" onclick="files('backup')">รีเฟรช</button></div><div id="fl-backup"></div></div>
</section>

<!-- ================= WRITE ================= -->
<section class="tab" id="t-wr">
 <div class="card warn"><h3>เขียนไฟล์ลง ECU — ล็อกไว้</h3>
  <div class="msg" style="color:var(--tx)">ปุ่มเขียนลงกล่องยังปิดอยู่จนกว่าจะทดสอบโปรโตคอลกับกล่องจริงบนชุดทดสอบผ่าน ถ้าเขียนผิดหรือไฟดับกลางทาง กล่องอาจเสียถาวร</div>
  <div class="msg">ตอนนี้เตรียมไฟล์ไว้ก่อนได้: อัปโหลดไฟล์จากมือถือเก็บในการ์ด (โฟลเดอร์ /ecu)</div></div>
 <div class="card"><h3>อัปโหลดไฟล์จากมือถือ</h3>
  <input type="file" id="upF"><div class="prog"><i id="upP"></i></div>
  <button id="upB">อัปโหลดเข้าการ์ด</button><div class="msg" id="upM"></div></div>
 <div class="card"><h3>ไฟล์ในโฟลเดอร์ /ecu</h3><div class="row"><button class="g" onclick="files('ecu')">รีเฟรช</button></div><div id="fl-ecu"></div></div>
</section>

<!-- ================= GAUGE ================= -->
<section class="tab" id="t-g">
 <div class="card"><h3>ข้อมูลเกจ</h3><div class="kv" id="info"></div></div>
 <div class="card"><h3>เปลี่ยนโลโก้ตอนเปิดเครื่อง</h3>
  <input type="file" id="img" accept="image/*"><br>
  <select id="fit"><option value="contain">พอดีจอ (เห็นทั้งรูป)</option><option value="cover">เต็มจอ (ตัดขอบ)</option></select>
  <input type="color" id="bg" value="#0b1119"> สีพื้นหลัง
  <canvas id="cv" width="320" height="240" style="max-width:320px;margin:8px 0;border:1px solid var(--ln)"></canvas>
  <button id="lgU">บันทึกโลโก้</button><button class="r" id="lgD">ลบโลโก้</button><div class="msg" id="lgM"></div></div>
 <div class="card"><h3>อัปเดตเฟิร์มแวร์เกจ</h3>
  <div class="msg">ใช้ไฟล์ที่ลงท้ายด้วย -ota.bin (ili9341 หรือ st7789 ให้ตรงกับที่ใช้อยู่)</div>
  <input type="file" id="fwF" accept=".bin"><div class="prog"><i id="fwP"></i></div>
  <button id="fwB">อัปโหลดเฟิร์มแวร์</button><div class="msg" id="fwM"></div></div>
</section>
</main>

<nav>
 <a href="#" data-t="live" class="on"><i>📈</i>ดาต้าสด</a>
 <a href="#" data-t="rec"><i>⏺</i>อัดไฟล์</a>
 <a href="#" data-t="bk"><i>💾</i>สำรอง</a>
 <a href="#" data-t="wr"><i>✏️</i>เขียนไฟล์</a>
 <a href="#" data-t="g"><i>⚙️</i>เกจ</a>
</nav>

<script>
var $=function(i){return document.getElementById(i)};
var P=[ // key, name, unit, decimals, max for the bar
 ['rpm','รอบเครื่อง','rpm',0,12000,1],['spd','ความเร็ว','km/h',0,160],
 ['ect','อุณหภูมิเครื่อง','°C',0,130],['iat','อุณหภูมิอากาศ','°C',0,80],
 ['tps','ลิ้นเร่ง TPS','%',1,100],['tpsV','แรงดัน TPS','V',2,5],
 ['map','แรงดันไอดี MAP','kPa',0,110],['bat','แบตเตอรี่','V',2,16],
 ['inj','ระยะฉีดน้ำมัน','ms',2,15],['ign','องศาจุดระเบิด','°',1,50],
 ['o2','เซนเซอร์ O2','V',3,1],['stft','ชดเชยระยะสั้น','%',1,25],
 ['ltft','ชดเชยระยะยาว','%',1,25]];
var HN=600,H={},MN={},MX={},sel='rpm',paused=false,last=null,cnt=0;
P.forEach(function(p){H[p[0]]=[]});
// ---- cards
var cards=$('cards');
P.forEach(function(p){var d=document.createElement('div');d.className='v'+(p[5]?' big':'');d.id='c-'+p[0];
 d.innerHTML='<div class="n">'+p[1]+'</div><div class="x">--<small>'+p[2]+'</small></div><div class="mm"></div><div class="bar"></div>';
 d.onclick=function(){sel=p[0];selCard();drawChart()};cards.appendChild(d)});
function selCard(){P.forEach(function(p){$('c-'+p[0]).classList.toggle('sel',p[0]==sel)});
 var p=P.find(function(q){return q[0]==sel});$('chT').textContent='กราฟ: '+p[1]+' ('+p[2]+')'}
selCard();
function fmt(v,dec){return v==null?'--':Number(v).toFixed(dec)}
// ---- tabs
var tab='live';
document.querySelectorAll('nav a').forEach(function(a){a.onclick=function(e){e.preventDefault();tab=a.dataset.t;
 document.querySelectorAll('nav a').forEach(function(b){b.classList.toggle('on',b==a)});
 document.querySelectorAll('.tab').forEach(function(s){s.classList.toggle('on',s.id=='t-'+tab)});
 if(tab=='rec')files('log');if(tab=='bk')files('backup');if(tab=='wr')files('ecu');if(tab=='g')info();
 if(tab=='live')drawChart();}});
// ---- polling
function poll(){fetch('/api/live',{cache:'no-store'}).then(function(r){return r.json()}).then(function(j){
 last=j;cnt=0;onLive(j)}).catch(function(){cnt++;if(cnt>2){$('dot').className='dot';$('st').textContent='ขาดการเชื่อมต่อ'}})
 .finally(function(){setTimeout(poll,document.hidden?1500:250)})}
var LN={ok:'ต่อ ECU แล้ว',demo:'โหมดสาธิต',waking:'กำลังปลุก ECU',none:'ไม่พบ ECU'};
function onLive(j){
 $('dot').className='dot'+(j.link=='ok'?' ok':j.link=='demo'?' demo':'');
 $('st').innerHTML=(LN[j.link]||j.link)+(j.valid?' · '+j.hz+' Hz':'')+(j.log?' · <span style="color:var(--bad)">● REC</span>':'')+(j.bk.on?' · สำรอง '+j.bk.pct+'%':'');
 if(!paused&&j.valid){P.forEach(function(p){var k=p[0],v=j.d[k],c=$('c-'+k);
  if(v==null){c.classList.add('na');c.querySelector('.x').innerHTML='--<small>'+p[2]+'</small>';c.querySelector('.mm').textContent='รุ่นนี้ยังไม่รองรับ';return}
  c.classList.remove('na');
  if(MN[k]==null||v<MN[k])MN[k]=v;if(MX[k]==null||v>MX[k])MX[k]=v;
  c.querySelector('.x').innerHTML=fmt(v,p[3])+'<small>'+p[2]+'</small>';
  c.querySelector('.mm').textContent='ต่ำ '+fmt(MN[k],p[3])+'  สูง '+fmt(MX[k],p[3]);
  c.querySelector('.bar').style.width=Math.max(0,Math.min(100,Math.abs(v)/p[4]*100))+'%';
  var h=H[k];h.push(v);if(h.length>HN)h.shift()});
  if(tab=='live')drawChart();raw(j.raw);
  if(rec){rec.push([Date.now()-recT0].concat(P.map(function(p){return j.d[p[0]]==null?'':j.d[p[0]]})));$('phS').textContent='กำลังบันทึก '+rec.length+' แถว · '+((Date.now()-recT0)/1000).toFixed(0)+' วินาที'}}
 // record tab
 $('lgS').innerHTML=!j.sd?'<span style="color:var(--warn)">ไม่พบการ์ด SD</span>':j.log?'<span style="color:var(--bad)">● กำลังบันทึก</span> '+j.logName+' · '+j.rows+' แถว':'การ์ดพร้อม '+j.sdMB+' MB'+(j.sdMsg?' · '+j.sdMsg:'');
 $('lgB').textContent=j.log?'หยุดบันทึก':'เริ่มบันทึก';$('lgB').className=j.log?'r':'';
 // backup tab
 $('bkP').style.width=j.bk.pct+'%';$('bkB').disabled=j.bk.on;
 $('bkM').textContent=j.bk.on?'กำลังอ่านตาราง... '+j.bk.pct+'% (ได้ '+j.bk.ok+' ตาราง)':j.bk.msg;
 if(!j.bk.on&&j.bk.file&&j.bk.pct>0){$('bkDl').style.display='';$('bkDl').href='/api/dl?p='+encodeURIComponent(j.bk.file)}
 if(wasBk&&!j.bk.on)files('backup');wasBk=j.bk.on;
}
var wasBk=false;
// ---- chart
function drawChart(){var c=$('ch'),w=c.clientWidth*devicePixelRatio,h=170*devicePixelRatio;c.width=w;c.height=h;
 var x=c.getContext('2d'),d=H[sel],p=P.find(function(q){return q[0]==sel});x.clearRect(0,0,w,h);
 if(!d.length){x.fillStyle='#889eb6';x.font=14*devicePixelRatio+'px sans-serif';x.fillText('ยังไม่มีข้อมูล',10,30*devicePixelRatio);return}
 var lo=Math.min.apply(0,d),hi=Math.max.apply(0,d);if(hi-lo<1e-6){hi+=1;lo-=1}var pad=(hi-lo)*.1;lo-=pad;hi+=pad;
 x.strokeStyle='#22314d';x.lineWidth=1;for(var i=1;i<4;i++){var y=h*i/4;x.beginPath();x.moveTo(0,y);x.lineTo(w,y);x.stroke()}
 x.strokeStyle='#3cc8c0';x.lineWidth=2*devicePixelRatio;x.beginPath();
 var span=Math.max(d.length,120)-1;
 d.forEach(function(v,i){var X=w-(d.length-1-i)*w/span,Y=h-(v-lo)/(hi-lo)*h;i?x.lineTo(X,Y):x.moveTo(X,Y)});x.stroke();
 x.fillStyle='#889eb6';x.font=11*devicePixelRatio+'px sans-serif';
 x.fillText(fmt(hi,p[3]),4,12*devicePixelRatio);x.fillText(fmt(lo,p[3]),4,h-4*devicePixelRatio);
 x.fillStyle='#e8eff6';x.font='bold '+14*devicePixelRatio+'px sans-serif';var t=fmt(d[d.length-1],p[3])+' '+p[2];x.fillText(t,w-x.measureText(t).width-6,16*devicePixelRatio)}
$('pause').onclick=function(){paused=!paused;this.textContent=paused?'เล่นต่อ':'หยุดชั่วคราว'};
$('rst').onclick=function(){MN={};MX={}};
// ---- raw frame: 02 LEN 71 11 data... CS
var lastRaw='';
function raw(s){if(s==lastRaw)return;lastRaw=s;
 if(!s){$('rawF').textContent=last&&last.demo?'โหมดสาธิต ไม่มีข้อมูลดิบ':'--';$('rawT').innerHTML='';return}
 $('rawF').textContent=s.match(/../g).join(' ');var b=s.match(/../g).slice(4,-1),o='<tr><th>ไบต์</th><th>HEX</th><th>DEC</th><th>ไบต์</th><th>HEX</th><th>DEC</th></tr>';
 for(var i=0;i<b.length;i+=2){o+='<tr>';for(var k=i;k<i+2;k++)o+=k<b.length?'<td>D'+k+'</td><td>'+b[k]+'</td><td>'+parseInt(b[k],16)+'</td>':'<td></td><td></td><td></td>';o+='</tr>'}
 $('rawT').innerHTML=o}
// ---- DTC
function dtc(past){$('dM').textContent='กำลังอ่าน...';$('dL').innerHTML='';
 fetch('/api/dtc?past='+(past?1:0)).then(function(r){return r.ok?r.json():r.text().then(function(t){throw t})}).then(function(j){
  $('dL').innerHTML=j.codes.map(function(c){return '<span>'+c+'</span>'}).join('');
  $('dM').textContent=j.n<0?'อ่านไม่ได้: '+j.msg:j.n==0?'ไม่มีรหัสเสีย'+(past?' (อดีต)':''):'พบ '+j.n+' รหัส'+(past?' (อดีต)':'')+(j.msg?' · '+j.msg:'')})
 .catch(function(e){$('dM').textContent=typeof e=='string'?e:'ส่งคำสั่งไม่สำเร็จ'})}
$('dR').onclick=function(){dtc(0)};$('dP').onclick=function(){dtc(1)};
$('dC').onclick=function(){if(!confirm('ล้างรหัสเสียในกล่อง ECU?'))return;post('/api/dtc/clear').then(function(t){$('dM').textContent=t;$('dL').innerHTML=''})};
function post(u){return fetch(u,{method:'POST'}).then(function(r){return r.text()}).catch(function(){return 'ส่งคำสั่งไม่สำเร็จ'})}
// ---- SD logging
$('lgB').onclick=function(){var on=!(last&&last.log);post('/api/log?on='+(on?1:0)).then(function(t){$('lgS').textContent=t;setTimeout(function(){files('log')},800)})};
// ---- phone logging
var rec=null,recT0=0,recData=null;
$('phB').onclick=function(){if(rec){recData=rec;rec=null;this.textContent='เริ่มบันทึก';this.className='';$('phD').disabled=false;$('phS').textContent='หยุดแล้ว '+recData.length+' แถว';return}
 rec=[];recT0=Date.now();this.textContent='หยุดบันทึก';this.className='r';$('phD').disabled=true};
$('phD').onclick=function(){if(!recData)return;var csv='ms,'+P.map(function(p){return p[0]}).join(',')+'\n'+recData.map(function(r){return r.join(',')}).join('\n');
 var d=new Date(),n='phone_'+d.getFullYear()+('0'+(d.getMonth()+1)).slice(-2)+('0'+d.getDate()).slice(-2)+'_'+('0'+d.getHours()).slice(-2)+('0'+d.getMinutes()).slice(-2)+'.csv';
 save(new Blob([csv],{type:'text/csv'}),n)};
function save(blob,name){var a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(a.href);a.remove()},2000)}
// ---- file lists
function kb(n){return n>=1048576?(n/1048576).toFixed(1)+' MB':n>=1024?(n/1024).toFixed(1)+' KB':n+' B'}
function files(d){var el=$('fl-'+d);el.innerHTML='<div class="msg">กำลังโหลด...</div>';
 fetch('/api/files?d='+d,{cache:'no-store'}).then(function(r){return r.json()}).then(function(j){
  if(!j.sd){el.innerHTML='<div class="msg">ไม่พบการ์ด SD</div>';return}
  if(!j.files.length){el.innerHTML='<div class="msg">ยังไม่มีไฟล์ · ว่าง '+j.freeMB+' MB</div>';return}
  j.files.sort(function(a,b){return a.name<b.name?1:-1});
  el.innerHTML=j.files.map(function(f){var p=encodeURIComponent(f.path);
   return '<div class="f"><span>'+f.name+'<br><small>'+kb(f.size)+'</small></span>'+
   (d=='ecu'?'<button disabled title="ล็อกอยู่">🔒 เขียน ECU</button>':'')+
   '<a class="btn g" href="/api/dl?p='+p+'" download="'+f.name+'">⬇</a><button class="r" data-p="'+f.path+'">🗑</button></div>'}).join('')+'<div class="msg">ว่าง '+j.freeMB+' MB</div>';
  el.querySelectorAll('button.r').forEach(function(b){b.onclick=function(){if(!confirm('ลบ '+b.dataset.p+' ?'))return;
   post('/api/del?p='+encodeURIComponent(b.dataset.p)).then(function(t){files(d)})}})})
 .catch(function(){el.innerHTML='<div class="msg">โหลดรายการไม่สำเร็จ</div>'})}
// ---- backup
$('bkB').onclick=function(){if(!confirm('เริ่มอ่านตารางจาก ECU? (อ่านอย่างเดียว)'))return;post('/api/backup').then(function(t){$('bkM').textContent=t})};
// ---- uploads with progress
function upload(url,field,file,bar,msg,done){var fd=new FormData();fd.append(field,file,file.name);var x=new XMLHttpRequest();
 x.upload.onprogress=function(e){if(e.lengthComputable)$(bar).style.width=(e.loaded/e.total*100)+'%'};
 x.onload=function(){$(msg).textContent=x.responseText;if(done)done(x.status==200)};x.onerror=function(){$(msg).textContent='ส่งไม่สำเร็จ'};
 $(msg).textContent='กำลังส่ง...';$(bar).style.width='0';x.open('POST',url);x.send(fd)}
$('upB').onclick=function(){var f=$('upF').files[0];if(!f){$('upM').textContent='เลือกไฟล์ก่อน';return}
 upload('/api/upload','f',f,'upP','upM',function(){files('ecu')})};
$('fwB').onclick=function(){var f=$('fwF').files[0];if(!f){$('fwM').textContent='เลือกไฟล์ก่อน';return}
 if(!/ota\.bin$/i.test(f.name)&&!confirm('ชื่อไฟล์ไม่ได้ลงท้าย -ota.bin ส่งต่อไหม?'))return;upload('/update','fw',f,'fwP','fwM')};
// ---- gauge info
function info(){var j=last||{};var up=j.up||0;
 $('info').innerHTML='<b>เฟิร์มแวร์</b><span>'+(j.fw||'-')+'</span><b>รุ่นรถ</b><span>'+(j.model||'ยังไม่เลือก')+'</span><b>รหัสกล่อง</b><span>'+(j.id||'ยังไม่ได้อ่าน')+'</span>'+
 '<b>การ์ด SD</b><span>'+(j.sd?j.sdMB+' MB':'ไม่พบ')+'</span><b>โลโก้</b><span>'+(j.logo?'มีแล้ว':'ยังไม่มี')+'</span><b>เปิดมาแล้ว</b><span>'+Math.floor(up/3600)+' ชม. '+Math.floor(up%3600/60)+' นาที</span>'}
// ---- logo (resized on the phone to 320x240 RGB565)
var cv=$('cv'),cx=cv.getContext('2d'),im=null;
function dl(){cx.fillStyle=$('bg').value;cx.fillRect(0,0,320,240);if(!im)return;
 var s=$('fit').value=='cover'?Math.max(320/im.width,240/im.height):Math.min(320/im.width,240/im.height),w=im.width*s,h=im.height*s;cx.drawImage(im,(320-w)/2,(240-h)/2,w,h)}
$('img').onchange=function(e){var r=new FileReader();r.onload=function(){im=new Image();im.onload=dl;im.src=r.result};r.readAsDataURL(e.target.files[0])};
$('fit').onchange=dl;$('bg').oninput=dl;dl();
$('lgU').onclick=function(){if(!im){$('lgM').textContent='เลือกรูปก่อน';return}
 var d=cx.getImageData(0,0,320,240).data,b=new Uint8Array(320*240*2);
 for(var i=0,j=0;i<d.length;i+=4,j+=2){var v=((d[i]&248)<<8)|((d[i+1]&252)<<3)|(d[i+2]>>3);b[j]=v&255;b[j+1]=v>>8}
 var fd=new FormData();fd.append('logo',new Blob([b]),'logo.raw');$('lgM').textContent='กำลังส่ง...';
 fetch('/logo',{method:'POST',body:fd}).then(function(r){return r.text()}).then(function(t){$('lgM').textContent=t}).catch(function(){$('lgM').textContent='ส่งไม่สำเร็จ'})};
$('lgD').onclick=function(){if(confirm('ลบโลโก้?'))post('/logo/delete').then(function(t){$('lgM').textContent=t})};
poll();
</script></body></html>)HTML";
