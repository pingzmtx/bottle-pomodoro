/*
 * 函数索引（TOC）：download/exportCSV/toast/openArchive/closeArchive
 */
// @layer: L1
/* ============================================================
 * 01fC · 档案原型 UI（4/4）：原样移植《瓶子专注·档案功能原型》v7 的业务脚本
 * 适配点：DOM+CSS 挂 Shadow DOM（App 样式零干扰）；数据挂 appData.archive（load/save 走
 *        ensureArchiveData/saveData）；去掉 seed() 假数据与自有 localStorage；data-act → data-arc；
 *        壳 id 前缀 arc；删掉假状态栏；图表用 App 已加载的 ECharts；末尾文件挂 openArchive/closeArchive。
 * ============================================================ */
/* ---------- global click delegation (screen) ---------- */
$('#arcScreen').addEventListener('click',e=>{
  const el=e.target.closest('[data-arc]'); if(!el) return;
  const act=el.dataset.arc;
  /* 扩展类型的动作（打卡 / 卡片菜单 / 时间线 / 选项编辑 / 习惯选择 / 评分方式）统一交给 UI 层分派 */
  if(act==='ck'||act==='ckd'||act==='ckconv'||act==='ckm'||act==='cardmenu'||act==='deltlrec'||act==='tlmore'||
     act==='optadd'||act==='optdel'||act==='optup'||act==='optdn'||act==='habpick'||act==='ratemode'){
    if(typeof UIFX.arcExtAct==='function') UIFX.arcExtAct(act,el);
    return;
  }
  if(act==='tab'){ S.rq=''; S.recPf='all'; S.view=el.dataset.v; render(true); }
  else if(act==='new'){ S.editId=null; S.step=1; S.draft=null; nav({view:'create'}); }
  else if(act==='open'){ nav({view:'detail',pid:el.dataset.id,gran:null,overlay:[],dimSel:null,dimOne:null,ma:false,merge:false,range:'all',cmpOpen:false}); }
  else if(act==='qrec'){
    const p=pf(el.dataset.id); if(!p) return;
    const t=todayStr();
    const tr=recsOf(p.id).filter(r=>r.date===t && dimsOf(p).some(d=>rv(r,d.id)!=null));
    if(tr.length&&p.agg!=='sum') openRecordSheet(p.id,tr[tr.length-1]);
    else openRecordSheet(p.id,null);
  }
  else if(act==='exprec'){ openExportSheet(); }
  else if(act==='recmonth'){ if(!Array.isArray(S.openMonths)) S.openMonths=[]; const m=el.dataset.m, i=S.openMonths.indexOf(m); if(i>-1) S.openMonths.splice(i,1); else S.openMonths.push(m); paintRecBody(); }
  else if(act==='reclimit'){ S.recLimit=(S.recLimit||50)+50; paintRecBody(); }
  else if(act==='recsel'){ S.selMode=!S.selMode; S.selIds=[]; render(false); }
  else if(act==='recpick'){ const id=el.dataset.id; if(!S.selIds) S.selIds=[]; const i=S.selIds.indexOf(id); if(i>-1) S.selIds.splice(i,1); else S.selIds.push(id); paintRecBody(); }
  else if(act==='recmsel'){ const m=el.dataset.m; if(!S.selIds) S.selIds=[]; const ids=recFiltered().filter(r=>r.date.slice(0,7)===m).map(r=>r.id); const allIn=ids.every(x=>S.selIds.indexOf(x)>-1); if(allIn) S.selIds=S.selIds.filter(x=>ids.indexOf(x)<0); else ids.forEach(x=>{ if(S.selIds.indexOf(x)<0) S.selIds.push(x); }); paintRecBody(); }
  else if(act==='recselcancel'){ S.selMode=false; S.selIds=[]; render(false); }
  else if(act==='recseldel'){ const n=(S.selIds||[]).length; if(!n) return; confirmDialog('删除选中的 '+n+' 条记录？','删除后无法恢复；对应档案的图表与统计会同步更新。',()=>{ const set=new Set(S.selIds||[]); db.records=db.records.filter(r=>!set.has(r.id)); S.selMode=false; S.selIds=[]; save(); render(false); toast('已删除 '+n+' 条记录'); },true); }
  else if(act==='back'){ nav({view:'home'}); }
  else if(act==='menu'){ const p=pf(S.pid); if(p) openMenu(p); }
  else if(act==='editgoal'){ const p=pf(S.pid); if(p) openGoalSheet(p); }
  else if(act==='datamenu'){ openDataMenu(); }
  else if(act==='archlist'){ openArchSheet(); }
  else if(act==='sortlist'){ openSortSheet(); }
  else if(act==='keepDemo'){ db.settings=Object.assign({},settings(),{seedDemo:false}); save(); render(false); }
  else if(act==='clearDemo'){
    confirmDialog('清空示例数据，从空白开始？','8 份示例档案和它们的示例记录都会删掉，无法恢复。',()=>{
      const keep=settings(); db={profiles:[],records:[],settings:Object.assign({},keep,{seedDemo:false})};
      resetNav(); save(); render(true); toast('已清空，点右上角 + 建第一份档案');
    },true);
  }
  else if(act==='facet'){ S.cat=el.dataset.cat; render(false); }
  else if(act==='gran'){ S.gran=el.dataset.g; render(false); }
  else if(act==='range'){ S.range=el.dataset.r; const gm={d7:'day',d30:'day',d90:'week',all:'month'}[S.range]; if(gm) S.gran=gm; render(false); }
  else if(act==='brief'){ S.brief=el.dataset.k; render(false); }
  else if(act==='cmp'){ S.cmpOpen=!S.cmpOpen; render(false); }
  else if(act==='merge'){ if(S.merge) S.merge=false; else { if(!S.dimSel||S.dimSel.length<2){ toast('至少选两个分项'); return; } const p=pf(S.pid); const ds=dimsOf(p).filter(d=>S.dimSel.indexOf(d.id)>-1); if(p&&!ds.every(d=>dUnit(p,d)===dUnit(p,ds[0]))){ toast('所选分项单位不同'); return; } S.merge=true; S.ma=false; } render(false); }
  else if(act==='chart'){
    const p=pf(S.pid); if(!p) return;
    p.chart=el.dataset.v; if(p.chart!=='line'&&p.chart!=='bar') S.merge=false; save(); render(false);
  }
  else if(act==='dim'){
    const p=pf(S.pid); if(!p) return;
    const dims=dimsOf(p), id=el.dataset.id;
    const chart=VIEW_ORDER.indexOf(p.chart)>-1?p.chart:'line';
    if(chart==='calendar'||chart==='hist'||chart==='gauge'){ S.dimOne=id; }
    else {
      if(!S.dimSel) S.dimSel=dims.map(d=>d.id);
      const i=S.dimSel.indexOf(id);
      if(i>-1){ if(S.dimSel.length<=1){ toast('至少显示一个分项'); return; } S.dimSel.splice(i,1); }
      else S.dimSel.push(id);
    }
    render(false);
  }
  else if(act==='ma'){ const p=pf(S.pid); if(!p) return; const ds=dimsOf(p); const cnt=(S.merge&&S.dimSel&&S.dimSel.length>=2)?1:(S.dimSel||[]).length; if(cnt>1||(S.overlay||[]).length){ toast('选单个分项可用均线'); return; } S.ma=!S.ma; render(false); }
  else if(act==='ov'){
    const id=el.dataset.id;
    const i=S.overlay.indexOf(id);
    if(i>-1) S.overlay.splice(i,1);
    else { if(S.overlay.length>=2){ toast('最多同时对比 2 个档案'); return; } S.overlay.push(id); }
    render(false);
  }
  else if(act==='editrec'){ const r=db.records.find(x=>x.id===el.dataset.id); if(r) openRecordSheet(null,r); }
  else if(act==='statsel'){
    const k=el.dataset.k; const i=S.statSel.indexOf(k);
    if(i>-1){ if(S.statSel.length<=1){ toast('至少保留一个对比指标'); return; } S.statSel.splice(i,1); }
    else { if(S.statSel.length>=3){ toast('最多同时对比 3 个'); return; } S.statSel.push(k); }
    render(false);
  }
  else if(act==='tpl'){
    const key=el.dataset.k;
    S.editId=null;
    if(key==='custom'){
      S.draft={kind:'measure',name:'',unit:'',cat:'',color:'#E8553A',icon:'sparkles',agg:'avg',freq:'day',target:'',desc:'',chart:'line',dims:[],presets:null,allowNegative:false,rateMode:'',habitId:'',opts:[]};
    } else {
      const k=KINDS[key]; if(!k) return;
      S.draft={kind:key,name:'',unit:k.unit,cat:'',color:k.color,icon:k.icon,agg:k.agg,freq:k.freq,target:'',desc:'',chart:(typeof arcDefaultChart==='function'?arcDefaultChart(key):'line'),dims:[],presets:k.presets,allowNegative:false,rateMode:'',habitId:'',opts:[]};
    }
    S.step=2; render(true);
    setTimeout(()=>{ const n=$('#cName'); if(n) n.focus(); },80);
  }
  else if(act==='pre'){
    if(!S.draft||!S.draft.presets) return;
    const pr=S.draft.presets[Number(el.dataset.i)]; if(!pr) return;
    syncDraft();
    S.draft.name=pr[0]; S.draft.unit=pr[1]; S.draft.cat=pr[2];
    S.draft.dims=(pr[3]||[]).map(n=>({id:uid(),name:n}));
    if(pr[4]&&pr[4].length) S.draft.opts=pr[4].map(n=>({id:uid(),name:String(n||'').trim()})).filter(x=>x.name);
    if(S.draft.dims.length>1) S.draft.target='';
    render(false);
    toast('已填入「'+pr[0]+'」'+(pr[3]&&pr[3].length?'，含 '+pr[3].join('、'):'')+(pr[4]&&pr[4].length?'，选项 '+pr[4].join('/'):'')+'，可以再改');
  }
  else if(act==='adddim'){
    if(!S.draft) return;
    syncDraft();
    const inp=$('#dimIn');
    let nm=(inp?inp.value:'').trim();
    if(!nm){ toast('先写下分项名称，比如 语文'); if(inp) inp.focus(); return; }
    if(nm.length>6) nm=nm.slice(0,6);
    if(!S.draft.dims) S.draft.dims=[];
    if(S.draft.dims.some(x=>x.name===nm)){ toast('已经有「'+nm+'」了'); return; }
    S.draft.dims.push({id:uid(),name:nm,unit:''});
    render(false);
    setTimeout(()=>{ const i2=$('#dimIn'); if(i2) i2.focus(); },60);
  }
  else if(act==='rmdim'){
    if(!S.draft||!S.draft.dims) return;
    syncDraft();
    const i=Number(el.dataset.i);
    if(i>=0&&i<S.draft.dims.length) S.draft.dims.splice(i,1);
    render(false);
  }
  else if(act==='cback'){
    if(S.editId){ S.editId=null; S.draft=null; nav({view:'detail'}); return; }
    if(S.step===2){ syncDraft(); S.step=1; render(true); return; }
    nav({view:'home'});
  }
  else if(act==='color'){ syncDraft(); S.draft.color=el.dataset.c; render(false); }
  else if(act==='freq'){ syncDraft(); S.draft.freq=el.dataset.k; render(false); }
  else if(act==='vchart'){ syncDraft(); S.draft.chart=el.dataset.v; render(false); }
  else if(act==='agg'){ syncDraft(); S.draft.agg=el.dataset.k; render(false); }
  else if(act==='allowneg'){ syncDraft(); S.draft.allowNegative=el.dataset.k==='1'; render(false); }
  else if(act==='icon'){ syncDraft(); S.draft.icon=el.dataset.k; render(false); }
  else if(act==='savePf'){
    syncDraft();
    const d=S.draft;
    if(typeof arcIsExt==='function'&&arcIsExt(d)&&typeof arcSaveExtProfile==='function'){
      arcSaveExtProfile(d,S.editId,{});
      return;
    }
    const name=(d.name||'').trim();
    if(!name){ toast('先给档案起个名字'); const elN=$('#cName'); if(elN) elN.focus(); return; }
    const numOrNull=v=>{ const n=parseFloat(String(v==null?'':v).replace(',','.')); return isNaN(n)||n<=0?null:Math.round(Math.abs(n)*100)/100; };
    let draftDims=(d.dims||[]).map(x=>({id:x.id||uid(),name:(x.name||'').trim(),unit:(x.unit||'').trim(),target:numOrNull(x.target)})).filter(x=>x.name);
    const target=numOrNull(d.target);
    const chart=VIEW_ORDER.indexOf(d.chart)>-1?d.chart:'line';
    const isStars=d.kind==='score'&&d.rateMode==='stars';
    const base={name:name,unit:(isStars?'星':(d.unit||'').trim()),cat:(d.cat||'').trim()||'其他',color:d.color||'#E8553A',freq:d.freq||'day',chart:chart,desc:(d.desc||'').trim(),allowNegative:!!d.allowNegative};
    if(d.kind==='score') base.rateMode=isStars?'stars':'';
    if(S.editId){
      const p=pf(S.editId); if(!p){ S.editId=null; nav({view:'home'}); return; }
      /* 评分方式切换归一：五星→数字分时清掉残留「星」回落「分」，数字分→五星统一「星」；自定义单位保留 */
      const oldStars=p.kind==='score'&&p.rateMode==='stars';
      const toNum=oldStars&&!isStars;
      if(d.kind==='score'&&!isStars&&(base.unit==='星'||(toNum&&!base.unit))) base.unit='分';
      if(d.kind==='score'&&isStars) base.unit='星';
      const oldDims=dimsOf(p);
      /* 无名字的默认分项被起名 / 在它基础上加分项：沿用旧 id，历史数值不会被当成“删分项”清掉 */
      if(oldDims.length===1 && !oldDims[0].name && draftDims.length>=1 && !draftDims.some(x=>x.id===oldDims[0].id)){
        draftDims[0]=Object.assign({},draftDims[0],{id:oldDims[0].id});
      }
      let dims;
      if(draftDims.length===0){
        const keepOld=oldDims[0]||{id:uid()};
        dims=[{id:keepOld.id,name:'',unit:keepOld.unit||undefined,target:target,tdir:keepOld.tdir||undefined}];
      } else if(draftDims.length===1){
        const od=oldDims.find(x=>x.id===draftDims[0].id)||oldDims[0]||{};
        dims=[{id:draftDims[0].id,name:draftDims[0].name,unit:draftDims[0].unit||undefined,target:target,tdir:od.tdir||undefined}];
      } else {
        dims=draftDims.map(dd=>{ const od=oldDims.find(x=>x.id===dd.id); return {id:dd.id,name:dd.name,unit:dd.unit||undefined,target:dd.target!=null?dd.target:(od?od.target:null),tdir:od?od.tdir:undefined}; });
      }
      if(d.kind==='score'&&dims[0]){
        if(isStars) dims[0].unit='星';
        else if(dims[0].unit==='星') dims[0].unit='分';
      }
      const keepSet=new Set(dims.map(x=>x.id));
      let lost=0;
      db.records.forEach(r=>{ if(r.pid===p.id&&r.vals){ Object.keys(r.vals).forEach(k=>{ if(!keepSet.has(k)){ lost++; delete r.vals[k]; } }); } });
      const apply=()=>{
        Object.assign(p,base); p.dims=dims; p.kind=d.kind||p.kind; p.icon=d.icon||p.icon; p.agg=d.agg||p.agg;
        S.editId=null; S.draft=null; S.dimSel=null; S.dimOne=null; S.gran=null;
        save(); toast('已保存'); nav({view:'detail',pid:p.id});
      };
      if(lost>0){
        confirmDialog('会删掉 '+lost+' 项数值','删掉分项后，这些分项已有的数值会一起删掉，无法恢复。',apply,true);
      } else apply();
    } else {
      if(db.profiles.some(x=>x.name===name)){ toast('已经有同名档案了，换个名字吧'); const elN=$('#cName'); if(elN) elN.focus(); return; }
      const k=KINDS[d.kind]||KINDS.measure;
      let dims;
      if(draftDims.length===0) dims=[{id:uid(),name:'',target:target}];
      else if(draftDims.length===1) dims=[{id:draftDims[0].id,name:draftDims[0].name,unit:draftDims[0].unit||undefined,target:target}];
      else dims=draftDims.map(dd=>({id:dd.id,name:dd.name,unit:dd.unit||undefined,target:dd.target!=null?dd.target:null}));
      if(d.kind==='score'&&dims[0]) dims[0].unit=isStars?'星':(dims[0].unit==='星'?undefined:dims[0].unit);
      const np=Object.assign({id:uid(),kind:d.kind||'measure',icon:d.icon||k.icon,agg:d.agg||k.agg,createdAt:todayStr()},base,{dims:dims});
      db.profiles.push(np); save();
      S.draft=null; S.step=1; S.statSel=null; S.dimSel=null; S.dimOne=null; S.overlay=[]; S.gran=null;
      nav({view:'detail',pid:np.id});
      toast('档案已创建，记下第一笔吧');
      openRecordSheet(np.id,null,{first:true});
    }
  }
});

