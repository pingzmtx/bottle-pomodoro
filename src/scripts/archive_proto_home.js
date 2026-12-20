/*
 * 函数索引（TOC）：openBackfillSheet/openDaySheet/bindDayClick/syncDraft/renderCreate/renderStep1/renderStep2/openSheet/closeSheet/confirmDialog/openRecordSheet/periodMaxDays（+8 更多）
 */
// @layer: L1
/* ============================================================
 * 01fC · 档案原型 UI（3/4）：原样移植《瓶子专注·档案功能原型》v7 的业务脚本
 * 适配点：DOM+CSS 挂 Shadow DOM（App 样式零干扰）；数据挂 appData.archive（load/save 走
 *        ensureArchiveData/saveData）；去掉 seed() 假数据与自有 localStorage；data-act → data-arc；
 *        壳 id 前缀 arc；删掉假状态栏；图表用 App 已加载的 ECharts；末尾文件挂 openArchive/closeArchive。
 * ============================================================ */
/* v7：批量补卡——列出最近未记的日期，预填上次值，勾选后一次保存多条 */
function openBackfillSheet(p){
  const dims=dimsOf(p), multi=dims.length>1;
  const span=S.bfSpan||14;
  const done=new Set(recsOf(p.id).filter(r=>dims.some(d=>rv(r,d.id)!=null)).map(r=>r.date));
  const days=[];
  for(let i=span-1;i>=1;i--){ const d=new Date(); d.setDate(d.getDate()-i); const k=ymd(d); if(!done.has(k)) days.push(k); }
  const series=dims.map(d=>dimRecs(p,d).map(r=>[r.date,rv(r,d.id)]));
  const prevVal=(di,day)=>{ const arr=series[di]; let v=null; for(const it of arr){ if(it[0]<=day) v=it[1]; else break; } return v==null&&arr.length?arr[0][1]:v; };
  const wd=d=>['周日','周一','周二','周三','周四','周五','周六'][new Date(d+'T00:00:00').getDay()];
  openSheet('<div class="sheet-mask"><div class="sheet">'+
    '<div class="grab"></div>'+
    '<div class="sheet-h"><span class="sheet-ic" style="background:'+arcRgba(p.color,.1)+';color:'+p.color+'">'+ic('calendar',20)+'</span>'+
      '<div class="sh-t"><b>补记漏掉的日期</b><span>'+esc(p.name)+' · 勾上要补的日期，保存后一次写入</span></div>'+
      '<button class="icon-btn ghost sm" data-x>'+ic('close',16,2.2)+'</button></div>'+
    '<div class="tper-row"><span>看最近</span><div class="mini-seg">'+[14,30].map(n=>'<button data-bfspan="'+n+'" class="'+(span===n?'on':'')+'">'+n+' 天</button>').join('')+'</div></div>'+
    (days.length?'<div class="bf-list">'+days.map(k=>'<label class="bf-row">'+
      '<input type="checkbox" data-bfck="'+k+'" checked>'+
      '<span class="bf-d"><b>'+shortYMD(k)+'</b><em>'+wd(k)+'</em></span>'+
      dims.map((d,i)=>'<span class="bf-in"><em>'+(multi?esc(d.name||('分项 '+(i+1))):'')+'</em><input inputmode="decimal" data-bfv="'+k+'|'+d.id+'" value="'+(prevVal(i,k)!=null?esc(fv(prevVal(i,k))):'')+'"><i>'+esc(dUnit(p,d))+'</i></span>').join('')+
    '</label>').join('')+'</div>'
      :'<div class="day-none" style="margin:8px 0 16px">最近 '+span+' 天都记过了，没有要补的</div>')+
    '<em class="hint" style="display:block;margin:0 2px 12px">输入框里预填的是该日期之前最近一次的值，可逐行改；没勾的不会写入</em>'+
    (days.length?'<button class="btn primary block" id="bfSave">保存 '+days.length+' 条</button>':'')+
    '<div style="height:10px"></div>'+
  '</div></div>');
  const layer=$('#arcSheetLayer');
  const btn=layer.querySelector('#bfSave');
  const upd=()=>{ if(!btn) return; const n=layer.querySelectorAll('[data-bfck]:checked').length; btn.textContent='保存 '+n+' 条'; btn.disabled=!n; };
  layer.querySelectorAll('[data-bfck]').forEach(c=>c.onchange=upd);
  layer.querySelectorAll('[data-bfspan]').forEach(b=>b.onclick=()=>{ S.bfSpan=Number(b.dataset.bfspan); openBackfillSheet(p); });
  layer.querySelectorAll('[data-x]').forEach(b=>b.onclick=closeSheet);
  layer.querySelector('.sheet-mask').onclick=e=>{ if(e.target.classList.contains('sheet-mask')) closeSheet(); };
  if(btn) btn.onclick=()=>{
    const add=[];
    layer.querySelectorAll('[data-bfck]:checked').forEach(c=>{
      const k=c.dataset.bfck, vals={};
      dims.forEach(d=>{
        const inp=layer.querySelector('[data-bfv="'+k+'|'+d.id+'"]'); if(!inp) return;
        const raw=(inp.value||'').trim().replace(',','.'); if(raw==='') return;
        const v=parseFloat(raw); if(!isNaN(v)) vals[d.id]=Math.round(v*100)/100;
      });
      if(Object.keys(vals).length) add.push({id:uid(),pid:p.id,date:k,vals:vals,note:''});
    });
    if(!add.length){ toast('填一个数值再保存'); return; }
    db.records=db.records.concat(add);
    save(); closeSheet(); render(false); toast('已补记 '+add.length+' 条');
  };
  upd();
}

/* v7：点图表上的某天 / 某周，看当天各笔明细，并可补记或改某一条 */
function openDaySheet(p,key,gran){
  const dims=dimsOf(p), multi=dims.length>1;
  const rs=recsOf(p.id).filter(r=>gran==='day'?r.date===key:bucketKey(r.date,gran)===key);
  const wd=['周日','周一','周二','周三','周四','周五','周六'][new Date(key+'T00:00:00').getDay()];
  const title=gran==='day'?(key.slice(5).replace('-','/')+' '+wd):bucketLabel(key,gran);
  const rows=rs.map(r=>'<button class="day-row" data-rid="'+r.id+'">'+
    '<span class="dr-d">'+shortYMD(r.date)+'</span>'+
    '<span class="dr-v">'+dims.map((d,i)=>{ const v=rv(r,d.id); if(v==null) return ''; const star=(typeof arcIsStar==='function')&&arcIsStar(p); return (multi&&d.name?'<em>'+esc(d.name)+'</em> ':'')+'<b>'+(star?arcStarText(v):fv(v))+'</b> '+(star?'':dUnit(p,d)); }).filter(Boolean).join(' &nbsp; ')+'</span>'+
    '<span class="dr-n">'+(r.note?esc(r.note):'')+'</span><span class="dr-e">'+ic('edit',14,2.2)+'</span></button>').join('');
  openSheet('<div class="sheet-mask"><div class="sheet">'+
    '<div class="grab"></div>'+
    '<div class="sheet-h"><span class="sheet-ic" style="background:'+arcRgba(p.color,.12)+';color:'+p.color+'">'+ic(p.icon,20)+'</span>'+
      '<div class="sh-t"><b>'+title+'</b><span>'+esc(p.name)+' · '+(rs.length?rs.length+' 条记录':'没有记录')+'</span></div>'+
      '<button class="icon-btn ghost sm" data-x>'+ic('close',16,2.2)+'</button></div>'+
    '<div class="day-list-sheet">'+(rows||'<div class="day-none">'+(gran==='day'?'这一天还没有记录，可以补记一笔':'这一期还没有记录')+'</div>')+'</div>'+
    '<button class="btn primary block" id="dayAdd">+ '+(gran==='day'?'补记这一天':'记一笔')+'</button>'+
    '<div style="height:8px"></div>'+
  '</div></div>');
  const layer=$('#arcSheetLayer');
  layer.querySelector('[data-x]').onclick=closeSheet;
  layer.querySelector('.sheet-mask').onclick=e=>{ if(e.target.classList.contains('sheet-mask')) closeSheet(); };
  layer.querySelectorAll('[data-rid]').forEach(b=>b.onclick=()=>{ const r=db.records.find(x=>x.id===b.dataset.rid); if(r) openRecordSheet(p.id,r); });
  layer.querySelector('#dayAdd').onclick=()=>openRecordSheet(p.id,null,{date:gran==='day'?key:todayStr()});
}
function bindDayClick(el,mode,p,gran){
  const inst=el&&echarts.getInstanceByDom(el); if(!inst) return;
  inst.on('click',function(par){
    if(mode==='cal'){ const k=par&&par.value&&par.value[0]; if(k) openDaySheet(p,k,'day'); }
    else { const k=__mainKeys&&__mainKeys[par.dataIndex]; if(k) openDaySheet(p,k,gran); }
  });
}

