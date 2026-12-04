// TunerPro-style menu for the app's tune editor:
//  File: open / save / save as / compare bin / revert all / XDF info
//  Edit: undo / redo / multiply / smooth / fill / copy-paste as text
//  View: value / raw / hex / compare / difference / %; 2D graph; 3D
//  Tools: hex editor, find differences, checksum
T.view='val';T.redo=[];T.cmp=null;T.cmpName='';
function iOpen(t,h){$('iT').textContent=t;$('iB').innerHTML=h;$('iM').classList.add('on')}
function iClose(){$('iM').classList.remove('on')}
$('iX').onclick=iClose;
function refBin(){return T.cmp||T.orig}
function refName(){return T.cmp?T.cmpName:'ค่าเดิม'}
function redraw(){if(T.cur&&T.cur.k=='table')drawMap();else if(T.cur)drawOne()}

// ---- undo / redo (every edit in tune.js goes through snap or T.undo.push)
var _snap=snap;snap=function(o){T.redo=[];_snap(o)};
function undo(){var u=T.undo.pop();if(!u)return;T.redo.push({lo:u.lo,d:T.bin.slice(u.lo,u.lo+u.d.length)});T.bin.set(u.d,u.lo);redraw()}
function redo(){var u=T.redo.pop();if(!u)return;T.undo.push({lo:u.lo,d:T.bin.slice(u.lo,u.lo+u.d.length)});T.bin.set(u.d,u.lo);redraw()}
$('tUndo').onclick=undo;
function rawSnap(lo,hi){T.redo=[];T.undo.push({lo:lo,d:T.bin.slice(lo,hi)});if(T.undo.length>40)T.undo.shift()}

// ---- table view modes and compare marks
var VN={val:'ค่าจริง',raw:'ค่าดิบ (dec)',hex:'ค่าดิบ (hex)',cmp:'ค่าไฟล์เทียบ',diff:'ผลต่าง',pct:'ผลต่าง %'};
var _drawMap=drawMap;
drawMap=function(){_drawMap();var o=T.cur;if(!o||o.k!='table')return;var z=o.ax.z,e=z.e,n=e.bits/8,R=refBin(),dec=Math.min(4,z.dec);
 document.querySelectorAll('#tMap td').forEach(function(td){var i=+td.dataset.i,r=i/o.cols|0,c=i%o.cols,a=elAddr(e,r,c),dif=false;
  if(T.cmp){for(var q=0;q<n;q++)if(T.bin[a+q]!=T.cmp[a+q])dif=true;td.classList.toggle('d',dif)}
  if(T.view=='val')return;var v=cellVal(o,r,c),cv=cellVal(o,r,c,R),t;
  if(T.view=='raw')t=rdRaw(T.bin,a,e);
  else if(T.view=='hex'){var rv=rdRaw(T.bin,a,Object.assign({},e,{signed:false}));t=isNaN(rv)?'?':('0000000'+rv.toString(16).toUpperCase()).slice(-n*2)}
  else if(T.view=='cmp')t=fmt(cv,dec);
  else if(T.view=='diff'){var d=v-cv;t=Math.abs(d)<1e-9?'·':(d>0?'+':'')+fmt(d,dec)}
  else if(T.view=='pct'){var p=cv?(v-cv)/Math.abs(cv)*100:NaN;t=Math.abs(v-cv)<1e-9?'·':isNaN(p)?'?':(p>0?'+':'')+p.toFixed(1)}
  td.textContent=t});
 if(T.view!='val'||T.cmp)$('tMeta').textContent+=' · มุมมอง: '+VN[T.view]+(/cmp|diff|pct/.test(T.view)||T.cmp?' (เทียบ '+refName()+')':'')};

// ---- compare bin
$('tCmpF').onchange=function(){var f=this.files[0];if(!f)return;f.arrayBuffer().then(function(b){setCmp(b,f.name)})};
function setCmp(b,name){if(binErr(b,name)){alert(binErr(b,name));return}T.cmp=new Uint8Array(b);T.cmpName=name;
 var m=T.bin&&T.cmp.length!=T.bin.length?' (ขนาดไม่เท่ากัน '+kb(T.cmp.length)+' / '+kb(T.bin.length)+')':'';
 $('tMsg').textContent='ไฟล์เทียบ: '+name+m+' · ช่องที่ต่างจะมีมุมสีส้ม';redraw()}

