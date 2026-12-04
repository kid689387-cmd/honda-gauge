// App-only additions to the tune editor (tune.js is shared with the gauge page):
//  - file bar inside the editor: open BIN / XDF, files from the gauge (/ecu, /rom)
//  - side list of parameters in landscape
//  - "+ add item by hand": tables / single values by address, no XDF needed
//  - export those items as a TunerPro .xdf
var CUST_CAT='เพิ่มเอง';
function hex(n){return '0x'+(n>>>0).toString(16).toUpperCase()}
function edOpen(){return $('tEd').style.display!='none'}
function emptyX(){return {title:'',author:'',desc:'',cats:{},objs:[],byId:{},base:0,defBits:8,defLsb:false,defSigned:false,defDec:2}}

// ---- hand-made items (kept in the phone, shared by every BIN)
function custDefs(){return ls('tuneCustom')||[]}
function custAxis(s,n,bits,eq,lsb){s=(s||'').trim();
 if(/^0x[0-9a-f]+$/i.test(s))return {e:{addr:parseInt(s,16),bits:bits,rows:1,cols:n,signed:false,lsb:lsb,colMajor:false,flt:false,major:0,minor:0},f:mkEq(eq),dec:0,units:'',n:n,labels:[],link:null};
 var l=s?s.split(/[,\s]+/).filter(Boolean):[];return {e:null,f:null,dec:0,units:'',n:n,labels:l,link:null}}
function custObj(d,i){var e={addr:d.addr,bits:d.bits,rows:d.k=='table'?d.rows:1,cols:d.k=='table'?d.cols:1,signed:!!d.signed,lsb:!!d.lsb,colMajor:false,flt:false,major:0,minor:0};
 if(d.k=='const')return {k:'const',id:'cu'+i,title:d.title,desc:'เพิ่มเอง · '+hex(d.addr),cats:[-9],e:e,f:mkEq(d.eq),dec:d.dec,units:d.units||'',custom:i};
 return {k:'table',id:'cu'+i,title:d.title,desc:'เพิ่มเอง · '+hex(d.addr),cats:[-9],custom:i,rows:d.rows,cols:d.cols,
  ax:{z:{e:e,f:mkEq(d.eq),dec:d.dec,units:d.units||'',n:0,labels:[],link:null},x:custAxis(d.xs,d.cols,d.ab,d.ae,!!d.lsb),y:custAxis(d.ys,d.rows,d.ab,d.ae,!!d.lsb)}}}
function mergeCustom(){var X=T.xdf;if(!X)return;X.objs=X.objs.filter(function(o){return o.custom==null});
 var L=custDefs();if(L.length)X.cats[-9]=CUST_CAT;else delete X.cats[-9];
 L.forEach(function(d,i){X.objs.push(custObj(d,i))})}

// ---- start without an XDF, keep custom items in the list
tuneReady=function(){$('tGo').disabled=!T.bin;$('tGo').textContent=T.xdf?'เริ่มจูน':'เริ่มจูน (ไม่มี XDF)'};
var _setXdf=setXdf;
setXdf=function(text,name){_setXdf(text,name);if(T.xdf){mergeCustom();if(edOpen())startEd()}};
var _setBin=setBin;
setBin=function(buf,name){if(edOpen()&&changed()&&!confirm('ค่าที่แก้ในไฟล์เดิมยังไม่ได้เซฟ เปิดไฟล์ใหม่ไหม?'))return;_setBin(buf,name);if(T.bin&&edOpen())startEd(T.idx)};
function startEd(keep){if(!T.xdf)T.xdf=emptyX();mergeCustom();$('tLoad').style.display='none';$('tEd').style.display='';
 var X=T.xdf,i=keep!=null&&keep>=0&&keep<X.objs.length?keep:X.objs.findIndex(function(o){return o.k=='table'&&o.rows>1&&o.cols>1});
 fileInfo();openObj(i<0?0:i)}
