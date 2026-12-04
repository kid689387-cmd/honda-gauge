// WATshop app: DASH / DYNO (and shared helpers for tune.js).
// Talks to the gauge at the same origin (/api/live, /api/dtc, ...).
var $=function(i){return document.getElementById(i)};
var A=window.Android||null;
function esc(s){return String(s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function ls(k,v){try{if(v===undefined){var s=localStorage.getItem(k);return s?JSON.parse(s):null}localStorage.setItem(k,JSON.stringify(v))}catch(e){return null}}
function fmt(v,dec){return v==null||isNaN(v)?'--':Number(v).toFixed(dec)}
function kb(n){return n>=1048576?(n/1048576).toFixed(1)+' MB':n>=1024?(n/1024).toFixed(1)+' KB':n+' B'}
function heat(t){t=Math.max(0,Math.min(1,t));var h=(1-t)*210;return 'hsl('+h+',85%,'+(52+8*Math.sin(t*3.14))+'%)'}
function near(ax,v){var b=0,bd=1e18;for(var i=0;i<ax.length;i++){var d=Math.abs(ax[i]-v);if(d<bd){bd=d;b=i}}return b}
function post(u){return fetch(u,{method:'POST'}).then(function(r){return r.text()}).catch(function(){return 'ส่งคำสั่งไม่สำเร็จ (ยังไม่ได้ต่อเกจ?)'})}
function listFiles(d){return fetch('/api/files?d='+d,{cache:'no-store'}).then(function(r){return r.json()})}
function hist(m){var h=ls('hist')||[];h.unshift({t:Date.now(),m:m});ls('hist',h.slice(0,200))}   // shared with the gauge page
function stamp(){var d=new Date(),z=function(n){return('0'+n).slice(-2)};return d.getFullYear()+z(d.getMonth()+1)+z(d.getDate())+'_'+z(d.getHours())+z(d.getMinutes())}
function save(blob,name){
 if(A&&A.saveFile){var r=new FileReader();r.onload=function(){A.saveFile(name,blob.type||'application/octet-stream',String(r.result).split(',')[1]||'')};r.readAsDataURL(blob);return}
 var a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(a.href);a.remove()},2000)}

var tab='dash',last=null,fails=0;

// ================================================================ tabs / menu
function showTab(t){tab=t;ls('tab',t);
 document.querySelectorAll('nav a').forEach(function(a){a.classList.toggle('on',a.dataset.t==t)});
 document.querySelectorAll('.tab').forEach(function(s){s.classList.toggle('on',s.id=='t-'+t)});
 $('main').classList.toggle('wide',t=='tune');window.scrollTo(0,0);
 if(t=='dash')drawDash();if(t=='dyno'){runsView();drawDyno()}if(t=='tune'&&window.tuneShow)tuneShow()}
function modalOpen(){return document.querySelector('.modal.on')}
// Android back button: close a sheet, else go back to DASH, else leave the app
window.appBack=function(){var m=modalOpen();if(m){m.classList.remove('on');return true}
 if(tab!='dash'){showTab('dash');return true}return false};

// ================================================================ polling
var LN={ok:'ต่อ ECU แล้ว',demo:'โหมดสาธิต',waking:'กำลังปลุก ECU',none:'ไม่พบ ECU'};
var aCfg=Object.assign({src:'wb',a0:10,a5:20,div:1.5},ls('afrCfg')||{});   // set on the gauge page (AFR LOG)
function wbAfr(j){if(j.wb==null)return null;var v=j.wb/1000*aCfg.div;if(v<0.05)return null;return aCfg.a0+(aCfg.a5-aCfg.a0)*v/5}
// The gauge answers web requests in the same loop that reads the ECU and draws
// its screen, so every request costs it time. Ask only as often as the page needs.
function pollMs(){if(document.hidden)return 2000;if(dy.st==2)return 50;if(dy.st==1)return 100;
 return tab=='dash'?220:tab=='dyno'?300:(window.T&&T.live&&T.cur&&T.cur.k=='table'&&$('tEd').style.display!='none')?400:1000}