// ---- edit tools on the selection
function selIds(){if(!T.cur||T.cur.k!='table'){alert('เปิดตารางก่อน');return null}if(!T.sel.size){alert('เลือกช่องในตารางก่อน');return null}return [...T.sel]}
function opMul(){var ids=selIds();if(!ids)return;var k=prompt('คูณช่องที่เลือกด้วย (เช่น 1.05 = เพิ่ม 5%)','1.05');k=parseFloat(k);if(isNaN(k))return;
 var o=T.cur;snap(o);ids.forEach(function(i){setCell(o,i,cellVal(o,i/o.cols|0,i%o.cols)*k)});drawMap()}
function opFill(){var ids=selIds();if(!ids)return;var k=prompt('ใส่ค่าเดียวกันทุกช่องที่เลือก','');k=parseFloat(k);if(isNaN(k))return;
 var o=T.cur;snap(o);ids.forEach(function(i){setCell(o,i,k)});drawMap()}
// smooth: each selected cell becomes the average of itself and its neighbours (3x3), using the values before the pass
function opSmooth(){var ids=selIds();if(!ids)return;var o=T.cur,v=tblVals(o,T.bin);snap(o);
 ids.forEach(function(i){var r=i/o.cols|0,c=i%o.cols,s=0,n=0;for(var dr=-1;dr<=1;dr++)for(var dc=-1;dc<=1;dc++){var rr=r+dr,cc=c+dc;if(rr<0||cc<0||rr>=o.rows||cc>=o.cols)continue;var w=dr||dc?1:2;s+=v[rr*o.cols+cc]*w;n+=w}
  setCell(o,i,s/n)});drawMap()}
function opRevertTbl(){var o=T.cur;if(!o||o.k!='table')return;if(!confirm('คืนค่าเดิมทั้งตาราง "'+o.title+'"?'))return;snap(o);var z=o.ax.z.e;
 for(var r=0;r<o.rows;r++)for(var c=0;c<o.cols;c++){var a=elAddr(z,r,c);for(var q=0;q<z.bits/8;q++)T.bin[a+q]=T.orig[a+q]}drawMap()}
function opFromCmp(){var ids=selIds();if(!ids)return;if(!T.cmp){alert('ยังไม่ได้เปิดไฟล์เทียบ');return}var o=T.cur,z=o.ax.z.e;snap(o);
 ids.forEach(function(i){var a=elAddr(z,i/o.cols|0,i%o.cols);for(var q=0;q<z.bits/8;q++)T.bin[a+q]=T.cmp[a+q]});drawMap()}
function opRevertAll(){if(!changed()){alert('ไฟล์ยังไม่ได้แก้');return}if(!confirm('คืนค่าเดิมทั้งไฟล์? (ย้อนได้ด้วย ↶)'))return;rawSnap(0,T.bin.length);T.bin.set(T.orig);redraw()}
// copy / paste as text (tab or comma separated, works with spreadsheets)
function opCopyText(){var o=T.cur;if(!o||o.k!='table')return;var dec=Math.min(4,o.ax.z.dec),L=['\t'+o.x.map(function(v){return axFmt(v,o.ax.x)}).join('\t')];
 for(var r=0;r<o.rows;r++){var l=[axFmt(o.y[r],o.ax.y)];for(var c=0;c<o.cols;c++)l.push(fmt(cellVal(o,r,c),dec));L.push(l.join('\t'))}
 iOpen('คัดลอกตารางเป็นข้อความ','<div class="msg">กดค้างในกล่องแล้วเลือก "คัดลอก" (แถวแรก = แกน X, คอลัมน์แรก = แกน Y)</div><textarea rows="12" readonly id="xT">'+esc(L.join('\n'))+'</textarea><button id="xSel">เลือกทั้งหมด</button>');
 $('xSel').onclick=function(){$('xT').select();try{document.execCommand('copy');$('xSel').textContent='คัดลอกแล้ว'}catch(e){}}}