$('tGo').onclick=function(){if(!T.bin)return;startEd()};
var _openObj=openObj;
openObj=function(i){var X=T.xdf;
 if(!X.objs.length){T.cur=null;T.idx=-1;$('tTitle').textContent='ยังไม่มีรายการ';$('tTblTools').style.display='none';$('tOne').style.display='';$('tCust').style.display='none';
  $('tOne').innerHTML='<h3>ยังไม่มีรายการ</h3><div class="msg" style="color:var(--tx)">เปิดไฟล์ XDF หรือกด "+ เพิ่มรายการเอง" แล้วใส่ตำแหน่งตารางในไฟล์ BIN</div><button id="oAdd">+ เพิ่มรายการเอง</button>';
  $('oAdd').onclick=function(){custForm(-1)};sList();return}
 _openObj(i);$('tCust').style.display=T.cur&&T.cur.custom!=null?'':'none';sList()};
function fileInfo(){$('eFiles').textContent=(T.binName||'-')+' · '+(T.xdf&&T.xdfName?T.xdfName.replace(' (จำไว้ล่าสุด)',''):'ไม่มี XDF')}

// ---- file bar
function pick(id){var f=$(id);f.value='';f.click()}
$('eBin').onclick=function(){pick('tBinF')};$('eXdf').onclick=function(){pick('tXdfF')};
var _tBinF=$('tBinF').onchange;$('tBinF').onchange=function(){_tBinF.call(this);setTimeout(fileInfo,400)};
var _tXdfF=$('tXdfF').onchange;$('tXdfF').onchange=function(){var self=this;_tXdfF.call(self);setTimeout(function(){fileInfo();if(edOpen()&&$('tXdfM').textContent.charAt(0)=='✗')alert($('tXdfM').textContent)},500)};
function gaugeFiles(){$('gL').innerHTML='<div class="msg">กำลังโหลดรายชื่อไฟล์...</div>';$('gM').classList.add('on');
 Promise.all([listFiles('ecu').catch(function(){return null}),listFiles('rom').catch(function(){return null})]).then(function(r){
  if(!r[0]&&!r[1]){$('gL').innerHTML='<div class="msg">ยังไม่ได้ต่อเกจ</div>';return}
  var h='';[['ecu','/ecu (ไฟล์จูน)'],['rom','/rom (รอมที่ดูดจากกล่อง)']].forEach(function(d,k){var fs=r[k]&&r[k].files||[];
   h+='<div class="msg" style="color:var(--neon);margin-top:10px">'+d[1]+'</div>';
   h+=fs.length?fs.map(function(f){var x=/\.(xdf|xml)$/i.test(f.name);return '<div class="it" data-p="'+esc(f.path)+'" data-x="'+(x?1:0)+'"><span class="ic">'+(x?'▤':'▦')+'</span><span class="t">'+esc(f.name)+'<small>'+(x?'XDF':'BIN')+' · '+kb(f.size)+'</small></span></div>'}).join(''):'<div class="msg">ไม่มีไฟล์</div>'});
  $('gL').innerHTML=h})}
$('eSd').onclick=gaugeFiles;$('tSdB').onclick=gaugeFiles;$('gX').onclick=function(){$('gM').classList.remove('on')};
$('gL').onclick=function(e){var it=e.target.closest('.it');if(!it)return;var p=it.dataset.p,n=p.split('/').pop(),x=it.dataset.x=='1';
 $('gL').innerHTML='<div class="msg">กำลังโหลด '+esc(n)+'...</div>';
 fetchSd(p).then(function(b){$('gM').classList.remove('on');if(x)openXdf(b,n);else setBin(b,n);fileInfo()}).catch(function(er){$('gL').innerHTML='<div class="msg">✗ '+esc(er)+'</div>'})};