function poll(){var ctl=window.AbortController?new AbortController():null,to=setTimeout(function(){if(ctl)ctl.abort()},2500);
 fetch('/api/live',{cache:'no-store',signal:ctl?ctl.signal:undefined}).then(function(r){return r.json()}).then(onLive)
 .catch(function(){fails++;if(fails>1)offline()})
 .finally(function(){clearTimeout(to);setTimeout(poll,pollMs())})}
function offline(){last=null;$('dot').className='dot';
 var n=A&&A.net?A.net():'';
 $('st').textContent=n=='connecting'?'กำลังต่อ WiFi เกจ...':n=='fail'?'ไม่ได้ต่อเกจ · แตะ ☰':'ขาดการเชื่อมต่อเกจ';
 if(tab=='dash')drawDash()}
function onLive(j){last=j;fails=0;
 if(j.valid){var a=wbAfr(j);if(a!=null)j.d.afr=a}
 $('dot').className='dot'+(j.link=='ok'?' ok':j.link=='demo'?' demo':'');
 $('st').innerHTML=(LN[j.link]||j.link)+(j.valid?' · '+j.hz+' Hz':'')+(dy.st==2?' · <span style="color:var(--bad)">● DYNO</span>':'');
 if(tab=='dash')dashLive(j);
 dynoFeed(j);if(tab=='dyno')dynoLive(j);
 if(window.tuneLive)tuneLive(j)}

// ================================================================ DASH
var C=Object.assign({max:12000,red:9500,shift:9000},ls('dashCfg')||{});
var TL=[['ect','ECT','°C',0,function(v){return v>=105}],['tps','TPS','%',1],['map','MAP','kPa',0],['iat','IAT','°C',0,function(v){return v>=60}],
 ['bat','BAT','V',1,function(v){return v<11.8||v>15.2}],['afr','AFR','',1],['inj','INJ','ms',2],['ign','IGN','°',1]];
var PK={r:0,s:0};
function buildDash(){var h='';TL.forEach(function(t){h+='<div class="tile" id="d-'+t[0]+'"><div class="n">'+t[1]+'</div><div class="x">--<small>'+t[2]+'</small></div></div>'});$('tiles').innerHTML=h;
 var s='';for(var i=0;i<10;i++)s+='<i></i>';$('shift').innerHTML=s;
 $('cMax').value=C.max;$('cRed').value=C.red;$('cShift').value=C.shift;
 ['cMax','cRed','cShift'].forEach(function(id){$(id).onchange=function(){var v=parseFloat(this.value);if(isNaN(v))return;
  C[{cMax:'max',cRed:'red',cShift:'shift'}[id]]=v;C.max=Math.max(2000,C.max);ls('dashCfg',C);drawDash()}});
 $('spdSrc').onchange=function(){post('/api/spdsrc?v='+this.value)};
 $('pkRst').onclick=function(){PK={r:0,s:0};peakView()}}
function speedOf(j){return j.spd!=null?j.spd:j.d&&j.d.spd}
function peakView(){$('pkR').textContent='สูงสุด '+(PK.r?PK.r:'--')+' rpm';$('pkS').textContent=(PK.s?PK.s:'--')+' km/h'}
function dashLive(j){var d=j.valid?j.d:{};
 TL.forEach(function(t){var el=$('d-'+t[0]),k=t[0],v=d[k],u=t[2],nm=t[1];
  if(k=='afr'&&v==null&&d.o2!=null){v=d.o2;u='V';nm='O2'}
  el.querySelector('.n').textContent=nm;
  el.classList.toggle('na',v==null);el.classList.toggle('hot',v!=null&&!!t[4]&&t[4](v));
  el.querySelector('.x').innerHTML=fmt(v,k=='afr'&&u=='V'?3:t[3])+'<small>'+u+'</small>'});
 if(j.valid){PK.r=Math.max(PK.r,d.rpm||0);PK.s=Math.max(PK.s,speedOf(j)||0);peakView()}
 if(document.activeElement!==$('spdSrc')&&j.spdSrc!=null)$('spdSrc').value=j.spdSrc;
 shiftView(d.rpm);drawDash()}
function shiftView(rpm){var L=$('shift').children,n=rpm==null?0:Math.round((rpm-(C.shift-3000))/3000*10),on=rpm!=null&&rpm>=C.shift;
 for(var i=0;i<10;i++){var c=i<4?'#38e07b':i<7?'#ffb020':'#ff3348';if(on)c='#ff3348';L[i].style.background=on||i<n?c:'#111b2c';L[i].style.boxShadow=on||i<n?'0 0 8px '+c:'none'}
 $('shift').classList.toggle('flash',on)}