function opPasteText(){var o=T.cur;if(!o||o.k!='table')return;
 iOpen('วางค่าจากข้อความ','<div class="msg">วางตัวเลขเป็นแถว คั่นด้วย Tab / จุลภาค / เว้นวรรค · ถ้ามีหัวแกนติดมา (แบบที่คัดลอกจากเมนู) จะตัดออกให้ · วางเริ่มที่ช่องซ้ายบนที่เลือก หรือ (0,0)</div><textarea rows="10" id="xT"></textarea><label><input type="checkbox" id="xHd"> ข้อความมีหัวแกน (แถวแรก/คอลัมน์แรก)</label><br><button id="xGo">วาง</button><div class="msg" id="xM"></div>');
 $('xGo').onclick=function(){var rows=$('xT').value.trim().split(/\r?\n/).map(function(l){return l.trim().split(/[\t,; ]+/).map(Number)});
  if($('xHd').checked)rows=rows.slice(1).map(function(r){return r.slice(1)});
  var r0=0,c0=0;if(T.sel.size){r0=1e9;c0=1e9;T.sel.forEach(function(i){r0=Math.min(r0,i/o.cols|0);c0=Math.min(c0,i%o.cols)})}
  snap(o);var n=0;rows.forEach(function(row,dr){row.forEach(function(v,dc){var r=r0+dr,c=c0+dc;if(!isNaN(v)&&r<o.rows&&c<o.cols){setCell(o,r*o.cols+c,v);n++}})});
  drawMap();$('xM').textContent='วางแล้ว '+n+' ช่อง';if(n)setTimeout(iClose,600)}}

// ---- 2D graph: one line per row across the X axis (or per column)
var g2={byRow:true};
function graph2(){var o=T.cur;if(!o||o.k!='table'){alert('เปิดตารางก่อน');return}
 iOpen('กราฟ 2D · '+o.title,'<div class="row"><button class="g" id="gR">เส้นละแถว (แกน X)</button><button class="g" id="gC">เส้นละคอลัมน์ (แกน Y)</button></div><canvas id="g2c" height="320" style="background:#03060b;margin-top:8px"></canvas><div class="msg">สีน้ำเงิน→แดง = แถว/คอลัมน์แรก→สุดท้าย · เส้นประ = '+esc(refName())+'</div>');
 $('gR').onclick=function(){g2.byRow=true;draw2()};$('gC').onclick=function(){g2.byRow=false;draw2()};setTimeout(draw2,30)}
function draw2(){var o=T.cur,c=$('g2c');if(!c)return;var dp=devicePixelRatio||1,w=c.clientWidth*dp,h=320*dp;c.width=w;c.height=h;var x=c.getContext('2d');
 $('gR').className=g2.byRow?'on':'g';$('gC').className=g2.byRow?'g':'on';
 var v=tblVals(o,T.bin),rv=tblVals(o,refBin()),lo=Infinity,hi=-Infinity;v.concat(rv).forEach(function(a){if(!isNaN(a)){lo=Math.min(lo,a);hi=Math.max(hi,a)}});if(hi==lo)hi=lo+1;
 var nl=g2.byRow?o.rows:o.cols,np=g2.byRow?o.cols:o.rows,ax=g2.byRow?o.x:o.y,L=40*dp,R=w-10*dp,Tp=10*dp,B=h-24*dp;
 function X(k){return L+(np>1?k/(np-1):0.5)*(R-L)}function Y(a){return B-(a-lo)/(hi-lo)*(B-Tp)}
 x.strokeStyle='#14233d';x.fillStyle='#7d93b2';x.font=10*dp+'px system-ui';x.textAlign='right';x.textBaseline='middle';
 for(var g=0;g<=4;g++){var gv=lo+(hi-lo)*g/4;x.beginPath();x.moveTo(L,Y(gv));x.lineTo(R,Y(gv));x.stroke();x.fillText(fmt(gv,Math.min(2,o.ax.z.dec)),L-4*dp,Y(gv))}
 x.textAlign='center';var st=Math.ceil(np/8);for(var k=0;k<np;k+=st)x.fillText(axFmt(ax[k],g2.byRow?o.ax.x:o.ax.y),X(k),B+12*dp);
 for(var l=0;l<nl;l++){var col='hsl('+(210-210*(nl>1?l/(nl-1):0))+',90%,60%)';
  [[rv,true],[v,false]].forEach(function(s){x.strokeStyle=col;x.lineWidth=(s[1]?1:2)*dp;x.setLineDash(s[1]?[4*dp,4*dp]:[]);x.globalAlpha=s[1]?0.45:1;x.beginPath();
   for(var k=0;k<np;k++){var i=g2.byRow?l*o.cols+k:k*o.cols+l;k?x.lineTo(X(k),Y(s[0][i])):x.moveTo(X(k),Y(s[0][i]))}x.stroke()})}
 x.setLineDash([]);x.globalAlpha=1}

