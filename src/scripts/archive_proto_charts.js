/*
 * 函数索引（TOC）：cmpOption/donutOption/appbar/render/nav/resetNav/emptyHome/recordedToday/todayStrip/profileCard/renderHome/profStreak（+23 更多）
 */
// @layer: L1
/* ============================================================
 * 01fC · 档案原型 UI（2/4）：原样移植《瓶子专注·档案功能原型》v7 的业务脚本
 * 适配点：DOM+CSS 挂 Shadow DOM（App 样式零干扰）；数据挂 appData.archive（load/save 走
 *        ensureArchiveData/saveData）；去掉 seed() 假数据与自有 localStorage；data-act → data-arc；
 *        壳 id 前缀 arc；删掉假状态栏；图表用 App 已加载的 ECharts；末尾文件挂 openArchive/closeArchive。
 * ============================================================ */
/* ---------- 统计页图表 ---------- */
function cmpOption(items){
  const gran='month';
  const data=items.map(c=>({c:c,s:dimSeries(c.p,c.dim,gran)}));
  const keys=seriesKeys(data.map(x=>x.s));
  const labels=keys.map(k=>k.slice(2).replace('-','/'));
  const series=data.map(d=>{
    const mm=new Map(d.s.keys.map((k,i)=>[k,d.s.values[i]]));
    let m=0; keys.forEach(k=>{ const v=mm.get(k); if(v!=null&&v>m) m=v; });
    if(m<=0) m=1;
    const vals=keys.map(k=>{ const v=mm.get(k); return v==null?null:+(v/m*100).toFixed(1); });
    return {name:d.c.name,type:'line',smooth:.35,symbol:'circle',symbolSize:4,connectNulls:true,
      data:vals,lineStyle:{width:2.2,color:d.c.color},itemStyle:{color:d.c.color,borderColor:arcC('#fff','#252A40'),borderWidth:1},
      areaStyle:{color:new echarts.graphic.LinearGradient(0,0,0,1,[{offset:0,color:arcRgba(d.c.color,.12)},{offset:1,color:arcRgba(d.c.color,0)}])}};
  });
  return {
    animationDuration:420,
    grid:{left:38,right:12,top:30,bottom:26},
    legend:{top:0,left:0,icon:'circle',itemWidth:8,itemHeight:8,itemGap:12,type:'scroll',textStyle:{color:arcC('#6B635A','#B3AEC2'),fontSize:11}},
    tooltip:Object.assign({trigger:'axis',axisPointer:{type:'line',lineStyle:{color:arcC('#D8CFC4','#4B506D')}},
      formatter:function(ps){
        const key=keys[ps[0].dataIndex];
        return '<div style="font-size:11px;opacity:.62;margin-bottom:5px">'+key+'</div>'+ps.map(x=>{
          const d=data[x.seriesIndex];
          const mm=new Map(d.s.keys.map((k,i)=>[k,d.s.values[i]]));
          const v=mm.get(key);
          return '<div style="display:flex;gap:18px;justify-content:space-between;align-items:center"><span>'+x.marker+esc(d.c.name)+'</span><b>'+(v==null?'—':fv(v)+' '+esc(d.c.p.unit||''))+'</b></div>';
        }).join('');
      }},TIPBASE),
    xAxis:{type:'category',data:labels,boundaryGap:false,axisLine:{lineStyle:{color:arcC('#EAE4DB','#383C56')}},axisTick:{show:false},
      axisLabel:{color:arcC('#A79E93','#9A96AA'),fontSize:10.5,hideOverlap:true}},
    yAxis:{type:'value',min:0,max:100,axisLabel:{formatter:'{value}%',color:arcC('#A79E93','#9A96AA'),fontSize:10.5},splitLine:{lineStyle:{color:arcC('#F2EEE8','#2C3047')}},axisLine:{show:false},axisTick:{show:false}},
    series:series
  };
}
function donutOption(pairs){
  const colors=['#E8553A','#5B6CE0','#2F9E6E','#D98A1F','#8B5CF6','#E0526B','#0E8A9E','#6B7280'];
  const total=pairs.reduce((a,b)=>a+b[1],0);
  return {
    tooltip:Object.assign({trigger:'item',formatter:p=>esc(p.name)+' · '+p.value+' 条（'+p.percent+'%）'},TIPBASE),
    title:{text:String(total),subtext:'条记录',left:'center',top:'33%',
      textStyle:{fontSize:24,fontWeight:800,color:arcC('#1E1B18','#F1EDE8'),fontFamily:'inherit'},
      subtextStyle:{fontSize:10.5,color:arcC('#9A9187','#9A96AA')},itemGap:2},
    series:[{type:'pie',radius:['56%','78%'],center:['50%','43%'],avoidLabelOverlap:true,
      itemStyle:{borderColor:arcC('#fff','#252A40'),borderWidth:3,borderRadius:5},
      label:{show:false},labelLine:{show:false},
      data:pairs.map((x,i)=>({name:x[0],value:x[1],itemStyle:{color:colors[i%colors.length]}}))}],
    legend:{bottom:2,left:'center',icon:'circle',itemWidth:8,itemHeight:8,itemGap:12,type:'scroll',textStyle:{color:arcC('#6B635A','#B3AEC2'),fontSize:11}}
  };
}

/* ---------- top nav（内页切换，替代底部 Tab） ---------- */
function appbar(title,right){
  const tabs=[['home','档案'],['stats','统计'],['records','记录']];
  return '<header class="appbar">'+
    '<div class="ab-row"><h1>'+title+'</h1>'+(right||'<span></span>')+'</div>'+
    '<div class="seg-nav">'+tabs.map(t=>'<button class="'+(S.view===t[0]?'on':'')+'" data-arc="tab" data-v="'+t[0]+'">'+t[1]+'</button>').join('')+'</div>'+
  '</header>';
}

/* ---------- render router ---------- */
function render(reset){
  const sc=$('#arcScreen');
  const keep=sc.scrollTop;
  disposeCharts();
  const v=S.view;
  if(v==='home') renderHome(sc);
  else if(v==='detail') renderDetail(sc);
  else if(v==='stats') arcProtoStats(sc);
  else if(v==='records') renderRecords(sc);
  else if(v==='create') renderCreate(sc);
  $('#arcFab').classList.toggle('show',v==='detail'&&!!S.pid);
  sc.scrollTop=reset?0:keep;
}
function nav(o){ Object.assign(S,o); render(true); }
function resetNav(){
  Object.assign(S,{view:'home',pid:null,cat:'all',overlay:[],gran:null,dimSel:null,dimOne:null,statSel:null,rq:'',recPf:'all',recSort:'date_desc',step:1,draft:null,editId:null,selMode:false,selIds:[],openMonths:null,recLimit:50,expMonths:null,merge:false,brief:'week',cmpOpen:false});
}