/* ---------- create wizard ---------- */
function syncDraft(){
  if(S.view!=='create'||S.step!==2||!S.draft) return;
  const g=id=>{ const el=$('#'+id); return el?el.value:null; };
  const n=g('cName'); if(n!==null) S.draft.name=n;
  const u=g('cUnit'); if(u!==null) S.draft.unit=u;
  const c=g('cCat'); if(c!==null) S.draft.cat=c;
  const t=g('cTarget'); if(t!==null) S.draft.target=t;
  const ds=g('cDesc'); if(ds!==null) S.draft.desc=ds;
  if(S.draft.dims&&S.draft.dims.length){
    $$('#arcScreen [data-dn]').forEach(inp=>{ const i=Number(inp.dataset.dn), x=S.draft.dims[i]; if(x) x.name=(inp.value||'').trim(); });
    $$('#arcScreen [data-du]').forEach(inp=>{ const i=Number(inp.dataset.du), x=S.draft.dims[i]; if(x) x.unit=(inp.value||'').trim(); });
    $$('#arcScreen [data-dt]').forEach(inp=>{
      const i=Number(inp.dataset.dt), x=S.draft.dims[i]; if(!x) return;
      const raw=(inp.value||'').trim();
      x.target=raw===''?null:raw;
    });
  }
  /* 单选 / 清单：选项名输入框（改名保留原 id，不丢历史记录） */
  if(Array.isArray(S.draft.opts)){
    $$('#arcScreen [data-on]').forEach(inp=>{
      const i=Number(inp.dataset.on), x=S.draft.opts[i];
      if(x) x.name=(inp.value||'').trim();
    });
  }
}
function renderCreate(sc){
  if(S.step===1) return renderStep1(sc);
  renderStep2(sc);
}
function renderStep1(sc){
  const keys=Object.keys(KINDS);
  sc.innerHTML='<div class="page">'+
    '<header class="topbar"><button class="icon-btn ghost" data-arc="cback">'+ic('back',20,2.1)+'</button><div class="tb-title">新建档案</div><span style="width:38px"></span></header>'+
    '<div class="step-head"><span class="step-no">第 1 步 / 共 2 步</span><h2>想记录哪类数据？</h2><p>选一个最接近的类型；下一步自己定名称、分项和图表</p></div>'+
    '<div class="tpl-grid">'+
      keys.map(k=>{
        const t=KINDS[k];
        return '<button class="tpl" data-arc="tpl" data-k="'+k+'">'+
          '<span class="tpl-ic" style="background:'+arcRgba(t.color,.1)+';color:'+t.color+'">'+ic(t.icon,21)+'</span>'+
          '<b>'+t.tpl+'</b><span>'+esc(t.examples)+'</span>'+
        '</button>';
      }).join('')+
      '<button class="tpl custom" data-arc="tpl" data-k="custom">'+
        '<span class="tpl-ic">'+ic('sparkles',21)+'</span>'+
        '<div><b>都不太像？自定义</b><span>名称、单位、分项、图表全部自己定，建好也能改</span></div>'+
      '</button>'+
    '</div><div style="height:26px"></div>'+
  '</div>';
}
function renderStep2(sc){
  const d=S.draft||{};
  const editing=!!S.editId;
  const kind=d.kind||'measure';
  const k=KINDS[kind]||KINDS.measure;
  const ext=(typeof arcIsExt==='function')&&arcIsExt({kind:kind});
  const isCheckin=kind==='checkin';
  const hasOpts=kind==='choice'||kind==='checklist';
  const isScore=kind==='score';
  const existing=[...new Set(db.profiles.map(x=>x.cat))];
  const presets=(!editing&&d.presets)?d.presets:[];
  const dims=d.dims||[];
  const views=(typeof arcViewsFor==='function')?arcViewsFor({kind:kind}):VIEW_ORDER;
  const chart=views.indexOf(d.chart)>-1?d.chart:((typeof arcDefaultChart==='function')?arcDefaultChart(kind):'line');
  const unitPh=kind==='count'?'次 / 题 / 杯':(kind==='measure'?'kg / cm':(kind==='duration'?'分钟 / 小时':(kind==='progress'?'%':(kind==='score'||kind==='mood'?'分':'可选'))));
  const showTarget=!ext||isCheckin;
  const showFreq=!ext||isCheckin||isScore;
  const preTag=pr=>(pr[3]&&pr[3].length?'（'+esc(pr[3].join('/'))+'）':'')+(pr[4]&&pr[4].length?'：'+esc(pr[4].join('/')):'');

  /* v6.3：更多设置不再折叠——默认全部展开，避免用户注意不到被收起的选项 */
  const advBody=
    '<div class="fld-row">'+
      (ext?'':'<div class="fld"><span>单位</span><input id="cUnit" class="txt" value="'+esc(d.unit||'')+'" placeholder="'+unitPh+'" maxlength="8"></div>')+
      '<div class="fld"><span>档案夹</span><input id="cCat" class="txt" list="catList" value="'+esc(d.cat||'')+'" placeholder="学习 / 健康" maxlength="10">'+
        '<datalist id="catList">'+existing.map(c=>'<option value="'+esc(c)+'">').join('')+'</datalist></div>'+
    '</div>'+
    (showFreq?'<div class="fld"><span>多久记一次</span>'+
      '<div class="seg wide">'+[['day','每天'],['week','每周'],['month','每月'],['year','每年']].map(f=>'<button class="'+(d.freq===f[0]?'on':'')+'" data-arc="freq" data-k="'+f[0]+'">'+f[1]+'</button>').join('')+'</div>'+
      '<em class="hint">折线图、柱状图默认按这个周期汇总</em></div>':'')+
    (showTarget?(dims.length<=1?'<div class="fld"><span>目标值 <i>可选</i></span>'+
      '<input id="cTarget" class="txt" inputmode="decimal" value="'+(d.target!==''&&d.target!=null?esc(String(d.target)):'')+'" placeholder="例如 30；图上会画目标虚线，仪表按它算完成"></div>'
    :'<em class="hint" style="display:block;margin:-2px 2px 10px">上方每个分项都可在自己那一行直接填单位与目标（留空 = 不设）；目标的方向与周期建好后在详情页「分项与目标」里改</em>'):'')+
    '<div class="fld inline"><span>主题色</span>'+
      '<div class="swatches">'+PALETTE.map(c=>'<button class="sw '+(d.color===c?'on':'')+'" data-arc="color" data-c="'+c+'" style="background:'+c+'"></button>').join('')+'</div></div>'+
    (ext?'':'<div class="fld"><span>数值怎么汇总 <i>一个周期里有多次记录时</i></span>'+
      '<div class="seg wide">'+[['avg','平均'],['sum','合计'],['last','最新'],['max','最大']].map(a=>'<button class="'+(((d.agg||k.agg||'avg')===a[0])?'on':'')+'" data-arc="agg" data-k="'+a[0]+'">'+a[1]+'</button>').join('')+'</div>'+
      '<em class="hint">折线 / 柱状把同一周期里的多条记录按它合成一个值；体重这类用「平均 / 最新」，刷题、时长用「合计」</em></div>')+
    '<div class="fld"><span>图标</span><div class="icon-pick">'+['star','sparkles','target','flame','heart','book','pen','smile','award','clock','ruler','hash'].map(n=>'<button class="ipick '+(((d.icon||k.icon)===n)?'on':'')+'" data-arc="icon" data-k="'+n+'" aria-label="图标 '+n+'">'+ic(n,18)+'</button>').join('')+'</div></div>'+
    (ext?'':'<div class="fld"><span>允许负数</span>'+
      '<div class="seg wide">'+[['0','不允许'],['1','允许']].map(o=>'<button class="'+((d.allowNegative?'1':'0')===o[0]?'on':'')+'" data-arc="allowneg" data-k="'+o[0]+'">'+o[1]+'</button>').join('')+'</div></div>')+
    '<div class="fld"><span>说明 <i>可选</i></span>'+
      '<input id="cDesc" class="txt" value="'+esc(d.desc||'')+'" placeholder="一句话说明这份档案记什么"></div>';

  sc.innerHTML='<div class="page">'+
    '<header class="topbar"><button class="icon-btn ghost" data-arc="cback">'+ic('back',20,2.1)+'</button><div class="tb-title">'+(editing?'编辑档案':'新建档案')+'</div><span style="width:38px"></span></header>'+
    '<div class="step-head"><span class="step-no">'+(editing?'修改档案':'第 2 步 / 共 2 步')+'</span>'+
      '<div class="pf-preview"><span class="pc-ic" style="background:'+arcRgba(d.color||'#E8553A',.1)+';color:'+(d.color||'#E8553A')+'">'+ic(d.icon||'sparkles',21)+'</span>'+
      '<h2>'+esc(d.name||(editing?(d.name||''):'新档案'))+'</h2></div>'+
      '<p>'+(editing?'改完保存即可，已有的记录不会丢':k.desc)+'</p></div>'+
    '<div class="form">'+
      '<div class="fld"><span>名称</span><input id="cName" class="txt" value="'+esc(d.name||'')+'" placeholder="'+(presets.length?'起个名字，或点下面的例子':'给档案起个名字')+'" maxlength="20">'+
        (presets.length?'<div class="presets"><em class="hint">没想好？点一个例子会自动填好名称、单位、分类'+(hasOpts?'和选项':(isScore?'和分项':''))+'</em>'+
          presets.map((pr,i)=>'<button class="pre" data-arc="pre" data-i="'+i+'">'+esc(pr[0])+preTag(pr)+'</button>').join('')+'</div>':'')+
      '</div>'+
      (isCheckin&&typeof arcHabitPickHtml==='function'?arcHabitPickHtml(d,S.editId):'')+
      (hasOpts&&typeof arcOptsBlock==='function'?arcOptsBlock(d):'')+
      (isScore?'<div class="fld"><span>评分方式</span>'+
        '<div class="seg wide">'+[['','数字分'],['stars','五星']].map(o=>'<button class="'+(((d.rateMode==='stars')===(o[0]==='stars'))?'on':'')+'" data-arc="ratemode" data-k="'+o[0]+'">'+o[1]+'</button>').join('')+'</div>'+
        '<em class="hint">五星：录入时点 1–5 颗星，列表与详情显示 ★；数字分沿用原来的打分数值</em></div>':'')+
      (ext?'':'<div class="fld"><span>分项 <i>可选，可添加多个；名称、单位、目标都能直接改</i></span>'+
        (dims.length?'<div class="dim-edit">'+dims.map((x,i)=>'<span class="de-row">'+
          '<i class="dot" style="background:'+dimColor(d,i)+'"></i>'+
          '<input class="de-name" data-dn="'+i+'" value="'+esc(x.name||'')+'" placeholder="分项名" maxlength="8">'+
          '<input class="de-unit" data-du="'+i+'" value="'+esc(x.unit||'')+'" placeholder="'+esc(d.unit||'单位')+'" maxlength="6" title="这个分项的单位，留空继承档案单位">'+
          (dims.length>1?'<input class="de-tgt" data-dt="'+i+'" inputmode="decimal" value="'+(x.target!=null&&x.target!==''?esc(String(x.target)):'')+'" placeholder="目标">':'')+
          '<button class="de-x" data-arc="rmdim" data-i="'+i+'" aria-label="移除分项">'+ic('close',13,2.5)+'</button></span>').join('')+'</div>':'')+
        '<div class="dim-add"><input id="dimIn" class="txt" placeholder="如 语文，填好点添加" maxlength="8"><button data-arc="adddim">添加</button></div>'+
        '<em class="hint">只记一个数就留空；每个分项可有自己的单位与目标</em></div>')+
      '<div class="fld"><span>图表 <i>用什么图来看，建好也能换</i></span>'+
        '<div class="vpick-grid">'+views.map(v=>'<button class="vpick '+(chart===v?'on':'')+'" data-arc="vchart" data-v="'+v+'"><b>'+VIEWS[v].name+'</b><span>'+VIEWS[v].how+'</span></button>').join('')+'</div></div>'+
      '<div class="more-bar"><b>更多设置</b><em>不填也有默认值 · 建好后也能改</em></div>'+
      advBody+
    '</div>'+
    '<div class="save-dock"><button class="btn primary block" data-arc="savePf">'+(editing?'保存修改':'创建档案')+'</button></div>'+
  '</div>';
  const di=$('#dimIn');
  if(di) di.addEventListener('keydown',e=>{ if(e.key==='Enter'){ e.preventDefault(); const b=$('[data-arc="adddim"]'); if(b) b.click(); } });
  const oi=$('#optIn');
  if(oi) oi.addEventListener('keydown',e=>{ if(e.key==='Enter'){ e.preventDefault(); const b=$('[data-arc="optadd"]'); if(b) b.click(); } });
}

