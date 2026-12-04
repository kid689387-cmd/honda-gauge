// Tune editor (XDF + BIN). Copied from web/index.html (the gauge page) so the
// app can tune offline. Keep both in step when fixing the editor.
var T={bin:null,orig:null,binName:'',xdf:null,xdfName:'',objs:[],cur:null,idx:-1,sel:new Set(),undo:[],clip:null,live:true,fit:false,lx:'',ly:''};
function num(s,d){if(s==null||s==='')return d;s=String(s).trim();var v=/^0x/i.test(s)?parseInt(s,16):parseFloat(s);return isNaN(v)?d:v}
function txt(el,sel){var e=el.querySelector(sel);return e?e.textContent.trim():''}
// equation "X*0.01+5" -> function. Only arithmetic is allowed.
function mkEq(eq){eq=(eq||'X').replace(/\s+/g,'');if(!eq||eq=='X')return null;
 if(!/^[0-9X.+\-*/()eE,]*$/.test(eq.replace(/ABS|SQRT|POW/g,'')))return {bad:eq};
 var src=eq.replace(/ABS\(/g,'Math.abs(').replace(/SQRT\(/g,'Math.sqrt(').replace(/POW\(/g,'Math.pow(');
 try{var f=new Function('X','return '+src);f(1);return f}catch(e){return {bad:eq}}}
// XDF files from the internet are often not clean XML: Thai text saved as
// windows-874, bare "&" or "<" inside titles, control characters. Decode by the
// declared encoding and repair what we can before giving up.
function decodeXdf(buf){var b=new Uint8Array(buf),enc='utf-8';
 if(b[0]==0xFF&&b[1]==0xFE)enc='utf-16le';else if(b[0]==0xFE&&b[1]==0xFF)enc='utf-16be';
 else{var head=new TextDecoder('latin1').decode(b.slice(0,200)),m=head.match(/encoding=["']([^"']+)/i);if(m)enc=m[1].toLowerCase()}
 if(/tis|874|thai/.test(enc))enc='windows-874';
 // TunerPro saves "ISO-8859-1" but Thai Windows writes Thai bytes (0xA1-0xFB) in windows-874
 if(/8859-1|latin|1252/.test(enc)){for(var i=0;i<b.length;i++)if(b[i]>=0xA1&&b[i]<=0xFB){enc='windows-874';break}}
 var t;try{t=new TextDecoder(enc,{fatal:enc=='utf-8'}).decode(b)}catch(e){t=new TextDecoder('windows-874').decode(b)}
 return t}
function cleanXml(t){t=t.replace(/^\uFEFF/,'').replace(/^[^<]+/,'').replace(/<\?xml[^>]*\?>/,'');
 t=t.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,' ');
 t=t.replace(/&(?!(amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/g,'&amp;');
 t=t.replace(/<(title|description|units|deftitle|author|label)>([\s\S]*?)<\/\1>/gi,function(m,tag,body){return '<'+tag+'>'+body.replace(/</g,'&lt;').replace(/>/g,'&gt;')+'</'+tag+'>'});
 t=t.replace(/(\w+)="([^"]*)"/g,function(m,k,v){return k+'="'+v.replace(/</g,'&lt;')+'"'});
 return t}
function parseXdf(text){var P=new DOMParser(),d=P.parseFromString(text,'text/xml');
 if(d.querySelector('parsererror')){d=P.parseFromString(cleanXml(text),'text/xml');
  var pe=d.querySelector('parsererror');if(pe)throw 'อ่านไฟล์ XDF ไม่ได้: '+pe.textContent.replace(/\s+/g,' ').slice(0,160)}
 var root=d.querySelector('XDFFORMAT');if(!root)throw 'ไม่ใช่ไฟล์ XDF ของ TunerPro';
 var hd=root.querySelector('XDFHEADER'),df=hd&&hd.querySelector('DEFAULTS'),bo=hd&&hd.querySelector('BASEOFFSET');
 var X={title:hd?txt(hd,'deftitle'):'',author:hd?txt(hd,'author'):'',desc:hd?txt(hd,'description'):'',cats:{},objs:[],byId:{},
  base:bo?num(bo.getAttribute('offset'),0)*(bo.getAttribute('subtract')=='1'?-1:1):0,
  defBits:df?num(df.getAttribute('datasizeinbits'),8):8,defLsb:df?df.getAttribute('lsbfirst')=='1':false,defSigned:df?df.getAttribute('signed')=='1':false,defDec:df?num(df.getAttribute('sigdigits'),2):2};
 if(hd)hd.querySelectorAll('CATEGORY').forEach(function(c){X.cats[num(c.getAttribute('index'),0)]=c.getAttribute('name')});
 function cats(el){var r=[];el.querySelectorAll(':scope>CATEGORYMEM').forEach(function(c){r.push(num(c.getAttribute('category'),0)-1)});return r}
 function emb(el){var e=el&&el.querySelector(':scope>EMBEDDEDDATA');if(!e||!e.getAttribute('mmedaddress'))return null;var fl=num(e.getAttribute('mmedtypeflags'),0);
  return {addr:num(e.getAttribute('mmedaddress'),0)+X.base,bits:num(e.getAttribute('mmedelementsizebits'),X.defBits),rows:num(e.getAttribute('mmedrowcount'),0),cols:num(e.getAttribute('mmedcolcount'),0),
   signed:e.hasAttribute('mmedtypeflags')?!!(fl&1):X.defSigned,lsb:e.hasAttribute('mmedtypeflags')?!!(fl&2):X.defLsb,colMajor:!!(fl&4),flt:!!(fl&0x10000),
   major:num(e.getAttribute('mmedmajorstridebits'),0),minor:num(e.getAttribute('mmedminorstridebits'),0)}}
 function math(el){var m=el&&el.querySelector(':scope>MATH');return mkEq(m?m.getAttribute('equation'):'X')}
 root.querySelectorAll(':scope>XDFTABLE').forEach(function(t){var o={k:'table',id:t.getAttribute('uniqueid'),title:txt(t,':scope>title')||'(ไม่มีชื่อ)',desc:txt(t,':scope>description'),cats:cats(t),ax:{}};
  t.querySelectorAll(':scope>XDFAXIS').forEach(function(a){var id=a.getAttribute('id'),ei=a.querySelector(':scope>embedinfo');
   o.ax[id]={e:emb(a),f:math(a),dec:num(txt(a,':scope>decimalpl'),id=='z'?X.defDec:0),units:txt(a,':scope>units'),n:num(txt(a,':scope>indexcount'),0),
    labels:[].map.call(a.querySelectorAll(':scope>LABEL'),function(l){return l.getAttribute('value')}),
    link:ei&&ei.getAttribute('type')=='3'?ei.getAttribute('linkobjid'):null,min:txt(a,':scope>min'),max:txt(a,':scope>max')}});
  if(!o.ax.z||!o.ax.z.e)return;var ze=o.ax.z.e;
  o.cols=ze.cols||(o.ax.x&&o.ax.x.n)||1;o.rows=ze.rows||(o.ax.y&&o.ax.y.n)||1;ze.cols=o.cols;ze.rows=o.rows;X.objs.push(o);if(o.id)X.byId[o.id.toLowerCase()]=o});
 root.querySelectorAll(':scope>XDFCONSTANT').forEach(function(t){var e=emb(t);if(!e)return;var o={k:'const',id:t.getAttribute('uniqueid'),title:txt(t,':scope>title')||'(ไม่มีชื่อ)',desc:txt(t,':scope>description'),cats:cats(t),e:e,f:math(t),dec:num(txt(t,':scope>decimalpl'),X.defDec),units:txt(t,':scope>units')};
  X.objs.push(o);if(o.id)X.byId[o.id.toLowerCase()]=o});
 root.querySelectorAll(':scope>XDFFLAG').forEach(function(t){var e=emb(t);if(!e)return;X.objs.push({k:'flag',title:txt(t,':scope>title')||'(ไม่มีชื่อ)',desc:txt(t,':scope>description'),cats:cats(t),e:e,mask:num(txt(t,':scope>mask'),1)})});
 root.querySelectorAll(':scope>XDFPATCH').forEach(function(t){var en=[].map.call(t.querySelectorAll('XDFPATCHENTRY'),function(p){return{addr:num(p.getAttribute('address'),0)+X.base,size:num(p.getAttribute('datasize'),0),patch:p.getAttribute('patchdata')||'',base:p.getAttribute('basedata')||''}});
  X.objs.push({k:'patch',title:txt(t,':scope>title')||'(ไม่มีชื่อ)',desc:txt(t,':scope>description'),cats:cats(t),en:en})});
 return X}
// ---- raw access
function elAddr(e,r,c){var sz=e.bits/8;if(e.major)return e.addr+r*e.major/8+c*(e.minor?e.minor/8:sz);
 return e.addr+(e.colMajor?(c*e.rows+r):(r*e.cols+c))*sz}
function rdRaw(b,a,e){var n=e.bits/8,dv=new DataView(b.buffer);if(a<0||a+n>b.length)return NaN;
 if(e.flt)return n==8?dv.getFloat64(a,e.lsb):dv.getFloat32(a,e.lsb);
 if(n==1)return e.signed?dv.getInt8(a):dv.getUint8(a);if(n==2)return e.signed?dv.getInt16(a,e.lsb):dv.getUint16(a,e.lsb);
 if(n==4)return e.signed?dv.getInt32(a,e.lsb):dv.getUint32(a,e.lsb);return NaN}
function wrRaw(b,a,e,v){var n=e.bits/8,dv=new DataView(b.buffer);if(a<0||a+n>b.length)return;
 if(e.flt){n==8?dv.setFloat64(a,v,e.lsb):dv.setFloat32(a,v,e.lsb);return}
 var lo=e.signed?-Math.pow(2,e.bits-1):0,hi=e.signed?Math.pow(2,e.bits-1)-1:Math.pow(2,e.bits)-1;v=Math.max(lo,Math.min(hi,Math.round(v)));
 if(n==1)e.signed?dv.setInt8(a,v):dv.setUint8(a,v);else if(n==2)e.signed?dv.setInt16(a,v,e.lsb):dv.setUint16(a,v,e.lsb);else if(n==4)e.signed?dv.setInt32(a,v,e.lsb):dv.setUint32(a,v,e.lsb)}
function toEng(f,r){return f&&!f.bad?f(r):r}
// engineering value -> raw: linear shortcut, else bisection over the raw range
function toRaw(f,e,v){if(!f||f.bad)return v;var a=f(0),b=f(1)-a,c=f(2)-a;
 if(b!==0&&Math.abs(c-2*b)<1e-9*Math.max(1,Math.abs(c)))return (v-a)/b;
 var lo=e.signed?-Math.pow(2,e.bits-1):0,hi=e.signed?Math.pow(2,e.bits-1)-1:Math.pow(2,e.bits)-1,up=f(hi)>f(lo);
 for(var i=0;i<64;i++){var m=(lo+hi)/2;(f(m)<v)==up?lo=m:hi=m}return Math.round((lo+hi)/2)}
// ---- axis values
function axisVals(o,id){var a=o.ax[id],n=id=='x'?o.cols:o.rows,r=[];if(!a){for(var i=0;i<n;i++)r.push(i);return r}
 if(a.e&&a.e.addr){for(var i=0;i<n;i++)r.push(toEng(a.f,rdRaw(T.bin,a.e.addr+i*a.e.bits/8,a.e)));return r}
 if(a.link&&T.xdf.byId[a.link.toLowerCase()]){var L=T.xdf.byId[a.link.toLowerCase()];
  if(L.k=='table'){var lv=tblVals(L,T.bin);for(var i=0;i<n;i++)r.push(lv[i]!=null?lv[i]:i);return r}}
 if(a.labels.length){for(var i=0;i<n;i++)r.push(a.labels[i]!=null?num(a.labels[i],i):i);return r}
 for(var i=0;i<n;i++)r.push(i);return r}
function tblVals(o,b){var z=o.ax.z,r=[];for(var i=0;i<o.rows;i++)for(var k=0;k<o.cols;k++)r.push(toEng(z.f,rdRaw(b,elAddr(z.e,i,k),z.e)));return r}
// ---- loading
function fileList(){listFiles('ecu').then(function(j){var b='<option value="">— จากการ์ด /ecu —</option>',x=b;
 (j.files||[]).forEach(function(f){var o='<option value="'+esc(f.path)+'">'+esc(f.name)+' ('+kb(f.size)+')</option>';if(/\.xdf$|\.xml$/i.test(f.name))x+=o;else b+=o});
 $('tBinSd').innerHTML=b;$('tXdfSd').innerHTML=x}).catch(function(){})}
// catch the usual mistakes before parsing: files in the wrong slot, locked (encrypted) XDFs
function looksXml(buf){var b=new Uint8Array(buf.slice(0,2048)),t=new TextDecoder('latin1').decode(b).replace(/\x00/g,'');return /<\s*(\?xml|XDFFORMAT|!--)/i.test(t)}
function xdfErr(buf,name){if(/\.bin$/i.test(name))return 'นี่คือไฟล์ .bin ให้ใส่ในช่องที่ 1';
 if(!looksXml(buf))return 'ไฟล์นี้ถูกเข้ารหัส/ล็อกไว้ (ใช้ได้เฉพาะโปรแกรมของคนทำไฟล์) ไม่ใช่ XDF แบบ TunerPro ที่เปิดอ่านได้ · ต้องใช้ XDF ที่เปิดด้วยแอปอ่านข้อความแล้วเห็น <XDFFORMAT';return ''}
function binErr(buf,name){if(/\.(xdf|xml)$/i.test(name)||looksXml(buf))return 'นี่คือไฟล์ XDF ให้ใส่ในช่องที่ 2 · ช่องนี้ต้องเป็นไฟล์กล่อง .bin';return ''}
function setBin(buf,name){var er=binErr(buf,name);if(er){T.bin=null;$('tBinM').textContent='✗ '+er;tuneReady();return}T.bin=new Uint8Array(buf);T.orig=new Uint8Array(buf.slice(0));T.binName=name;T.undo=[];$('tBinM').textContent='✓ '+name+' ('+kb(T.bin.length)+')';tuneReady()}
function setXdf(text,name){try{T.xdf=parseXdf(text);T.xdfName=name;
 var c={table:0,const:0,flag:0,patch:0};T.xdf.objs.forEach(function(o){c[o.k]++});
 $('tXdfM').textContent='✓ '+name+' · ตาราง '+c.table+' ค่าเดียว '+c.const+' FLAG '+c.flag+' แพตช์ '+c.patch;try{localStorage.setItem('xdfText',text);localStorage.setItem('xdfName',name)}catch(e){}}
 catch(e){T.xdf=null;$('tXdfM').textContent='✗ '+e}tuneReady()}
function openXdf(b,name){var er=xdfErr(b,name);if(er){T.xdf=null;$('tXdfM').textContent='✗ '+er;tuneReady();return}setXdf(decodeXdf(b),name)}
function tuneReady(){$('tGo').disabled=!(T.bin&&T.xdf)}
function fetchSd(p,asText){return fetch('/api/dl?p='+encodeURIComponent(p)).then(function(r){if(!r.ok)throw 'โหลดไม่ได้';return asText?r.text():r.arrayBuffer()})}
$('tBinSdB').onclick=function(){var p=$('tBinSd').value;if(!p)return;$('tBinM').textContent='กำลังโหลด...';fetchSd(p).then(function(b){setBin(b,p.split('/').pop())}).catch(function(e){$('tBinM').textContent='✗ '+e})};
$('tXdfSdB').onclick=function(){var p=$('tXdfSd').value;if(!p)return;$('tXdfM').textContent='กำลังโหลด...';fetchSd(p).then(function(b){openXdf(b,p.split('/').pop())}).catch(function(e){$('tXdfM').textContent='✗ '+e})};
$('tBinF').onchange=function(){var f=this.files[0];if(f)f.arrayBuffer().then(function(b){setBin(b,f.name)})};
$('tXdfF').onchange=function(){var f=this.files[0];if(f)f.arrayBuffer().then(function(b){openXdf(b,f.name)})};
(function(){try{var t=localStorage.getItem('xdfText');if(t)setXdf(t,localStorage.getItem('xdfName')+' (จำไว้ล่าสุด)')}catch(e){}})();
$('tGo').onclick=function(){$('tLoad').style.display='none';$('tEd').style.display='';var i=T.xdf.objs.findIndex(function(o){return o.k=='table'&&o.rows>1&&o.cols>1});openObj(i<0?0:i)};
$('tClose').onclick=function(){if(changed()&&!confirm('มีค่าที่แก้แล้วยังไม่ได้เซฟ ออกไหม?'))return;$('tEd').style.display='none';$('tLoad').style.display='';fileList()};
function tuneShow(){if($('tLoad').style.display!='none')fileList();else drawMap()}
function changed(){if(!T.bin)return false;for(var i=0;i<T.bin.length;i++)if(T.bin[i]!=T.orig[i])return true;return false}
// ---- open an object
function guessKey(a,title){var s=((a&&a.units)||'')+' '+(title||'');return /rpm|rev|engine ?speed|รอบ/i.test(s)?'rpm':/tps|throttle|ลิ้น|th[\s_]?ang/i.test(s)?'tps':/map|press|kpa|boost/i.test(s)?'map':/ect|coolant|water|temp/i.test(s)?'ect':''}
var LIVEK=[['','—'],['rpm','รอบ'],['tps','TPS'],['map','MAP'],['ect','อุณหภูมิ']];
function openObj(i){if(i<0||i>=T.xdf.objs.length)return;T.idx=i;var o=T.cur=T.xdf.objs[i];T.sel.clear();
 $('tTitle').textContent=o.title+'  '+(i+1)+'/'+T.xdf.objs.length;
 if(o.k=='table'){$('tTblTools').style.display='';$('tOne').style.display='none';
  o.x=axisVals(o,'x');o.y=axisVals(o,'y');
  T.lx=guessKey(o.ax.x,o.title.split(/vs/i)[0])||guessKey(o.ax.x);T.ly=guessKey(o.ax.y,(o.title.split(/vs/i)[1]||''))||guessKey(o.ax.y);
  if(T.lx==T.ly&&T.lx){T.ly=''}
  var op=LIVEK.map(function(k){return '<option value="'+k[0]+'">'+k[1]+'</option>'}).join('');$('tLx').innerHTML=op;$('tLy').innerHTML=op;$('tLx').value=T.lx;$('tLy').value=T.ly;
  drawMap()}
 else{$('tTblTools').style.display='none';$('tOne').style.display='';drawOne()}
 $('tMsg').textContent=o.desc||''}
$('tLx').onchange=function(){T.lx=this.value;liveCell()};$('tLy').onchange=function(){T.ly=this.value;liveCell()};
$('tPrev').onclick=function(){openObj(T.idx-1)};$('tNext').onclick=function(){openObj(T.idx+1)};
// ---- table grid
function cellVal(o,r,c,b){var z=o.ax.z;return toEng(z.f,rdRaw(b||T.bin,elAddr(z.e,r,c),z.e))}
function axFmt(v,a){var d=a?a.dec:0;return isNaN(v)?'?':(+v).toFixed(Math.min(4,Math.max(0,d)))}
function drawMap(){var o=T.cur;if(!o||o.k!='table')return;var z=o.ax.z,vals=tblVals(o,T.bin),lo=Infinity,hi=-Infinity;
 vals.forEach(function(v){if(!isNaN(v)){lo=Math.min(lo,v);hi=Math.max(hi,v)}});var sp=hi-lo||1;
 var h='<thead><tr><th>'+o.cols+'×'+o.rows+'</th>';for(var c=0;c<o.cols;c++)h+='<th data-c="'+c+'">'+axFmt(o.x[c],o.ax.x)+'</th>';h+='</tr></thead><tbody>';
 for(var r=0;r<o.rows;r++){h+='<tr><th data-r="'+r+'">'+axFmt(o.y[r],o.ax.y)+'</th>';
  for(var c=0;c<o.cols;c++){var v=vals[r*o.cols+c],a=elAddr(z.e,r,c),n=z.e.bits/8,ch=false;for(var q=0;q<n;q++)if(T.bin[a+q]!=T.orig[a+q])ch=true;
   h+='<td data-i="'+(r*o.cols+c)+'" class="'+(T.sel.has(r*o.cols+c)?'s ':'')+(ch?'c':'')+'" style="background:'+heat((v-lo)/sp)+'">'+fmt(v,Math.min(4,z.dec))+'</td>'}
  h+='</tr>'}
 $('tMap').innerHTML=h+'</tbody>';$('tMap').classList.toggle('fit',T.fit);
 $('tMeta').textContent=o.cols+'×'+o.rows+' · '+z.e.bits+'bit'+(z.e.flt?' float':'')+(z.e.lsb?' LE':' BE')+' · 0x'+z.e.addr.toString(16).toUpperCase()+' · '+T.binName+(z.units?' · '+z.units:'')+(z.f&&z.f.bad?' · สูตรอ่านไม่ได้: '+z.f.bad:'')+' · สูง '+fmt(hi,z.dec)+' ต่ำ '+fmt(lo,z.dec);
 selInfo();liveCell()}
function selInfo(){$('tSel').textContent=T.sel.size?'เลือก '+T.sel.size+' ช่อง':'';$('tPaste').disabled=!T.clip;$('tUndo').disabled=!T.undo.length}
function paintSel(){document.querySelectorAll('#tMap td').forEach(function(td){td.classList.toggle('s',T.sel.has(+td.dataset.i))});selInfo()}
// selection: tap toggles; long-press then drag = rectangle; header = whole row/column
var tp={t:null,drag:false,a:-1,base:null};
var map=$('tMap'),wrap=$('tWrap');
function cellAt(x,y){var el=document.elementFromPoint(x,y);el=el&&el.closest('td');return el&&el.dataset.i!=null?+el.dataset.i:-1}
function rect(a,b){var o=T.cur,r0=Math.min(a/o.cols|0,b/o.cols|0),r1=Math.max(a/o.cols|0,b/o.cols|0),c0=Math.min(a%o.cols,b%o.cols),c1=Math.max(a%o.cols,b%o.cols),s=new Set(tp.base);
 for(var r=r0;r<=r1;r++)for(var c=c0;c<=c1;c++)s.add(r*o.cols+c);return s}
map.addEventListener('pointerdown',function(e){var i=cellAt(e.clientX,e.clientY);if(i<0)return;tp.a=i;tp.drag=false;tp.moved=false;tp.x=e.clientX;tp.y=e.clientY;
 clearTimeout(tp.t);tp.t=setTimeout(function(){tp.drag=true;tp.base=new Set(T.sel);T.sel=rect(tp.a,tp.a);paintSel();if(navigator.vibrate)navigator.vibrate(15)},350)});
map.addEventListener('pointermove',function(e){if(!tp.drag){if(Math.abs(e.clientX-tp.x)+Math.abs(e.clientY-tp.y)>8){tp.moved=true;clearTimeout(tp.t)}return}
 var i=cellAt(e.clientX,e.clientY);if(i>=0){T.sel=rect(tp.a,i);paintSel()}});
map.addEventListener('touchmove',function(e){if(tp.drag)e.preventDefault()},{passive:false});
function pEnd(e){clearTimeout(tp.t);if(tp.drag){tp.drag=false;tp.a=-1;return}
 if(tp.a>=0&&!tp.moved){var i=tp.a;T.sel.has(i)?T.sel.delete(i):T.sel.add(i);paintSel()}tp.a=-1}
map.addEventListener('pointerup',pEnd);map.addEventListener('pointercancel',function(){clearTimeout(tp.t);tp.drag=false;tp.a=-1});
map.addEventListener('click',function(e){var th=e.target.closest('th');if(!th)return;var o=T.cur,s=[];
 if(th.dataset.c!=null){for(var r=0;r<o.rows;r++)s.push(r*o.cols+ +th.dataset.c)}else if(th.dataset.r!=null){for(var c=0;c<o.cols;c++)s.push(+th.dataset.r*o.cols+c)}else return;
 var all=s.every(function(i){return T.sel.has(i)});s.forEach(function(i){all?T.sel.delete(i):T.sel.add(i)});paintSel()});
$('tAll').onclick=function(){var o=T.cur;T.sel=new Set();for(var i=0;i<o.rows*o.cols;i++)T.sel.add(i);paintSel()};
$('tNone').onclick=function(){T.sel.clear();paintSel()};
// ---- edits
function snap(o){var z=o.ax.z.e,a=elAddr(z,0,0),b=elAddr(z,o.rows-1,o.cols-1)+z.bits/8,lo=Math.min(a,b),hi=Math.max(a,b,lo+o.rows*o.cols*z.bits/8);
 hi=Math.min(hi,T.bin.length);T.undo.push({lo:lo,d:T.bin.slice(lo,hi)});if(T.undo.length>40)T.undo.shift()}
function setCell(o,i,v){var z=o.ax.z;wrRaw(T.bin,elAddr(z.e,i/o.cols|0,i%o.cols),z.e,toRaw(z.f,z.e,v))}
document.querySelectorAll('[data-op]').forEach(function(b){b.onclick=function(){var o=T.cur,op=b.dataset.op,st=parseFloat($('tStep').value);
 if(!T.sel.size){$('tMsg').textContent='เลือกช่องก่อน';return}if(isNaN(st)){$('tMsg').textContent='ใส่ตัวเลขในช่องสีเหลือง';return}
 var ids=[...T.sel];snap(o);
 if(op=='interp'){interp(o,ids)}
 else ids.forEach(function(i){var v=cellVal(o,i/o.cols|0,i%o.cols);
  setCell(o,i,op=='add'?v+st:op=='sub'?v-st:op=='pctp'?v*(1+st/100):op=='pctm'?v*(1-st/100):st)});
 $('tMsg').textContent='';drawMap()}});
// interpolate: across each selected row (left->right) when the selection is wider than 1, otherwise down the column
function interp(o,ids){var rows={},cols={};ids.forEach(function(i){var r=i/o.cols|0,c=i%o.cols;(rows[r]=rows[r]||[]).push(c);(cols[c]=cols[c]||[]).push(r)});
 var wide=Object.keys(rows).some(function(r){return rows[r].length>1});
 if(wide)Object.keys(rows).forEach(function(r){r=+r;var cs=rows[r].sort(function(a,b){return a-b}),a=cs[0],b=cs[cs.length-1];if(a==b)return;
  var va=cellVal(o,r,a),vb=cellVal(o,r,b);cs.forEach(function(c){setCell(o,r*o.cols+c,va+(vb-va)*(c-a)/(b-a))})});
 else Object.keys(cols).forEach(function(c){c=+c;var rs=cols[c].sort(function(a,b){return a-b}),a=rs[0],b=rs[rs.length-1];if(a==b)return;
  var va=cellVal(o,a,c),vb=cellVal(o,b,c);rs.forEach(function(r){setCell(o,r*o.cols+c,va+(vb-va)*(r-a)/(b-a))})})}
$('tUndo').onclick=function(){var u=T.undo.pop();if(!u)return;T.bin.set(u.d,u.lo);drawMap()};
$('tOrig').onclick=function(){var o=T.cur;if(!T.sel.size){$('tMsg').textContent='เลือกช่องที่จะคืนค่าเดิม';return}snap(o);
 T.sel.forEach(function(i){var z=o.ax.z,a=elAddr(z.e,i/o.cols|0,i%o.cols);for(var q=0;q<z.e.bits/8;q++)T.bin[a+q]=T.orig[a+q]});drawMap()};
$('tCopy').onclick=function(){var o=T.cur;if(!T.sel.size)return;var ids=[...T.sel],r0=1e9,c0=1e9,r1=-1,c1=-1;
 ids.forEach(function(i){var r=i/o.cols|0,c=i%o.cols;r0=Math.min(r0,r);r1=Math.max(r1,r);c0=Math.min(c0,c);c1=Math.max(c1,c)});
 var v=[];for(var r=r0;r<=r1;r++){var row=[];for(var c=c0;c<=c1;c++)row.push(T.sel.has(r*o.cols+c)?cellVal(o,r,c):null);v.push(row)}
 T.clip=v;$('tMsg').textContent='คัดลอก '+ids.length+' ช่อง';selInfo()};
$('tPaste').onclick=function(){var o=T.cur;if(!T.clip||!T.sel.size){$('tMsg').textContent='เลือกช่องมุมซ้ายบนที่จะวาง';return}
 var r0=1e9,c0=1e9;T.sel.forEach(function(i){r0=Math.min(r0,i/o.cols|0);c0=Math.min(c0,i%o.cols)});snap(o);
 T.clip.forEach(function(row,dr){row.forEach(function(v,dc){var r=r0+dr,c=c0+dc;if(v!=null&&r<o.rows&&c<o.cols)setCell(o,r*o.cols+c,v)})});drawMap()};
$('tFit').onclick=function(){T.fit=!T.fit;this.className=T.fit?'on':'g';drawMap()};
$('tLive').onclick=function(){T.live=!T.live;this.className=T.live?'on':'g';liveCell()};$('tLive').className='on';
// ---- live cell (nearest axis point to the engine's current values)
var tLast=null;
function tuneLive(j){tLast=j;if(tab=='tune'&&T.cur&&T.cur.k=='table')liveCell()}
function liveCell(){document.querySelectorAll('#tMap td.live').forEach(function(t){t.classList.remove('live')});
 var o=T.cur,j=tLast;if(!T.live||!o||o.k!='table'||!j||!j.valid){$('tLiveI').textContent='';return}
 var c=T.lx&&j.d[T.lx]!=null?near(o.x,j.d[T.lx]):(o.cols==1?0:-1),r=T.ly&&j.d[T.ly]!=null?near(o.y,j.d[T.ly]):(o.rows==1?0:-1);
 var dk=function(k){return k=='rpm'||k=='map'||k=='ect'?0:1};
 $('tLiveI').textContent='LIVE: '+[T.lx,T.ly].filter(Boolean).map(function(k){return k.toUpperCase()+' '+fmt(j.d[k],dk(k))}).join(' · ');
 if(r<0||c<0)return;var td=document.querySelector('#tMap td[data-i="'+(r*o.cols+c)+'"]');if(td)td.classList.add('live')}
// ---- constants / flags / patches
function hexBytes(s){var r=[];s=s.replace(/\s+/g,'');for(var i=0;i+1<s.length;i+=2)r.push(parseInt(s.substr(i,2),16));return r}
function patchState(o){var on=true,off=true;o.en.forEach(function(p){var pd=hexBytes(p.patch),bd=hexBytes(p.base);
 pd.forEach(function(v,i){if(T.bin[p.addr+i]!=v)on=false});if(!bd.length)off=false;bd.forEach(function(v,i){if(T.bin[p.addr+i]!=v)off=false})});return on?'on':off?'off':'?'}
function drawOne(){var o=T.cur,h='<h3>'+esc(o.title)+'</h3>';
 if(o.k=='const'){var v=toEng(o.f,rdRaw(T.bin,o.e.addr,o.e)),ov=toEng(o.f,rdRaw(T.orig,o.e.addr,o.e));
  h+='<div class="row"><input type="number" step="any" id="oV" value="'+fmt(v,o.dec)+'" style="width:140px"> '+esc(o.units||'')+' <button id="oSet">ตั้งค่า</button></div><div class="msg">ค่าเดิม '+fmt(ov,o.dec)+' · 0x'+o.e.addr.toString(16).toUpperCase()+' · '+o.e.bits+'bit</div>'}
 else if(o.k=='flag'){var on=(rdRaw(T.bin,o.e.addr,o.e)&o.mask)!=0;
  h+='<div class="row"><button id="oFlag" class="'+(on?'on':'g')+'">'+(on?'เปิด (ON)':'ปิด (OFF)')+'</button></div><div class="msg">0x'+o.e.addr.toString(16).toUpperCase()+' mask 0x'+o.mask.toString(16).toUpperCase()+'</div>'}
 else if(o.k=='patch'){var s=patchState(o);
  h+='<div class="msg" style="color:var(--tx)">สถานะ: '+(s=='on'?'ใส่แพตช์แล้ว':s=='off'?'ค่าเดิม (ยังไม่ใส่)':'ไม่ตรงทั้งสองแบบ')+'</div><div class="row"><button id="oPon">ใส่แพตช์</button><button class="g" id="oPoff">คืนค่าเดิม</button></div>'+
   o.en.map(function(p){return '<div class="msg">0x'+p.addr.toString(16).toUpperCase()+' · '+p.size+' ไบต์</div>'}).join('')}
 $('tOne').innerHTML=h;
 if($('oSet'))$('oSet').onclick=function(){var v=parseFloat($('oV').value);if(isNaN(v))return;T.undo.push({lo:o.e.addr,d:T.bin.slice(o.e.addr,o.e.addr+o.e.bits/8)});wrRaw(T.bin,o.e.addr,o.e,toRaw(o.f,o.e,v));drawOne()};
 if($('oFlag'))$('oFlag').onclick=function(){T.undo.push({lo:o.e.addr,d:T.bin.slice(o.e.addr,o.e.addr+o.e.bits/8)});var r=rdRaw(T.bin,o.e.addr,o.e);wrRaw(T.bin,o.e.addr,Object.assign({},o.e,{signed:false}),r^o.mask);drawOne()};
 function ap(key){o.en.forEach(function(p){var d=hexBytes(p[key]);if(!d.length)return;T.undo.push({lo:p.addr,d:T.bin.slice(p.addr,p.addr+d.length)});d.forEach(function(v,i){T.bin[p.addr+i]=v})});drawOne()}
 if($('oPon'))$('oPon').onclick=function(){ap('patch')};if($('oPoff'))$('oPoff').onclick=function(){if(!o.en.some(function(p){return p.base})){alert('XDF ไม่มีข้อมูลค่าเดิมของแพตช์นี้');return}ap('base')}}
// ---- parameter list
var pf={k:'all',cat:'',q:''};
var KN={all:'ทั้งหมด',table:'ตาราง',const:'ค่าเดียว',flag:'FLAG',patch:'แพตช์'},KI={table:'▦',const:'#',flag:'⚑',patch:'⚙'};
$('tTitle').onclick=function(){var X=T.xdf,c={all:X.objs.length,table:0,const:0,flag:0,patch:0};X.objs.forEach(function(o){c[o.k]++});
 $('pChips').innerHTML=Object.keys(KN).map(function(k){return '<button data-k="'+k+'" class="'+(pf.k==k?'on':'')+'">'+(pf.k==k?'✓ ':'')+KN[k]+' '+c[k]+'</button>'}).join('');
 $('pCat').innerHTML='<option value="">ทุกหมวด</option>'+Object.keys(X.cats).map(function(i){return '<option value="'+i+'">'+esc(X.cats[i])+'</option>'}).join('');$('pCat').value=pf.cat;
 $('pAuth').textContent=X.author?'✓ จัดทำโดย '+X.author:(X.title||'');$('pCnt').textContent=X.objs.length+' รายการ';
 $('pChips').querySelectorAll('button').forEach(function(b){b.onclick=function(){pf.k=b.dataset.k;$('tTitle').onclick()}});
 pList();$('pM').classList.add('on')};
function pList(){var X=T.xdf,q=pf.q.toLowerCase(),h='';
 X.objs.forEach(function(o,i){if(pf.k!='all'&&o.k!=pf.k)return;if(pf.cat!==''&&o.cats.indexOf(+pf.cat)<0)return;if(q&&o.title.toLowerCase().indexOf(q)<0)return;
  var sub=o.k=='table'?o.cols+'x'+o.rows+' · 0x'+o.ax.z.e.addr.toString(16).toUpperCase():o.e?'0x'+o.e.addr.toString(16).toUpperCase():o.en?o.en.length+' จุด':'';
  h+='<div class="it'+(i==T.idx?' cur':'')+'" data-i="'+i+'"><span class="ic">'+KI[o.k]+'</span><span class="t">'+esc(o.title)+'<small>'+sub+'</small></span></div>'});
 $('pL').innerHTML=h||'<div class="msg">ไม่พบรายการ</div>'}
$('pL').onclick=function(e){var it=e.target.closest('.it');if(!it)return;$('pM').classList.remove('on');openObj(+it.dataset.i)};
$('pCat').onchange=function(){pf.cat=this.value;pList()};$('pQ').oninput=function(){pf.q=this.value;pList()};
$('pX').onclick=function(){$('pM').classList.remove('on')};
// ---- save
$('tSaveB').onclick=function(){var n=T.binName.replace(/\.bin$/i,'').replace(/_mod\d*$/,'')+'_mod.bin';
 var name=prompt('ชื่อไฟล์ (เซฟลงการ์ด /ecu และโหลดลงมือถือ)',n);if(!name)return;name=name.replace(/[^A-Za-z0-9._-]/g,'_');if(!/\.bin$/i.test(name))name+='.bin';
 var blob=new Blob([T.bin],{type:'application/octet-stream'});save(blob,name);
 var fd=new FormData();fd.append('f',blob,name);$('tMsg').textContent='กำลังเซฟลงการ์ด...';
 fetch('/api/upload',{method:'POST',body:fd}).then(function(r){return r.text()}).then(function(t){hist('เซฟไฟล์จูน '+name);$('tMsg').textContent=t+' · ยังไม่ได้แก้ checksum'}).catch(function(){$('tMsg').textContent='เซฟลงการ์ดไม่สำเร็จ (ไฟล์โหลดลงมือถือแล้ว)'})};
// ---- 3D view
var v3={a:-0.7,b:0.9};
$('t3dB').onclick=function(){$('m3T').textContent=T.cur.title;$('m3').classList.add('on');draw3()};
$('m3X').onclick=function(){$('m3').classList.remove('on')};
(function(){var c=$('c3'),d=null;c.addEventListener('pointerdown',function(e){d=[e.clientX,e.clientY];c.setPointerCapture(e.pointerId)});
 c.addEventListener('pointermove',function(e){if(!d)return;v3.a+=(e.clientX-d[0])*0.01;v3.b=Math.max(0.1,Math.min(1.5,v3.b+(e.clientY-d[1])*0.01));d=[e.clientX,e.clientY];draw3()});
 c.addEventListener('pointerup',function(){d=null})})();
function draw3(){var o=T.cur,c=$('c3'),dp=devicePixelRatio,w=c.clientWidth*dp,h=360*dp;c.width=w;c.height=h;var x=c.getContext('2d');
 var vals=tblVals(o,T.bin),lo=Math.min.apply(0,vals),hi=Math.max.apply(0,vals),sp=hi-lo||1,R=o.rows,C=o.cols,s=Math.min(w,h)*0.42;
 function pr(r,cc){var X=(C>1?cc/(C-1):0.5)-0.5,Y=(R>1?r/(R-1):0.5)-0.5,Z=((vals[r*C+cc]-lo)/sp-0.5)*0.6;
  var x1=X*Math.cos(v3.a)-Y*Math.sin(v3.a),y1=X*Math.sin(v3.a)+Y*Math.cos(v3.a);
  return [w/2+x1*s*1.5,h/2+(y1*Math.cos(v3.b)-Z*Math.sin(v3.b))*s*1.5,y1*Math.sin(v3.b)+Z*Math.cos(v3.b)]}
 var q=[];for(var r=0;r<R-1;r++)for(var cc=0;cc<C-1;cc++){var p=[pr(r,cc),pr(r,cc+1),pr(r+1,cc+1),pr(r+1,cc)];
  q.push({p:p,z:(p[0][2]+p[1][2]+p[2][2]+p[3][2])/4,v:(vals[r*C+cc]+vals[r*C+cc+1]+vals[(r+1)*C+cc]+vals[(r+1)*C+cc+1])/4})}
 q.sort(function(a,b){return a.z-b.z});x.lineWidth=dp*0.6;x.strokeStyle='rgba(0,0,0,.5)';
 q.forEach(function(t){x.beginPath();x.moveTo(t.p[0][0],t.p[0][1]);for(var i=1;i<4;i++)x.lineTo(t.p[i][0],t.p[i][1]);x.closePath();x.fillStyle=heat((t.v-lo)/sp);x.fill();x.stroke()});
 if(R<2||C<2){x.fillStyle='#889eb6';x.font=14*dp+'px sans-serif';x.fillText('ตาราง 1 มิติ ใช้มุมมองตารางแทน',10,30*dp)}}