/* ---------- home ---------- */
function emptyHome(){
  return '<div class="empty-card"><div class="e-ic">'+ic('sparkles',26)+'</div><b>还没有档案</b><span>选一种数据类型，30 秒建好第一份档案，<br>之后随时记一笔、看趋势</span>'+
    '<button class="btn primary" data-arc="new">'+ic('plus',16,2.3)+' 新建档案</button></div>';
}
function recordedToday(p){
  const t=todayStr();
  return recsOf(p.id).some(r=>r.date===t && dimsOf(p).some(d=>rv(r,d.id)!=null));
}
function todayStrip(){
  const act=sortProfiles(db.profiles.filter(p=>!p.archivedAt));
  if(!act.length) return '';
  const doneN=act.filter(recordedToday).length;
  const chips=act.map(p=>{
    const done=recordedToday(p);
    const hit=done&&settings().goalFeedback&&dimsOf(p).some(d=>{ const g=d.target!=null?goalProgress(p,d):null; return g&&g.reached; });
    return '<button class="tchip '+(done?'done':'')+'" data-arc="qrec" data-id="'+p.id+'">'+
      '<i style="background:'+arcRgba(p.color,.13)+';color:'+p.color+'">'+ic(p.icon,13,2.3)+'</i>'+
      '<span>'+esc(p.name)+'</span>'+
      (hit?'<em class="tr" title="本期目标已达成">'+ic('award',12,2.5)+'</em>':'')+
      (done?'<em>'+ic('check',12,2.9)+'</em>':'<em>+</em>')+
    '</button>';
  }).join('');
  return '<section class="today">'+
    '<div class="today-h"><b>今日快捷记录</b><span>已记 '+doneN+' / '+act.length+'</span></div>'+
    '<div class="today-row">'+chips+'</div>'+
  '</section>';
}
function profileCard(p){
  if(typeof arcIsExt==='function'&&arcIsExt(p)) return arcExtCard(p);
  const starMode=(typeof arcIsStar==='function')&&arcIsStar(p);
  const dims=dimsOf(p);
  const multi=dims.length>1;
  const rs=recsOf(p.id);
  const lastDate=rs.length?rs[rs.length-1].date:'';
  /* 多分项外显与详情页一致：逐项列出最新值（不再只取第 1 个分项），下方仍是同款迷你趋势图 */
  if(multi){
    const rows=dims.map((d,i)=>{
      const st=dimStats(p,d);
      let dv='';
      if(st){
        const pd=popDelta(p,d,p.freq||'day','all');
        if(pd&&pd.diff!=null){ const v=deltaView(pd.diff); dv='<i class="hd-delta '+v.cls+'">'+(v.sym?v.sym+' ':'')+v.txt+'</i>'; }
      }
      const valTxt=st?(starMode?'<b class="star-val">'+arcStarGlyphs(st.latest)+'</b>':'<b>'+fv(st.latest)+'</b>'):'<b>—</b>';
      return '<div class="pcd-row"><span class="pcd-dot" style="background:'+dimColor(p,i)+'"></span>'+
        '<span class="pcd-name">'+esc(d.name||('分项 '+(i+1)))+'</span>'+
        '<span class="pcd-val">'+valTxt+(st?'<small>'+esc(dUnit(p,d))+'</small>':'')+'</span>'+dv+'</div>';
    }).join('');
    return '<article class="pcard pmulti" data-arc="open" data-id="'+p.id+'">'+
      '<div class="pc-top">'+
        '<span class="pc-ic" style="background:'+arcRgba(p.color,.1)+';color:'+p.color+'">'+ic(p.icon,21)+'</span>'+
        '<div class="pc-name"><b>'+esc(p.name)+'</b><span>'+esc(p.cat)+' · '+dims.length+' 个分项</span></div>'+
        '<button class="pc-more" data-arc="cardmenu" data-id="'+p.id+'" aria-label="卡片菜单">'+ic('dots',16,2.4)+'</button>'+
      '</div>'+
      '<div class="pc-dims">'+rows+'</div>'+
      (rs.length?'<div class="pc-spark" id="sp_'+p.id+'"></div>':'<div class="pc-empty">还没有数据 · 点开记第一笔</div>')+
      '<div class="pc-foot"><span>'+rs.length+' 条记录</span><span>'+(lastDate?'最近 '+lastDate:'—')+'</span></div>'+
    '</article>';
  }
  const st=dimStats(p,dims[0]);
  let right='<b>—</b>';
  if(st){
    let sub='';
    { const pd=popDelta(p,dims[0],p.freq||'day','all'); if(pd){ const v=pd.diff==null?{cls:'flat',sym:'',txt:'上期无数据'}:deltaView(pd.diff); sub='<em class="'+v.cls+'">'+(v.sym?v.sym+' ':'')+v.txt+'</em>'; } }
    right=starMode?('<b class="star-val">'+arcStarGlyphs(st.latest)+'</b>'+sub):('<b>'+fv(st.latest)+'</b>'+sub);
  }
  const sub=esc(p.cat)+(dUnit(p,dims[0])?' · '+esc(dUnit(p,dims[0])):'');
  return '<article class="pcard" data-arc="open" data-id="'+p.id+'">'+
    '<div class="pc-top">'+
      '<span class="pc-ic" style="background:'+arcRgba(p.color,.1)+';color:'+p.color+'">'+ic(p.icon,21)+'</span>'+
      '<div class="pc-name"><b>'+esc(p.name)+'</b><span>'+sub+'</span></div>'+
      '<div class="pc-val">'+right+'</div>'+
      '<button class="pc-more" data-arc="cardmenu" data-id="'+p.id+'" aria-label="卡片菜单">'+ic('dots',16,2.4)+'</button>'+
    '</div>'+
    (rs.length?'<div class="pc-spark" id="sp_'+p.id+'"></div>':'<div class="pc-empty">还没有数据 · 点开记第一笔</div>')+
    '<div class="pc-foot"><span>'+rs.length+' 条记录</span><span>'+(lastDate?'最近 '+lastDate:'—')+'</span></div>'+
  '</article>';
}
function renderHome(sc){
  const active=sortProfiles(db.profiles.filter(p=>!p.archivedAt)), arch=db.profiles.filter(p=>p.archivedAt);
  const cats=[...new Set(active.map(p=>p.cat||'其他'))];
  if(S.cat!=='all'&&cats.indexOf(S.cat)<0) S.cat='all';
  const list=active.filter(p=>S.cat==='all'||(p.cat||'其他')===S.cat);
  const groups=S.cat==='all'&&cats.length>=2?(()=>{const m=new Map(); list.forEach(p=>{const k=p.cat||'其他'; if(!m.has(k)) m.set(k,[]); m.get(k).push(p);}); return [...m.entries()].map(([k,arr])=>'<div class="grp-h"><b>'+esc(k)+'</b><span>'+arr.length+' 份</span></div><div class="cards">'+arr.map(profileCard).join('')+'</div>').join('');})():'';
  sc.innerHTML='<div class="page">'+
    appbar('档案','<span class="ab-r"><button class="icon-btn ghost" data-arc="sortlist" title="排序 / 置顶" aria-label="排序 / 置顶" style="width:34px;height:34px">'+ic('bar',19,2.4)+'</button><button class="icon-btn primary" data-arc="new" title="新建档案" style="width:36px;height:36px">'+ic('plus',21,2.5)+'</button></span>')+
    todayStrip()+
    (active.length?
      '<div class="chips scroll" style="margin-top:10px">'+
        '<button class="chip '+(S.cat==='all'?'on':'')+'" data-arc="facet" data-cat="all">全部 '+active.length+'</button>'+
        cats.map(c=>'<button class="chip '+(S.cat===c?'on':'')+'" data-arc="facet" data-cat="'+esc(c)+'">'+esc(c)+'</button>').join('')+
      '</div>':'')+
    (list.length?(groups||'<div class="cards">'+list.map(profileCard).join('')+'</div>')
      :(active.length?'<div class="empty-card" style="border-style:solid"><b>「'+esc(S.cat)+'」里还没有档案</b><span>换一个分类，或者新建一份</span><button class="btn primary" data-arc="new">'+ic('plus',16,2.3)+' 新建档案</button></div>':emptyHome()))+
    (arch.length?'<button class="arch-link" data-arc="archlist">'+ic('list',14,2.2)+'已归档 '+arch.length+' 份档案 · 查看 / 恢复</button>':'')+
  '</div>';
  list.forEach(p=>{
    if(!recsOf(p.id).length) return;
    const el=$('#sp_'+p.id); if(!el) return;
    const opt=miniOption(p); if(opt) renderChart(el,'sp_'+p.id,opt);
  });
}