/* ---------- sheets ---------- */
function openSheet(html){
  const layer=$('#arcSheetLayer');
  layer.classList.remove('open');
  layer.innerHTML=html;
  requestAnimationFrame(()=>requestAnimationFrame(()=>layer.classList.add('open')));
}
function closeSheet(){
  const l=$('#arcSheetLayer');
  l.classList.remove('open');
  setTimeout(()=>{ if(!l.querySelector('.dlg-mask')){ l.innerHTML=''; l.classList.remove('dlg-open'); } },260);
}
function confirmDialog(title,desc,onOk,danger){
  const layer=$('#arcSheetLayer');
  const old=layer.querySelector('.dlg-mask'); if(old) old.remove();
  const d=document.createElement('div'); d.className='dlg-mask';
  d.innerHTML='<div class="dlg"><b>'+esc(title)+'</b><p>'+esc(desc)+'</p><div class="dlg-btns"><button class="cancel">取消</button><button class="ok '+(danger?'dl':'')+'">'+(danger?'删除':'确定')+'</button></div></div>';
  layer.classList.add('dlg-open');
  layer.appendChild(d);
  const done=()=>{ d.remove(); if(!layer.querySelector('.dlg-mask')&&!layer.querySelector('.sheet-mask')) layer.classList.remove('dlg-open'); };
  d.querySelector('.cancel').onclick=done;
  d.querySelector('.ok').onclick=()=>{ done(); if(onOk) onOk(); };
  d.onclick=e=>{ if(e.target===d) done(); };
}

