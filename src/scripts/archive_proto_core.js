/*
 * 函数索引（TOC）：ic/syncArcPortal/arcRgba/arcDark/arcC/settings/fv/deltaView/popDelta/shortYMD/tail/load（+42 更多）
 */
// @layer: L1
/* ============================================================
 * 01fC · 档案原型 UI（1/4）：原样移植《瓶子专注·档案功能原型》v7 的业务脚本
 * 适配点：DOM+CSS 挂 Shadow DOM（App 样式零干扰）；数据挂 appData.archive（load/save 走
 *        ensureArchiveData/saveData）；去掉 seed() 假数据与自有 localStorage；data-act → data-arc；
 *        壳 id 前缀 arc；删掉假状态栏；图表用 App 已加载的 ECharts；末尾文件挂 openArchive/closeArchive。
 * ============================================================ */
'use strict';
/* ============================================================
 * 瓶子专注 · 档案（可交互原型）v5
 *
 * v7：分项单位/目标行内编辑（编辑保留 dim.id 与 tdir）、批量补记（近 14/30 天预填上次值）、
 *     图表点击 → 单日明细（线/柱/日历）、记录页按月折叠 + 每次 50 条加载更多 + 多选删除 + 导出范围、
 *     同口径环比（本期 vs 上期，上期无数据）、今日已达成 chip 奖杯小标、日历/空白日补记。
 * v6.3：新建 / 编辑档案第 2 步的「更多设置」不再折叠（默认全部展开），保存按钮吸底；
 *       避免“折叠着用户根本注意不到”。
 * v6（产品完整性补全）：
 *  - 目标闭环：分项各自的目标（向导「更多设置」或详情页「目标」胶囊 / 菜单 → 目标设置）；
 *              方向 达到 / 不超过 / 记够天数（Loop Habit Tracker 的弹性目标）× 统计周期 日/周/月/年，
 *              统一由 goalProgress() 判定：达成环、仪表、目标虚线、提示文案「还差 / 超出」。
 *  - 记录闭环：合计型（刷题/时长）同一天可记多笔，已记 chip 点开是「再记一笔」并显示当日累计；
 *              数值型一天一条，同日再记 = 更新那一条；未来日期拦截、负数二次确认、上次值与日期参考。
 *  - 复盘：详情页 近 7/30/90 天 范围；均线只给单分项（固定 7 期窗口）；统计页「本周小结」与档案自身连续天数。
 *  - 数据自控：记录页 ⋯「数据与备份」——全部 CSV / JSON 备份与恢复 / 清空为空白 / 恢复示例数据。
 *  - 档案状态：归档（停止追踪）与恢复；首页底部「已归档」入口；归档不参与首页、今日 chip、对比与目标环。
 *  修掉 v5 的坑：给无名单分项起名/加分项会把旧分项当“删除”从而清空历史（现沿用旧 id）。
 *
 * v5：从另一份《档案板块改版方案》里挑出可用的做法并落地（其余不照搬）：
 *  - 今日快捷记录（首页）      —— 对标他稿「今日快捷记录」：点一下就给今天记一笔，已记打勾
 *  - 「更多设置」折叠（新建）   —— 对标他稿「图标/颜色/目标折叠收起」＋ Perfice「高级项折叠」：
 *                                第二步只露 名称 / 分项 / 图表，单位·分类·频率·目标·颜色·说明收进折叠区
 *  - 记录页 筛选 + 排序 + 导出当前视图 —— 对标他稿「▦ 数据表」：按档案筛、按数值排、只导出当前筛选
 *  - 统计页「目标达成」环        —— 对标他稿「达成率环」，用各档案目标周期的聚合值 ÷ 目标
 *  没有照搬：23 类智能镜像 / 8 组融合与皮尔逊相关（依赖真实 App 字段，原型里只能造假数据）、
 *  27 个模板库（与现有 6 类型 + 例子芯片重复，会把新建流程又堆复杂）、人生目标系统（原型无目标模块）。
 *
 * v4 的改动（保留）：
 *  1) 不再预设“某种数据类型 → 某种图”。图表由用户在新建时自己选（默认折线），
 *     模板卡片只给例子、不再宣称“看趋势：X”；详情页可随时切换并写回档案。
 *  2) 首页卡片缩略图按档案所选的图表类型渲染（折线/柱状/日历热力/分布/仪表），不再一律折线。
 *  3) 一个档案支持多个“分项”（dims），如 成绩 → 语文 / 数学 / 英语：
 *     一次录入多项、图上多条线、表格按分项列、统计按分项汇总、CSV 每行一个分项。
 *
 * 借鉴的开源项目：
 *  - 数据模型       Heedy (heedy/heedy, Apache-2.0)：metric + datapoint 两层结构
 *                   本版扩展为 profile(dims[]) + datapoint(vals{dimId:value})，即“一个 metric 多个维度”
 *  - 多字段/多列     Grist (gristlabs/grist-core, Apache-2.0)：一份文档 = 一张多列表，每列一个字段
 *                   （档案 = 表，分项 = 列，一条记录 = 一行）；CSV 导出也按“长表”每行一个分项
 *  - 交互逻辑       Life Tracker (dsebastien/obsidian-life-tracker-base-view, MIT)：
 *                   属性定义式指标、日/周/月/年多粒度、多指标叠加、目标线
 *  - 日历热力       Loop Habit Tracker (MIT)：每日强度热力格
 *  - 图表库         Apache ECharts 5.5.1 (Apache-2.0)：折线 / 柱状 / 日历热力 / 直方图 / 仪表 / 环形
 *  - 图表类型清单   Metabase / Grafana：line / bar / calendar heatmap / histogram / gauge 的分类
 *                   （按字段类型自动选图被去掉了：选哪种图是用户自己的决定）
 *  - 内页导航       宿主 App 已有底部栏，本页不设底部 Tab，改为顶部 segment 一屏切换 + 逐级进入
 * ============================================================ */