function drawDash(){var c=$('dg'),dp=devicePixelRatio||1,land=innerWidth>innerHeight&&innerWidth>=640,H=land?Math.max(200,Math.min(300,innerHeight-150)):300;
 c.style.height=H+'px';var w=c.clientWidth*dp,h=H*dp;if(!w)return;c.width=w;c.height=h;
 var x=c.getContext('2d'),j=last,d=j&&j.valid?j.d:{},rpm=d.rpm,spd=j&&j.valid?speedOf(j):null;
 var cx=w/2,cy=h*0.55,R=Math.min(w*0.43,h*0.47),a0=Math.PI*0.75,a1=Math.PI*2.25,sp=a1-a0;
 var t=rpm==null?0:Math.max(0,Math.min(1,rpm/C.max)),rz=Math.min(1,C.red/C.max);
 function arc(r,s,e){x.beginPath();x.arc(cx,cy,r,s,e);x.stroke()}
 x.lineWidth=R*0.13;x.strokeStyle='#0d1729';arc(R,a0,a1);
 x.strokeStyle='rgba(255,51,72,.28)';arc(R,a0+sp*rz,a1);
 var N=72;for(var i=0;i<N;i++){var f=i/N;if(f>=t)break;var s=a0+sp*f,e=s+sp/N*0.72,red=f>=rz;
  x.strokeStyle=red?'#ff3348':'hsl('+(200-f*12)+',100%,'+(52+f*10)+'%)';x.shadowColor=x.strokeStyle;x.shadowBlur=R*0.08;arc(R,s,e)}
 x.shadowBlur=0;
 x.fillStyle='#7d93b2';x.textAlign='center';x.textBaseline='middle';x.font='700 '+R*0.11+'px system-ui';
 x.strokeStyle='#2c4a73';x.lineWidth=dp*2;
 for(var k=0;k<=C.max+1;k+=1000){var an=a0+sp*k/C.max,co=Math.cos(an),si=Math.sin(an);
  x.beginPath();x.moveTo(cx+co*R*0.8,cy+si*R*0.8);x.lineTo(cx+co*R*0.88,cy+si*R*0.88);x.stroke();
  x.fillStyle=k>=C.red?'#ff3348':'#7d93b2';x.fillText(k/1000,cx+co*R*0.68,cy+si*R*0.68)}
 // needle tip marker
 if(rpm!=null){var an2=a0+sp*t;x.fillStyle='#fff';x.shadowColor='#8fdcff';x.shadowBlur=R*0.1;x.beginPath();x.arc(cx+Math.cos(an2)*R,cy+Math.sin(an2)*R,R*0.06,0,7);x.fill();x.shadowBlur=0}
 x.fillStyle=rpm!=null&&rpm>=C.red?'#ff3348':'#e9f3ff';x.font='800 '+R*0.36+'px system-ui';
 x.fillText(rpm==null?'----':Math.round(rpm),cx,cy-R*0.08);
 x.fillStyle='#27b4ff';x.font='800 '+R*0.1+'px system-ui';x.fillText('RPM',cx,cy+R*0.17);
 x.fillStyle='#e9f3ff';x.font='800 '+R*0.26+'px system-ui';x.fillText(spd==null?'--':Math.round(spd),cx,cy+R*0.5);
 x.fillStyle='#7d93b2';x.font='700 '+R*0.09+'px system-ui';x.fillText('KM/H',cx,cy+R*0.7)}
// ---- DTC
function dtc(past){$('dM').textContent='กำลังอ่าน...';$('dL').innerHTML='';
 fetch('/api/dtc?past='+(past?1:0)).then(function(r){return r.ok?r.json():r.text().then(function(t){throw t})}).then(function(j){
  $('dL').innerHTML=j.codes.map(function(c){return '<span>'+esc(c)+'</span>'}).join('');
  hist('อ่านรหัสปัญหา'+(past?' (อดีต)':'')+': '+(j.n<0?'ไม่สำเร็จ':j.n+' รหัส '+j.codes.join(' ')));
  $('dM').textContent=j.n<0?'อ่านไม่ได้: '+j.msg:j.n==0?'ไม่มีรหัสเสีย'+(past?' (อดีต)':''):'พบ '+j.n+' รหัส'+(past?' (อดีต)':'')+(j.msg?' · '+j.msg:'')+' · ดูคำอธิบายบนจอเกจ'})
 .catch(function(e){$('dM').textContent=typeof e=='string'?e:'ส่งคำสั่งไม่สำเร็จ (ยังไม่ได้ต่อเกจ?)'})}