/* ---------- detail ---------- */
/* 这个档案自己连续记了几天（今天没记则从昨天起算，并标注） */
function profStreak(p){
  const ds=new Set(recsOf(p.id).filter(r=>dimsOf(p).some(d=>rv(r,d.id)!=null)).map(r=>r.date));
  const d=new Date(); const todayHit=ds.has(ymd(d)); if(!todayHit) d.setDate(d.getDate()-1);
  let n=0; while(ds.has(ymd(d))){ n++; d.setDate(d.getDate()-1); }
  return {n:n,today:todayHit};
}
function renderDetail(sc){
  const p=pf(S.pid);
  if(!p){ S.view='home'; render(true); return; }
  if(typeof arcIsExt==='function'&&arcIsExt(p)) return UIFX.arcExtDetail(sc,p);
  const starMode=(typeof arcIsStar==='function')&&arcIsStar(p);
  const dims=dimsOf(p);
  const multi=dims.length>1;
  const chart=VIEW_ORDER.indexOf(p.chart)>-1?p.chart:'line';
  const singleView=(chart==='calendar'||chart==='hist'||chart==='gauge');
  const gran=S.gran||p.freq||'day';
  const selSet=new Set(S.dimSel||[]);
  S.dimSel=dims.filter(d=>selSet.has(d.id)).map(d=>d.id);
  if(!S.dimSel.length) S.dimSel=dims.map(d=>d.id);
  let oneId=S.dimOne;
  if(!oneId||!dims.some(d=>d.id===oneId)) oneId=dims[0].id;
  S.dimOne=oneId;
  const oneDim=dims.find(d=>d.id===oneId);
  const stOne=dimStats(p,oneDim);
  const allRecs=recsOf(p.id);
  const hasData=dims.some(d=>dimStats(p,d));
  const lastDate=allRecs.length?allRecs[allRecs.length-1].date:'';
  const todayRecs=allRecs.filter(r=>r.date===todayStr());
  const pSt=profStreak(p);
  const streakTxt=pSt.n?(pSt.today?' · 连续 '+pSt.n+' 天':' · 连续 '+pSt.n+' 天（今天还没记）'):'';

  const hRng=(chart==='line'||chart==='bar')&&['all','d90','d30','d7'].indexOf(S.range)>-1?S.range:'all';

  /* hero */
  let hero='';
  if(!multi){
    const st=stOne;
    const du=dUnit(p,oneDim);
    const pd=popDelta(p,oneDim,gran,hRng);
    let deltaTxt='';
    if(pd){
      const dv=pd.diff==null?{cls:'flat',sym:'',txt:'上期无数据'}:deltaView(pd.diff);
      deltaTxt=' · <span class="'+dv.cls+'">'+pd.label+' '+(dv.sym?dv.sym+' ':'')+dv.txt+(pd.diff!=null&&dv.txt!=='持平'?' '+esc(du):'')+'</span>';
    }
    const tgtPill=oneDim.target!=null
      ?'<button class="tgt" data-arc="editgoal">'+ic('check',12,2.6)+esc(goalPillText(p,oneDim))+ic('edit',11,2.2)+'</button>'
      :'<button class="tgt tgt-set" data-arc="editgoal">'+ic('target',12,2.4)+'设个目标</button>';
    hero='<section class="hero">'+
      '<div class="hero-val" style="'+(st?'color:'+p.color:'')+'">'+(st?(starMode?arcStarGlyphs(st.latest):fv(st.latest)):'—')+'<small>'+(starMode&&st?(Math.round(st.latest)+' 星'):esc(du))+'</small></div>'+
      '<div class="hero-meta">'+(st?'最近记录 '+st.latestDate+deltaTxt:'还没有记录，点右下角「记一笔」开始')+
        (p.agg==='sum'&&todayRecs.length?' · 今日累计 '+fv(todayRecs.reduce((a,r)=>a+(rv(r,dims[0].id)||0),0))+(du?' '+esc(du):'')+'（'+todayRecs.length+' 笔）':'')+streakTxt+tgtPill+'</div>'+
    '</section>';
  } else {
    const rows=dims.map((d,i)=>{
      const st=dimStats(p,d);
      let dv='';
      if(st){
        const pd=popDelta(p,d,gran,hRng);
        if(pd){ const v=pd.diff==null?{cls:'flat',sym:'',txt:'上期无数据'}:deltaView(pd.diff); dv='<i class="hd-delta '+v.cls+'">'+(v.sym?v.sym+' ':'')+v.txt+'</i>'; }
      } else dv='<i class="hd-delta flat">空</i>';
      /* 方案 C：分项设了目标 → 名称下方一条细进度条 + 条尾数字，点它仍可改目标；未设目标不占位 */
      const g=d.target!=null?goalProgress(p,d):null;
      let goalBtn='';
      if(g){
        const cur=g.cur==null?0:g.cur;
        const pct=Math.max(0,Math.min(100,Number(g.pct)||0));
        const barW=pct>0?Math.max(2,pct):0;
        const fill=g.reached?'var(--good)':dimColor(p,i);
        let txt='';
        if(g.dir==='cnt'){
          txt=g.reached?('✓ '+fv(cur)+' / '+fv(g.t)+' 天 已达成'):(fv(cur)+' / '+fv(g.t)+' 天');
        } else if(g.dir==='le'){
          txt=g.reached?('✓ 达标 ≤'+fv(g.t)):(fv(cur)+' / ≤'+fv(g.t));
        } else {
          txt=g.reached?('✓ '+fv(cur)+' / '+fv(g.t)+' 已达成'):(fv(cur)+' / '+fv(g.t));
        }
        goalBtn='<button type="button" class="hd-goal" data-arc="editgoal">'+
          '<span class="hd-bar"><i style="width:'+barW+'%;background:'+fill+'"></i></span>'+
          '<span class="hd-goal-txt'+(g.reached?' ok':'')+'">'+esc(txt)+'</span></button>';
      }
      return '<div class="hd-row'+(g?' has-goal':'')+'"><span class="hd-dot" style="background:'+dimColor(p,i)+'"></span>'+
        '<span class="hd-main"><span class="hd-name">'+esc(d.name||('分项 '+(i+1)))+'</span>'+goalBtn+'</span>'+
        '<span class="hd-val">'+(st?fv(st.latest):'—')+'<small>'+esc(dUnit(p,d))+'</small></span>'+dv+'</div>';
    }).join('');
    const gtCount=dims.filter(x=>x.target!=null).length;
    hero='<section class="hero hero-multi">'+rows+
      '<div class="hero-meta">'+(allRecs.length?'最近记录 '+lastDate+' · '+dims.length+' 个分项':'还没有记录，点右下角「记一笔」开始')+streakTxt+
        '<button class="tgt-link" data-arc="editgoal">'+ic('target',13,2.3)+(gtCount?'修改分项目标':'给各分项设目标')+ic('edit',11,2.2)+'</button>'+
      '</div></section>';
  }

  const viewChips=(typeof arcViewsFor==='function'?arcViewsFor(p):VIEW_ORDER).map(v=>'<button class="cv '+(chart===v?'on':'')+'" data-arc="chart" data-v="'+v+'">'+VIEWS[v].name+'</button>').join('');
  const selDims=dims.filter(d=>S.dimSel.indexOf(d.id)>-1);
  const canMerge=selDims.length>=2;
  const merged=!!S.merge&&canMerge;
  const maBlocked=chart==='line'&&((merged?1:selDims.length)>1||(S.overlay||[]).length>0);
  const maChip=chart==='line'?'<span class="cv-sep"></span><button class="cv toggle '+(S.ma&&!maBlocked?'on':'')+(maBlocked?' dis':'')+'" data-arc="ma">'+ic('chart',12,2)+'均线'+(S.ma&&!maBlocked?' 开':'')+'</button>':'';
  const mergeChip=multi&&(chart==='line'||chart==='bar')?'<button class="dchip merge '+(merged?'on':'')+'" data-arc="merge">'+ic('list',12,2.2)+(merged?'拆分':'合并')+'</button>':'';
  const dimChips=multi?'<div class="dims-row">'+dims.map((d,i)=>{
    const on=singleView?d.id===oneId:S.dimSel.indexOf(d.id)>-1;
    return '<button class="dchip '+(on?'on':'')+'" data-arc="dim" data-id="'+d.id+'"><span class="dot" style="background:'+dimColor(p,i)+'"></span>'+esc(d.name||('分项 '+(i+1)))+'</button>';
  }).join('')+mergeChip+'</div>':'';

  const timeChart=(chart==='line'||chart==='bar');
  const rng=timeChart&&['all','d90','d30','d7'].indexOf(S.range)>-1?S.range:'all';
  const others=db.profiles.filter(x=>x.id!==p.id);
  const ovChips=others.map(o=>{
    const ods=dimsOf(o), od=ods[0];
    const nm=o.name+((ods.length>1&&od.name)?'·'+od.name:'');
    return '<button class="chip '+(S.overlay.indexOf(o.id)>-1?'on':'')+'" data-arc="ov" data-id="'+o.id+'"><span class="dot" style="background:'+o.color+'"></span>'+esc(nm)+'</button>';
  }).join('');

  const cg=chart==='calendar'?calendarGeom(p,oneDim):null;
  let hint=VIEW_HINT[chart];
  if(chart==='calendar'&&cg) hint='最近 '+cg.weeks+' 周（'+esc(oneDim.name||p.name)+'），一天一格；颜色越深数值越高；浅灰格表示那天没记';
  if(chart==='hist'&&stOne) hint+='；平均 '+fv(stOne.avg)+(dUnit(p,oneDim)?' '+dUnit(p,oneDim):'');
  if(chart==='gauge'&&stOne){ const gs=goalShortText(p,oneDim); hint+=gs?('；'+gs):'；这个分项还没设目标'; }
  if((chart==='line'||chart==='bar')&&stOne&&stOne.n===1) hint+='；目前只有 1 条记录，再记 1 条就能看出走势';
  if(chart==='line'&&stOne&&!multi) hint+='；也可点「均线」加一条趋势线';
  if((chart==='line'||chart==='bar')&&multi) hint+='；点上方分项可以只看其中一两项';

  let statHtml;
  if(multi){
    statHtml='<div class="dim-table"><div class="dt-row h"><span>分项</span><span>最新</span><span>平均</span><span>最高</span></div>'+
      dims.map((d,i)=>{
        const s=dimStats(p,d);
        return '<div class="dt-row"><span class="dt-name"><i style="background:'+dimColor(p,i)+'"></i><span>'+esc(d.name||('分项 '+(i+1)))+'</span></span>'+
          '<b>'+(s?fv(s.latest):'—')+'</b><b>'+(s?fv(s.avg):'—')+'</b><b>'+(s?fv(s.max):'—')+'</b></div>';
      }).join('')+
      (function(){ const ss=dims.map(d=>dimStats(p,d)).filter(Boolean); if(!ss.length||!dims.every(d=>dUnit(p,d)===dUnit(p,dims[0]))) return '';
        const ts=k=>ss.reduce((a,x)=>a+(x[k]||0),0);
        return '<div class="dt-row total"><span class="dt-name"><i style="background:'+arcC('#2B2723','#F1EDE8')+'"></i><span>合计</span></span>'+
          '<b>'+fv(ts('latest'))+'</b><b>'+fv(ts('avg'))+'</b><b>'+fv(ts('max'))+'</b></div>';
      })()+'</div>';
  } else {
    statHtml='<section class="stat-grid">'+
      '<div class="stat"><span>平均</span><b>'+(stOne?fv(stOne.avg):'—')+'</b></div>'+
      '<div class="stat"><span>最高</span><b>'+(stOne?fv(stOne.max):'—')+'</b></div>'+
      '<div class="stat"><span>最低</span><b>'+(stOne?fv(stOne.min):'—')+'</b></div>'+
      '<div class="stat"><span>记录</span><b>'+(stOne?stOne.n:0)+'<small> 条</small></b></div>'+
    '</section>';
  }

  const dayCnt={};
  allRecs.forEach(r=>{ dayCnt[r.date]=(dayCnt[r.date]||0)+1; });
  const recRows=allRecs.slice().reverse().map(r=>{
    const mulTxt=dayCnt[r.date]>1?'<em class="rmul">×'+dayCnt[r.date]+'</em>':'';
    if(!multi){
      const v=rv(r,dims[0].id);
      return '<button class="rec-row" data-arc="editrec" data-id="'+r.id+'">'+
        '<span class="rec-date">'+shortYMD(r.date)+mulTxt+'</span>'+
        '<span class="rec-note">'+(r.note?esc(r.note):'<em>无备注</em>')+'</span>'+
        '<span class="rec-val"><b>'+(v==null?'—':(starMode?arcStarText(v):fv(v)))+'</b>'+(starMode?'':esc(dUnit(p,dims[0])))+'</span></button>';
    }
    const chips=dims.map((d,i)=>{
      const v=rv(r,d.id); if(v==null) return '';
      return '<span class="rec-chip"><i style="background:'+dimColor(p,i)+'"></i>'+esc(d.name||'值')+' <b>'+fv(v)+'</b></span>';
    }).join('');
    return '<button class="rec-row rmulti" data-arc="editrec" data-id="'+r.id+'">'+
      '<span class="rm-top"><span class="rec-date">'+shortYMD(r.date)+mulTxt+'</span><span class="rec-note">'+(r.note?esc(r.note):'<em>无备注</em>')+'</span></span>'+
      '<span class="rec-chips">'+(chips||'<span class="rec-chip">没有数值</span>')+'</span></button>';
  }).join('');

  const chartH=cg?(cg.height+4):(chart==='gauge'?212:236);
  sc.innerHTML='<div class="page">'+
    '<header class="topbar">'+
      '<button class="icon-btn ghost" data-arc="back">'+ic('back',20,2.1)+'</button>'+
      '<div class="tb-title">'+esc(p.name)+'</div>'+
      '<button class="icon-btn ghost" data-arc="menu">'+ic('dots',20,2.6)+'</button>'+
    '</header>'+
    hero+
    '<section class="card">'+
      '<div class="row between"><b class="card-t">趋势</b>'+
        (timeChart?'<div class="seg">'+[['day','日'],['week','周'],['month','月'],['year','年']].map(g=>'<button class="'+(gran===g[0]?'on':'')+'" data-arc="gran" data-g="'+g[0]+'">'+g[1]+'</button>').join('')+'</div>':'<span class="hint">'+VIEWS[chart].name+'视图</span>')+'</div>'+
      '<div class="cv-chips">'+viewChips+maChip+'</div>'+
      (timeChart?'<div class="range-row"><span>时间范围</span>'+[['all','全部'],['d90','近 90 天'],['d30','近 30 天'],['d7','近 7 天']].map(r=>'<button class="rchip '+(rng===r[0]?'on':'')+'" data-arc="range" data-r="'+r[0]+'">'+r[1]+'</button>').join('')+'</div>':'')+
      dimChips+
      '<div id="mainChart" class="main-chart" style="height:'+chartH+'px"></div>'+
      '<em class="cv-hint">'+hint+'</em>'+
      (timeChart&&others.length?'<div class="compare '+(S.cmpOpen?'open':'')+'">'+
        '<button class="cmp-h" data-arc="cmp"><span>再叠一条'+(S.overlay.length?'<em class="cmp-n">已选 '+S.overlay.length+'</em>':'')+'</span><span class="cmp-chev">'+ic('down',13,2.4)+'</span></button>'+
        (S.cmpOpen?'<div class="cmp-body"><span class="hint">点选其它档案，画进同一张图对比</span><div class="chips wrap">'+ovChips+'</div></div>':'')+
      '</div>':'')+
    '</section>'+
    statHtml+
    '<div class="list-h"><b>全部记录</b><span>'+allRecs.length+' 条</span></div>'+
    (allRecs.length?'<div class="rec-list">'+recRows+'</div>'
      :'<div class="empty-card" style="border-style:dashed;background:transparent;box-shadow:none"><b>这份档案还是空的</b><span>点右下角「记一笔」，添加第一条数据<br>图表和统计会立刻出现</span></div>')+
    '<div style="height:88px"></div>'+
  '</div>';

  const mkSpecs=()=>{
    if(merged){
      const u0=dUnit(p,selDims[0]);
      const same=selDims.every(d=>dUnit(p,d)===u0);
      return [{p:p,dim:null,combo:selDims,name:'合计',color:arcC('#2B2723','#F1EDE8'),unit:same?u0:'',target:null}];
    }
    return S.dimSel.map(id=>{
      const i=dims.findIndex(d=>d.id===id), d=dims[i];
      return {p:p,dim:d,name:d.name||p.name,color:dimColor(p,i),unit:dUnit(p,d),target:(S.dimSel.length===1&&(d.tdir||'ge')!=='cnt'?d.target:null)};
    });
  };
  const el=$('#mainChart');
  if(el){
    if(!hasData){
      el.innerHTML='<div class="chart-empty"><em>暂无数据<br>记下第一笔后，这里会出现图表</em></div>';
    } else if(chart==='line'){
      renderChart(el,'main',lineOption(p,mkSpecs().concat(overSpecs()),gran,!!S.ma&&!maBlocked,rangeFrom(rng)));
      bindDayClick(el,'bucket',p,gran);
    } else if(chart==='bar'){
      renderChart(el,'main',barOption(p,mkSpecs().concat(overSpecs()),gran,rangeFrom(rng)));
      bindDayClick(el,'bucket',p,gran);
    } else if(chart==='calendar'){
      renderChart(el,'main',calendarOption(p,oneDim));
      bindDayClick(el,'cal',p,'day');
    } else if(chart==='hist'){
      renderChart(el,'main',histOption(p,oneDim));
    } else {
      renderChart(el,'main',gaugeOption(p,oneDim));
    }
  }
}

