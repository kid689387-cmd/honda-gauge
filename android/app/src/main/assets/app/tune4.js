// Map Compare (against the compare bin, the original, or another table of the same size)
//  and Map Interpolation (axis-aware row / column / 2D / fill from edges).
// ---- Map Compare
function mapCompare(){var o=T.cur;if(!o||o.k!='table'){alert('เปิดตารางก่อน');return}
 var src=[];if(T.cmp)src.push(['cmp','ไฟล์เทียบ: '+T.cmpName]);src.push(['orig','ค่าเดิมของไฟล์นี้']);
 T.xdf.objs.forEach(function(q,i){if(q!==o&&q.k=='table'&&q.rows==o.rows&&q.cols==o.cols)src.push(['t'+i,'ตาราง: '+q.title])});
 iOpen('Map Compare · '+o.title,'<div class="row"><select id="mcS" style="flex:1">'+src.map(function(s){return '<option value="'+s[0]+'">'+esc(s[1])+'</option>'}).join('')+'</select><select id="mcV"><option value="d">ผลต่าง</option><option value="p">ผลต่าง %</option><option value="b">ค่าอีกฝั่ง</option></select></div>'+
  '<div class="msg" id="mcI" style="color:var(--tx)"></div><div style="overflow:auto;max-height:55vh"><table class="raw" id="mcT"></table></div>'+
  '<div class="row"><button class="g" id="mcU">ใช้ค่าอีกฝั่งกับช่องที่เลือก</button></div><div class="msg">สีแดง = ตารางนี้สูงกว่า · สีฟ้า = ต่ำกว่า</div>');
 function other(){var s=$('mcS').value;if(s=='cmp')return function(r,c){return cellVal(o,r,c,T.cmp)};if(s=='orig')return function(r,c){return cellVal(o,r,c,T.orig)};
  var q=T.xdf.objs[+s.slice(1)];return function(r,c){return cellVal(q,r,c)}}
 function draw(){var g=other(),m=$('mcV').value,dec=Math.min(4,o.ax.z.dec),h='<tr><th></th>'+o.x.map(function(v){return '<th>'+axFmt(v,o.ax.x)+'</th>'}).join('')+'</tr>',n=0,mx=-Infinity,mn=Infinity,sp=0;
  for(var r=0;r<o.rows;r++){h+='<tr><th>'+axFmt(o.y[r],o.ax.y)+'</th>';for(var c=0;c<o.cols;c++){var a=cellVal(o,r,c),b=g(r,c),d=a-b,p=b?d/Math.abs(b)*100:0,same=Math.abs(d)<1e-9;
   if(!same){n++;mx=Math.max(mx,d);mn=Math.min(mn,d);sp+=p}
   h+='<td class="'+(same?'':d>0?'up':'dn')+'">'+(m=='b'?fmt(b,dec):same?'·':m=='p'?(p>0?'+':'')+p.toFixed(1):(d>0?'+':'')+fmt(d,dec))+'</td>'}h+='</tr>'}
  $('mcT').innerHTML=h;$('mcI').textContent=n?'ต่างกัน '+n+'/'+(o.rows*o.cols)+' ช่อง · มากสุด +'+fmt(mx>0?mx:0,dec)+' / '+fmt(mn<0?mn:0,dec)+' · เฉลี่ย '+(sp/n>0?'+':'')+(sp/n).toFixed(1)+'%':'เหมือนกันทุกช่อง'}
 $('mcS').onchange=draw;$('mcV').onchange=draw;
 $('mcU').onclick=function(){if(!T.sel.size){alert('เลือกช่องในตารางก่อน');return}if(!confirm('เอาค่าจากอีกฝั่งมาใส่ '+T.sel.size+' ช่องที่เลือก?'))return;var g=other();snap(o);
  T.sel.forEach(function(i){setCell(o,i,g(i/o.cols|0,i%o.cols))});drawMap();draw()};draw()}