// ================================================================ DYNO
// Road dyno from engine-speed acceleration in one gear:
//  wheel speed v = rpm * k (k from ECU/GPS speed ÷ rpm during the pull)
//  P = m·a·v + ½·ρ·CdA·v³ + Crr·m·g·v ,  torque (crank-equivalent) = P / ω_engine
var Y=Object.assign({kg:160,rot:5,cda:0.6,crr:0.015,src:'ecu',tps:90,rmin:3000,win:0.5},ls('dynoCfg')||{});
var dy={st:0,mode:'',buf:[],lastT:0,peak:0,below:0,cur:null};
var runs=ls('dynoRuns')||[],RC=['#27b4ff','#ff3348','#38e07b'],cache={};
function dyState(cls,txt){var e=$('dyState');e.className=cls;e.textContent=txt}
function buildDyno(){var F={yKg:'kg',yRot:'rot',yCda:'cda',yCrr:'crr',ySrc:'src',yTpsS:'tps',yRmin:'rmin',yWin:'win'};
 Object.keys(F).forEach(function(id){var k=F[id];$(id).value=Y[k];$(id).onchange=function(){var v=k=='src'?this.value:parseFloat(this.value);
  if(k!='src'&&(isNaN(v)||v<0))return;if(k=='win')v=Math.max(0.2,Math.min(2,v));Y[k]=v;ls('dynoCfg',Y);cache={};runsView();drawDyno()}});
 $('yArm').onclick=function(){if(dy.st==1||dy.st==2){if(dy.st==2)finish();else{dy.st=0;armBtns();dyState('','ยกเลิกแล้ว')}return}
  if(!last){dyState('','ยังไม่ได้ต่อเกจ');return}dy.mode='auto';dy.st=1;armBtns();
  dyState('arm','พร้อม · รอ TPS ≥ '+Y.tps+'% และรอบ ≥ '+Y.rmin)};
 $('yMan').onclick=function(){if(dy.st==2){finish();return}if(!last){dyState('','ยังไม่ได้ต่อเกจ');return}
  dy.mode='man';dy.st=2;dy.buf=[];dy.peak=0;armBtns();dyState('rec','● กำลังบันทึก กดอีกครั้งเพื่อหยุด')};
 $('yDemo').onclick=function(){addRun(demoRun(),'รอบทดลอง')};
 var c=$('yc');function cur(e){var r=c.getBoundingClientRect();dy.cur=(e.clientX-r.left)/r.width;drawDyno()}
 c.addEventListener('pointerdown',function(e){c.setPointerCapture(e.pointerId);cur(e)});
 c.addEventListener('pointermove',function(e){if(e.buttons||e.pointerType=='touch')cur(e)});
 $('pfClr').onclick=function(){post('/api/perf/clear')}}
function armBtns(){$('yArm').textContent=dy.st==1?'ยกเลิก ARM':dy.st==2&&dy.mode=='auto'?'■ หยุด':'ARM (อัตโนมัติ)';$('yArm').className=dy.st==1?'g':dy.st==2&&dy.mode=='auto'?'r':'';
 $('yMan').textContent=dy.st==2&&dy.mode=='man'?'■ หยุดบันทึก':'● บันทึกเอง';$('yMan').className=dy.st==2&&dy.mode=='man'?'r':'g';$('yMan').disabled=dy.st==1||(dy.st==2&&dy.mode=='auto')}