/* ---------- icons ---------- */
const ICONS = {
  plus:'M12 5v14M5 12h14',
  back:'M15 18l-6-6 6-6',
  close:'M6 6l12 12M18 6L6 18',
  dots:'M5 12h.01M12 12h.01M19 12h.01',
  check:'M5 12.5l4.2 4.2L19 7',
  star:'M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.7l5.9-.9L12 3.5z',
  heart:'M12 20.2s-7.2-4.4-7.2-9.6A4.1 4.1 0 0112 7.4a4.1 4.1 0 017.2 3.2c0 5.2-7.2 9.6-7.2 9.6z',
  book:'M12 6.2C9.8 4.7 7 4 4 4v14c3 0 5.8.7 8 2.2 2.2-1.5 5-2.2 8-2.2V4c-3 0-5.8.7-8 2.2zM12 6.2v14',
  pen:'M4 20h4L19.5 8.5l-4-4L4 16v4zM14 6l4 4',
  flame:'M12 3c1.2 3 4.5 4.5 4.5 8.5a4.5 4.5 0 01-9 0c0-1.8.8-3 1.5-4 0 1.8 1 3 2 3 0-3-1-5 1-7.5z',
  smile:'M12 21a9 9 0 100-18 9 9 0 000 18zM8.5 14s1.3 2 3.5 2 3.5-2 3.5-2M9 9.5h.01M15 9.5h.01',
  award:'M12 14a5 5 0 100-10 5 5 0 000 10zM8.5 13.5L7 21l5-2.5L17 21l-1.5-7.5',
  sparkles:'M12 3l1.7 4.3L18 9l-4.3 1.7L12 15l-1.7-4.3L6 9l4.3-1.7L12 3zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15z',
  chart:'M3 17l5.5-5.5 4 4L21 7M21 7h-5M21 7v5',
  list:'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  search:'M11 18a7 7 0 100-14 7 7 0 000 14zM16.2 16.2L21 21',
  trash:'M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v5M14 11v5',
  edit:'M4 20h4L19.5 8.5l-4-4L4 16v4z',
  download:'M12 4v11M7.5 10.5L12 15l4.5-4.5M5 20h14',
  calendar:'M5 5h14a1 1 0 011 1v13a1 1 0 01-1 1H5a1 1 0 01-1-1V6a1 1 0 011-1zM4 10h16M8 3v4M16 3v4',
  hash:'M6 9h12M6 15h12M10 4L8 20M16 4l-2 16',
  ruler:'M4 15.5L15.5 4 20 8.5 8.5 20 4 15.5zM8 14l1.5 1.5M11 11l1.5 1.5M14 8l1.5 1.5',
  clock:'M12 21a9 9 0 100-18 9 9 0 000 18zM12 7.5V12l3.2 2',
  target:'M12 21a9 9 0 100-18 9 9 0 000 18zM12 16.5a4.5 4.5 0 100-9 4.5 4.5 0 000 9zM12 13.2a1.2 1.2 0 100-2.4 1.2 1.2 0 000 2.4z',
  bar:'M5 20V11M12 20V5M19 20v-6',
  hist:'M4 20h16M6 20v-6h3v6M9 20V8h3v12M12 20v-9h3v9M15 20V5h3v15',
  gauge:'M4 16a8 8 0 0116 0M12 14l4.2-3.4',
  down:'M6 9.2l6 6 6-6'
};
function ic(name,size,sw){
  size=size||20; sw=sw||1.9;
  const d=(ICONS[name]||'').split('M').filter(Boolean).map(x=>'<path d="M'+x+'"/>').join('');
  return '<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="'+sw+'" stroke-linecap="round" stroke-linejoin="round">'+d+'</svg>';
}

/* ---------- 图表视图（由用户选择，不再由数据类型决定） ---------- */
const VIEWS={
  line:    {name:'折线',  how:'看趋势变化'},
  bar:     {name:'柱状',  how:'看每期合计'},
  calendar:{name:'日历',  how:'看打卡密度'},
  hist:    {name:'分布',  how:'看数值区间'},
  gauge:   {name:'仪表',  how:'看目标进度'}
};
const VIEW_ORDER=['line','bar','calendar','hist','gauge'];
const VIEW_HINT={
  line:'每个点是一个周期的平均或合计；点住可看数值，拖底部滑块可放大某一段',
  bar:'每根柱子是一个周期的合计或平均；拖底部滑块可缩放',
  calendar:'一天一格；颜色越深，当天记下的数值越高；浅灰格表示那天没记',
  hist:'把记录按数值区间分组，看数据大多落在哪个范围',
  gauge:'圆弧 = 本期汇总值对照目标；没设目标时显示最新一次数值'
};

/* ---------- 数据类型模板（只给名称示例，不再绑定图表） ---------- */
const PALETTE=['#E8553A','#5B6CE0','#2F9E6E','#D98A1F','#8B5CF6','#E0526B','#0E8A9E','#6B7280'];
const KINDS={
  count:{ tpl:'计数', icon:'hash', color:'#D98A1F', unit:'次', agg:'sum', freq:'day',
    desc:'做完一次记一笔，可以按天 / 周加总', examples:'刷题数、喝水、步数',
    presets:[['刷题数','题','学习'],['喝水','杯','健康'],['步数','步','健康']] },
  measure:{ tpl:'测量', icon:'ruler', color:'#2F9E6E', unit:'', agg:'avg', freq:'day',
    desc:'会上下浮动的数值，适合持续测量', examples:'体重、心率、体脂率',
    presets:[['体重','kg','健康'],['静息心率','次/分','健康'],['体脂率','%','健康']] },
  score:{ tpl:'评分', icon:'star', color:'#E8553A', unit:'分', agg:'avg', freq:'month',
    desc:'给考试、成长或一次表现打分', examples:'成绩（语文 / 数学 / 英语）、成长分数',
    presets:[['成绩','分','学习',['语文','数学','英语']],['年度成长分数','分','成长'],['模考总分','分','学习']] },
  duration:{ tpl:'时长', icon:'clock', color:'#E0526B', unit:'分钟', agg:'sum', freq:'week',
    desc:'花了多少时间，按周期加总', examples:'运动量、专注时长、睡眠',
    presets:[['运动量','分钟','健康'],['专注时长','分钟','学习'],['睡眠时长','分钟','健康']] },
  progress:{ tpl:'进度', icon:'target', color:'#5B6CE0', unit:'%', agg:'last', freq:'month',
    desc:'0–100 的完成度，可以配目标看进度', examples:'年度目标进度、项目进度',
    presets:[['年度目标进度','%','成长'],['项目进度','%','工作'],['阅读计划进度','%','学习']] },
  mood:{ tpl:'状态', icon:'smile', color:'#8B5CF6', unit:'分', agg:'avg', freq:'day',
    desc:'每天的心情、精力这类状态分', examples:'心情、精力、专注度',
    presets:[['心情','分','情绪'],['精力','分','健康'],['专注度','分','学习']] }
};

/* ---------- utils ---------- */
/* ---------- 影子根挂载：原样承载原型 DOM + CSS（与 App 全局样式隔离） ----------
 * 主影子根放页面内容（#arcScreen，嵌在统计子页 #statsArchiveView 内）；
 * 另建一个挂在 body 末尾的浮层影子根放 fab/toast/sheet（position:fixed 真·全屏，
 * 不受统计页 sticky 导航与任何祖先层叠上下文影响，与原型的弹层一致）。 */
var ARC_HOST=document.getElementById('statsArchiveView');
var ARC_PORTAL_HOST=document.createElement('div');
ARC_PORTAL_HOST.id='arcPortalHost';
ARC_PORTAL_HOST.style.cssText='position:static;width:0;height:0;display:none;';
if(document.body) document.body.appendChild(ARC_PORTAL_HOST);
var ARC_SHADOW=null, ARC_PORTAL=null;
if(ARC_HOST){
  ARC_SHADOW=ARC_HOST.shadowRoot||ARC_HOST.attachShadow({mode:'open'});
  ARC_SHADOW.innerHTML='<style>'+ARC_PROTO_CSS+'</style>'+
    '<div class="arc-root" id="arcRoot"><div class="app-body">'+
    '<div class="screen" id="arcScreen"></div>'+
    '</div></div>';
  ARC_PORTAL=ARC_PORTAL_HOST.attachShadow({mode:'open'});
  ARC_PORTAL.innerHTML='<style>'+ARC_PROTO_CSS+'</style>'+
    '<div class="arc-root" id="arcPortalRoot"><div class="app-body">'+
    '<button class="fab" id="arcFab"></button>'+
    '<div class="toast" id="arcToast"></div>'+
    '<div class="sheet-layer" id="arcSheetLayer"></div>'+
    '</div></div>';
}
/* 浮层（记一笔 FAB / toast / 弹层）只在「档案子页可见 且 统计页处于激活态」时显示：
 * 否则 body 末尾的 fixed 浮层会漏到定时、待办等所有页面（原型只在档案页内）。
 * 监听档案宿主 style 与 #view-stats class 的变更，任何切页路径都自动收口。 */