// ---- hex editor
var hx={a:0,hl:-1};
function hexEd(addr){if(!T.bin)return;if(addr==null)addr=T.cur&&T.cur.k=='table'?T.cur.ax.z.e.addr:T.cur&&T.cur.e?T.cur.e.addr:0;hx.hl=addr;hx.a=Math.max(0,(addr>>4<<4)-64);
 iOpen('Hex editor','<div class="row"><input type="text" id="hA" placeholder="0x1A40" style="width:120px;font-family:ui-monospace,monospace"><button class="g" id="hG">ไป</button><button class="g" id="hP">‹ ก่อนหน้า</button><button class="g" id="hN">ถัดไป ›</button></div>'+
  '<div class="msg">แตะไบต์เพื่อแก้ · <span style="color:#7dffb0">เขียว</span> = แก้จากค่าเดิม'+(T.cmp?' · <span style="color:#ff9a2a">ส้ม</span> = ต่างจาก '+esc(T.cmpName):'')+'</div><div class="hx" id="hV"></div>');
 $('hG').onclick=function(){var v=parseInt(($('hA').value||'').replace(/^0x/i,''),16);if(!isNaN(v)){hx.hl=v;hx.a=Math.max(0,(v>>4<<4)-64);hexDraw()}};
 $('hP').onclick=function(){hx.a=Math.max(0,hx.a-512);hexDraw()};$('hN').onclick=function(){if(hx.a+512<T.bin.length)hx.a+=512;hexDraw()};
 $('hV').onclick=function(e){var s=e.target.closest('span[data-a]');if(!s)return;var a=+s.dataset.a,cur=('0'+T.bin[a].toString(16).toUpperCase()).slice(-2);
  var v=prompt('ไบต์ที่ '+hex(a)+' (ค่าเดิม '+('0'+T.orig[a].toString(16).toUpperCase()).slice(-2)+') ใส่ค่าใหม่เป็น hex',cur);if(v==null)return;v=parseInt(v,16);if(isNaN(v)||v<0||v>255)return;
  rawSnap(a,a+1);T.bin[a]=v;hx.hl=a;hexDraw();redraw()};hexDraw()}
function hexDraw(){var b=T.bin,h='',end=Math.min(b.length,hx.a+512);$('hA').value=hex(hx.hl>=0?hx.hl:hx.a);
 for(var a=hx.a;a<end;a+=16){h+='<div><span class="a">'+('00000'+a.toString(16).toUpperCase()).slice(-6)+'</span>';
  for(var k=0;k<16&&a+k<end;k++){var p=a+k,cl=(b[p]!=T.orig[p]?'c ':'')+(T.cmp&&b[p]!=T.cmp[p]?'d ':'')+(p==hx.hl?'h':'');h+='<span data-a="'+p+'" class="'+cl+'">'+('0'+b[p].toString(16).toUpperCase()).slice(-2)+'</span>'}h+='</div>'}
 $('hV').innerHTML=h}

// ---- find differences (bytes + which parameters touch them)
function diffRanges(a,b){var r=[],n=Math.min(a.length,b.length),s=-1;for(var i=0;i<=n;i++){var d=i<n&&a[i]!=b[i];
  if(d&&s<0)s=i;else if(!d&&s>=0){if(r.length&&s-r[r.length-1][1]<=4)r[r.length-1][1]=i;else r.push([s,i]);s=-1}}return r}
function objRange(o){if(o.k=='table'){var z=o.ax.z.e,a=elAddr(z,0,0),b=elAddr(z,o.rows-1,o.cols-1)+z.bits/8;return [[Math.min(a,b),Math.max(a,b)]]}
 if(o.e)return [[o.e.addr,o.e.addr+o.e.bits/8]];if(o.en)return o.en.map(function(p){return [p.addr,p.addr+Math.max(1,p.size||hexBytes(p.patch).length)]});return []}