function dynoFeed(j){if(!(dy.st==1||dy.st==2)||!j.valid)return;
 var t=Date.now()-(j.age||0);if(Math.abs(t-dy.lastT)<4)return;dy.lastT=t;   // same ECU frame polled twice
 var d=j.d,row=[t,d.rpm,d.spd,j.gps&&j.gps.fix?j.gps.kmh:null,d.tps,d.iat];
 if(dy.st==1){if(d.tps>=Y.tps&&d.rpm>=Y.rmin){dy.st=2;dy.buf=[];dy.peak=0;dy.below=0;armBtns()}else return}
 dy.buf.push(row);dy.peak=Math.max(dy.peak,d.rpm||0);var el=t-dy.buf[0][0];
 dyState('rec','● บันทึก '+dy.buf.length+' จุด · '+(el/1000).toFixed(1)+' s · '+d.rpm+' rpm');
 if(dy.mode=='auto'){dy.below=d.tps<Y.tps-15?dy.below+1:0;if(dy.below>=2||d.rpm<dy.peak-800||el>30000)finish()}
 else if(el>60000)finish()}
function finish(){var s=dy.buf;dy.st=0;armBtns();if(!s.length){dyState('','ไม่มีข้อมูล');return}addRun(s)}
function addRun(s,name){var r=compute(s,Y);if(r.err){dyState('',r.err);return}
 var run={id:Date.now(),name:name||('รอบ '+stamp().slice(4).replace('_',' ')),s:s,show:true};
 runs.unshift(run);var sh=runs.filter(function(q){return q.show});for(var i=3;i<sh.length;i++)sh[i].show=false;
 runs=runs.slice(0,15);storeRuns();
 dyState('done','✓ '+fmt(r.hp,1)+' hp @ '+r.hpR+' · '+fmt(r.tq,1)+' N·m @ '+r.tqR);hist('DYNO: '+fmt(r.hp,1)+' hp @ '+r.hpR+' rpm');
 dy.cur=null;runsView();drawDyno()}
function storeRuns(){if(ls('dynoRuns',runs)===null){runs=runs.slice(0,6);ls('dynoRuns',runs)}}   // storage full: keep fewer
function compute(s,cfg){
 s=s.filter(function(r){return r[1]!=null}).slice().sort(function(a,b){return a[0]-b[0]});
 if(s.length<4)return {err:'ข้อมูลน้อยเกินไป'};
 var pk=0,mn=0;s.forEach(function(r,i){if(r[1]>s[pk][1])pk=i});s=s.slice(0,pk+1);s.forEach(function(r,i){if(r[1]<s[mn][1])mn=i});s=s.slice(mn);
 if(s.length<8)return {err:'ข้อมูลน้อยเกินไป ('+s.length+' จุด) บิดให้นานขึ้น หรือใช้เกียร์สูงขึ้น'};
 var r0=s[0][1],r1=s[s.length-1][1];if(r1-r0<1500)return {err:'ช่วงรอบแคบเกินไป ('+r0+'-'+r1+' rpm)'};
 var si=cfg.src=='gps'?3:2,rat=[];s.forEach(function(r){if(r[si]!=null&&r[si]>8&&r[1]>1000)rat.push(r[si]/r[1])});
 if(rat.length<3)return {err:'ไม่มีข้อมูลความเร็วจาก '+(cfg.src=='gps'?'GPS':'ECU')+' (ลองเปลี่ยนในตั้งค่าไดโน)'};
 rat.sort(function(a,b){return a-b});var k=rat[rat.length>>1];
 var hw=cfg.win*500,m=cfg.kg*(1+cfg.rot/100),pts=[],ia=0,ic=0;
 for(var i=0;i<s.length;i++){var ti=s[i][0],n=0,sx=0,sy=0,sxx=0,sxy=0;
  if(s[i][5]!=null){ia+=s[i][5];ic++}
  for(var q=0;q<s.length;q++){var dt=s[q][0]-ti;if(dt<-hw||dt>hw)continue;n++;sx+=dt;sy+=s[q][1];sxx+=dt*dt;sxy+=dt*s[q][1]}
  if(n<3)continue;var den=n*sxx-sx*sx;if(!den)continue;
  var sl=(n*sxy-sx*sy)/den,rs=(sy-sl*sx)/n,dr=sl*1000;   // rpm at ti, rpm/s
  if(rs<500)continue;var v=rs*k/3.6,a=dr*k/3.6;
  var P=m*a*v+0.6*cfg.cda*v*v*v+cfg.crr*cfg.kg*9.81*v;
  pts.push([rs,P/745.7,P/(rs*2*Math.PI/60)])}
 var B={};pts.forEach(function(p){var b=Math.round(p[0]/100)*100;B[b]=B[b]||[0,0,0];B[b][0]+=p[1];B[b][1]+=p[2];B[b][2]++});
 var cu=Object.keys(B).map(Number).sort(function(a,b){return a-b}).map(function(b){return [b,B[b][0]/B[b][2],B[b][1]/B[b][2]]});
 cu=cu.map(function(p,i){var a=cu[Math.max(0,i-1)],b=cu[Math.min(cu.length-1,i+1)];return [p[0],(a[1]+2*p[1]+b[1])/4,(a[2]+2*p[2]+b[2])/4]});
 if(cu.length<4)return {err:'คำนวณกราฟไม่ได้'};
 var hp=-1,hpR=0,tq=-1,tqR=0;cu.forEach(function(p){if(p[1]>hp){hp=p[1];hpR=p[0]}if(p[2]>tq){tq=p[2];tqR=p[0]}});
 return {k:k,cu:cu,hp:hp,hpR:hpR,tq:tq,tqR:tqR,dur:(s[s.length-1][0]-s[0][0])/1000,r0:r0,r1:r1,iat:ic?ia/ic:null,n:s.length}}