/* ---------- file helpers ---------- */
function download(text,filename,mime){
  const blob=new Blob(['\uFEFF'+text],{type:(mime||'text/plain')+';charset=utf-8'});
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob); a.download=filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),1200);
}
function exportCSV(records,filename,scopePid){
  const cell=v=>{ const s=String(v==null?'':v); return /[",\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s; };
  const lines=[['档案','分类','日期','分项','数值','单位','内容','备注'].join(',')];
  const list=(typeof arcCsvExpand==='function')?arcCsvExpand(records,scopePid):records.slice();
  list.slice().sort((a,b)=>a.date<b.date?-1:1).forEach(r=>{
    const p=pf(r.pid); if(!p) return;
    const content=(typeof arcRecordContent==='function')?arcRecordContent(p,r):'';
    let wrote=0;
    dimsOf(p).forEach(d=>{
      const v=rv(r,d.id); if(v==null) return;
      wrote++;
      lines.push([cell(p.name),cell(p.cat),cell(r.date),cell(d.name||''),cell(v),cell(dUnit(p,d)),cell(content),cell(r.note||'')].join(','));
    });
    if(!wrote) lines.push([cell(p.name),cell(p.cat),cell(r.date),'','','',cell(content),cell(r.note||'')].join(','));
  });
  download(lines.join('\r\n'),filename,'text/csv');
  toast('已导出 '+filename);
}

/* ---------- toast ---------- */
let toastTimer=null;
function toast(msg){
  const t=$('#arcToast'); t.textContent=msg; t.classList.add('on');
  clearTimeout(toastTimer); toastTimer=setTimeout(()=>t.classList.remove('on'),2400);
}

/* ---------- init ---------- */
$('#arcFab').innerHTML=ic('plus',19,2.5)+'<span>记一笔</span>';
$('#arcFab').onclick=()=>{ if(S.view==='detail'&&S.pid) openRecordSheet(S.pid,null); };
let rz=null;
window.addEventListener('resize',()=>{ clearTimeout(rz); rz=setTimeout(()=>charts.forEach(c=>{try{c.resize();}catch(e){ if(window.__silent) window.__silent(e,'archive:resize'); }}),120); });
/* 首次进入档案由 openArchive() 触发 render(true)：隐藏容器里初始化 ECharts 会得到 0 宽僵尸实例 */
function openArchive(){
  var host=document.getElementById('statsArchiveView');
  if(!host) return;
  try{ if(typeof archiveMigrateLegacy==='function') archiveMigrateLegacy(); }catch(e){ if(window.__silent) window.__silent(e,'archive:migrate'); }
  try{ if(typeof archiveSeedExamplesIfEmpty==='function') archiveSeedExamplesIfEmpty(); }catch(e){ if(window.__silent) window.__silent(e,'archive:seed'); }
  db=load();
  try{ if(typeof arcSnapshotHabits==='function') arcSnapshotHabits(); }catch(e){ if(window.__silent) window.__silent(e,'archive:snapshot'); }
  ['statsDataView','statsTreeView','statsRankView','statsAchView'].forEach(function(id){ var v=document.getElementById(id); if(v) v.style.display='none'; });
  document.querySelectorAll('#statsSubNav .stats-nav-item').forEach(function(n){ n.classList.toggle('current', n.getAttribute('data-act')==='openArchive'); });
  host.style.display='block';
  if(typeof syncArcPortal==='function') syncArcPortal();
  render(true);
  try{ var m=host.closest('.main'); if(m) m.scrollTop=Math.max(0, host.offsetTop-56); }catch(e){ if(window.__silent) window.__silent(e,'archive:scrollTop'); }
  requestAnimationFrame(function(){
    charts.forEach(function(c){ try{ c.resize(); }catch(e){ if(window.__silent) window.__silent(e,'archive:resize'); } });
  });
}
function closeArchive(){
  var host=document.getElementById('statsArchiveView');
  if(host) host.style.display='none';
  if(typeof syncArcPortal==='function') syncArcPortal();
  if(window.UIFX&&typeof UIFX.switchStatsSubTab==='function') UIFX.switchStatsSubTab('data');
}
/* 离开统计页就收起档案并复位二级导航高亮：
   否则下次回到统计页，遗留的 .current 会在视图淡入时把档案按钮的橙色高亮渐变掉 → 闪一下。 */
if (window.UIFX && typeof UIFX.tbOnViewSwitch === 'function') {
  UIFX.tbOnViewSwitch(function (view) {
    if (view === 'stats') return;
    var host = document.getElementById('statsArchiveView');
    if (!host || host.style.display === 'none') return;
    host.style.display = 'none';
    document.querySelectorAll('#statsSubNav .stats-nav-item').forEach(function (n) {
      n.classList.toggle('current', n.getAttribute('data-tab') === 'data');
    });
    if (typeof syncArcPortal === 'function') syncArcPortal();
  }, 'after');
}