/* ---------- stats ---------- */
function kpi(label,val,unit){ return '<div class="kpi"><span>'+label+'</span><b>'+val+'<small>'+unit+'</small></b></div>'; }
function cmpCandidates(){
  const out=[];
  db.profiles.forEach(p=>{
    if(p.archivedAt) return;
    const ds=dimsOf(p);
    ds.forEach((d,i)=>{
      if(!dimStats(p,d)) return;
      out.push({key:p.id+'|'+d.id,name:(ds.length>1?(p.name+'·'+(d.name||'值')):p.name),color:dimColor(p,i),p:p,dim:d});
    });
  });
  return out;
}
function goalRing(pct,color){
  const R=17, C=2*Math.PI*R, off=C*(1-Math.max(0,Math.min(100,pct))/100);
  return '<svg class="ring" width="48" height="48" viewBox="0 0 48 48" aria-hidden="true">'+
    '<circle cx="24" cy="24" r="'+R+'" fill="none" stroke="'+arcC('#F0EAE2','#343850')+'" stroke-width="5"/>'+
    '<circle cx="24" cy="24" r="'+R+'" fill="none" stroke="'+color+'" stroke-width="5" stroke-linecap="round" stroke-dasharray="'+C.toFixed(1)+'" stroke-dashoffset="'+off.toFixed(1)+'" transform="rotate(-90 24 24)"/>'+
    '<text x="24" y="27.5" text-anchor="middle" font-size="10.5" font-weight="800" fill="'+arcC('#1E1B18','#F1EDE8')+'" font-family="inherit">'+pct+'%</text></svg>';
}
/* 目标达成：按档案自己的记录周期聚合后 ÷ 目标值（不是拿单条记录硬比） */
/* ---------- v6.1 目标语义（达到值 / 不超过 / 每期次数） ----------
 * 借鉴 Loop Habit Tracker 的「每周 N 次」弹性目标：次数型目标 = 这一期有几天记了 ÷ N，
 * 而不是要求每天硬性完成；「不超过」用于体重这类越低越好的指标，绝不再把超标算成 100% 已达成。 */