function res(run){var key=run.id;if(!cache[key])cache[key]=compute(run.s,Y);return cache[key]}
function shown(){return runs.filter(function(r){return r.show&&!res(r).err})}
function runsView(){var sh=shown();
 $('yRuns').innerHTML=runs.length?runs.map(function(r,i){var q=res(r),ci=sh.indexOf(r);
  return '<div class="rn"><input type="checkbox" data-i="'+i+'"'+(r.show?' checked':'')+'><i class="sw" style="background:'+(ci>=0?RC[ci]:'#1d3a62')+'"></i><span>'+esc(r.name)+
   '<small>'+(q.err?esc(q.err):fmt(q.hp,1)+' hp @ '+q.hpR+' · '+fmt(q.tq,1)+' N·m @ '+q.tqR+' · '+q.r0+'-'+q.r1+' rpm · '+fmt(q.dur,1)+' s'+(q.iat!=null?' · IAT '+fmt(q.iat,0)+'°C':''))+'</small></span>'+
   '<button class="g" data-r="'+i+'">✎</button><button class="g" data-c="'+i+'">CSV</button><button class="g" data-d="'+i+'">🗑</button></div>'}).join(''):'<div class="msg">ยังไม่มีรอบ · กด "รอบทดลอง" เพื่อดูตัวอย่างกราฟ</div>';
 $('yRuns').querySelectorAll('input').forEach(function(b){b.onchange=function(){var r=runs[+b.dataset.i];
  if(b.checked&&shown().length>=3){b.checked=false;alert('ซ้อนกราฟได้สูงสุด 3 รอบ');return}r.show=b.checked;storeRuns();runsView();drawDyno()}});
 $('yRuns').querySelectorAll('[data-r]').forEach(function(b){b.onclick=function(){var r=runs[+b.dataset.r],n=prompt('ชื่อรอบ (เช่น ก่อนจูน / หลังจูน)',r.name);if(n){r.name=n.slice(0,40);storeRuns();runsView();drawDyno()}}});
 $('yRuns').querySelectorAll('[data-d]').forEach(function(b){b.onclick=function(){var r=runs[+b.dataset.d];if(!confirm('ลบ "'+r.name+'"?'))return;runs.splice(+b.dataset.d,1);storeRuns();runsView();drawDyno()}});
 $('yRuns').querySelectorAll('[data-c]').forEach(function(b){b.onclick=function(){var r=runs[+b.dataset.c],q=res(r),t0=r.s[0][0];
  var csv='# '+r.name+' | kg '+Y.kg+' rot% '+Y.rot+' CdA '+Y.cda+' Crr '+Y.crr+' speed '+Y.src+'\nms,rpm,spd_ecu,spd_gps,tps,iat\n'+
   r.s.map(function(x){return [x[0]-t0].concat(x.slice(1).map(function(v){return v==null?'':v})).join(',')}).join('\n');
  if(!q.err)csv+='\n\nrpm,hp,torque_Nm\n'+q.cu.map(function(p){return p[0]+','+p[1].toFixed(2)+','+p[2].toFixed(2)}).join('\n');
  save(new Blob([csv],{type:'text/csv'}),'dyno_'+stamp()+'.csv')}})}