// ---- side list (landscape)
function sList(){if(!T.xdf)return;var q=($('sQ').value||'').toLowerCase(),h='';
 T.xdf.objs.forEach(function(o,i){if(q&&o.title.toLowerCase().indexOf(q)<0)return;
  var sub=o.k=='table'?o.cols+'×'+o.rows:o.k=='const'?'ค่าเดียว':o.k=='flag'?'FLAG':'แพตช์';if(o.custom!=null)sub+=' · เพิ่มเอง';
  h+='<div class="it'+(i==T.idx?' cur':'')+'" data-i="'+i+'"><span class="ic">'+KI[o.k]+'</span><span class="t">'+esc(o.title)+'<small>'+sub+'</small></span></div>'});
 $('sL').innerHTML=h||'<div class="msg" style="padding:8px">ไม่มีรายการ</div>';
 var c=$('sL').querySelector('.cur');if(c&&c.scrollIntoView&&$('tSide').offsetParent)c.scrollIntoView({block:'nearest'})}
$('sQ').oninput=sList;
$('sL').onclick=function(e){var it=e.target.closest('.it');if(it)openObj(+it.dataset.i)};

// ---- add / edit form
var cEd=-1;
function cVal(){var a=($('cA').value||'').trim();return {k:$('cK').value,title:($('cN').value||'').trim()||'รายการ '+(custDefs().length+1),
 addr:/^(0x)?[0-9a-f]+$/i.test(a)?parseInt(a.replace(/^0x/i,''),16):NaN,rows:Math.max(1,Math.min(64,parseInt($('cR').value)||1)),cols:Math.max(1,Math.min(64,parseInt($('cC').value)||1)),
 bits:+$('cB').value,lsb:$('cLsb').value=='1',signed:$('cS').checked,eq:($('cE').value||'X').trim(),dec:Math.max(0,Math.min(4,parseInt($('cD').value)||0)),units:$('cU').value.trim(),
 xs:$('cXs').value.trim(),ys:$('cYs').value.trim(),ab:+$('cAB').value,ae:($('cAE').value||'X').trim()}}
function custForm(i,pre){cEd=i;var d=i>=0?custDefs()[i]:Object.assign({k:'table',title:'',addr:NaN,rows:16,cols:16,bits:8,lsb:false,signed:false,eq:'X',dec:0,units:'',xs:'',ys:'',ab:16,ae:'X'},pre||{});
 $('cT').textContent=i>=0?'แก้รายการ':'เพิ่มรายการเอง';$('cDel').style.display=i>=0?'':'none';
 $('cN').value=d.title;$('cK').value=d.k;$('cA').value=isNaN(d.addr)?'':hex(d.addr);$('cR').value=d.rows;$('cC').value=d.cols;$('cB').value=d.bits;$('cLsb').value=d.lsb?'1':'0';$('cS').checked=!!d.signed;
 $('cE').value=d.eq;$('cD').value=d.dec;$('cU').value=d.units;$('cXs').value=d.xs;$('cYs').value=d.ys;$('cAB').value=d.ab||16;$('cAE').value=d.ae||'X';$('cM2').textContent='';
 cShow();cPrev();$('cM').classList.add('on')}
function cShow(){var t=$('cK').value=='table';document.querySelectorAll('#cM .ct').forEach(function(e){e.style.display=t?'':'none'})}
// preview the numbers at that address so you can see whether it looks like a map
function cPrev(){var d=cVal(),b=T.bin,P=$('cP');if(!b){P.textContent='ยังไม่ได้เปิดไฟล์ BIN';return}
 if(isNaN(d.addr)){P.textContent='ใส่ตำแหน่งเป็นเลขฐาน 16 เช่น 0x1A40 · ไฟล์นี้ยาว '+hex(b.length);return}
 var o=custObj(d,0),n=d.bits/8,end=d.addr+(d.k=='table'?d.rows*d.cols:1)*n;
 if(end>b.length){P.textContent='เกินขนาดไฟล์ ('+hex(b.length)+')';return}
 var f=mkEq(d.eq);if(f&&f.bad){P.textContent='สูตรไม่ถูกต้อง: '+d.eq;return}
 if(d.k=='const'){P.textContent='ค่า = '+fmt(toEng(f,rdRaw(b,d.addr,o.e)),d.dec)+' '+d.units;return}
 var X=T.xdf||emptyX(),keep=T.xdf;T.xdf=X;var xs=axisVals(o,'x'),ys=axisVals(o,'y');T.xdf=keep;
 var w=Math.min(d.cols,10),lines=['      '+xs.slice(0,w).map(function(v){return ('      '+fmt(v,0)).slice(-6)}).join('')+(d.cols>w?' …':'')];
 for(var r=0;r<Math.min(d.rows,8);r++){var l=('      '+fmt(ys[r],0)).slice(-6);for(var c=0;c<w;c++)l+=('      '+fmt(toEng(f,rdRaw(b,elAddr(o.ax.z.e,r,c),o.ax.z.e)),d.dec)).slice(-6);lines.push(l)}
 if(d.rows>8)lines.push('   …');P.textContent=lines.join('\n')}