function openRecordSheet(pid,rec,opts){
  opts=opts||{};
  const editing=!!rec;
  const p=pf(editing?rec.pid:pid); if(!p) return;
  /* 扩展类型（打卡/文字/单选/清单/事件）与五星评分：交给扩展录入弹层（UI 层，经 UIFX 门面） */
  if(typeof arcIsExt==='function'&&(arcIsExt(p)||arcIsStar(p))){
    if(UIFX.arcExtSheet(p,rec||null,opts)) return;
  }
  const dims=dimsOf(p);
  const multi=dims.length>1;
  const yest=(()=>{const x=new Date(); x.setDate(x.getDate()-1); return ymd(x);})();
  const SUM=p.agg==='sum';
  /* 上次记的值（用于占位与「点一下填入」），编辑时不显示 */
  const last0=(()=>{ if(editing||multi) return null; const rs=dimRecs(p,dims[0]).filter(r=>r.date<=todayStr()); const l=rs[rs.length-1]; return l?{v:rv(l,dims[0].id),date:l.date}:null; })();
  const lasts=dims.map(d=>{ if(editing) return null; const rs=dimRecs(p,d).filter(r=>r.date<=todayStr()); const l=rs[rs.length-1]; return l?rv(l,d.id):null; });
  const initDate=editing?rec.date:(opts.date||todayStr());
  const hadToday=!editing&&SUM&&recsOf(p.id).some(r=>r.date===initDate&&dims.some(d=>rv(r,d.id)!=null));
  let valHtml;
  if(!multi){
    const quick=[];
    if(last0) quick.push('<button type="button" class="last-fill" id="rLast">上次 '+fv(last0.v)+(dUnit(p,dims[0])?' '+esc(dUnit(p,dims[0])):'')+' · '+shortYMD(last0.date)+'，点一下填入</button>');
    if(p.kind==='count') quick.push('<button type="button" class="last-fill" id="rPlus">+1</button>');
    valHtml='<div class="big-wrap"><input id="rVal" class="big-num" inputmode="decimal" autocomplete="off" placeholder="'+(last0?fv(last0.v):'0')+'" value="'+(editing&&rv(rec,dims[0].id)!=null?String(+Number(rv(rec,dims[0].id)).toFixed(2)):'')+'"><span class="big-unit">'+esc(dUnit(p,dims[0]))+'</span></div>'+
      (quick.length?'<div class="quick-row">'+quick.join('')+'</div>':'');
  } else {
    valHtml='<div class="dv-list">'+dims.map((d,i)=>{
      const v=editing?rv(rec,d.id):null;
      return '<label class="dv-row"><span class="dot" style="background:'+dimColor(p,i)+'"></span><span class="dv-n">'+esc(d.name||('分项 '+(i+1)))+(lasts[i]!=null?'<em>上次 '+fv(lasts[i])+'</em>':'')+'</span>'+
        '<input data-dim="'+d.id+'" inputmode="decimal" autocomplete="off" placeholder="'+(lasts[i]!=null?fv(lasts[i]):'—')+'" value="'+(v!=null?String(+Number(v).toFixed(2)):'')+'">'+
        '<span class="dv-u">'+esc(dUnit(p,d))+'</span></label>';
    }).join('')+'</div>';
  }
  openSheet('<div class="sheet-mask"><div class="sheet">'+
    '<div class="grab"></div>'+
    '<div class="sheet-h">'+
      '<span class="sheet-ic" style="background:'+arcRgba(p.color,.1)+';color:'+p.color+'">'+ic(p.icon,20)+'</span>'+
      '<div class="sh-t"><b>'+(editing?'编辑记录':(opts.first?'记下第一笔':(hadToday?'再记一笔':'记一笔')))+'<span>'+esc(p.name)+(multi?' · '+dims.length+' 个分项':' · '+esc(dUnit(p,dims[0])))+'</span></div>'+
      '<button class="icon-btn ghost sm" data-x>'+ic('close',16,2.2)+'</button>'+
    '</div>'+
    valHtml+
    '<div class="qdate">'+
      '<button data-qd="'+todayStr()+'">今天</button>'+
      '<button data-qd="'+yest+'">昨天</button>'+
      '<label class="dinput">'+ic('calendar',15)+'<input type="date" id="rDate" max="'+todayStr()+'" value="'+initDate+'"></label>'+
    '</div>'+
    '<div id="rToday" class="today-mini" hidden></div>'+
    '<div id="rDup" class="dup-hint" hidden></div>'+
    '<input id="rNote" class="txt" placeholder="备注（可选），比如这次的情况" value="'+esc(editing?rec.note:'')+'">'+
    '<button class="btn primary block" id="rSave">'+(editing?'保存修改':'保存')+'</button>'+
    (editing?'<button class="btn text danger block" id="rDel">删除这条记录</button>':'')+
  '</div></div>');
  const layer=$('#arcSheetLayer');
  const dateEl=layer.querySelector('#rDate');
  const lastBtn=layer.querySelector('#rLast');
  if(lastBtn&&last0) lastBtn.onclick=()=>{ const inp=layer.querySelector('#rVal'); if(inp){ inp.value=String(last0.v); inp.focus(); } };
  const plusBtn=layer.querySelector('#rPlus');
  if(plusBtn) plusBtn.onclick=()=>{ const inp=layer.querySelector('#rVal'); if(!inp) return; const cur=parseFloat((inp.value||'0').replace(',','.'))||0; inp.value=String(Math.round((cur+1)*100)/100); inp.focus(); };
  /* v6.1：计次/时长（合计型）同一天可记多笔，累加；数值型（平均/最新）一天一条，录到已有日期就更新那一条 */
  const recsOn=date=>recsOf(p.id).filter(r=>r.date===date && (!editing||r.id!==rec.id) && dims.some(d=>rv(r,d.id)!=null));
  const findDup=date=>SUM?null:recsOn(date)[0];
  const dupEl=layer.querySelector('#rDup'), todayEl=layer.querySelector('#rToday');
  const syncDup=()=>{
    const date=dateEl.value||todayStr();
    const list=recsOn(date);
    dupEl.hidden=true; dupEl.textContent=''; todayEl.hidden=true; todayEl.textContent='';
    if(!list.length) return;
    if(SUM){
      if(editing) return;
      const parts=dims.map((d,i)=>{ let s=0,has=false; list.forEach(r=>{ const v=rv(r,d.id); if(v!=null){ s+=v; has=true; } }); return has?((multi?esc(d.name||'')+' ':'')+fv(s)+(dUnit(p,d)?' '+esc(dUnit(p,d)):'')):''; }).filter(Boolean);
      todayEl.hidden=false;
      todayEl.textContent='这一天已记 '+parts.join(' / ')+'（'+list.length+' 笔），这次会追加为新的一笔，不覆盖原来的';
      return;
    }
    const hit=list[list.length-1];
    const sum=dims.map(d=>{ const v=rv(hit,d.id); return v==null?'':(multi?esc(d.name||'')+' ':'')+fv(v); }).filter(Boolean).join(' / ');
    dupEl.hidden=false;
    dupEl.textContent=editing?('这一天还有另一条记录（'+sum+'）。请改个日期，或删掉这一条后直接改那一条。'):('这一天已经记过了（'+sum+'）。保存会用这次的数值更新那一条，不会多出一条。');
  };
  const syncChips=()=>{ layer.querySelectorAll('[data-qd]').forEach(b=>b.classList.toggle('on',b.dataset.qd===dateEl.value)); syncDup(); };
  syncChips();
  layer.querySelectorAll('[data-qd]').forEach(b=>b.onclick=()=>{ dateEl.value=b.dataset.qd; syncChips(); });
  dateEl.onchange=syncChips;
  layer.querySelector('[data-x]').onclick=closeSheet;
  layer.querySelector('.sheet-mask').onclick=e=>{ if(e.target.classList.contains('sheet-mask')) closeSheet(); };
  const doSave=()=>{
    const beforeFlags=editing?null:goalReachedMap(p);
    let vals={};
    if(!multi){
      const raw=(layer.querySelector('#rVal').value||'').trim().replace(',','.');
      const v=parseFloat(raw);
      if(raw===''||isNaN(v)){ toast('先输入一个数值'); layer.querySelector('#rVal').focus(); return; }
      vals[dims[0].id]=Math.round(v*100)/100;
    } else {
      layer.querySelectorAll('[data-dim]').forEach(inp=>{
        const raw=(inp.value||'').trim().replace(',','.');
        if(raw==='') return;
        const v=parseFloat(raw);
        if(!isNaN(v)) vals[inp.dataset.dim]=Math.round(v*100)/100;
      });
      if(!Object.keys(vals).length){ toast('至少填一个分项的数值'); return; }
    }
    const date=dateEl.value||todayStr();
    if(date>todayStr()){ toast('不能记还没到的日期，换一天吧'); return; }
    const note=layer.querySelector('#rNote').value.trim();
    if(editing&&!SUM&&findDup(date)){ toast('这一天已经有一条记录了，改个日期，或直接改那一条'); return; }
    const commit=()=>{
      if(editing){ rec.vals=vals; rec.date=date; rec.note=note; toast('已更新'); }
      else if(findDup(date)){
        const hit=findDup(date);
        Object.assign(hit.vals,vals); if(note) hit.note=note;
        toast('已更新 '+shortYMD(date)+' 的记录');
      } else {
        db.records.push({id:uid(),pid:p.id,date:date,vals:vals,note:note});
        if(SUM&&!multi){
          const same=db.records.filter(r=>r.pid===p.id&&r.date===date);
          const tot=same.reduce((a,r)=>a+(rv(r,dims[0].id)||0),0);
          toast('已记下 · '+(date===todayStr()?'今日':'当日')+'累计 '+fv(tot)+(dUnit(p,dims[0])?' '+dUnit(p,dims[0]):'')+(same.length>1?'（'+same.length+' 笔）':''));
        } else toast('已记下');
      }
      save(); closeSheet(); render(false);
      if(!editing){ const hitMsg=goalHitMsg(p,beforeFlags); if(hitMsg) setTimeout(()=>toast('目标达成：'+hitMsg),90); }
    };
    const negs=Object.keys(vals).filter(k=>vals[k]<0);
    if(negs.length&&!p.allowNegative){
      const same=editing&&negs.every(k=>vals[k]===rv(rec,k));
      if(!same){ toast('这份档案不允许记负数'); return; }
    }
    const warns=[];
    if(!editing&&!multi){
      const v0=vals[dims[0].id];
      const hist=dimRecs(p,dims[0]).filter(r=>r.date!==date).slice(-30).map(r=>rv(r,dims[0].id)).sort((a,b)=>a-b);
      if(hist.length>=5&&v0>0){
        const med=hist[Math.floor(hist.length/2)];
        /* 合计型（一天记多笔）单笔波动本来就大，只在明显离谱（>3 倍中位数）时才问 */
        const hit=p.agg==='sum'?(v0>med*3):(Math.abs(v0-med)>Math.abs(med)*0.5);
        if(med>0&&hit) warns.push('这次 '+fv(v0)+(dUnit(p,dims[0])?' '+dUnit(p,dims[0]):'')+' 比平时（近 30 条中位数 '+fv(med)+'）'+(v0>med?'高':'低')+'不少');
      }
    }
    if(warns.length){ confirmDialog('确认保存这个数值？',warns.join('；')+'。确认没问题再保存。',commit); return; }
    commit();
  };
  layer.querySelector('#rSave').onclick=doSave;
  const firstInput=multi?layer.querySelector('[data-dim]'):layer.querySelector('#rVal');
  if(firstInput) firstInput.addEventListener('keydown',e=>{ if(e.key==='Enter'){ e.preventDefault(); doSave(); } });
  const del=layer.querySelector('#rDel');
  if(del) del.onclick=()=>confirmDialog('删除这条记录？','删除后无法恢复。',()=>{
    db.records=db.records.filter(x=>x.id!==rec.id); save(); closeSheet(); render(false); toast('已删除');
  },true);
  setTimeout(()=>{ if(firstInput) firstInput.focus(); },300);
}