function findDiff(){if(!T.bin)return;var R=refBin(),rs=diffRanges(T.bin,R),tot=rs.reduce(function(s,r){return s+r[1]-r[0]},0);
 var objs=[];(T.xdf?T.xdf.objs:[]).forEach(function(o,i){if(objRange(o).some(function(q){for(var a=q[0];a<q[1]&&a<R.length;a++)if(T.bin[a]!=R[a])return true;return false}))objs.push(i)});
 var h='<div class="msg" style="color:var(--tx)">เทียบ '+esc(T.binName)+' กับ '+esc(refName())+(T.bin.length!=R.length?' · ขนาดไม่เท่ากัน':'')+' · ต่างกัน '+tot+' ไบต์ '+rs.length+' ช่วง</div>';
 h+='<div class="mg"><b>รายการที่ต่าง ('+objs.length+')</b>'+(objs.length?objs.map(function(i){var o=T.xdf.objs[i];return '<div class="it" data-o="'+i+'"><span class="ic">'+KI[o.k]+'</span><span class="t">'+esc(o.title)+'</span></div>'}).join(''):'<div class="msg">ไม่มี</div>')+'</div>';
 var cov=function(a){return (T.xdf?T.xdf.objs:[]).some(function(o){return objRange(o).some(function(q){return a>=q[0]&&a<q[1]})})};
 h+='<div class="mg"><b>ช่วงไบต์ที่ต่าง'+(rs.length>200?' (200 ช่วงแรก)':'')+'</b>'+rs.slice(0,200).map(function(r){return '<div class="it" data-a="'+r[0]+'"><span class="ic">⌗</span><span class="t">'+hex(r[0])+' – '+hex(r[1]-1)+'<small>'+(r[1]-r[0])+' ไบต์'+(cov(r[0])?'':' · ไม่อยู่ในรายการ XDF')+'</small></span></div>'}).join('')+'</div>';
 iOpen('ค้นหาความต่าง',h);
 $('iB').onclick=function(e){var it=e.target.closest('.it');if(!it)return;if(it.dataset.o!=null){iClose();openObj(+it.dataset.o)}else if(it.dataset.a!=null)hexEd(+it.dataset.a)}}

// ---- checksum (sum of bytes/words over a range must equal a target; fixed by changing one value)
var CK=Object.assign({t:'s8',lo:'0x0',hi:'',tg:'0x0',at:''},ls('ckCfg')||{});
function ckCalc(c){var b=T.bin,lo=parseInt(c.lo,16)||0,hi=c.hi?parseInt(c.hi,16)+1:b.length,w=c.t!='s8',s=0;hi=Math.min(hi,b.length);
 if(!w){for(var i=lo;i<hi;i++)s=(s+b[i])&0xFF;return s}
 for(var i=lo;i+1<hi;i+=2)s=(s+(c.t=='s16b'?(b[i]<<8|b[i+1]):(b[i+1]<<8|b[i])))&0xFFFF;return s}
function ckOk(c){return c.at&&ckCalc(c)==((parseInt(c.tg,16)||0)&(c.t=='s8'?0xFF:0xFFFF))}
function ckFix(c){var at=parseInt(c.at,16),b=T.bin,w=c.t!='s8',m=w?0xFFFF:0xFF,tg=(parseInt(c.tg,16)||0)&m;if(isNaN(at)||at<0||at+(w?2:1)>b.length)return 'ตำแหน่งแก้ checksum ไม่ถูกต้อง';
 var cur=w?(c.t=='s16b'?(b[at]<<8|b[at+1]):(b[at+1]<<8|b[at])):b[at],s=ckCalc(c),nv=(cur+tg-s)&m;
 rawSnap(at,at+(w?2:1));if(w){if(c.t=='s16b'){b[at]=nv>>8;b[at+1]=nv&255}else{b[at]=nv&255;b[at+1]=nv>>8}}else b[at]=nv;redraw();return ''}