function periodName(k){ return {day:'每天',week:'每周',month:'每月',year:'每年'}[k]||'每天'; }
function goalPeriod(p){ return p.tperiod||p.freq||'day'; }
function goalProgress(p,dim){
  const t=dim.target; if(t==null||isNaN(t)||!t) return null;
  const dir=dim.tdir||'ge', period=goalPeriod(p), key=bucketKey(todayStr(),period);
  const rs=dimRecs(p,dim).filter(r=>bucketKey(r.date,period)===key);
  if(dir==='cnt'){
    const n=new Set(rs.map(r=>r.date)).size;
    return {dir:dir,period:period,t:t,cur:n,raw:Math.round(n/t*100),pct:Math.round(Math.min(1,n/t)*100),reached:n>=t};
  }
  if(!rs.length) return {dir:dir,period:period,t:t,cur:null,raw:0,pct:0,reached:false};
  const cur=aggregate(rs.map(r=>rv(r,dim.id)),p.agg);
  if(dir==='le'){
    const reached=cur<=t;
    return {dir:dir,period:period,t:t,cur:cur,raw:Math.round(t/cur*100),pct:reached?100:Math.max(0,Math.round(t/cur*100)),reached:reached};
  }
  return {dir:dir,period:period,t:t,cur:cur,raw:Math.round(cur/t*100),pct:Math.max(0,Math.min(100,Math.round(cur/t*100))),reached:cur>=t};
}
function goalPillText(p,dim){
  const du=dUnit(p,dim), u=du?' '+du:'';
  if((dim.tdir||'ge')==='cnt') return periodName(goalPeriod(p))+' '+fv(dim.target)+' 天';
  return '目标 '+((dim.tdir||'ge')==='le'?'≤':'')+fv(dim.target)+u;
}
function goalReachedMap(p){
  const m={}; dimsOf(p).forEach(d=>{ if(d.target!=null){ const g=goalProgress(p,d); if(g&&g.reached) m[d.id]=1; } });
  return m;
}
function goalHitMsg(p,before){
  if(!settings().goalFeedback||!before) return '';
  const dims=dimsOf(p), out=[];
  dims.forEach(d=>{
    if(d.target==null||before[d.id]) return;
    const g=goalProgress(p,d); if(!g||!g.reached) return;
    out.push(p.name+(dims.length>1&&d.name?' · '+d.name:'')+'（'+goalPillText(p,d)+'）');
  });
  return out.join('、');
}
/* 仪表盘 / 详情提示用的短句 */
function goalShortText(p,dim){
  const g=goalProgress(p,dim); if(!g) return '';
  const du=dUnit(p,dim);
  const u=g.dir==='cnt'?' 天':(du?' '+du:'');
  const tgt=(g.dir==='cnt'?periodName(g.period)+' ':(g.dir==='le'?'≤':''))+fv(g.t)+u;
  if(g.dir==='cnt') return '目标 '+tgt+' · 已记 '+g.cur+' 天'+(g.reached?' · 已达成':'');
  if(g.cur==null) return '本期还没记 · 目标 '+tgt;
  if(g.dir==='le') return g.reached?('目标 '+tgt+' · 已达标'):('目标 '+tgt+' · 超出 '+fv(g.cur-g.t)+u);
  return g.reached?(tgt+' · 已达成'):(tgt+' · 还差 '+fv(g.t-g.cur)+u);
}
/* 统计页目标达成行用的完整句 */
function goalSummaryText(p,dim){
  const g=goalProgress(p,dim); if(!g) return '';
  const du=dUnit(p,dim);
  const u=g.dir==='cnt'?'':(du?' '+du:'');
  if(g.dir==='cnt'){
    return '本期已记 '+g.cur+' 天 · 目标 '+periodName(g.period)+' '+fv(g.t)+' 天'+(g.reached?' · 已达成':' · 还差 '+fv(g.t-g.cur)+' 天');
  }
  if(g.cur==null) return '本期还没记 · 目标 '+(g.dir==='le'?'≤':'')+fv(g.t)+u;
  if(g.dir==='le') return '本期 '+fv(g.cur)+u+' · 目标 ≤'+fv(g.t)+u+(g.reached?' · 已达标':' · 超出 '+fv(g.cur-g.t)+u);
  return '本期 '+fv(g.cur)+u+' · 目标 '+fv(g.t)+u+(g.reached?' · 已达成':' · 还差 '+fv(g.t-g.cur)+u);
}
function targetRows(){
  /* v6：逐分项算目标达成——多分项档案（成绩的语数英）设了目标也会出现在这里 */
  const out=[];
  db.profiles.forEach(p=>{
    if(p.archivedAt) return;
    const ds=dimsOf(p);
    ds.forEach((d,di)=>{
      if(d.target==null) return;
      const g=goalProgress(p,d); if(!g) return;
      out.push(Object.assign({p:p,dim:d,di:di,multi:ds.length>1},g));
    });
  });
  return out.sort((a,b)=>b.pct-a.pct);
}
function weekRange(offWeeks){
  const n=new Date(), off=weekStartOff(n.getDay());
  const a=new Date(n.getFullYear(),n.getMonth(),n.getDate()-off+offWeeks*7), b=new Date(a.getFullYear(),a.getMonth(),a.getDate()+6);
  return [ymd(a),ymd(b)];
}
function monthRange(offM){
  const n=new Date();
  const a=new Date(n.getFullYear(),n.getMonth()+offM,1), b=new Date(n.getFullYear(),n.getMonth()+offM+1,0);
  return [ymd(a),ymd(b)];
}
function weeklyBrief(mode){
  const mo=mode==='month';
  const r0=mo?monthRange(0):weekRange(0), r1=mo?monthRange(-1):weekRange(-1);
  const cur=db.records.filter(r=>r.date>=r0[0]&&r.date<=r0[1]), prev=db.records.filter(r=>r.date>=r1[0]&&r.date<=r1[1]);
  const byDay={}, byPf={};
  cur.forEach(r=>{ byDay[r.date]=(byDay[r.date]||0)+1; byPf[r.pid]=(byPf[r.pid]||0)+1; });
  const topKey=(o)=>{ let k=null; Object.keys(o).forEach(x=>{ if(k===null||o[x]>o[k]) k=x; }); return k; };
  const bd=topKey(byDay), bp=topKey(byPf);
  return {n:cur.length, prevN:prev.length, diff:cur.length-prev.length, best:bd, bestN:bd?byDay[bd]:0, top:bp?pf(bp):null, topN:bp?byPf[bp]:0, r0:r0, mo:mo};
}