['cK','cA','cR','cC','cB','cLsb','cS','cE','cD','cXs','cYs','cAB','cAE'].forEach(function(id){$(id).addEventListener('input',function(){cShow();cPrev()});$(id).addEventListener('change',function(){cShow();cPrev()})});
$('cX').onclick=function(){$('cM').classList.remove('on')};
$('cOk').onclick=function(){var d=cVal();if(isNaN(d.addr)){$('cM2').textContent='✗ ใส่ตำแหน่งให้ถูก (เลขฐาน 16)';return}
 var f=mkEq(d.eq);if(f&&f.bad){$('cM2').textContent='✗ สูตรไม่ถูกต้อง';return}
 if(T.bin&&d.addr+(d.k=='table'?d.rows*d.cols:1)*d.bits/8>T.bin.length){$('cM2').textContent='✗ เกินขนาดไฟล์ BIN';return}
 var L=custDefs();if(cEd>=0)L[cEd]=d;else L.push(d);ls('tuneCustom',L);$('cM').classList.remove('on');
 if(!T.xdf)T.xdf=emptyX();mergeCustom();var id='cu'+(cEd>=0?cEd:L.length-1);openObj(T.xdf.objs.findIndex(function(o){return o.id==id}));hist('เพิ่มรายการจูนเอง: '+d.title)};
$('cDel').onclick=function(){var L=custDefs();if(cEd<0||!confirm('ลบ "'+L[cEd].title+'"? (ไม่แตะไฟล์ BIN)'))return;L.splice(cEd,1);ls('tuneCustom',L);$('cM').classList.remove('on');mergeCustom();openObj(0)};
$('eAdd').onclick=function(){custForm(-1)};
$('tCust').onclick=function(){if(T.cur&&T.cur.custom!=null)custForm(T.cur.custom)};