function syncArcPortal(){
  if(!ARC_PORTAL_HOST) return;
  var host=document.getElementById('statsArchiveView');
  var vs=document.getElementById('view-stats');
  /* 二级导航 current 不在「档案」时（含 switchView('stats') 默认切回分析），
     档案容器必须一起收起：否则离开统计页再回来，上次停在详情的 S.view 会让
     容器和 .fab.show 复活，出现「有时出现有时不出现」。 */
  var cur=document.querySelector('#statsSubNav .stats-nav-item.current');
  var tabOk=!cur||cur.getAttribute('data-act')==='openArchive';
  if(host&&!tabOk&&host.style.display!=='none') host.style.display='none';
  var on=!!(host&&host.style.display!=='none'&&tabOk&&(!vs||vs.classList.contains('active')));
  ARC_PORTAL_HOST.style.display=on?'block':'none';
  if(!on&&ARC_PORTAL){
    var layer=ARC_PORTAL.getElementById('arcSheetLayer');
    if(layer&&layer.classList.contains('open')&&typeof closeSheet==='function') closeSheet();
  }
}
if(typeof MutationObserver==='function'){
  var arcVisObserver=new MutationObserver(syncArcPortal);
  if(ARC_HOST) arcVisObserver.observe(ARC_HOST,{attributes:true,attributeFilter:['style','class']});
  var arcStatsView=document.getElementById('view-stats');
  if(arcStatsView) arcVisObserver.observe(arcStatsView,{attributes:true,attributeFilter:['class','style']});
  var arcSubNav=document.getElementById('statsSubNav');
  if(arcSubNav) arcVisObserver.observe(arcSubNav,{attributes:true,attributeFilter:['class'],subtree:true});
}
syncArcPortal();
const $=(s,r)=>{ r=r||ARC_SHADOW; return r.querySelector(s)||(ARC_PORTAL?ARC_PORTAL.querySelector(s):null); };
const $$=(s,r=ARC_SHADOW)=>[...r.querySelectorAll(s)];
const uid=()=>Math.random().toString(36).slice(2,8)+Date.now().toString(36).slice(-4);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const ymd=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const todayStr=()=>ymd(new Date());
function arcRgba(hex,a){
  let h=String(hex||'#999').replace('#','');
  if(h.length===3) h=h.split('').map(c=>c+c).join('');
  const n=parseInt(h,16);
  if(isNaN(n)) return 'rgba(153,153,153,'+a+')';
  return 'rgba('+((n>>16)&255)+','+((n>>8)&255)+','+(n&255)+','+a+')';
}
/* 深浅判断：App 唯一判据是 body.dark-mode；供 ECharts 配色与深色切换重绘共用。 */
function arcDark(){ try{ return !!(document.body&&document.body.classList&&document.body.classList.contains('dark-mode')); }catch(e){ if(window.__silent) window.__silent(e,'archive:dark'); return false; } }
function arcC(light,dark){ return arcDark()?dark:light; }
/* v7：偏好设置（周起始日 / 小数位 / 目标达成提示）默认值；保存在 db.settings */
const DEF_SET={weekStart:1,decimals:1,goalFeedback:true,seedDemo:false};
function settings(){
  if(!db.settings) db.settings={};
  const x=db.settings;
  return {weekStart:x.weekStart==null?DEF_SET.weekStart:x.weekStart, decimals:x.decimals==null?DEF_SET.decimals:x.decimals,
          goalFeedback:x.goalFeedback!==false, seedDemo:!!x.seedDemo, examplesSeeded:x.examplesSeeded===true};
}
function fv(v){
  if(v==null||isNaN(v)) return '—';
  const d=settings().decimals, p=Math.pow(10,d), r=Math.round(v*p)/p;
  if(Math.abs(r-Math.round(r))<1e-9) return String(Math.round(r));
  return r.toFixed(d);
}
function deltaView(d){ const t=fv(Math.abs(d)); if(t==='0') return {cls:'flat',sym:'',txt:'持平'}; return {cls:d>0?'up':'down',sym:d>0?'▲':'▼',txt:(d>0?'+':'−')+t}; }
/* v7：同口径环比——本期聚合 vs 上一期聚合，不再拿「最后两条记录」硬比；不足两期写「上期无数据」 */
function popDelta(p,dim,gran,rng){
  const rs=dimRecs(p,dim); if(rs.length<2) return null;
  const L={day:'较前一天',week:'较上周',month:'较上月',year:'较去年'}[gran]||'较上次';
  const W={d7:7,d30:30,d90:90}[rng];
  if(W){
    const off=n=>{ const d=new Date(); d.setDate(d.getDate()-n); return ymd(d); };
    const va=rs.filter(r=>r.date>=off(W-1)).map(r=>rv(r,dim.id));
    const vb=rs.filter(r=>r.date>=off(2*W-1)&&r.date<=off(W)).map(r=>rv(r,dim.id));
    if(!va.length) return null;
    if(!vb.length) return {label:'较前 '+W+' 天',diff:null};
    return {label:'较前 '+W+' 天',diff:aggregate(va,p.agg)-aggregate(vb,p.agg)};
  }
  const se=dimSeries(p,dim,gran);
  if(se.keys.length<2) return {label:L,diff:null};
  const cur=se.values[se.keys.length-1], prev=se.values[se.keys.length-2];
  if(prev==null||cur==null) return {label:L,diff:null};
  return {label:L,diff:cur-prev};
}
function shortYMD(date){ return date.slice(2).replace(/-/g,'/'); }
function tail(arr,n){ return arr.length>n?arr.slice(arr.length-n):arr; }
const kindOf=p=>KINDS[p&&p.kind]||KINDS.measure;

/* ---------- store：档案数据统一挂 appData 的 archive 域 ----------
 * 随「设置 → 总导出数据」一起导出/导入，也随多端同步对象块走；
 * 绝不生成示例假数据（原型 seed() 已删除）。 */
function load(){
  try{
    if(typeof ensureArchiveData==='function'){
      const a=ensureArchiveData();
      if(a&&Array.isArray(a.profiles)){
        a.settings=Object.assign({},DEF_SET,a.settings||{});
        return a;
      }
    }
  }catch(e){ if(window.__silent) window.__silent(e,'archive_proto:load'); }
  return {profiles:[],records:[],settings:Object.assign({},DEF_SET)};
}
function save(){
  try{
    if(typeof archiveCommit==='function') archiveCommit(db);
    else if(typeof saveData==='function') saveData();
  }catch(e){ toast('保存失败：存储不可用'); }
}