function checksum(){if(!T.bin)return;
 iOpen('Checksum','<div class="kv">'+
  '<b>วิธีคำนวณ</b><select id="kT"><option value="s8">ผลรวม 8 bit (ไบต์)</option><option value="s16b">ผลรวม 16 bit (BE)</option><option value="s16l">ผลรวม 16 bit (LE)</option></select>'+
  '<b>ช่วงเริ่ม (hex)</b><input type="text" id="kLo"><b>ช่วงจบ (hex)</b><input type="text" id="kHi" placeholder="ว่าง = ท้ายไฟล์ '+hex(T.bin.length-1)+'">'+
  '<b>ผลรวมที่ต้องได้</b><input type="text" id="kTg"><b>ตำแหน่งที่ใช้แก้</b><input type="text" id="kAt" placeholder="เช่น 0x1FFFA"></div>'+
  '<div class="msg" id="kR" style="color:var(--tx);font-size:15px"></div><div class="row"><button class="g" id="kC">คำนวณ</button><button id="kF">แก้ checksum</button></div>'+
  '<div class="msg">กล่อง Keihin ของ Honda ส่วนใหญ่ใช้ผลรวม 8 bit ทั้งไฟล์ = 0 และแก้ที่ไบต์ตำแหน่งหนึ่งท้ายรอม ซึ่งต่างกันแต่ละรุ่น ต้องรู้ตำแหน่งของกล่องรุ่นนั้นก่อน · ตั้งค่าแล้วตอนกดเซฟแอปจะเช็กให้ทุกครั้ง · ถ้าไม่แน่ใจอย่าแฟลช</div>');
 $('kT').value=CK.t;$('kLo').value=CK.lo;$('kHi').value=CK.hi;$('kTg').value=CK.tg;$('kAt').value=CK.at;
 function rd(){CK={t:$('kT').value,lo:$('kLo').value||'0x0',hi:$('kHi').value,tg:$('kTg').value||'0x0',at:$('kAt').value};ls('ckCfg',CK)}
 function show(){rd();var s=ckCalc(CK),m=CK.t=='s8'?2:4,tg=(parseInt(CK.tg,16)||0)&(CK.t=='s8'?0xFF:0xFFFF);
  $('kR').innerHTML='ผลรวมตอนนี้ <b>0x'+('000'+s.toString(16).toUpperCase()).slice(-m)+'</b> · ต้องได้ 0x'+('000'+tg.toString(16).toUpperCase()).slice(-m)+' → '+(s==tg?'<span style="color:var(--ok)">✓ ตรง</span>':'<span style="color:var(--bad)">✗ ไม่ตรง</span>')}
 ['kT','kLo','kHi','kTg','kAt'].forEach(function(id){$(id).onchange=show});$('kC').onclick=show;
 $('kF').onclick=function(){rd();if(!CK.at){alert('ใส่ตำแหน่งที่ใช้แก้ก่อน');return}if(!confirm('เขียนค่าแก้ checksum ที่ '+CK.at+'?'))return;var er=ckFix(CK);if(er)alert(er);show()};show()}
var _save=$('tSaveB').onclick;
$('tSaveB').onclick=function(){if(CK.at&&!ckOk(CK)&&changed()){if(confirm('Checksum ไม่ตรง (ตามที่ตั้งไว้ในเมนูจูน) แก้ให้ก่อนเซฟไหม?\nกด ยกเลิก = เซฟโดยไม่แก้')){var er=ckFix(CK);if(er)alert(er)}}_save()};

// ---- XDF info
function xdfInfo(){var X=T.xdf||emptyX(),c={table:0,const:0,flag:0,patch:0};X.objs.forEach(function(o){c[o.k]++});
 iOpen('ข้อมูลไฟล์','<div class="kv"><b>BIN</b><span>'+esc(T.binName||'-')+' · '+kb(T.bin?T.bin.length:0)+'</span><b>XDF</b><span>'+esc(T.xdfName||'ไม่มี')+'</span>'+
  '<b>ชื่อใน XDF</b><span>'+esc(X.title||'-')+'</span><b>ผู้ทำ</b><span>'+esc(X.author||'-')+'</span><b>Base offset</b><span>'+hex(X.base)+'</span>'+
  '<b>รายการ</b><span>ตาราง '+c.table+' · ค่าเดียว '+c.const+' · FLAG '+c.flag+' · แพตช์ '+c.patch+'</span><b>ไฟล์เทียบ</b><span>'+esc(T.cmpName||'ไม่มี')+'</span>'+
  '<b>แก้แล้ว</b><span>'+diffRanges(T.bin||new Uint8Array(),T.orig||new Uint8Array()).reduce(function(s,r){return s+r[1]-r[0]},0)+' ไบต์</span></div>'+(X.desc?'<div class="msg">'+esc(X.desc)+'</div>':''))}