function drawDyno(){var c=$('yc'),dp=devicePixelRatio||1,w=c.clientWidth*dp,h=300*dp;if(!w)return;c.width=w;c.height=h;
 var x=c.getContext('2d'),sh=shown(),L=44*dp,Rr=w-44*dp,T=26*dp,Bt=h-30*dp;
 x.font=11*dp+'px system-ui';x.textBaseline='middle';
 if(!sh.length){x.fillStyle='#7d93b2';x.textAlign='center';x.fillText('ยังไม่มีกราฟ',w/2,h/2);$('dyRead').textContent='';return}
 var lo=1e9,hi=0,mh=0,mt=0;sh.forEach(function(r){var q=res(r);lo=Math.min(lo,q.cu[0][0]);hi=Math.max(hi,q.cu[q.cu.length-1][0]);
  q.cu.forEach(function(p){mh=Math.max(mh,p[1]);mt=Math.max(mt,p[2])})});
 lo=Math.floor(lo/1000)*1000;hi=Math.ceil(hi/1000)*1000;if(hi<=lo)hi=lo+1000;
 var stH=mh>20?5:mh>8?2:1,stT=mt>20?5:mt>8?2:1;mh=Math.ceil(mh*1.1/stH)*stH||1;mt=Math.ceil(mt*1.1/stT)*stT||1;
 function X(r){return L+(r-lo)/(hi-lo)*(Rr-L)}function YH(v){return Bt-Math.max(0,v)/mh*(Bt-T)}function YT(v){return Bt-Math.max(0,v)/mt*(Bt-T)}
 x.strokeStyle='#14233d';x.lineWidth=dp;x.fillStyle='#7d93b2';
 for(var r=lo;r<=hi;r+=1000){x.beginPath();x.moveTo(X(r),T);x.lineTo(X(r),Bt);x.stroke();x.textAlign='center';x.fillText(r/1000+'k',X(r),Bt+12*dp)}
 for(var v=0;v<=mh;v+=stH){x.beginPath();x.moveTo(L,YH(v));x.lineTo(Rr,YH(v));x.stroke();x.textAlign='right';x.fillStyle='#8fdcff';x.fillText(v,L-5*dp,YH(v))}
 x.textAlign='left';x.fillStyle='#ffb020';for(var v2=0;v2<=mt;v2+=stT)x.fillText(v2,Rr+5*dp,YT(v2));
 x.fillStyle='#8fdcff';x.fillText('hp',L-30*dp,T-16*dp);x.fillStyle='#ffb020';x.fillText('N·m',Rr+2*dp,T-16*dp);
 sh.forEach(function(run,i){var q=res(run);x.strokeStyle=RC[i];x.shadowColor=RC[i];x.lineWidth=2.5*dp;x.shadowBlur=6*dp;x.setLineDash([]);
  x.beginPath();q.cu.forEach(function(p,k){k?x.lineTo(X(p[0]),YH(p[1])):x.moveTo(X(p[0]),YH(p[1]))});x.stroke();
  x.lineWidth=1.8*dp;x.setLineDash([7*dp,5*dp]);x.beginPath();q.cu.forEach(function(p,k){k?x.lineTo(X(p[0]),YT(p[2])):x.moveTo(X(p[0]),YT(p[2]))});x.stroke()});
 x.setLineDash([]);x.shadowBlur=0;
 if(dy.cur!=null){var cr=lo+Math.max(0,Math.min(1,(dy.cur*w-L)/(Rr-L)))*(hi-lo);cr=Math.round(cr/50)*50;
  x.strokeStyle='#fff';x.lineWidth=dp;x.beginPath();x.moveTo(X(cr),T);x.lineTo(X(cr),Bt);x.stroke();
  $('dyRead').innerHTML=cr+' rpm · '+sh.map(function(run,i){var q=res(run),p=interp(q.cu,cr);return '<span style="color:'+RC[i]+'">'+esc(run.name)+': '+(p?p[0].toFixed(1)+' hp '+p[1].toFixed(1)+' N·m':'--')+'</span>'}).join(' · ')}
 else $('dyRead').innerHTML=sh.map(function(run,i){var q=res(run);return '<span style="color:'+RC[i]+'">■ '+esc(run.name)+' '+fmt(q.hp,1)+' hp / '+fmt(q.tq,1)+' N·m</span>'}).join('<br>')}