/* ---------- data helpers ---------- */
const pf=id=>db.profiles.find(p=>p.id===id);
/* v7：置顶优先，其次手动顺序，再按创建时间 */
function sortProfiles(list){
  return list.slice().sort((a,b)=>{
    const pa=a.pin?1:0, pb=b.pin?1:0; if(pa!==pb) return pb-pa;
    const oa=a.order==null?1e9:a.order, ob=b.order==null?1e9:b.order; if(oa!==ob) return oa-ob;
    return a.createdAt<b.createdAt?-1:(a.createdAt>b.createdAt?1:0);
  });
}
function recsOf(pid){ return typeof arcRecsOf==='function'?arcRecsOf(pid):db.records.filter(r=>r.pid===pid).sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:0); }
function dimsOf(p){ return (p.dims&&p.dims.length)?p.dims:[{id:'_d',name:'',target:null}]; }
function dimColor(p,i){
  const ds=dimsOf(p);
  if(ds.length<=1) return p.color;
  if(i===0) return p.color;
  const rest=PALETTE.filter(c=>c!==p.color);
  return rest[(i-1)%rest.length];
}
const rv=(r,dimId)=>{ const v=r.vals?r.vals[dimId]:null; return (v==null||isNaN(v))?null:v; };
function dimRecs(p,dim){ return recsOf(p.id).filter(r=>rv(r,dim.id)!=null); }
/* v7：分项单位（空则继承档案单位） */
function dUnit(p,d){ return ((d&&d.unit)||p.unit||''); }
function dimStats(p,dim){
  const rs=dimRecs(p,dim); if(!rs.length) return null;
  const vals=rs.map(r=>rv(r,dim.id));
  const last=rs[rs.length-1], prev=rs[rs.length-2];
  return { n:rs.length, latest:rv(last,dim.id), latestDate:last.date,
    delta: prev?rv(last,dim.id)-rv(prev,dim.id):null,
    avg:vals.reduce((a,b)=>a+b,0)/vals.length,
    max:Math.max.apply(null,vals), min:Math.min.apply(null,vals) };
}
function weekStartOff(dow){ return settings().weekStart===0?dow%7:(dow+6)%7; }
function bucketKey(date,gran){
  const a=date.split('-').map(Number), y=a[0], m=a[1], d=a[2];
  if(gran==='day') return date;
  if(gran==='month') return y+'-'+pad(m);
  if(gran==='year') return String(y);
  const dt=new Date(Date.UTC(y,m-1,d));
  const off=weekStartOff(dt.getUTCDay());     /* 周一或周日为一周起点，跟偏好设置 */
  dt.setUTCDate(dt.getUTCDate()-off);
  return 'W:'+dt.toISOString().slice(0,10);
}
function bucketLabel(key,gran){
  if(gran==='day') return key.slice(5).replace('-','/');
  if(gran==='month') return key.slice(2).replace('-','/');
  if(gran==='year') return key;
  const d=new Date(key.slice(2)+'T00:00:00Z'), e=new Date(d); e.setUTCDate(e.getUTCDate()+6);
  return (d.getUTCMonth()+1)+'/'+d.getUTCDate()+'–'+(e.getUTCMonth()+1)+'/'+e.getUTCDate();
}
function aggregate(vals,how){
  if(!vals.length) return null;
  if(how==='sum') return vals.reduce((a,b)=>a+b,0);
  if(how==='max') return Math.max.apply(null,vals);
  if(how==='min') return Math.min.apply(null,vals);
  if(how==='last') return vals[vals.length-1];
  return vals.reduce((a,b)=>a+b,0)/vals.length;
}
/* 单个分项按粒度聚合（Heedy datapoint 按 metric 聚合） */
function dimSeries(p,dim,gran,from){
  const map=new Map();
  dimRecs(p,dim).forEach(r=>{
    if(from&&r.date<from) return;
    const k=bucketKey(r.date,gran);
    if(!map.has(k)) map.set(k,[]);
    map.get(k).push(rv(r,dim.id));
  });
  const keys=[...map.keys()].sort();
  return {keys:keys, values:keys.map(k=>aggregate(map.get(k),p.agg))};
}
function seriesKeys(per){ return [...new Set([].concat.apply([],per.map(x=>x.keys)))].sort(); }
/* 合并线：所选分项在每个桶上分别聚合后相加 */
function comboSeries(p,dimsList,gran,from){
  const list=dimsList.map(d=>({s:dimSeries(p,d,gran,from)}));
  const keys=[...new Set([].concat.apply([],list.map(x=>x.s.keys)))].sort();
  const values=keys.map(k=>{
    let sum=null;
    list.forEach(x=>{ const i=x.s.keys.indexOf(k); if(i>-1&&x.s.values[i]!=null) sum=(sum==null?0:sum)+x.s.values[i]; });
    return sum;
  });
  return {keys:keys,values:values};
}
function streakDays(){
  const set=new Set(db.records.map(r=>r.date));
  if(!set.size) return 0;
  const d=new Date(); const f=x=>ymd(x);
  if(!set.has(f(d))) d.setDate(d.getDate()-1);
  let n=0; while(set.has(f(d))){ n++; d.setDate(d.getDate()-1); }
  return n;
}
function histBins(vals){
  const rs=vals.slice().sort((a,b)=>a-b);
  if(!rs.length) return {labels:[],counts:[]};
  const mn=rs[0], mx=rs[rs.length-1];
  if(mx===mn) return {labels:['全部 '+fv(mn)],counts:[rs.length]};
  const bins=Math.min(8,Math.max(3,Math.round(Math.sqrt(rs.length))));
  const w=(mx-mn)/bins;
  const counts=new Array(bins).fill(0), labels=[];
  for(let i=0;i<bins;i++) labels.push(fv(mn+i*w)+'–'+fv(i===bins-1?mx:mn+(i+1)*w));
  rs.forEach(v=>{ let k=Math.floor((v-mn)/w); if(k>=bins)k=bins-1; if(k<0)k=0; counts[k]++; });
  return {labels:labels,counts:counts};
}

/* ---------- state ---------- */
let db={profiles:[],records:[],settings:Object.assign({},DEF_SET)};
const S={ view:'home', cat:'all', pid:null, overlay:[], gran:null, dimSel:null, dimOne:null, ma:false, step:1, draft:null, editId:null, statSel:null, rq:'', adv:false, recPf:'all', recSort:'date_desc', range:'all', recLimit:50, openMonths:null, selMode:false, selIds:[], expMonths:null, bfSpan:14, merge:false, brief:'week', cmpOpen:false };
/* v6：详情页时间范围（折线 / 柱状）。按本地日期倒推，返回起始 YYYY-MM-DD */
function rangeFrom(k){
  const days={d7:6,d30:29,d90:89}[k]; if(!days) return '';
  const d=new Date(); d.setDate(d.getDate()-days); return ymd(d);
}

/* ---------- charts ---------- */
const charts=new Map();
function disposeCharts(){ charts.forEach(c=>{try{c.dispose();}catch(e){ if(window.__silent) window.__silent(e,'archive:disposeCharts'); }}); charts.clear(); }
function renderChart(el,key,opt){
  let c=charts.get(key);
  if(!c||c.getDom()!==el){ try{ c=echarts.getInstanceByDom(el)||echarts.init(el); }catch(e){ c=echarts.init(el); } charts.set(key,c); }
  c.setOption(opt,true);
}
const TIPBASE={backgroundColor:arcC('#231F1B','#0E1019'),borderWidth:0,padding:[9,12],textStyle:{color:'#fff',fontSize:12},confine:true};