function periodMaxDays(tp){ return {day:1,week:7,month:31,year:366}[tp]||1; }
function goalPreviewText(p,dim,dir,tp,raw){
  const pw={day:'每天',week:'每周',month:'每月',year:'每年'}[tp]||'每天';
  const aggName={sum:'合计',avg:'平均',last:'最新一次',max:'最高值'}[p.agg||'avg']||'平均';
  if(raw==='') return '留空：这一项不设目标';
  const num=parseFloat(String(raw).replace(',','.'));
  const tv=isNaN(num)?String(raw):fv(num);
  const du=dUnit(p,dim);
  if(dir==='cnt'){
    const lim=periodMaxDays(tp);
    if(!isNaN(num)&&num>lim) return pw+'最多只有 '+lim+' 天，填 '+tv+' 天没法达成';
    return pw+'有 '+tv+' 天记过就算达成（同一天记多笔算 1 天）';
  }
  if(dir==='le') return pw+aggName+' ≤ '+tv+(du?' '+du:'')+'，超过算未达成';
  return pw+aggName+' ≥ '+tv+(du?' '+du:'');
}
function openGoalSheet(p){
  const dims=dimsOf(p), multi=dims.length>1;
  const tper=goalPeriod(p);
  const aggName={sum:'合计',avg:'平均',last:'最新一次',max:'最高值'}[p.agg||'avg']||'平均';
  const DIRS=[['ge','达到'],['le','不超过'],['cnt','记够天数']];
  openSheet('<div class="sheet-mask"><div class="sheet">'+
    '<div class="grab"></div>'+
    '<div class="sheet-h"><span class="sheet-ic" style="background:'+arcRgba(p.color,.1)+';color:'+p.color+'">'+ic('target',20)+'</span>'+
      '<div class="sh-t"><b>目标设置</b><span>'+esc(p.name)+' · '+aggName+'对照目标</span></div>'+
      '<button class="icon-btn ghost sm" data-x>'+ic('close',16,2.2)+'</button></div>'+
    '<div class="goal-form">'+dims.map((d,i)=>{
      const dir=d.tdir||'ge';
      return '<div class="gf-item" data-gi="'+i+'">'+
        '<div class="gf-row">'+
          '<span class="dot" style="background:'+dimColor(p,i)+'"></span>'+
          '<span class="gf-n">'+esc(d.name||(multi?('分项 '+(i+1)):'目标值'))+'</span>'+
          '<input data-gt="'+i+'" inputmode="decimal" autocomplete="off" placeholder="不设" value="'+(d.target!=null?esc(String(d.target)):'')+'">'+
          '<em class="gf-u">'+esc(dir==='cnt'?'天':dUnit(p,d))+'</em>'+
          '<select class="gf-dir" data-gd="'+i+'" aria-label="目标方向">'+DIRS.map(o=>'<option value="'+o[0]+'"'+(dir===o[0]?' selected':'')+'>'+o[1]+'</option>').join('')+'</select>'+
        '</div>'+
        '<em class="gf-prev" data-gp="'+i+'"></em>'+
      '</div>';
    }).join('')+'</div>'+
    '<div class="tper-row"><span>统计周期</span><div class="mini-seg">'+[['day','每天'],['week','每周'],['month','每月'],['year','每年']].map(f=>'<button data-tper="'+f[0]+'" class="'+(tper===f[0]?'on':'')+'">'+f[1]+'</button>').join('')+'</div></div>'+
    '<button class="btn primary block" id="gSave">保存目标</button>'+
    '<div style="height:10px"></div>'+
  '</div></div>');
  const layer=$('#arcSheetLayer');
  const syncPrev=()=>{
    const tpEl=layer.querySelector('[data-tper].on');
    const tp=tpEl?tpEl.dataset.tper:tper;
    dims.forEach((d,i)=>{
      const inp=layer.querySelector('[data-gt="'+i+'"]');
      const sel=layer.querySelector('[data-gd="'+i+'"]');
      const el=layer.querySelector('[data-gp="'+i+'"]');
      const u=layer.querySelector('[data-gi="'+i+'"] .gf-u');
      const dir=sel?sel.value:'ge';
      if(u) u.textContent=dir==='cnt'?'天':dUnit(p,d);
      if(el) el.textContent=goalPreviewText(p,d,dir,tp,inp?(inp.value||'').trim():'');
    });
  };
  layer.querySelector('[data-x]').onclick=closeSheet;
  layer.querySelector('.sheet-mask').onclick=e=>{ if(e.target.classList.contains('sheet-mask')) closeSheet(); };
  layer.querySelectorAll('[data-tper]').forEach(b=>b.onclick=()=>{ layer.querySelectorAll('[data-tper]').forEach(x=>x.classList.toggle('on',x===b)); syncPrev(); });
  layer.querySelectorAll('[data-gt]').forEach(inp=>inp.addEventListener('input',syncPrev));
  layer.querySelectorAll('[data-gd]').forEach(sel=>sel.addEventListener('change',syncPrev));
  syncPrev();
  layer.querySelector('#gSave').onclick=()=>{
    const ins=[...layer.querySelectorAll('[data-gt]')], next=[];
    for(const inp of ins){
      const i=Number(inp.dataset.gt), d=dims[i]; if(!d) continue;
      const sel=layer.querySelector('[data-gd="'+i+'"]'); const dir=sel?sel.value:'ge';
      const raw=(inp.value||'').trim().replace(',','.');
      if(raw===''){ next.push([d,null,dir]); continue; }
      const v=parseFloat(raw);
      if(isNaN(v)||v<=0){ toast((d.name||'目标')+' 要填大于 0 的数字；不想设就留空'); inp.focus(); return; }
      const tpNow=layer.querySelector('[data-tper].on');
      const lim=periodMaxDays(tpNow?tpNow.dataset.tper:tper);
      if(dir==='cnt'&&v>lim){ toast({day:'每天',week:'每周',month:'每月',year:'每年'}[tpNow?tpNow.dataset.tper:tper]+'最多只有 '+lim+' 天'); inp.focus(); return; }
      next.push([d,Math.round(v*100)/100,dir]);
    }
    const tp=layer.querySelector('[data-tper].on');
    p.tperiod=tp?tp.dataset.tper:(p.freq||'day');
    next.forEach(a=>{ a[0].target=a[1]; a[0].tdir=a[1]==null?null:a[2]; });
    save(); closeSheet(); render(false); toast('目标已保存');
  };
  const f=layer.querySelector('[data-gt]'); if(f) setTimeout(()=>f.focus(),300);
}