function arcProtoStats(sc){
  const total=db.records.length;
  const ym=todayStr().slice(0,7);
  const month=db.records.filter(r=>r.date.slice(0,7)===ym).length;
  const cands=cmpCandidates();
  if(S.statSel==null) S.statSel=cands.slice(0,2).map(c=>c.key);
  S.statSel=S.statSel.filter(k=>cands.some(c=>c.key===k));
  if(!S.statSel.length&&cands.length&&S.statSel!==null&&S.statSel.length===0){ /* keep empty if user deselected? */ }
  if(!S.statSel.length&&cands.length) S.statSel=[cands[0].key];
  const sel=cands.filter(c=>S.statSel.indexOf(c.key)>-1);

  const catMap=new Map();
  db.records.forEach(r=>{ const p=pf(r.pid); if(!p) return; catMap.set(p.cat,(catMap.get(p.cat)||0)+1); });
  const pairs=[...catMap.entries()].sort((a,b)=>b[1]-a[1]);
  const goals=targetRows();

  sc.innerHTML='<div class="page">'+
    appbar('统计')+
    '<div class="kpi-grid">'+
      kpi('档案',db.profiles.filter(p=>!p.archivedAt).length,'份')+
      kpi('累计记录',total,'条')+
      kpi('本月新增',month,'条')+
      kpi('连续记录',streakDays(),'天')+
    '</div>'+
    (function(){
      const mode=S.brief==='month'?'month':'week';
      const wb=weeklyBrief(mode);
      const curT=wb.mo?'本月':'本周', prevT=wb.mo?'上月':'上周';
      const dTxt=wb.prevN?(wb.diff>0?'▲ 比'+prevT+' +'+wb.diff:(wb.diff<0?'▼ 比'+prevT+' '+wb.diff:'与'+prevT+'持平')):prevT+'无记录';
      const dCls=wb.prevN?(wb.diff>0?'up':(wb.diff<0?'down':'')):'';
      return '<section class="card" style="margin-bottom:12px">'+
        '<div class="row between"><b class="card-t">'+curT+'小结</b><span class="hint">'+shortYMD(wb.r0[0])+'–'+shortYMD(wb.r0[1])+'</span></div>'+
        '<div class="mini-seg" style="margin:2px 0">'+[['week','按周'],['month','按月']].map(o=>'<button data-arc="brief" data-k="'+o[0]+'" class="'+(mode===o[0]?'on':'')+'">'+o[1]+'</button>').join('')+'</div>'+
        '<div class="wk-grid">'+
          '<div><span>'+curT+'记录</span><b>'+wb.n+'<small> 条</small></b><em class="'+dCls+'">'+dTxt+'</em></div>'+
          '<div><span>最勤的一天</span><b>'+(wb.best?shortYMD(wb.best):'—')+'</b><em>'+(wb.best?wb.bestN+' 条记录':curT+'还没记')+'</em></div>'+
          '<div><span>最活跃档案</span><b>'+(wb.top?esc(wb.top.name):'—')+'</b><em>'+(wb.top?wb.topN+' 条记录':'—')+'</em></div>'+
        '</div>'+
      '</section>';
    })()+
    (goals.length?'<section class="card" style="margin-bottom:12px">'+
      '<div class="row between"><b class="card-t">目标达成</b><span class="hint">本期聚合值 ÷ 目标值</span></div>'+
      '<div class="goal-list">'+goals.map(g=>'<button class="goal-row" data-arc="open" data-id="'+g.p.id+'">'+
        '<span class="goal-ic" style="background:'+arcRgba(g.p.color,.1)+';color:'+g.p.color+'">'+ic(g.p.icon,18)+'</span>'+
        '<span class="goal-main"><b>'+esc(g.p.name)+(g.multi&&g.dim.name?'<em class="goal-dim"><i style="background:'+dimColor(g.p,g.di)+'"></i>'+esc(g.dim.name)+'</em>':'')+'</b><span>'+esc(goalSummaryText(g.p,g.dim))+'</span></span>'+
        goalRing(g.pct,g.p.color)+
      '</button>').join('')+'</div>'+
    '</section>':'')+
    '<section class="card" style="margin-bottom:12px">'+
      '<div class="row between"><b class="card-t">多档案对比</b><span class="hint">选 1–3 个分项，按各自最高值折算成 %</span></div>'+
      (cands.length?'<div class="chips wrap" style="margin-top:10px">'+
        cands.map(c=>'<button class="chip '+(S.statSel.indexOf(c.key)>-1?'on':'')+'" data-arc="statsel" data-k="'+esc(c.key)+'"><span class="dot" style="background:'+c.color+'"></span>'+esc(c.name)+'</button>').join('')+
        '</div>':'')+
      '<div id="cmpChart" class="cmp-chart"></div>'+
    '</section>'+
    '<section class="card">'+
      '<div class="row between"><b class="card-t">记录分布</b><span class="hint">按档案夹</span></div>'+
      '<div id="donut" class="donut"></div>'+
    '</section>'+
    '<div style="height:20px"></div>'+
  '</div>';

  const cmpEl=$('#cmpChart');
  if(cmpEl){
    if(sel.length) renderChart(cmpEl,'cmp',cmpOption(sel));
    else cmpEl.innerHTML='<div class="chart-empty"><em>还没有可比较的数据</em></div>';
  }
  const dEl=$('#donut');
  if(dEl){
    if(pairs.length) renderChart(dEl,'donut',donutOption(pairs));
    else dEl.innerHTML='<div class="chart-empty" style="height:200px"><em>还没有记录</em></div>';
  }
}