// ---- Map Interpolation (uses the real axis spacing, not just the cell index)
function axT(ax,a,b,k){var d=ax[b]-ax[a];return isFinite(d)&&Math.abs(d)>1e-12?(ax[k]-ax[a])/d:(k-a)/(b-a)}
function selRect(){var o=T.cur,r0=1e9,c0=1e9,r1=-1,c1=-1;T.sel.forEach(function(i){var r=i/o.cols|0,c=i%o.cols;r0=Math.min(r0,r);r1=Math.max(r1,r);c0=Math.min(c0,c);c1=Math.max(c1,c)});return [r0,c0,r1,c1]}
function interpMode(m){var o=T.cur,ids=selIds();if(!ids)return;var R=selRect(),r0=R[0],c0=R[1],r1=R[2],c1=R[3],V=tblVals(o,T.bin),at=function(r,c){return V[r*o.cols+c]},n=0;
 if((m=='h'&&c1==c0)||(m=='v'&&r1==r0)||((m=='2d'||m=='edge')&&(r1==r0||c1==c0))){alert(m=='h'?'เลือกให้กว้างอย่างน้อย 2 คอลัมน์':m=='v'?'เลือกให้สูงอย่างน้อย 2 แถว':'เลือกเป็นสี่เหลี่ยมอย่างน้อย 2×2');return}
 snap(o);
 ids.forEach(function(i){var r=i/o.cols|0,c=i%o.cols,v;
  if(m=='h'){var cs=ids.filter(function(j){return (j/o.cols|0)==r}).map(function(j){return j%o.cols}),a=Math.min.apply(0,cs),b=Math.max.apply(0,cs);if(a==b||c==a||c==b)return;v=at(r,a)+(at(r,b)-at(r,a))*axT(o.x,a,b,c)}
  else if(m=='v'){var rs=ids.filter(function(j){return j%o.cols==c}).map(function(j){return j/o.cols|0}),a=Math.min.apply(0,rs),b=Math.max.apply(0,rs);if(a==b||r==a||r==b)return;v=at(a,c)+(at(b,c)-at(a,c))*axT(o.y,a,b,r)}
  else if(m=='2d'){if((r==r0||r==r1)&&(c==c0||c==c1))return;var u=axT(o.x,c0,c1,c),w=axT(o.y,r0,r1,r);v=(1-u)*(1-w)*at(r0,c0)+u*(1-w)*at(r0,c1)+(1-u)*w*at(r1,c0)+u*w*at(r1,c1)}
  else{if(r==r0||r==r1||c==c0||c==c1)return;var u2=axT(o.x,c0,c1,c),w2=axT(o.y,r0,r1,r);v=((at(r,c0)+(at(r,c1)-at(r,c0))*u2)+(at(r0,c)+(at(r1,c)-at(r0,c))*w2))/2}
  setCell(o,i,v);n++});
 drawMap();$('tMsg').textContent='คำนวณใหม่ '+n+' ช่อง (ย้อนได้ด้วย ↶)'}
function interpSheet(){var o=T.cur;if(!o||o.k!='table'){alert('เปิดตารางก่อน');return}
 iOpen('Map Interpolation · คำนวณค่าระหว่างช่อง','<div class="fx">เลือกช่องในตารางก่อน แอปจะคิดค่าช่องตรงกลางใหม่จากช่องริม โดยดูระยะห่างจริงของแกน (เช่น รอบ 4000→6000→9000 ไม่ได้ห่างเท่ากัน) · ช่องริมที่ใช้เป็นต้นแบบจะไม่ถูกแก้ · เลือกอยู่ '+T.sel.size+' ช่อง</div>'+
  '<div class="mg"><button data-im="h">↔ แนวนอน (ตามแกน X)</button><button data-im="v">↕ แนวตั้ง (ตามแกน Y)</button><button data-im="2d">◰ 2 มิติ จาก 4 มุม</button><button data-im="edge">▣ เติมด้านในจากขอบ 4 ด้าน</button><button class="g" data-im="sm">ปรับให้เรียบ</button></div>');
 $('iB').onclick=function(e){var b=e.target.closest('[data-im]');if(!b)return;iClose();if(b.dataset.im=='sm')opSmooth();else interpMode(b.dataset.im)}}