/* v7：排序与置顶（按分类分组，组内 ↑ ↓ 调顺序，钉住始终最前；含分类管理入口） */
function openSortSheet(){
  const all=sortProfiles(db.profiles.filter(p=>!p.archivedAt));
  const groups=(typeof arcSortGroups==='function')?arcSortGroups(all):[{cat:'其他',items:all}];
  openSheet('<div class="sheet-mask"><div class="sheet">'+
    '<div class="grab"></div>'+
    '<div class="sheet-h"><span class="sheet-ic" style="background:var(--arc-muted-2);color:var(--ink2)">'+ic('bar',20)+'</span>'+
      '<div class="sh-t"><b>排序与置顶</b><span>首页按分类分组展示，组内按这个顺序</span></div>'+
      '<button class="icon-btn ghost sm" data-x>'+ic('close',16,2.2)+'</button></div>'+
    '<em class="hint" style="display:block;margin:0 2px 8px">点 ↑ ↓ 在分类内调顺序；「置顶」的档案在组内始终排最前</em>'+
    '<div style="margin:0 0 12px">'+(all.length?groups.map(g=>{
      const items=g.items;
      return '<div class="sort-grp"><div class="sort-top"><b>'+esc(g.cat||'其他')+'</b><span>'+items.length+' 份</span></div>'+
        items.map((p,i)=>'<div class="sort-row">'+
          '<span class="arch-ic" style="background:'+arcRgba(p.color,.1)+';color:'+p.color+'">'+ic(p.icon,17)+'</span>'+
          '<span class="arch-n"><b>'+esc(p.name)+'</b><em>'+(p.pin?'已置顶':'')+'</em></span>'+
          '<button class="arch-btn pin '+(p.pin?'on':'')+'" data-pin="'+p.id+'">'+ic('check',12,2.6)+(p.pin?'已置顶':'置顶')+'</button>'+
          '<button class="arch-btn sq" data-mv="up" data-id="'+p.id+'" '+(i===0?'disabled':'')+'>↑</button>'+
          '<button class="arch-btn sq" data-mv="down" data-id="'+p.id+'" '+(i===items.length-1?'disabled':'')+'>↓</button>'+
        '</div>').join('')+'</div>';
    }).join(''):'<div class="day-none" style="margin:6px 0 10px">还没有档案</div>')+'</div>'+
    '<button class="btn block" id="sortCat" style="margin-bottom:8px">'+ic('list',16)+' 管理分类</button>'+
    '<button class="btn primary block" id="sortDone">完成</button>'+
  '</div></div>');
  const layer=$('#arcSheetLayer');
  const groupOf=p=>sortProfiles(db.profiles.filter(x=>!x.archivedAt&&(x.cat||'其他')===(p.cat||'其他')));
  layer.querySelectorAll('[data-x]').forEach(b=>b.onclick=closeSheet);
  layer.querySelector('.sheet-mask').onclick=e=>{ if(e.target.classList.contains('sheet-mask')) closeSheet(); };
  layer.querySelectorAll('[data-pin]').forEach(b=>b.onclick=()=>{
    const p=pf(b.dataset.pin); if(!p) return;
    p.pin=!p.pin;
    save(); openSortSheet();
  });
  layer.querySelectorAll('[data-mv]').forEach(b=>b.onclick=()=>{
    const p=pf(b.dataset.id); if(!p) return;
    const grp=groupOf(p);
    grp.forEach((x,k)=>{ if(x.order==null) x.order=k; });
    const i=grp.findIndex(x=>x.id===p.id), j=b.dataset.mv==='up'?i-1:i+1;
    if(i<0||j<0||j>=grp.length) return;
    if(!!grp[i].pin!==!!grp[j].pin){ toast('置顶的档案在组内始终最前，先取消置顶再调'); return; }
    const t=grp[i].order; grp[i].order=grp[j].order; grp[j].order=t;
    save(); openSortSheet();
  });
  layer.querySelector('#sortCat').onclick=()=>{ if(typeof UIFX.openCatSheet==='function') UIFX.openCatSheet(); };
  layer.querySelector('#sortDone').onclick=()=>{ closeSheet(); render(false); toast('排序已保存'); };
}