function interp(cu,r){if(r<cu[0][0]||r>cu[cu.length-1][0])return null;for(var i=1;i<cu.length;i++)if(cu[i][0]>=r){var a=cu[i-1],b=cu[i],f=(r-a[0])/((b[0]-a[0])||1);return [a[1]+(b[1]-a[1])*f,a[2]+(b[2]-a[2])*f]}return [cu[cu.length-1][1],cu[cu.length-1][2]]}
var PN=['0-60','0-100','201 m','402 m'],PS=['หยุดรถให้นิ่ง','พร้อม ออกตัวได้','กำลังจับเวลา','เสร็จแล้ว'];
function sec(ms){return ms?(ms/1000).toFixed(2)+' s':'--'}
function dynoLive(j){var d=j.valid?j.d:{};$('yRpm').textContent=fmt(d.rpm,0);$('ySpd').textContent=fmt(speedOf(j),0);$('yTps').textContent=fmt(d.tps,0);
 if(j.perf){var p=j.perf;$('perfT').innerHTML=PN.map(function(n,i){return '<tr><td>'+n+'</td><td>'+sec(p.res[i])+'</td><td>'+sec(p.best[i])+'</td><td>'+(p.trap[i]?p.trap[i]+' km/h':'')+'</td></tr>'}).join('');
  $('perfS').textContent=PS[p.st]+(p.st==2?' '+(p.el/1000).toFixed(1)+' s · '+p.m+' m':'')+' · '+(p.gps?'ใช้ GPS':'ใช้ความเร็ว ECU')}}
// a made-up pull so the graph can be tried without riding
function demoRun(){var s=[],t=Date.now(),rpm=3600,k=0.0105,m=Y.kg*(1+Y.rot/100);
 while(rpm<9700&&s.length<400){var tq=9.6*(1-Math.pow((rpm-6800)/5600,2)),P=tq*rpm*2*Math.PI/60*0.88,v=rpm*k/3.6;
  var a=(P-0.6*Y.cda*v*v*v-Y.crr*Y.kg*9.81*v)/(m*v),dt=80+Math.round(Math.random()*12);
  s.push([t,Math.round(rpm+(Math.random()-0.5)*40),Math.round(rpm*k),null,100,33]);rpm+=a*3.6/k*dt/1000;t+=dt}
 return s}

// ================================================================ start
function startApp(){buildDash();buildDyno();armBtns();peakView();
 document.querySelectorAll('nav a').forEach(function(a){a.onclick=function(e){e.preventDefault();showTab(a.dataset.t)}});
 $('dR').onclick=function(){dtc(0)};$('dP').onclick=function(){dtc(1)};
 $('dC').onclick=function(){if(!confirm('ล้างรหัสเสียในกล่อง ECU?'))return;post('/api/dtc/clear').then(function(t){hist('ล้างรหัสปัญหา: '+t);$('dM').textContent=t;$('dL').innerHTML=''})};
 $('menuB').onclick=function(){$('mInfo').textContent='แอพ '+(A&&A.version?A.version():'')+(last?' · เฟิร์มแวร์เกจ '+last.fw:'');$('mM').classList.add('on')};
 $('mX').onclick=function(){$('mM').classList.remove('on')};
 $('mGauge').onclick=function(){$('mM').classList.remove('on');if(!last){alert('ต้องต่อ WiFi เกจก่อน');return}location.href='/'};
 $('mRe').onclick=function(){$('mM').classList.remove('on');if(A&&A.reconnect)A.reconnect();$('st').textContent='กำลังต่อ WiFi เกจ...'};
 $('mWifi').onclick=function(){if(A&&A.wifiSettings)A.wifiSettings()};
 var rt;window.addEventListener('resize',function(){clearTimeout(rt);rt=setTimeout(function(){drawDash();drawDyno()},150)});
 var t=ls('tab');showTab(t=='dyno'||t=='tune'?t:'dash');poll()}