function zoomCfg(left,right){
  return [
    {type:'inside',xAxisIndex:0,filterMode:'none',start:0,end:100,zoomOnMouseWheel:false,moveOnMouseWheel:false,moveOnMouseMove:true},
    {type:'slider',xAxisIndex:0,filterMode:'none',start:0,end:100,height:18,bottom:5,left:left,right:right,
      showDetail:false,brushSelect:false,borderColor:arcC('#E8DFD3','#4A4F6C'),backgroundColor:arcC('#F4EEE7','#252940'),
      fillerColor:'rgba(232,85,58,.14)',
      handleStyle:{color:arcC('#fff','#2B3048'),borderColor:arcC('#D9D0C5','#5B607E'),borderWidth:1,shadowBlur:4,shadowColor:arcC('rgba(30,27,24,.14)','rgba(0,0,0,.4)')},
      handleSize:'120%',moveHandleSize:0,showDataShadow:true,
      dataBackground:{lineStyle:{color:arcC('#E3DAD0','#3B3F5C'),width:1},areaStyle:{color:arcC('#F3EDE6','#252940')}},
      selectedDataBackground:{lineStyle:{color:arcC('#D9C8BE','#5B607E'),width:1},areaStyle:{color:'rgba(232,85,58,.08)'}}}
  ];
}
function targetLine(t,unit,prefix){
  return {silent:true,symbol:'none',lineStyle:{color:arcC('#D9A441','#E0B25A'),type:[5,4],width:1.3},
    label:{formatter:(prefix?prefix+' ':'')+'目标 '+fv(t)+(unit||''),position:'insideStartTop',color:arcC('#A97A22','#F0BF69'),fontSize:10,
      backgroundColor:arcC('rgba(253,246,232,.94)','rgba(45,37,22,.95)'),padding:[2,5],borderRadius:5},
    data:[{yAxis:t}]};
}
function valueAxes(two){
  const base={type:'value',scale:true,axisLine:{show:false},axisTick:{show:false},axisLabel:{color:arcC('#A79E93','#9A96AA'),fontSize:10.5}};
  if(two){
    return [
      Object.assign({},base,{position:'left',splitLine:{lineStyle:{color:arcC('#F2EEE8','#2C3047')}}}),
      Object.assign({},base,{position:'right',splitLine:{show:false}})
    ];
  }
  return Object.assign({},base,{splitLine:{lineStyle:{color:arcC('#F2EEE8','#2C3047')}}});
}
/* specs: [{p, dim, name, color, unit, target}]，全部按“分项”来画，支持多分项 + 叠加其它档案 */
function overSpecs(){
  return (S.overlay||[]).map(id=>pf(id)).filter(Boolean).map(o=>{
    const ods=dimsOf(o), od=ods[0];
    return {p:o,dim:od,name:o.name+((ods.length>1&&od.name)?'·'+od.name:''),color:o.color,unit:dUnit(o,od),target:null};
  });
}
function unitsOf(specs){
  const u=[]; specs.forEach(s=>{ const x=s.unit||''; if(u.indexOf(x)<0) u.push(x); });
  return u;
}
/* v7：按粒度把首条到末条之间的时间桶全部铺满——漏记的桶留空（断线），不再把两周没记连成直线 */
let __mainKeys=null;
function fillKeys(specs,gran,from){
  let mn=null,mx=null;
  specs.forEach(s=>(s.combo||[s.dim]).forEach(d=>dimRecs(s.p,d).forEach(r=>{
    if(from&&r.date<from) return;
    if(!mn||r.date<mn) mn=r.date;
    if(!mx||r.date>mx) mx=r.date;
  })));
  if(!mn) return [];
  const out=[];
  if(gran==='day'){
    const d=new Date(mn+'T00:00:00'), e=new Date(mx+'T00:00:00'); let guard=0;
    while(d<=e&&guard<1500){ out.push(ymd(d)); d.setDate(d.getDate()+1); guard++; }
  } else if(gran==='week'){
    const d=new Date(bucketKey(mn,'week').slice(2)+'T00:00:00Z'), e=new Date(mx+'T00:00:00Z'); let guard=0;
    while(d<=e&&guard<400){ out.push('W:'+d.toISOString().slice(0,10)); d.setUTCDate(d.getUTCDate()+7); guard++; }
  } else if(gran==='month'){
    let y=Number(mn.slice(0,4)), m=Number(mn.slice(5,7)); const ey=Number(mx.slice(0,4)), em=Number(mx.slice(5,7));
    while((y<ey||(y===ey&&m<=em))&&out.length<200){ out.push(y+'-'+pad(m)); m++; if(m>12){m=1;y++;} }
  } else {
    for(let y=Number(mn.slice(0,4)); y<=Number(mx.slice(0,4))&&out.length<60; y++) out.push(String(y));
  }
  return out;
}
function gapRuns(keys,per){
  const runs=[]; let st=-1;
  for(let i=0;i<=keys.length;i++){
    const miss=i<keys.length&&per.every(p=>{ const j=p.keys.indexOf(keys[i]); return j<0; });
    if(miss){ if(st<0) st=i; }
    else if(st>=0){ if(i-st>=3&&keys.length>1) runs.push([st,i-1,i-st]); st=-1; }
  }
  return runs;
}
/* 折线：多分项 / 叠加 / 均线 / 目标线 / 底部缩放滑块 */
function lineOption(p,specs,gran,ma,from){
  const multi=specs.length>1;
  const units=unitsOf(specs), two=units.length>1;
  const per=specs.map(s=>s.combo?comboSeries(s.p,s.combo,gran,from):dimSeries(s.p,s.dim,gran,from));
  const keys=fillKeys(specs,gran,from); __mainKeys=keys;
  const dayN={};
  if(gran==='day'&&specs[0]&&!specs[0].combo&&specs[0].p.agg==='sum') dimRecs(specs[0].p,specs[0].dim).forEach(r=>{ dayN[r.date]=(dayN[r.date]||0)+1; });
  const labels=keys.map(k=>bucketLabel(k,gran));
  const series=specs.map((s,i)=>{
    const m=new Map(per[i].keys.map((k,j)=>[k,per[i].values[j]]));
    const data=keys.map(k=>m.has(k)?+m.get(k).toFixed(2):null);
    const o={name:s.name,type:'line',smooth:.35,connectNulls:false,symbol:'circle',symbolSize:multi?4.5:7,showSymbol:true,
      yAxisIndex:two?Math.min(1,units.indexOf(s.unit||'')):0,data:data,
      lineStyle:{width:multi?1.9:2.6,color:s.color},
      itemStyle:{color:function(pr){ const di=pr.dataIndex, dv=data[di]; if(dv!=null&&(di===0||data[di-1]==null)&&(di===data.length-1||data[di+1]==null)) return arcC('#fff','#1F2235'); return s.color; },borderColor:s.color,borderWidth:1.5},
      emphasis:{focus:'series'}};
    if(!multi) o.areaStyle={color:new echarts.graphic.LinearGradient(0,0,0,1,[{offset:0,color:arcRgba(s.color,.18)},{offset:1,color:arcRgba(s.color,0)}])};
    if(s.target!=null) o.markLine=targetLine(s.target,s.unit,multi?s.name:'');
    return o;
  });
  if(ma&&!multi){
    const vs=per[0].values, n=vs.length;
    const w=Math.min(7,n);
    const mv=vs.map((_,i)=>{ const lo=Math.max(0,i-w+1); let sum=0,c=0; for(let j=lo;j<=i;j++){ sum+=vs[j]; c++; } return +(sum/c).toFixed(2); });
    series.push({name:'均线',type:'line',smooth:.4,symbol:'none',data:mv,z:1,
      lineStyle:{width:1.8,type:[5,4],color:arcC('#8B8175','#A6A0B4')},itemStyle:{color:arcC('#8B8175','#A6A0B4')}});
  }
  /* 连续 >=3 天没有任何记录：画浅灰带并标「漏记 N 天」 */
  if(gran==='day'&&series[0]){
    const runs=gapRuns(keys,per);
    if(runs.length) series[0].markArea={silent:true,itemStyle:{color:arcC('rgba(154,145,135,.10)','rgba(180,175,205,.08)')},
      label:{show:true,position:'insideTop',color:arcC('#9A9187','#9A96AA'),fontSize:9.5,formatter:function(pr){ return pr.name||''; }},
      data:runs.map(r=>[{xAxis:labels[r[0]],name:'漏记 '+r[2]+' 天'},{xAxis:labels[r[1]]}])};
  }
  const left=42, right=two?46:14;
  return {
    animationDuration:420,
    grid:{left:left,right:right,top:multi?30:16,bottom:50},
    legend:multi?{top:0,right:0,icon:'circle',itemWidth:8,itemHeight:8,itemGap:12,type:'scroll',textStyle:{color:arcC('#6B635A','#B3AEC2'),fontSize:11}}:{show:false},
    tooltip:Object.assign({trigger:'axis',axisPointer:{type:'line',lineStyle:{color:arcC('#D8CFC4','#4B506D')}},
      formatter:function(ps){
        const dk=(ps[0]&&keys[ps[0].dataIndex]!=null)?keys[ps[0].dataIndex]:'';
        const head='<div style="font-size:11px;opacity:.62;margin-bottom:5px">'+ps[0].axisValue+(dayN[dk]>1?(' · '+dayN[dk]+' 笔合计'):'')+'</div>';
        return head+ps.map(x=>{
          const sp=specs[x.seriesIndex];
          const unit=sp?(sp.unit||''):(specs[0].unit||'');
          return '<div style="display:flex;gap:18px;justify-content:space-between;align-items:center"><span>'+x.marker+esc(x.seriesName)+'</span><b>'+(x.value==null?'—':fv(x.value)+(unit?' '+esc(unit):''))+'</b></div>';
        }).join('');
      }},TIPBASE),
    xAxis:{type:'category',data:labels,boundaryGap:false,axisLine:{lineStyle:{color:arcC('#EAE4DB','#383C56')}},axisTick:{show:false},
      axisLabel:{color:arcC('#A79E93','#9A96AA'),fontSize:10.5,hideOverlap:true}},
    yAxis:valueAxes(two),
    dataZoom:zoomCfg(left,right),
    series:series
  };
}
/* 柱状：每期合计/平均，同样支持多分项 + 叠加 */
function barOption(p,specs,gran,from){
  const multi=specs.length>1;
  const units=unitsOf(specs), two=units.length>1;
  const per=specs.map(s=>s.combo?comboSeries(s.p,s.combo,gran,from):dimSeries(s.p,s.dim,gran,from));
  const keys=fillKeys(specs,gran,from); __mainKeys=keys;
  const dayN={};
  if(gran==='day'&&specs[0]&&!specs[0].combo&&specs[0].p.agg==='sum') dimRecs(specs[0].p,specs[0].dim).forEach(r=>{ dayN[r.date]=(dayN[r.date]||0)+1; });
  const labels=keys.map(k=>bucketLabel(k,gran));
  const series=specs.map((s,i)=>{
    const m=new Map(per[i].keys.map((k,j)=>[k,per[i].values[j]]));
    const data=keys.map(k=>m.has(k)?+m.get(k).toFixed(2):null);
    const o={name:s.name,type:'bar',barMaxWidth:multi?11:20,barGap:'22%',
      yAxisIndex:two?Math.min(1,units.indexOf(s.unit||'')):0,data:data,
      itemStyle:{color:s.color,borderRadius:[4,4,0,0]},emphasis:{itemStyle:{opacity:.82}}};
    if(s.target!=null) o.markLine=targetLine(s.target,s.unit,multi?s.name:'');
    return o;
  });
  const left=42, right=two?46:14;
  return {
    animationDuration:420,
    grid:{left:left,right:right,top:multi?30:16,bottom:50},
    legend:multi?{top:0,right:0,icon:'circle',itemWidth:8,itemHeight:8,itemGap:12,type:'scroll',textStyle:{color:arcC('#6B635A','#B3AEC2'),fontSize:11}}:{show:false},
    tooltip:Object.assign({trigger:'axis',axisPointer:{type:'shadow',shadowStyle:{color:arcC('rgba(30,27,24,.04)','rgba(255,255,255,.05)')}},
      formatter:function(ps){
        const dk=(ps[0]&&keys[ps[0].dataIndex]!=null)?keys[ps[0].dataIndex]:'';
        const head='<div style="font-size:11px;opacity:.62;margin-bottom:5px">'+ps[0].axisValue+(dayN[dk]>1?(' · '+dayN[dk]+' 笔合计'):'')+'</div>';
        return head+ps.map(x=>{
          const sp=specs[x.seriesIndex];
          const unit=sp?(sp.unit||''):'';
          return '<div style="display:flex;gap:18px;justify-content:space-between;align-items:center"><span>'+x.marker+esc(x.seriesName)+'</span><b>'+(x.value==null?'—':fv(x.value)+(unit?' '+esc(unit):''))+'</b></div>';
        }).join('');
      }},TIPBASE),
    xAxis:{type:'category',data:labels,boundaryGap:true,axisLine:{lineStyle:{color:arcC('#EAE4DB','#383C56')}},axisTick:{show:false},
      axisLabel:{color:arcC('#A79E93','#9A96AA'),fontSize:10.5,hideOverlap:true}},
    yAxis:valueAxes(two),
    dataZoom:zoomCfg(left,right),
    series:series
  };
}
/* 日历热力：某个分项，最近 24 周（或从最早一条记录起），一天一格 */
function calendarGeom(p,dim){
  const recs=dimRecs(p,dim);
  const today=new Date();
  let anchor=today;
  if(recs.length){
    const last=new Date(recs[recs.length-1].date+'T00:00:00');
    if(today-last>7*864e5) anchor=last;
  }
  const dow=weekStartOff(anchor.getDay());
  const sun=new Date(anchor); sun.setDate(sun.getDate()+(6-dow));
  let mon=new Date(anchor); mon.setDate(mon.getDate()-dow-23*7);
  if(recs.length){
    const first=new Date(recs[0].date+'T00:00:00');
    const fmon=new Date(first); fmon.setDate(fmon.getDate()-weekStartOff(first.getDay()));
    if(fmon>mon) mon=fmon;
  }
  let weeks=Math.max(1,Math.round((sun-mon)/(7*864e5)));
  if(weeks<8){ mon=new Date(sun); mon.setDate(mon.getDate()-(8*7-1)); weeks=8; }
  const cell=Math.max(10,Math.min(19,Math.floor(300/weeks)));
  return {start:mon,end:sun,weeks:weeks,cell:cell,height:7*cell+28};
}
function calendarOption(p,dim){
  const g=calendarGeom(p,dim);
  const col=dimColor(p,Math.max(0,dimsOf(p).findIndex(d=>d.id===dim.id)));
  const dayMap=new Map();
  dimRecs(p,dim).forEach(r=>{ if(!dayMap.has(r.date)) dayMap.set(r.date,[]); dayMap.get(r.date).push(rv(r,dim.id)); });
  const valMap=new Map(); let maxV=1;
  const data=[]; const d=new Date(g.start);
  while(d<=g.end){
    const key=ymd(d);
    let v=null;
    if(dayMap.has(key)) v=aggregate(dayMap.get(key),p.agg);
    if(v!=null){ valMap.set(key,v); if(v>maxV) maxV=v; }
    data.push([key, v==null?0:v]);
    d.setDate(d.getDate()+1);
  }
  const months=['1月','2月','3月','4月','5月','6月','7月','8月','9月','10月','11月','12月'];
  return {
    animationDuration:420,
    tooltip:Object.assign({
      formatter:function(pr){
        const key=pr.value[0], val=valMap.get(key);
        if(val==null) return '<div style="font-size:11px;opacity:.62">'+key+'</div>没有记录';
        return '<div style="font-size:11px;opacity:.62;margin-bottom:3px">'+key+'</div><b>'+fv(val)+' '+esc(p.unit||'')+'</b>';
      }},TIPBASE),
    visualMap:{show:false,type:'continuous',min:0,max:maxV,dimension:1,seriesIndex:0,
      inRange:{color:[arcC('#F2ECE5','#24283D'),arcRgba(col,.36),col]}},
    calendar:{
      range:[ymd(g.start),ymd(g.end)], orient:'horizontal', top:'middle', left:'center',
      cellSize:g.cell,
      splitLine:{show:false}, itemStyle:{color:arcC('#FAF6F1','#1F2337'),borderWidth:0},
      yearLabel:{show:false},
      monthLabel:{nameMap:months,color:arcC('#A79E93','#9A96AA'),fontSize:g.cell>=15?10.5:9.5,margin:5},
      dayLabel:{firstDay:1,nameMap:['日','一','二','三','四','五','六'],color:arcC('#A79E93','#9A96AA'),fontSize:g.cell>=15?10:9,margin:5}
    },
    series:[{type:'heatmap',coordinateSystem:'calendar',data:data,
      itemStyle:{borderColor:arcC('#fff','#1F2337'),borderWidth:2,borderRadius:3},
      emphasis:{itemStyle:{borderColor:arcC('#1E1B18','#F1EDE8'),borderWidth:1}}}]
  };
}
/* 直方图：某个分项按数值分段 */
function histOption(p,dim){
  const col=dimColor(p,Math.max(0,dimsOf(p).findIndex(d=>d.id===dim.id)));
  const rs=dimRecs(p,dim).map(r=>rv(r,dim.id));
  const hb=histBins(rs);
  const labels=hb.labels, counts=hb.counts;
  const top=Math.max.apply(null,counts), total=rs.length;
  return {
    animationDuration:420,
    grid:{left:34,right:12,top:14,bottom:30},
    tooltip:Object.assign({trigger:'axis',axisPointer:{type:'shadow',shadowStyle:{color:arcC('rgba(30,27,24,.04)','rgba(255,255,255,.05)')}},
      formatter:function(ps){
        const i=ps[0].dataIndex, c=counts[i];
        return '<div style="font-size:11px;opacity:.62;margin-bottom:3px">'+esc(labels[i])+(p.unit?' '+esc(p.unit):'')+'</div><b>'+c+' 条</b> · 占 '+Math.round(c/total*100)+'%';
      }},TIPBASE),
    xAxis:{type:'category',data:labels,axisLine:{lineStyle:{color:arcC('#EAE4DB','#383C56')}},axisTick:{show:false},
      axisLabel:{color:arcC('#A79E93','#9A96AA'),fontSize:9.5,interval:labels.length>6?1:0,hideOverlap:true}},
    yAxis:{type:'value',minInterval:1,splitLine:{lineStyle:{color:arcC('#F2EEE8','#2C3047')}},axisLine:{show:false},axisTick:{show:false},
      axisLabel:{color:arcC('#A79E93','#9A96AA'),fontSize:10.5}},
    series:[{type:'bar',barMaxWidth:26,barCategoryGap:'18%',
      data:counts.map(c=>({value:c,itemStyle:{color:c===top?col:arcRgba(col,.38),borderRadius:[5,5,0,0]}})),
      emphasis:{itemStyle:{opacity:.85}}}]
  };
}
/* 仪表盘内的短副标题：控制在一行内，不压圆弧 */
function goalGaugeSub(p,dim){
  const g=goalProgress(p,dim); if(!g) return '';
  const u=g.dir==='cnt'?' 天':(dUnit(p,dim)?' '+dUnit(p,dim):'');
  const tgt=(g.dir==='cnt'?periodName(g.period)+' ':(g.dir==='le'?'≤':'目标 '))+fv(g.t)+u;
  if(g.dir==='cnt') return g.reached?(tgt+' · 已记 '+g.cur+' 天'):(tgt+' · 还差 '+fv(g.t-g.cur)+' 天');
  if(g.cur==null) return '本期还没记';
  if(g.dir==='le') return g.reached?('目标 '+tgt+' · 已达标'):('目标 '+tgt+' · 超出 '+fv(g.cur-g.t)+u);
  return g.reached?('目标 '+tgt+' · 已达成'):('目标 '+tgt+' · 还差 '+fv(g.t-g.cur)+u);
}
/* 仪表：本期进度对照目标（方向 / 周期跟目标设置一致） */
function gaugeOption(p,dim){
  const idx=Math.max(0,dimsOf(p).findIndex(d=>d.id===dim.id));
  const col=dimColor(p,idx);
  const g=goalProgress(p,dim);
  const st=dimStats(p,dim);
  const v=g?(g.cur==null?0:g.cur):(st?st.latest:0);
  const max=Math.max(g?g.t:0,v,1)*1.16;
  const sub=g?goalGaugeSub(p,dim):'还没有设目标';
  const unitTxt=(g&&g.dir==='cnt')?' 天':(dUnit(p,dim)?' '+dUnit(p,dim):'');
  return {
    animationDuration:520,
    series:[{
      type:'gauge', startAngle:212, endAngle:-32, min:0, max:max, splitNumber:4,
      radius:'80%', center:['50%','52%'],
      progress:{show:true,width:15,roundCap:true,itemStyle:{color:col}},
      axisLine:{roundCap:true,lineStyle:{width:15,color:[[1,arcC('#F0EAE2','#2C3047')]]}},
      pointer:{show:false}, axisTick:{show:false}, splitLine:{show:false}, axisLabel:{show:false}, anchor:{show:false},
      title:{show:true,offsetCenter:[0,'42%'],color:arcC('#9A9187','#9A96AA'),fontSize:9.5,fontWeight:400,overflow:'truncate',width:150},
      detail:{valueAnimation:true,offsetCenter:[0,'0%'],fontSize:36,fontWeight:800,color:arcC('#1E1B18','#F1EDE8'),fontFamily:'inherit',
        formatter:function(val){ return (g&&g.dir==='cnt'?String(Math.round(val)):fv(val))+unitTxt; }},
      data:[{value:+(+v).toFixed(2),name:sub}]
    }]
  };
}