/* v7：偏好设置（周起始日 / 小数位 / 目标达成提示） */
function openPrefsSheet(){
  const st=settings();
  const seg=(key,opts)=>'<div class="mini-seg" data-pref="'+key+'">'+opts.map(o=>'<button data-v="'+o[0]+'" class="'+(String(st[key]?1:0)===String(o[0])?'on':'')+'">'+o[1]+'</button>').join('')+'</div>';
  openSheet('<div class="sheet-mask"><div class="sheet">'+
    '<div class="grab"></div>'+
    '<div class="sheet-h"><span class="sheet-ic" style="background:var(--arc-muted-2);color:var(--ink2)">'+ic('edit',20)+'</span>'+
      '<div class="sh-t"><b>偏好设置</b><span>影响统计口径与数值显示</span></div>'+
      '<button class="icon-btn ghost sm" data-x>'+ic('close',16,2.2)+'</button></div>'+
    '<div style="height:6px"></div>'+
    '<div class="pref"><span>每周从哪天开始</span>'+seg('weekStart',[[1,'周一'],[0,'周日']])+'</div>'+
    '<div class="pref"><span>小数位</span>'+seg('decimals',[[0,'0 位'],[1,'1 位'],[2,'2 位']])+'</div>'+
    '<div class="pref"><span>目标达成提示</span>'+seg('goalFeedback',[[1,'开'],[0,'关']])+'</div>'+
    '<em class="hint" style="display:block;margin:0 2px 14px">周起始日影响「周」柱状 / 周目标 / 日历行首；小数位影响全站数值显示；提示开启后，记下的一笔刚好让本期目标达成时会提示一次。</em>'+
    '<button class="btn primary block" id="pSave">保存偏好</button>'+
  '</div></div>');
  const layer=$('#arcSheetLayer');
  const close=()=>{ closeSheet(); render(false); };
  layer.querySelector('[data-x]').onclick=close;
  layer.querySelector('.sheet-mask').onclick=e=>{ if(e.target.classList.contains('sheet-mask')) close(); };
  layer.querySelectorAll('[data-pref]').forEach(g=>{
    g.querySelectorAll('button').forEach(b=>b.onclick=()=>{ g.querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b)); });
  });
  layer.querySelector('#pSave').onclick=()=>{
    const val=k=>{ const b=layer.querySelector('[data-pref="'+k+'"] button.on'); return b?Number(b.dataset.v):null; };
    const next=Object.assign({},settings(),{weekStart:val('weekStart'),decimals:val('decimals'),goalFeedback:!!val('goalFeedback')});
    db.settings=Object.assign({},db.settings||{},next);
    save(); closeSheet(); render(false); toast('偏好已保存');
  };
}

/* v6：已归档档案——查看、恢复或永久删除 */
function openArchSheet(){
  const arch=db.profiles.filter(p=>p.archivedAt);
  openSheet('<div class="sheet-mask"><div class="sheet">'+
    '<div class="grab"></div>'+
    '<div class="sheet-h"><span class="sheet-ic" style="background:var(--arc-muted-2);color:var(--ink2)">'+ic('list',20)+'</span>'+
      '<div class="sh-t"><b>已归档的档案</b><span>历史记录都保留；恢复后回到首页与今日记录</span></div>'+
      '<button class="icon-btn ghost sm" data-x>'+ic('close',16,2.2)+'</button></div>'+
    '<div style="margin:4px 0 12px">'+arch.map(p=>'<div class="arch-row">'+
      '<span class="arch-ic" style="background:'+arcRgba(p.color,.1)+';color:'+p.color+'">'+ic(p.icon,17)+'</span>'+
      '<span class="arch-n"><b>'+esc(p.name)+'</b><em>'+esc(p.cat||'其他')+' · '+recsOf(p.id).length+' 条记录 · 归档于 '+esc(p.archivedAt)+'</em></span>'+
      '<button class="arch-btn" data-un="'+p.id+'">恢复</button></div>').join('')+'</div>'+
    '<button class="btn text block" data-x>关闭</button>'+
  '</div></div>');
  const layer=$('#arcSheetLayer');
  layer.querySelectorAll('[data-x]').forEach(b=>b.onclick=closeSheet);
  layer.querySelector('.sheet-mask').onclick=e=>{ if(e.target.classList.contains('sheet-mask')) closeSheet(); };
  layer.querySelectorAll('[data-un]').forEach(b=>b.onclick=()=>{
    const p=pf(b.dataset.un); if(!p) return;
    p.archivedAt=null; save(); closeSheet(); render(true); toast('已恢复「'+p.name+'」');
  });
}

/* v6：数据与备份（导出全部 / JSON 备份 / 从备份恢复 / 恢复示例数据） */
function openDataMenu(){
  const resetS=()=>{
    Object.assign(S,{view:'home',pid:null,cat:'all',overlay:[],gran:null,dimSel:null,dimOne:null,statSel:null,rq:'',recPf:'all',recSort:'date_desc',step:1,draft:null,editId:null});
  };
  openSheet('<div class="sheet-mask"><div class="sheet">'+
    '<div class="grab"></div>'+
    '<div class="sheet-h"><span class="sheet-ic" style="background:var(--arc-muted-2);color:var(--ink2)">'+ic('download',20)+'</span>'+
      '<div class="sh-t"><b>数据与备份</b><span>档案已接入 App 数据层：随「设置 → 总导出数据」一起备份/恢复</span></div></div>'+
    '<div class="menu">'+
      '<button id="dmAllCsv">'+ic('download',19)+'导出全部记录 CSV</button>'+
      '<button id="dmJson">'+ic('download',19)+'导出全部数据（含档案备份）</button>'+
      '<button id="dmRestore">'+ic('edit',19)+'从备份恢复（在 设置 → 导入备份）</button>'+
      '<button id="dmPrefs">'+ic('edit',19)+'偏好设置（周起始 / 小数位 / 提示）</button>'+
      '<button id="dmClear">'+ic('trash',19)+'清空全部档案（从空白开始记）</button>'+
    '</div>'+
    '<button class="btn text block" data-x>取消</button>'+
  '</div></div>');
  const layer=$('#arcSheetLayer');
  layer.querySelector('[data-x]').onclick=closeSheet;
  layer.querySelector('.sheet-mask').onclick=e=>{ if(e.target.classList.contains('sheet-mask')) closeSheet(); };
  layer.querySelector('#dmAllCsv').onclick=()=>{ exportCSV(db.records,'全部记录.csv'); closeSheet(); };
  layer.querySelector('#dmJson').onclick=()=>{
    closeSheet();
    if(typeof exportData==='function') exportData();
    else toast('请到 设置 → 总导出数据 导出');
  };
  layer.querySelector('#dmPrefs').onclick=()=>openPrefsSheet();
  layer.querySelector('#dmRestore').onclick=()=>{ closeSheet(); toast('请到 设置 → 总导出数据 / 导入备份 处恢复（会一并恢复档案）'); };
  layer.querySelector('#dmClear').onclick=()=>confirmDialog('清空全部档案，从空白开始？','所有 '+db.profiles.length+' 个档案和 '+db.records.length+' 条记录都会被删掉，无法恢复。建议先到「设置 → 总导出数据」备份。',()=>{
    closeSheet(); db={profiles:[],records:[],settings:Object.assign({},settings(),{seedDemo:false})}; save(); resetS(); render(true); toast('已清空，点右上角 + 建第一份档案');
  },true);
}