/* ---------- records tab ---------- */
function dayLabel(date){
  const t=todayStr();
  const y=(()=>{const d=new Date(); d.setDate(d.getDate()-1); return ymd(d);})();
  const wd=['周日','周一','周二','周三','周四','周五','周六'][new Date(date+'T00:00:00').getDay()];
  const rel=date===t?'今天':(date===y?'昨天':'');
  const a=date.split('-');
  return {main:rel||(a[0]+'年'+Number(a[1])+'月'+Number(a[2])+'日'), tail:wd};
}
function recSortVal(r){
  const p=pf(r.pid); if(!p) return 0;
  let sum=0, n=0;
  dimsOf(p).forEach(d=>{ const v=rv(r,d.id); if(v!=null){ sum+=v; n++; } });
  return n?sum:0;
}
/* 当前搜索词 + 档案筛选 + 排序后的记录；表格区和「导出当前视图」共用这一份 */
function recFiltered(){
  const q=S.rq.trim().toLowerCase();
  const pfs=db.profiles.filter(p=>db.records.some(r=>r.pid===p.id));
  if(S.recPf!=='all' && !pfs.some(p=>p.id===S.recPf)) S.recPf='all';
  let rows=db.records.filter(r=>{
    const p=pf(r.pid); if(!p) return false;
    if(S.recPf!=='all' && r.pid!==S.recPf) return false;
    if(!q) return true;
    return p.name.toLowerCase().indexOf(q)>-1 || (r.note||'').toLowerCase().indexOf(q)>-1 || r.date.indexOf(q)>-1;
  });
  const byDate=(x,y)=>x.date<y.date?-1:(x.date>y.date?1:(x.id<y.id?-1:1));
  if(S.recSort==='date_asc') rows.sort(byDate);
  else if(S.recSort==='val_desc') rows.sort((x,y)=>recSortVal(y)-recSortVal(x)||byDate(y,x));
  else if(S.recSort==='val_asc') rows.sort((x,y)=>recSortVal(x)-recSortVal(y)||byDate(y,x));
  else rows.sort((x,y)=>byDate(y,x));
  return rows;
}
function paintRecBody(){
  const box=$('#recBody'); if(!box) return;
  const q=S.rq.trim().toLowerCase();
  const rows=recFiltered();
  const selMode=!!S.selMode, sel=S.selIds||(S.selIds=[]);
  const cnt=$('#recCount');
  if(cnt) cnt.textContent=rows.length+' 条 · '+(S.recPf==='all'?'全部档案':((pf(S.recPf)||{}).name||''));
  const sb=$('#recSelBtn'); if(sb) sb.classList.toggle('on',selMode);
  const bar=$('#recSelBar'); if(bar) bar.hidden=!selMode;
  if(!rows.length){
    box.innerHTML='<div class="empty-card"><b>'+(q||S.recPf!=='all'?'没有找到相关记录':'还没有任何记录')+'</b><span>'+(q?'换个关键词，或把档案筛选切回「全部档案」':'去「档案」里选一份，记下第一笔')+'</span></div>';
    if(bar) bar.hidden=true;
    return;
  }
  if(!S.recLimit) S.recLimit=50;
  const limit=S.recLimit;
  const mul={};
  rows.forEach(r=>{ const k=r.pid+'|'+r.date; mul[k]=(mul[k]||0)+1; });
  const rowHtml=(r,showDate)=>{
    const p=pf(r.pid);
    const ds=dimsOf(p);
    const starMode=(typeof arcIsStar==='function')&&arcIsStar(p);
    const dateTag=showDate?'<em class="rd">'+shortYMD(r.date)+'</em> ':'';
    let sub,valHtml='';
    if(ds.length<=1){
      sub=dateTag+(r.note?esc(r.note):'无备注');
      const v=rv(r,ds[0].id);
      valHtml='<span class="rec-val"><b>'+(v==null?'—':(starMode?arcStarText(v):fv(v)))+'</b>'+(starMode?'':esc(dUnit(p,ds[0])))+'</span>';
    } else {
      const parts=ds.map(d=>{ const v=rv(r,d.id); return v==null?null:(d.name||'值')+' '+fv(v); }).filter(Boolean);
      sub=dateTag+(parts.length?parts.join(' · '):(r.note?esc(r.note):'没有数值'))+(parts.length&&r.note?' · '+esc(r.note):'');
    }
    const picked=sel.indexOf(r.id)>-1;
    const mn=mul[r.pid+'|'+r.date];
    const check=selMode?'<span class="rec-chk '+(picked?'on':'')+'">'+(picked?ic('check',12,3.2):'')+'</span>':'';
    return '<button class="rec-row '+(selMode?'seling':'')+'" data-arc="'+(selMode?'recpick':'editrec')+'" data-id="'+r.id+'">'+
      check+
      '<span class="rec-ic" style="background:'+arcRgba(p.color,.1)+';color:'+p.color+'">'+ic(p.icon,17)+'</span>'+
      '<span class="rec-main"><b>'+esc(p.name)+(mn>1?'<em class="rmul">×'+mn+'</em>':'')+'</b><span>'+sub+'</span></span>'+
      valHtml+
    '</button>';
  };
  const moreBtn=rest=>rest>0?'<button class="btn text block rec-more" data-arc="reclimit">加载更多（还有 '+rest+' 条）</button>':'';
  if(S.recSort==='val_desc'||S.recSort==='val_asc'){
    const show=rows.slice(0,limit);
    box.innerHTML='<div class="day-list flat">'+show.map(r=>rowHtml(r,true)).join('')+'</div>'+moreBtn(rows.length-show.length);
  } else {
    const groups=new Map();
    rows.forEach(r=>{ const m=r.date.slice(0,7); if(!groups.has(m)) groups.set(m,[]); groups.get(m).push(r); });
    const months=[...groups.keys()].sort().reverse();
    if(!Array.isArray(S.openMonths)) S.openMonths=[months[0]];
    let html='', shown=0, left=limit;
    for(const m of months){
      const list=groups.get(m);
      const open=S.openMonths.indexOf(m)>-1;
      const allIn=selMode&&list.every(r=>sel.indexOf(r.id)>-1);
      html+='<div class="month-h '+(open?'open':'')+'">'+
        '<button class="mh-btn" data-arc="recmonth" data-m="'+m+'"><span class="mh-chev">'+ic('down',13,2.4)+'</span><b>'+m.slice(0,4)+'年'+Number(m.slice(5,7))+'月</b><span>'+list.length+' 条</span></button>'+
        (selMode?'<button class="mh-sel" data-arc="recmsel" data-m="'+m+'">'+ic('check',12,2.8)+(allIn?'取消本月':'全选本月')+'</button>':'')+
      '</div>';
      if(!open) continue;
      if(left<=0){ html+='<div class="month-folded">本月已收起 · 点上方月份加载</div>'; continue; }
      const chunk=list.length>left?list.slice(0,left):list;
      const byDay=new Map();
      chunk.forEach(r=>{ if(!byDay.has(r.date)) byDay.set(r.date,[]); byDay.get(r.date).push(r); });
      byDay.forEach((dl,date)=>{
        const dlb=dayLabel(date);
        html+='<div class="day-h"><b>'+dlb.main+'</b><span>'+dlb.tail+'</span></div><div class="day-list">'+dl.map(r=>rowHtml(r,false)).join('')+'</div>';
      });
      shown+=chunk.length; left-=chunk.length;
      if(chunk.length<list.length) html+='<div class="month-folded">本月还有 '+(list.length-chunk.length)+' 条</div>';
    }
    html+=moreBtn(rows.length-shown);
    box.innerHTML=html;
  }
  if(bar){
    const n=bar.querySelector('.sel-n'); if(n) n.textContent=sel.length;
    const del=bar.querySelector('[data-arc="recseldel"]'); if(del) del.disabled=!sel.length;
  }
}
function renderRecords(sc){
  const pfs=db.profiles.filter(p=>db.records.some(r=>r.pid===p.id));
  if(S.recPf!=='all'&&!pfs.some(p=>p.id===S.recPf)) S.recPf='all';
  sc.innerHTML='<div class="page">'+
    appbar('记录','<span class="ab-r"><span class="ab-sub" id="recCount">'+db.records.length+' 条</span><button class="icon-btn ghost" data-arc="datamenu" title="数据与备份" aria-label="数据与备份" style="width:34px;height:34px">'+ic('dots',19,2.5)+'</button></span>')+
    '<div class="search">'+ic('search',18)+'<input id="rq" placeholder="搜索档案、备注或日期" value="'+esc(S.rq)+'"></div>'+
    '<div class="rec-tools">'+
      '<label class="sel-wrap">'+ic('list',15)+'<select id="recPf" class="sel" aria-label="按档案筛选">'+
        '<option value="all"'+(S.recPf==='all'?' selected':'')+'>全部档案</option>'+
        pfs.map(p=>'<option value="'+p.id+'"'+(S.recPf===p.id?' selected':'')+'>'+esc(p.name)+'</option>').join('')+
      '</select><span class="sel-chev">'+ic('down',13,2.4)+'</span></label>'+
      '<label class="sel-wrap">'+ic('chart',15)+'<select id="recSort" class="sel" aria-label="排序方式">'+
        [['date_desc','最新在前'],['date_asc','最早在前'],['val_desc','数值从高到低'],['val_asc','数值从低到高']].map(o=>'<option value="'+o[0]+'"'+(S.recSort===o[0]?' selected':'')+'>'+o[1]+'</option>').join('')+
      '</select><span class="sel-chev">'+ic('down',13,2.4)+'</span></label>'+
      '<button class="exp-btn '+(S.selMode?'on':'')+'" id="recSelBtn" data-arc="recsel" title="多选删除" aria-label="多选删除">'+ic('check',15,2.3)+'</button>'+
      '<button class="exp-btn" data-arc="exprec" title="导出 CSV" aria-label="导出">'+ic('download',16,2.1)+'<span>导出</span></button>'+
    '</div>'+
    '<div id="recBody"></div>'+
    '<div style="height:20px"></div>'+
  '</div>'+
  '<div id="recSelBar" class="sel-bar" hidden><span>已选 <b class="sel-n">0</b> 条</span>'+
    '<button class="sel-del" data-arc="recseldel">'+ic('trash',14,2.2)+'删除</button>'+
    '<button class="sel-cancel" data-arc="recselcancel">取消</button></div>';
  paintRecBody();
  const resetV=()=>{ S.openMonths=null; S.recLimit=50; };
  const inp=$('#rq');
  if(inp) inp.addEventListener('input',()=>{ S.rq=inp.value; resetV(); paintRecBody(); });
  const pfSel=$('#recPf');
  if(pfSel) pfSel.addEventListener('change',()=>{ S.recPf=pfSel.value; resetV(); S.selIds=[]; paintRecBody(); });
  const so=$('#recSort');
  if(so) so.addEventListener('change',()=>{ S.recSort=so.value; resetV(); paintRecBody(); });
}