/* ---------- 首页卡片缩略图：按档案所选的图表类型渲染，不再一律折线 ---------- */
function alignData(s,keys){
  const m=new Map(s.keys.map((k,j)=>[k,s.values[j]]));
  return keys.map(k=>m.has(k)?+m.get(k).toFixed(2):null);
}
function timeMini(p,kind){
  const dims=dimsOf(p), gran=p.freq||'day';
  const per=dims.map((d,i)=>({d:d,i:i,s:dimSeries(p,d,gran)}));
  let keys=seriesKeys(per.map(x=>x.s));
  if(!keys.length) return null;
  keys=tail(keys, kind==='bar'?12:18);
  const series=per.map(x=>{
    const col=dimColor(p,x.i);
    const data=alignData(x.s,keys);
    if(kind==='bar'){
      return {type:'bar',data:data,barMaxWidth:dims.length>1?7:18,barGap:'15%',
        itemStyle:{color:col,borderRadius:[2,2,0,0]}};
    }
    return {type:'line',data:data,smooth:.4,symbol:'none',
      lineStyle:{width:dims.length>1?1.5:2,color:col},
      areaStyle:dims.length===1?{color:new echarts.graphic.LinearGradient(0,0,0,1,[{offset:0,color:arcRgba(col,.2)},{offset:1,color:arcRgba(col,0)}])}:undefined};
  });
  return {
    animation:false,
    grid:{left:2,right:2,top:6,bottom:2},
    xAxis:{type:'category',show:false,data:keys,boundaryGap:kind==='bar'},
    yAxis:{type:'value',show:false,scale:true},
    series:series
  };
}
/* 单分项迷你图（分布 / 热力 / 仪表）用：优先取第一个有数据的分项，第 1 项没数据也能画出图 */
function miniDimIndex(p){ const ds=dimsOf(p); for(let i=0;i<ds.length;i++){ if(dimRecs(p,ds[i]).length) return i; } return 0; }
function histMini(p){
  const idx=miniDimIndex(p), dim=dimsOf(p)[idx];
  const hb=histBins(dimRecs(p,dim).map(r=>rv(r,dim.id)));
  if(!hb.counts.length) return null;
  const col=dimColor(p,idx);
  return {
    animation:false,
    grid:{left:2,right:2,top:6,bottom:2},
    xAxis:{type:'category',show:false,data:hb.labels},
    yAxis:{type:'value',show:false,minInterval:1},
    series:[{type:'bar',data:hb.counts,barMaxWidth:dimsOf(p).length>1?6:16,barCategoryGap:'22%',
      itemStyle:{color:arcRgba(col,.85),borderRadius:[2,2,0,0]}}]
  };
}
function calMini(p){
  const idx=miniDimIndex(p), dim=dimsOf(p)[idx];
  const col=dimColor(p,idx);
  const dm=new Map();
  dimRecs(p,dim).forEach(r=>{ if(!dm.has(r.date)) dm.set(r.date,[]); dm.get(r.date).push(rv(r,dim.id)); });
  const now=new Date();
  const tday=new Date(now.getFullYear(),now.getMonth(),now.getDate());
  const dow=weekStartOff(tday.getDay());
  const thisMon=new Date(tday); thisMon.setDate(thisMon.getDate()-dow);
  const mon=new Date(thisMon); mon.setDate(mon.getDate()-25*7);
  const sun=new Date(thisMon); sun.setDate(sun.getDate()+6);
  const data=[]; let maxV=1; const d=new Date(mon);
  while(d<=sun){
    const key=ymd(d);
    let v=0;
    if(dm.has(key)){ const a=aggregate(dm.get(key),p.agg); v=a; if(a>maxV) maxV=a; }
    data.push([key,v]);
    d.setDate(d.getDate()+1);
  }
  return {
    animation:false,
    calendar:{
      range:[ymd(mon),ymd(sun)], cellSize:6, top:'middle', left:'center', orient:'horizontal',
      splitLine:{show:false}, itemStyle:{color:arcC('#F5F1EB','#1F2337'),borderWidth:0},
      yearLabel:{show:false}, monthLabel:{show:false}, dayLabel:{show:false}
    },
    visualMap:{show:false,type:'continuous',min:0,max:maxV,dimension:1,seriesIndex:0,
      inRange:{color:[arcC('#F1EBE4','#24283D'),arcRgba(col,.4),col]}},
    series:[{type:'heatmap',coordinateSystem:'calendar',data:data,
      itemStyle:{borderWidth:0,borderRadius:2.5},silent:true}]
  };
}
function gaugeMini(p){
  const idx=miniDimIndex(p), dim=dimsOf(p)[idx];
  const st=dimStats(p,dim);
  const col=dimColor(p,idx);
  const v=st?st.latest:0;
  const t=dim.target!=null?dim.target:Math.max(v,1)*1.2;
  const max=Math.max(t,v,1)*1.15;
  return {
    animation:false,
    series:[{
      type:'gauge', min:0, max:max, startAngle:212, endAngle:-32,
      radius:'92%', center:['50%','62%'],
      progress:{show:true,width:7,roundCap:true,itemStyle:{color:col}},
      axisLine:{roundCap:true,lineStyle:{width:7,color:[[1,arcC('#F0EAE2','#2C3047')]]}},
      pointer:{show:false}, axisTick:{show:false}, splitLine:{show:false}, axisLabel:{show:false}, anchor:{show:false},
      title:{show:false}, detail:{show:false},
      data:[{value:+v.toFixed(2)}]
    }]
  };
}
function miniOption(p){
  const c=p.chart||'line';
  if(c==='bar') return timeMini(p,'bar');
  if(c==='calendar') return calMini(p);
  if(c==='hist') return histMini(p);
  if(c==='gauge') return gaugeMini(p);
  return timeMini(p,'line');
}
/* 深色切换：监听 body.dark-mode，仅在明暗翻转且档案页可见时重画当前视图（设置/跟随系统/回前台都会改它） */
(function(){
  var lastDark=arcDark();
  function onBodyClass(){
    var now=arcDark();
    if(now===lastDark) return;
    lastDark=now;
    var host=document.getElementById('statsArchiveView');
    var vs=document.getElementById('view-stats');
    if(!host||host.style.display==='none'||(vs&&!vs.classList.contains('active'))) return;
    if(typeof render==='function') render(false);
  }
  if(typeof MutationObserver==='function'&&document.body) new MutationObserver(onBodyClass).observe(document.body,{attributes:true,attributeFilter:['class']});
})();