function openCopySheet(p){
  const od=dimsOf(p), n=recsOf(p.id).length;
  let nm=p.name+' 副本', c=2; while(db.profiles.some(x=>x.name===nm)) nm=p.name+' 副本 '+(c++);
  openSheet('<div class="sheet-mask"><div class="sheet">'+
    '<div class="grab"></div>'+
    '<div class="sheet-h"><span class="sheet-ic" style="background:'+arcRgba(p.color,.1)+';color:'+p.color+'">'+ic(p.icon,20)+'</span>'+
      '<div class="sh-t"><b>复制档案</b><span>'+esc(p.name)+' · '+od.length+' 个分项 · '+n+' 条记录</span></div>'+
      '<button class="icon-btn ghost sm" data-x>'+ic('close',16,2.2)+'</button></div>'+
    '<div class="fld"><span>新名称</span><input id="cpName" class="txt" value="'+esc(nm)+'" maxlength="20"></div>'+
    '<label class="cp-row"><input type="checkbox" id="cpRecs"><span>同时复制全部 '+n+' 条记录</span></label>'+
    '<button class="btn primary block" id="cpGo">创建副本</button>'+
    '<div style="height:10px"></div>'+
  '</div></div>');
  const layer=$('#arcSheetLayer');
  layer.querySelectorAll('[data-x]').forEach(b=>b.onclick=closeSheet);
  layer.querySelector('.sheet-mask').onclick=e=>{ if(e.target.classList.contains('sheet-mask')) closeSheet(); };
  layer.querySelector('#cpGo').onclick=()=>{
    const name=(layer.querySelector('#cpName').value||'').trim();
    if(!name){ toast('先给副本起个名字'); return; }
    if(db.profiles.some(x=>x.name===name)){ toast('已经有同名档案了'); return; }
    const withRecs=layer.querySelector('#cpRecs').checked;
    const idMap={};
    const nd=od.map(d=>{ const nid=uid(); idMap[d.id]=nid; return Object.assign({},d,{id:nid}); });
    const np=Object.assign({},p,{id:uid(),name:name,createdAt:todayStr(),archivedAt:null,pin:false,order:null,dims:nd});
    const add=withRecs?recsOf(p.id).map(r=>{ const vals={}; od.forEach(d=>{ const v=rv(r,d.id); if(v!=null) vals[idMap[d.id]]=v; }); return {id:uid(),pid:np.id,date:r.date,vals:vals,note:r.note||''}; }):[];
    db.profiles.push(np); if(add.length) db.records=db.records.concat(add);
    save(); closeSheet(); nav({view:'detail',pid:np.id}); toast('已复制为「'+name+'」'+(add.length?' · '+add.length+' 条记录':''));
  };
}

function openMenu(p){
  const dims=dimsOf(p);
  const n=recsOf(p.id).length;
  openSheet('<div class="sheet-mask"><div class="sheet">'+
    '<div class="grab"></div>'+
    '<div class="sheet-h"><span class="sheet-ic" style="background:'+arcRgba(p.color,.1)+';color:'+p.color+'">'+ic(p.icon,20)+'</span>'+
      '<div class="sh-t"><b>'+esc(p.name)+'</b><span>'+esc(p.cat)+(dims.length>1?' · '+dims.length+' 个分项':'')+' · '+n+' 条记录</span></div></div>'+
    '<div class="menu">'+
      '<button id="mnEdit">'+ic('edit',19)+'编辑档案</button>'+
      '<button id="mnGoal">'+ic('target',19)+'分项与目标</button>'+
      '<button id="mnFill">'+ic('calendar',19)+'补记漏掉的日期</button>'+
      '<button id="mnCopy">'+ic('list',19)+'复制档案…</button>'+
      (p.archivedAt?'<button id="mnArch">'+ic('check',19)+'恢复追踪</button>':'<button id="mnArch">'+ic('list',19)+'归档（停止追踪）</button>')+
      '<button id="mnCsv">'+ic('download',19)+'导出这份档案 CSV</button>'+
      '<button id="mnDel" class="danger">'+ic('trash',19)+'删除档案</button>'+
    '</div>'+
    '<button class="btn text block" data-x>取消</button>'+
  '</div></div>');
  const layer=$('#arcSheetLayer');
  layer.querySelector('.sheet-mask').onclick=e=>{ if(e.target.classList.contains('sheet-mask')) closeSheet(); };
  layer.querySelector('[data-x]').onclick=closeSheet;
  layer.querySelector('#mnEdit').onclick=()=>{
    closeSheet();
    S.editId=p.id;
    S.draft={kind:p.kind||'measure',name:p.name,unit:p.unit||'',cat:p.cat||'',color:p.color,freq:p.freq||'day',chart:p.chart||(typeof arcDefaultChart==='function'?arcDefaultChart(p.kind||'measure'):'line'),icon:p.icon,agg:p.agg,
      target:(dims.length===1&&dims[0].target!=null?String(dims[0].target):''),desc:p.desc||'',allowNegative:!!p.allowNegative,
      rateMode:p.rateMode||'',habitId:(p.habitId!=null?String(p.habitId):''),
      opts:(p.opts||[]).map(o=>({id:o.id,name:o.name||''})),
      dims:dims.map(d=>({id:d.id,name:d.name||'',unit:d.unit||'',target:d.target})),presets:null};
    S.step=2; nav({view:'create'});
  };
  layer.querySelector('#mnGoal').onclick=()=>openGoalSheet(p);
  layer.querySelector('#mnFill').onclick=()=>openBackfillSheet(p);
  layer.querySelector('#mnCopy').onclick=()=>openCopySheet(p);
  layer.querySelector('#mnArch').onclick=()=>{
    if(p.archivedAt){ p.archivedAt=null; save(); closeSheet(); toast('已恢复追踪'); render(false); return; }
    confirmDialog('归档「'+p.name+'」？','归档后它不再出现在首页、今日快捷记录、目标达成和对比里；历史记录全部保留，可随时在首页底部「已归档」里恢复。',()=>{
      p.archivedAt=todayStr(); save(); closeSheet(); nav({view:'home',pid:null,cat:'all'}); toast('已归档，可在首页底部恢复');
    });
  };
  layer.querySelector('#mnCsv').onclick=()=>{ exportCSV(db.records.filter(r=>r.pid===p.id),p.name+'-记录.csv',p.id); closeSheet(); };
  layer.querySelector('#mnDel').onclick=()=>confirmDialog('删除「'+p.name+'」？','会同时删除它的 '+n+' 条记录，无法恢复。建议先导出 CSV 备份。',()=>{
    db.profiles=db.profiles.filter(x=>x.id!==p.id);
    db.records=db.records.filter(r=>r.pid!==p.id);
    S.statSel=null; save(); closeSheet(); nav({view:'home',pid:null,cat:'all'}); toast('档案已删除');
  },true);
}