// ---- export hand-made items as a TunerPro XDF
function xe(s){return String(s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function xdfAxis(id,s,n,bits,eq,lsb){s=(s||'').trim();var m='<MATH equation="'+xe(eq||'X')+'"><VAR id="X" /></MATH>';
 if(/^0x[0-9a-f]+$/i.test(s))return '  <XDFAXIS id="'+id+'" uniqueid="0x0">\n   <EMBEDDEDDATA mmedtypeflags="'+(lsb?'0x02':'0x00')+'" mmedaddress="'+s+'" mmedelementsizebits="'+bits+'" mmedmajorstridebits="0" mmedminorstridebits="0" />\n   <units></units>\n   <indexcount>'+n+'</indexcount>\n   <decimalpl>0</decimalpl>\n   <embedinfo type="1" />\n   <datatype>0</datatype>\n   <unittype>0</unittype>\n   <DALINK index="0" />\n   '+m+'\n  </XDFAXIS>\n';
 var l=s?s.split(/[,\s]+/).filter(Boolean):[],lab='';for(var i=0;i<n;i++)lab+='   <LABEL index="'+i+'" value="'+xe(l[i]!=null?l[i]:i)+'" />\n';
 return '  <XDFAXIS id="'+id+'" uniqueid="0x0">\n   <EMBEDDEDDATA mmedelementsizebits="16" mmedmajorstridebits="-32" mmedminorstridebits="0" />\n   <indexcount>'+n+'</indexcount>\n   <datatype>0</datatype>\n   <unittype>0</unittype>\n   <DALINK index="0" />\n'+lab+'   <MATH equation="X"><VAR id="X" /></MATH>\n  </XDFAXIS>\n'}
function buildXdf(L,title){var fl=function(d){return (d.signed?1:0)|(d.lsb?2:0)},x='<!-- Written by WATshop app -->\n<XDFFORMAT version="1.70">\n <XDFHEADER>\n  <flags>0x1</flags>\n  <deftitle>'+xe(title)+'</deftitle>\n  <description>สร้างจากรายการที่เพิ่มเองในแอป WATshop</description>\n  <author>WATshop</author>\n  <BASEOFFSET offset="0" subtract="0" />\n  <DEFAULTS datasizeinbits="8" sigdigits="2" outputtype="1" signed="0" lsbfirst="0" float="0" />\n  <REGION type="0xFFFFFFFF" startaddress="0x0" size="'+hex(T.bin?T.bin.length:0x10000)+'" regionflags="0x0" name="Binary File" desc="" />\n  <CATEGORY index="0x0" name="'+CUST_CAT+'" />\n </XDFHEADER>\n';
 L.forEach(function(d,i){var uid=hex(0x1000+i),m='<MATH equation="'+xe(d.eq||'X')+'"><VAR id="X" /></MATH>';
  if(d.k=='const'){x+=' <XDFCONSTANT uniqueid="'+uid+'">\n  <title>'+xe(d.title)+'</title>\n  <CATEGORYMEM index="0" category="1" />\n  <EMBEDDEDDATA mmedtypeflags="'+hex(fl(d))+'" mmedaddress="'+hex(d.addr)+'" mmedelementsizebits="'+d.bits+'" mmedmajorstridebits="0" mmedminorstridebits="0" />\n  <units>'+xe(d.units||'')+'</units>\n  <decimalpl>'+d.dec+'</decimalpl>\n  <datatype>0</datatype>\n  <unittype>0</unittype>\n  <DALINK index="0" />\n  '+m+'\n </XDFCONSTANT>\n';return}
  x+=' <XDFTABLE uniqueid="'+uid+'" flags="0x0">\n  <title>'+xe(d.title)+'</title>\n  <CATEGORYMEM index="0" category="1" />\n'+xdfAxis('x',d.xs,d.cols,d.ab||16,d.ae,d.lsb)+xdfAxis('y',d.ys,d.rows,d.ab||16,d.ae,d.lsb)+
   '  <XDFAXIS id="z">\n   <EMBEDDEDDATA mmedtypeflags="'+hex(fl(d))+'" mmedaddress="'+hex(d.addr)+'" mmedelementsizebits="'+d.bits+'" mmedrowcount="'+d.rows+'" mmedcolcount="'+d.cols+'" mmedmajorstridebits="0" mmedminorstridebits="0" />\n   <units>'+xe(d.units||'')+'</units>\n   <decimalpl>'+d.dec+'</decimalpl>\n   <outputtype>1</outputtype>\n   '+m+'\n  </XDFAXIS>\n </XDFTABLE>\n'});
 return x+'</XDFFORMAT>\n'}
$('eExp').onclick=function(){var L=custDefs();if(!L.length){alert('ยังไม่มีรายการที่เพิ่มเอง');return}
 var n=prompt('ชื่อไฟล์ XDF (มีเฉพาะรายการที่เพิ่มเอง '+L.length+' รายการ)',(T.binName||'my').replace(/\.bin$/i,'').replace(/_mod\d*$/,'')+'_watshop.xdf');if(!n)return;
 n=n.replace(/[^A-Za-z0-9._-]/g,'_');if(!/\.xdf$/i.test(n))n+='.xdf';
 var blob=new Blob([buildXdf(L,n.replace(/\.xdf$/i,''))],{type:'application/xml'});save(blob,n);
 var fd=new FormData();fd.append('f',blob,n);fetch('/api/upload',{method:'POST',body:fd}).then(function(){$('tMsg').textContent='ส่งออก '+n+' แล้ว (มือถือ + การ์ดเกจ)'}).catch(function(){$('tMsg').textContent='ส่งออก '+n+' ลงมือถือแล้ว'})};
tuneReady();