// ---- the menu
function tmenu(){var t=T.cur&&T.cur.k=='table',vb=Object.keys(VN).map(function(k){return '<button class="'+(T.view==k?'on':'g')+'" data-v="'+k+'">'+VN[k]+'</button>'}).join('');
 $('tmB').innerHTML=
  '<div class="mg"><b>ไฟล์</b><button class="g" data-m="bin">เปิด BIN</button><button class="g" data-m="xdf">เปิด XDF</button><button class="g" data-m="sd">จากเกจ</button><button data-m="save">💾 บันทึก / บันทึกเป็น</button>'+
   '<button class="g" data-m="cmp">เปิดไฟล์เทียบ (Compare)</button>'+(T.cmp?'<button class="g" data-m="cmpx">ปิดไฟล์เทียบ</button>':'')+'<button class="g" data-m="revall">คืนค่าเดิมทั้งไฟล์</button><button class="g" data-m="exp">ส่งออก XDF</button><button class="g" data-m="info">ข้อมูลไฟล์ / XDF</button></div>'+
  '<div class="mg"><b>แก้ไข</b><button class="g" data-m="undo"'+(T.undo.length?'':' disabled')+'>↶ ย้อน</button><button class="g" data-m="redo"'+(T.redo.length?'':' disabled')+'>↷ ทำซ้ำ</button>'+
   (t?'<button class="g" data-m="mul">× คูณ</button><button class="g" data-m="fill">เติมค่า</button><button class="g" data-m="smooth">ปรับให้เรียบ</button><button class="g" data-m="fromcmp"'+(T.cmp?'':' disabled')+'>ใช้ค่าจากไฟล์เทียบ</button><button class="g" data-m="revtbl">คืนค่าเดิมทั้งตาราง</button><button class="g" data-m="ctext">คัดลอกเป็นข้อความ</button><button class="g" data-m="ptext">วางจากข้อความ</button>':'')+
   '<button class="g" data-m="add">+ เพิ่มรายการเอง</button></div>'+
  (t?'<div class="mg"><b>มุมมองตาราง</b>'+vb+'<br><button class="g" data-m="g2">กราฟ 2D</button><button class="g" data-m="g3">กราฟ 3D</button><button class="'+(T.fit?'on':'g')+'" data-m="fit">พอดีจอ</button></div>':'')+
  '<div class="mg"><b>เครื่องมือ</b><button class="g" data-m="hex">Hex editor</button><button class="g" data-m="diff">ค้นหาความต่าง</button><button class="g" data-m="ck">Checksum'+(CK.at?(ckOk(CK)?' ✓':' ✗'):'')+'</button><button class="g" data-m="list">รายการทั้งหมด</button></div>';
 $('tmM').classList.add('on')}
$('eMenu').onclick=tmenu;$('tmX').onclick=function(){$('tmM').classList.remove('on')};
$('tmB').onclick=function(e){var b=e.target.closest('button');if(!b||b.disabled)return;$('tmM').classList.remove('on');
 if(b.dataset.v){T.view=b.dataset.v;drawMap();return}
 var A={bin:function(){pick('tBinF')},xdf:function(){pick('tXdfF')},sd:gaugeFiles,save:function(){$('tSaveB').onclick()},cmp:function(){pick('tCmpF')},
  cmpx:function(){T.cmp=null;T.cmpName='';redraw()},revall:opRevertAll,exp:function(){$('eExp').onclick()},info:xdfInfo,undo:undo,redo:redo,mul:opMul,fill:opFill,smooth:opSmooth,
  fromcmp:opFromCmp,revtbl:opRevertTbl,ctext:opCopyText,ptext:opPasteText,add:function(){custForm(-1)},g2:graph2,g3:function(){$('t3dB').onclick()},fit:function(){$('tFit').onclick()},
  hex:function(){hexEd()},diff:findDiff,ck:checksum,list:function(){$('tTitle').onclick()}};
 if(A[b.dataset.m])A[b.dataset.m]()};