/* v7：导出范围弹层——当前筛选 / 全部 / 按月份多选 */
function openExportSheet(){
  const cur=recFiltered();
  const all=(typeof arcCsvExpand==='function'?arcCsvExpand(db.records):db.records).filter(r=>pf(r.pid));
  const ms=[...new Set(all.map(r=>r.date.slice(0,7)))].sort().reverse().slice(0,12);
  if(!Array.isArray(S.expMonths)||!S.expMonths.length) S.expMonths=ms.length?[ms[0]]:[];
  const cntOf=list=>S.expMonths.reduce((a,m)=>a+all.filter(r=>r.date.slice(0,7)===m).length,0);
  openSheet('<div class="sheet-mask"><div class="sheet">'+
    '<div class="grab"></div>'+
    '<div class="sheet-h"><span class="sheet-ic" style="background:var(--arc-muted-2);color:var(--ink2)">'+ic('download',20)+'</span>'+
      '<div class="sh-t"><b>导出记录 CSV</b><span>选一个范围，文件名会带上范围</span></div>'+
      '<button class="icon-btn ghost sm" data-x>'+ic('close',16,2.2)+'</button></div>'+
    '<div class="menu" style="margin-bottom:6px">'+
      '<button id="exCur">'+ic('download',19)+'导出当前筛选（'+cur.length+' 条）</button>'+
      '<button id="exAll">'+ic('download',19)+'导出全部记录（'+all.length+' 条）</button>'+
    '</div>'+
    '<div class="ex-m"><span>或按月份导出</span><em>近 12 个月，可多选</em></div>'+
    (ms.length?'<div class="chips wrap" style="margin:0 2px 12px">'+ms.map(m=>'<button class="chip '+(S.expMonths.indexOf(m)>-1?'on':'')+'" data-exm="'+m+'">'+m+' · '+all.filter(r=>r.date.slice(0,7)===m).length+'</button>').join('')+'</div>'
      :'<em class="hint" style="display:block;margin:0 2px 12px">还没有记录可导出</em>')+
    '<button class="btn primary block" id="exMon" '+(cntOf()?'':'disabled')+'>导出所选月份（'+cntOf()+' 条）</button>'+
    '<div style="height:10px"></div>'+
  '</div></div>');
  const layer=$('#arcSheetLayer');
  layer.querySelectorAll('[data-x]').forEach(b=>b.onclick=closeSheet);
  layer.querySelector('.sheet-mask').onclick=e=>{ if(e.target.classList.contains('sheet-mask')) closeSheet(); };
  const go=(list,name)=>{ if(!list.length){ toast('没有可导出的记录'); return; } closeSheet(); exportCSV(list,name); };
  layer.querySelector('#exCur').onclick=()=>go(cur,'记录-当前筛选.csv');
  layer.querySelector('#exAll').onclick=()=>go(all,'记录-全部.csv');
  layer.querySelectorAll('[data-exm]').forEach(b=>b.onclick=()=>{
    const m=b.dataset.exm, i=S.expMonths.indexOf(m);
    if(i>-1) S.expMonths.splice(i,1); else S.expMonths.push(m);
    S.expMonths.sort(); openExportSheet();
  });
  layer.querySelector('#exMon').onclick=()=>{
    const list=S.expMonths.length?all.filter(r=>S.expMonths.indexOf(r.date.slice(0,7))>-1):[];
    const mm=S.expMonths.slice().sort();
    go(list,'记录-'+(mm.length>1?(mm[0]+'_至_'+mm[mm.length-1]):(mm[0]||'按月'))+'.csv');
  };
}
