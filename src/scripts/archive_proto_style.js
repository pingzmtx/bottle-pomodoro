// @layer: L1
/* ============================================================
 * 01fC · 档案原型样式（Shadow DOM 内注入）
 * 原样来自《瓶子专注·档案功能原型》v7 的 CSS，只做三件事：
 *   ① :root/body 的变量与基础排版移到 .arc-root；② 去掉原型外壳（stage/intro/phone/statusbar）；
 *   ③ 末尾补少量嵌入适配（滚动交给 App .main、悬浮层 fixed）。
 * 通过 Shadow DOM 承载：App 全局 .btn/.card 等类名与原型样式完全隔离、互不污染。
 * 函数索引（TOC）：（本文件无顶层函数，仅常量/IIFE）
 * ============================================================ */
var ARC_PROTO_CSS = `.arc-root{
  --bg:#F1EEE9; --paper:#FAF8F5; --card:#FFFFFF; --ink:#1E1B18; --ink2:#4A443E; --sub:#9A9187;
  --line:#EFEAE3; --line2:#F4F0EA; --brand:#E8553A; --brand-d:#CC452C; --brand-soft:#FDECE7;
  --good:#2F9E6E; --bad:#D64545; --shadow:0 1px 2px rgba(30,27,24,.03),0 6px 20px rgba(30,27,24,.05);
  /* 表面与提示色令牌：浅色值与原原型逐字一致；深色只在 body.dark-mode 下整体换值 */
  --arc-surface:#fff; --arc-surface-2:var(--arc-surface-2); --arc-muted:var(--arc-muted); --arc-muted-2:#EFEAE2;
  --arc-sheet:#FDFBF8; --arc-border:var(--arc-border); --arc-line-strong:var(--arc-line-strong); --arc-placeholder:#C4BCB2;
  --arc-appbar:rgba(250,248,245,.94); --arc-toast:#231F1B; --arc-toast-ink:#fff;
  --arc-target-bg:var(--arc-hint-bg); --arc-target-ink:#A97A22; --arc-target-border:var(--arc-target-border);
  --arc-hint-bg:var(--arc-hint-bg); --arc-hint-ink:#8A6218; --arc-hint-border:var(--arc-hint-border);
  --arc-ok-soft:#EEF5F1; --arc-ok-ink:#2C6B4F; --arc-ok-border:#D8E9DF;
  --arc-brand-border:#F5C3B6; --arc-brand-border-strong:var(--arc-brand-border-strong); --arc-brand-ink:#B0705F;
  --arc-up:#4A6FD4; --arc-down:#C0703A; --arc-wk-up:#B4432E; --arc-wk-down:#2C6B4F; --arc-star:#B8862B;
  --arc-save-fade:rgba(250,248,245,.94);
}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
.arc-root{height:100%}
.arc-root{margin:0;color:var(--ink);font:14px/1.6 -apple-system,BlinkMacSystemFont,"SF Pro Text","Segoe UI","PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif;-webkit-font-smoothing:antialiased;
  background:
    radial-gradient(1100px 700px at 8% -10%, #FBE6DE 0%, rgba(251,230,222,0) 55%),
    radial-gradient(900px 700px at 100% 108%, #E4ECF8 0%, rgba(228,236,248,0) 52%),
    var(--bg);}
button, input{font:inherit;color:inherit}
button{cursor:pointer;padding:0}
h1, h2, h3, p{margin:0}

/* ---------- stage ---------- */

/* ---------- phone ---------- */

.app-body{position:relative;height:100%;border-radius:46px;background:var(--paper);overflow:hidden;display:flex;flex-direction:column;isolation:isolate}

.screen{flex:1;overflow-y:auto;overflow-x:hidden;scrollbar-width:none;scroll-behavior:auto}
.screen::-webkit-scrollbar{display:none}

/* ---------- in-page top nav (no bottom tabbar: this is a sub page inside the app) ---------- */
.appbar{position:sticky;top:0;z-index:30;margin:0 -18px;padding:8px 18px 10px;background:var(--arc-appbar);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px)}
.ab-row{display:flex;align-items:center;justify-content:space-between;gap:10px;height:36px}
.ab-row h1{font-size:24px;font-weight:800;letter-spacing:-.03em;line-height:1}
.ab-sub{font-size:12px;color:var(--sub);font-weight:400;letter-spacing:0}
.seg-nav{display:flex;background:var(--arc-muted);border-radius:12px;padding:3px;margin-top:6px}
.seg-nav button{flex:1;border:none;background:transparent;padding:6px 0;border-radius:9px;font-size:12.5px;color:var(--sub);letter-spacing:.02em;transition:.16s}
.seg-nav button.on{background:var(--arc-surface);color:var(--ink);font-weight:700;box-shadow:0 1px 3px rgba(30,27,24,.12)}

/* ---------- generic page ---------- */
.page{padding:0 18px 28px;animation:pg .26s ease both}
@keyframes pg{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
.icon-btn{width:38px;height:38px;border-radius:50%;display:grid;place-items:center;border:none;background:transparent;color:var(--ink2);flex:none;transition:.15s}
.icon-btn:active{transform:scale(.93)}
.icon-btn.primary{background:var(--brand);color:#fff;box-shadow:0 7px 16px rgba(232,85,58,.32)}
.icon-btn.ghost{background:var(--arc-surface);border:1px solid var(--line);box-shadow:0 1px 2px rgba(30,27,24,.04)}
.icon-btn.sm{width:30px;height:30px}
.row{display:flex;align-items:center}
.between{justify-content:space-between}
.hint{font-size:11px;color:var(--sub);font-style:normal;line-height:1.5}

/* ---------- chips ---------- */
.chips{display:flex;gap:8px}
.chips.wrap{flex-wrap:wrap}
.chips.scroll{overflow-x:auto;padding:4px 2px 10px;margin:0 -2px;scrollbar-width:none}
.chips.scroll::-webkit-scrollbar{display:none}
.chip{display:inline-flex;align-items:center;gap:6px;flex:none;border:1px solid var(--line);background:var(--arc-surface);border-radius:999px;padding:6px 14px;font-size:12.5px;color:var(--ink2);transition:.15s;white-space:nowrap}
.chip:active{transform:scale(.97)}
.chip.on{background:var(--brand-soft);border-color:var(--arc-brand-border);color:var(--brand-d);font-weight:700}
.chip .dot{width:7px;height:7px;border-radius:50%;flex:none}

/* ---------- home cards ---------- */
.cards{display:flex;flex-direction:column;gap:12px;margin-top:10px}
.pcard{background:var(--card);border-radius:20px;padding:15px 16px 13px;border:1px solid var(--arc-border);box-shadow:var(--shadow);cursor:pointer;transition:transform .16s,box-shadow .16s}
.pcard:active{transform:scale(.985)}
.pc-top{display:flex;align-items:center;gap:11px}
.pc-ic{width:40px;height:40px;border-radius:13px;display:grid;place-items:center;flex:none}
.pc-name{flex:1;min-width:0}
.pc-name b{display:block;font-size:14.5px;font-weight:700;letter-spacing:-.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pc-name span{display:block;font-size:11.5px;color:var(--sub);margin-top:1px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pc-val{text-align:right;flex:none}
.pc-val b{font-size:21px;font-weight:800;letter-spacing:-.02em;font-variant-numeric:tabular-nums;line-height:1.15}
.pc-val em{display:block;font-style:normal;font-size:11px;margin-top:1px;font-variant-numeric:tabular-nums;white-space:nowrap}
.pc-spark{height:50px;margin:8px -4px 0}
.pc-empty{height:50px;margin-top:8px;border-radius:12px;background:var(--arc-surface-2);display:flex;align-items:center;justify-content:center;font-size:11.5px;color:var(--sub)}
/* 多分项卡片：外显与详情页一致，逐项列出每个分项的最新值 */
.pc-dims{display:flex;flex-direction:column;gap:6px;margin-top:11px;padding:9px 11px;border-radius:13px;background:color-mix(in srgb,var(--sub) 8%,var(--paper));border:1px solid var(--line)}
.pcd-row{display:flex;align-items:baseline;gap:7px}
.pcd-dot{width:7px;height:7px;border-radius:50%;flex:none;align-self:center}
.pcd-name{flex:1;min-width:0;font-size:12px;font-weight:600;color:var(--ink2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pcd-val{flex:none;font-size:15px;font-weight:800;letter-spacing:-.02em;line-height:1.2;font-variant-numeric:tabular-nums;white-space:nowrap}
.pcd-val small{font-size:10.5px;font-weight:600;color:var(--sub);margin-left:2px;letter-spacing:0}
.pcd-val .star-val{font-size:11.5px;letter-spacing:.5px}
.pc-dims .hd-delta{width:44px}
.pc-foot{display:flex;justify-content:space-between;font-size:11px;color:var(--sub);margin-top:8px;padding-top:9px;border-top:1px dashed var(--line)}
.up{color:var(--arc-up)} .down{color:var(--arc-down)} .flat{color:var(--sub)}

/* ---------- empty ---------- */
.empty-card{background:var(--arc-surface);border:1px dashed var(--arc-border);border-radius:22px;padding:34px 22px;text-align:center;margin-top:10px}
.empty-card .e-ic{width:56px;height:56px;border-radius:18px;background:var(--brand-soft);color:var(--brand);display:grid;place-items:center;margin:0 auto 14px}
.empty-card b{display:block;font-size:16px;margin-bottom:6px}
.empty-card span{display:block;font-size:12.5px;color:var(--sub);line-height:1.7;margin-bottom:18px}

/* ---------- buttons ---------- */
.btn{border:1px solid var(--line);background:var(--arc-surface);border-radius:14px;padding:10px 16px;font-size:14px;transition:.15s}
.btn:active{transform:scale(.97)}
.btn.primary{background:var(--brand);border-color:var(--brand);color:#fff;font-weight:700;box-shadow:0 8px 18px rgba(232,85,58,.26)}
.btn.primary:active{background:var(--brand-d)}
.btn.block{display:block;width:100%;padding:14px;border-radius:16px;font-size:15px}
.btn.text{background:transparent;border:none;color:var(--sub);font-size:13px;padding:11px;box-shadow:none}
.btn.text.danger{color:var(--bad)}

/* ---------- detail ---------- */
.topbar{display:flex;align-items:center;gap:10px;padding:8px 0 4px}
.tb-title{flex:1;text-align:center;font-size:15.5px;font-weight:700;letter-spacing:-.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hero{padding:8px 4px 16px}
.hero-multi{padding:6px 4px 13px;display:flex;flex-direction:column;gap:9px}
.hd-row{display:flex;align-items:center;gap:8px}
.hd-main{flex:1;min-width:0;display:flex;flex-direction:column;align-items:flex-start;gap:3px}
.hd-dot{width:8px;height:8px;border-radius:50%;flex:none;align-self:center}
.hd-name{max-width:100%;font-size:12.5px;color:var(--ink2);font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hd-row.has-goal .hd-dot{align-self:flex-start;margin-top:5px}
.hd-goal{display:flex;align-items:center;gap:7px;width:100%;max-width:100%;padding:0;border:0;background:none;font-family:inherit;cursor:pointer;text-align:left}
.hd-goal:active{transform:scale(.98);opacity:.86}
.hd-bar{flex:1;min-width:0;height:5px;max-width:168px;border-radius:999px;background:color-mix(in srgb,var(--sub) 22%,var(--paper));overflow:hidden}
.hd-bar i{display:block;height:100%;border-radius:999px}
.hd-goal-txt{min-width:0;font-size:10.5px;line-height:1.35;color:var(--sub);font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hd-goal-txt.ok{color:var(--good);font-weight:700}
.hd-val{font-size:27px;font-weight:800;letter-spacing:-.03em;line-height:1.1;font-variant-numeric:tabular-nums;text-align:right}
.hd-val small{font-size:11.5px;font-weight:600;color:var(--sub);margin-left:3px;letter-spacing:0}
.hd-delta{font-style:normal;font-size:10.5px;width:46px;text-align:right;flex:none;font-variant-numeric:tabular-nums}
.hero-val{font-size:46px;font-weight:800;letter-spacing:-.04em;line-height:1.08;font-variant-numeric:tabular-nums}
.hero-val small{font-size:15px;font-weight:600;color:var(--sub);margin-left:5px;letter-spacing:0}
.hero-meta{font-size:12.5px;color:var(--sub);margin-top:7px;display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.tgt{display:inline-flex;align-items:center;gap:4px;font-size:11px;color:var(--arc-target-ink);background:var(--arc-hint-bg);border-radius:20px;padding:2px 9px}
.card{background:var(--card);border-radius:20px;border:1px solid var(--arc-border);box-shadow:var(--shadow);padding:14px 13px 12px}
.card-t{font-size:13.5px;font-weight:700}
.seg{display:inline-flex;background:var(--arc-muted);border-radius:10px;padding:3px}
.seg button{border:none;background:transparent;padding:5px 11px;border-radius:8px;font-size:12px;color:var(--sub);transition:.15s}
.seg button.on{background:var(--arc-surface);color:var(--ink);font-weight:700;box-shadow:0 1px 3px rgba(30,27,24,.1)}
.seg.wide{display:flex;background:var(--arc-muted);border-radius:13px;padding:3px;margin-top:2px}
.seg.wide button{flex:1;padding:9px 0;border-radius:10px;font-size:13px}

/* chart view chips */
.cv-chips{display:flex;align-items:center;gap:5px;overflow-x:auto;padding:9px 0 3px;scrollbar-width:none}
.cv-chips::-webkit-scrollbar{display:none}
.cv{display:inline-flex;align-items:center;gap:3px;flex:none;border:1px solid var(--line);background:var(--arc-surface);border-radius:11px;padding:6px 10px;font-size:11.5px;color:var(--ink2);transition:.15s;white-space:nowrap}
.cv svg{opacity:.7}
.cv:active{transform:scale(.96)}
.cv.on{background:var(--brand-soft);border-color:var(--arc-brand-border);color:var(--brand-d);font-weight:700}
.cv.on svg{opacity:1}
.cv-sep{width:1px;height:18px;background:var(--line);flex:none;margin:0 2px}
.cv.toggle{border-style:dashed;border-radius:999px}
.cv.toggle.on{border-style:solid}
/* dimension chips inside detail */
.dims-row{display:flex;gap:6px;overflow-x:auto;padding:3px 0 1px;scrollbar-width:none}
.dims-row::-webkit-scrollbar{display:none}
.dchip{display:inline-flex;align-items:center;gap:5px;flex:none;border:1px solid var(--line);background:var(--arc-surface);border-radius:999px;padding:4px 11px;font-size:11.5px;color:var(--sub);transition:.15s;white-space:nowrap}
.dchip .dot{width:7px;height:7px;border-radius:50%;opacity:.3;flex:none;transition:.15s}
.dchip.on{color:var(--ink);font-weight:600;border-color:#E3D9CC;box-shadow:0 1px 3px rgba(30,27,24,.06)}
.dchip.on .dot{opacity:1}
.main-chart{height:236px;margin-top:2px}
.chart-empty{height:100%;display:grid;place-items:center;color:var(--sub);font-size:12.5px}
.chart-empty em{display:block;text-align:center;font-style:normal;line-height:1.8}
.cv-hint{display:block;font-size:11px;color:var(--sub);line-height:1.55;margin-top:4px;padding:0 2px}
.compare{margin-top:9px;padding-top:12px;border-top:1px solid var(--line2)}
.cmp-h{width:100%;display:flex;justify-content:space-between;align-items:center;gap:8px;border:none;background:transparent;padding:0;font-family:inherit;font-size:12.5px;font-weight:700;color:var(--ink);cursor:pointer}
.cmp-h .cmp-n{font-style:normal;font-weight:600;font-size:11px;color:var(--ink2);margin-left:6px}
.cmp-chev{display:flex;color:var(--sub);transition:transform .15s;transform:rotate(-90deg)}
.compare.open .cmp-chev{transform:rotate(0)}
.compare.open .cmp-h{margin-bottom:9px}
.cmp-body .hint{display:block;font-weight:400;font-size:11px;color:var(--sub);margin-bottom:7px}
.stat-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:12px 0 2px}
.stat{background:var(--arc-surface);border-radius:15px;padding:10px 8px 9px 11px;border:1px solid var(--arc-border);text-align:left;min-width:0}
.stat span{display:block;font-size:10.5px;color:var(--sub);margin-bottom:2px}
.stat b{font-size:14px;font-weight:800;font-variant-numeric:tabular-nums;letter-spacing:-.01em;white-space:nowrap}
.stat b small{font-size:10.5px;font-weight:500;color:var(--sub)}
/* per-dimension stats table */
.dim-table{margin:12px 0 2px;background:var(--arc-surface);border:1px solid var(--arc-border);border-radius:16px;box-shadow:var(--shadow);overflow:hidden}
.dt-row{display:grid;grid-template-columns:1fr 56px 56px 56px;gap:6px;align-items:center;padding:9px 13px;border-bottom:1px solid var(--line2);font-size:12px}
.dt-row:last-child{border-bottom:none}
.dt-row.h{font-size:10.5px;color:var(--sub);padding:8px 13px;background:color-mix(in srgb,var(--sub) 8%,var(--paper))}
.dt-row b{font-size:13px;font-weight:700;font-variant-numeric:tabular-nums;text-align:right}
.dt-row.total{background:var(--arc-surface-2);border-top:1px solid var(--line)}
.dt-row.total span{font-weight:700}
.dt-row.h span:not(:first-child){text-align:right}
.dt-name{display:flex;align-items:center;gap:6px;min-width:0}
.dt-name i{width:7px;height:7px;border-radius:50%;flex:none}
.dt-name span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.list-h{display:flex;justify-content:space-between;align-items:baseline;padding:18px 4px 9px}
.list-h b{font-size:13.5px}
.list-h span{font-size:11.5px;color:var(--sub)}
.rec-list{background:var(--arc-surface);border-radius:18px;border:1px solid var(--arc-border);overflow:hidden;box-shadow:var(--shadow)}
.rec-row{width:100%;display:grid;grid-template-columns:56px 1fr auto;gap:8px;align-items:center;padding:12px 14px;border:none;background:transparent;text-align:left;border-bottom:1px solid var(--line2);transition:background .12s}
.rec-row:last-child{border-bottom:none}
.rec-row:active{background:var(--arc-surface-2)}
.rec-date{font-size:11.5px;color:var(--sub);font-variant-numeric:tabular-nums;letter-spacing:.01em}
.rec-note{font-size:12.5px;color:var(--ink2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rec-note em{font-style:normal;color:var(--arc-placeholder)}
.rec-val{font-size:12px;color:var(--sub);font-variant-numeric:tabular-nums;white-space:nowrap}
.rec-val b{font-size:15px;font-weight:800;color:var(--ink);margin-right:2px}
.rec-row.rmulti{display:block;padding:11px 14px}
.rm-top{display:flex;align-items:baseline;justify-content:space-between;gap:10px}
.rm-top .rec-note{flex:1;text-align:right;min-width:0}
.rec-chips{display:flex;flex-wrap:wrap;gap:5px 13px;margin-top:6px}
.rec-chip{display:inline-flex;align-items:center;gap:5px;font-size:11px;color:var(--sub);font-variant-numeric:tabular-nums;white-space:nowrap}
.rec-chip i{width:6px;height:6px;border-radius:50%;flex:none;font-style:normal}
.rec-chip b{font-size:13px;font-weight:700;color:var(--ink)}

/* ---------- fab ---------- */
.fab{position:absolute;right:18px;bottom:calc(22px + env(safe-area-inset-bottom));z-index:12;height:50px;padding:0 20px 0 16px;border-radius:26px;border:none;background:var(--brand);color:#fff;font-size:14.5px;font-weight:700;display:flex;align-items:center;gap:6px;
  box-shadow:0 12px 26px rgba(232,85,58,.38),0 2px 6px rgba(232,85,58,.2);opacity:0;transform:translateY(12px) scale(.96);pointer-events:none;transition:.22s cubic-bezier(.2,.8,.2,1)}
.fab.show{opacity:1;transform:none;pointer-events:auto}
.fab:active{transform:scale(.96)}

/* ---------- sheet ---------- */
.sheet-layer{position:absolute;inset:0;z-index:40;pointer-events:none}
.sheet-layer.open, .sheet-layer.dlg-open{pointer-events:auto}
.sheet-mask{position:absolute;inset:0;background:rgba(25,20,16,.44);display:flex;align-items:flex-end;opacity:0;transition:opacity .22s}
.sheet-layer.open .sheet-mask{opacity:1}
.sheet{width:100%;background:var(--arc-sheet);border-radius:26px 26px 0 0;padding:8px 18px calc(20px + env(safe-area-inset-bottom));transform:translateY(100%);transition:transform .3s cubic-bezier(.2,.8,.2,1);max-height:88%;overflow-y:auto;scrollbar-width:none}
.sheet::-webkit-scrollbar{display:none}
.sheet-layer.open .sheet{transform:none}
.grab{width:38px;height:4px;border-radius:3px;background:var(--arc-line-strong);margin:4px auto 13px}
.sheet-h{display:flex;align-items:center;gap:11px;margin-bottom:6px}
.sheet-ic{width:38px;height:38px;border-radius:12px;display:grid;place-items:center;flex:none}
.sh-t{flex:1;min-width:0}
.sh-t b{display:block;font-size:15px;font-weight:700}
.sh-t span{display:block;font-size:11.5px;color:var(--sub);margin-top:1px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.big-wrap{display:flex;align-items:baseline;justify-content:center;gap:6px;padding:18px 0 8px}
.big-num{width:200px;border:none;background:transparent;font-size:48px;font-weight:800;text-align:center;letter-spacing:-.04em;outline:none;padding:0;font-variant-numeric:tabular-nums}
.big-num::placeholder{color:var(--arc-placeholder)}
.big-unit{font-size:16px;color:var(--sub);font-weight:600;min-width:18px}
.dv-list{display:flex;flex-direction:column;gap:8px;margin:14px 0 10px}
.dv-row{display:flex;align-items:center;gap:9px;background:var(--arc-surface);border:1px solid var(--line);border-radius:14px;padding:5px 12px;transition:border-color .15s}
.dv-row:focus-within{border-color:#EDB4A5;box-shadow:0 0 0 3px rgba(232,85,58,.08)}
.dv-row .dot{width:8px;height:8px;border-radius:50%;flex:none}
.dv-row .dv-n{font-size:13px;font-weight:600;flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dv-row input{width:100px;border:none;background:transparent;outline:none;text-align:right;font-size:23px;font-weight:800;font-variant-numeric:tabular-nums;letter-spacing:-.02em;padding:4px 0;min-width:0}
.dv-row input::placeholder{color:var(--arc-placeholder);font-weight:600}
.dv-row .dv-u{font-size:11.5px;color:var(--sub);width:26px;flex:none}
.qdate{display:flex;gap:8px;align-items:center;justify-content:center;margin:10px 0 16px;flex-wrap:wrap}
.qdate button{flex:none;border:1px solid var(--line);background:var(--arc-surface);border-radius:999px;padding:6px 14px;font-size:12.5px;color:var(--ink2);transition:.15s}
.qdate button.on{background:var(--brand-soft);border-color:var(--arc-brand-border);color:var(--brand-d);font-weight:700}
.dinput{display:inline-flex;align-items:center;gap:5px;border:1px solid var(--line);background:var(--arc-surface);border-radius:999px;padding:4px 11px;color:var(--sub);font-size:12px}
.dinput input{border:none;background:transparent;outline:none;font-size:12.5px;color:var(--ink2);padding:2px;width:118px}
.txt{width:100%;border:1px solid var(--line);background:var(--arc-surface);border-radius:14px;padding:12px 14px;font-size:14px;outline:none;transition:.15s;display:block}
.txt::placeholder{color:var(--arc-placeholder)}
.txt:focus{border-color:#EDB4A5;box-shadow:0 0 0 3px rgba(232,85,58,.09)}
.sheet .txt{margin-bottom:14px}
.sheet .dv-list + .qdate{margin-top:4px}
.menu{display:flex;flex-direction:column;margin:2px 0 6px}
.menu button{display:flex;align-items:center;gap:11px;padding:14px 4px;border:none;background:transparent;font-size:14.5px;text-align:left;border-bottom:1px solid var(--line2);color:var(--ink)}
.menu button:last-child{border-bottom:none}
.menu button.danger{color:var(--bad)}

/* ---------- dialog ---------- */
.dlg-mask{position:absolute;inset:0;background:rgba(25,20,16,.5);display:grid;place-items:center;padding:28px;z-index:3;animation:fd .18s ease both}
@keyframes fd{from{opacity:0}to{opacity:1}}
.dlg{background:var(--arc-surface);border-radius:22px;padding:22px 20px 16px;width:100%;max-width:300px;text-align:center;animation:pop .22s cubic-bezier(.2,.9,.3,1.2) both}
@keyframes pop{from{transform:scale(.92);opacity:0}to{transform:none;opacity:1}}
.dlg b{display:block;font-size:16px;margin-bottom:7px;letter-spacing:-.01em}
.dlg p{font-size:12.5px;color:var(--sub);line-height:1.65;margin-bottom:17px}
.dlg-btns{display:flex;gap:9px}
.dlg-btns button{flex:1;padding:11px;border-radius:13px;font-size:14px;font-weight:700;border:none}
.dlg-btns .cancel{background:var(--arc-muted);color:var(--ink2)}
.dlg-btns .ok{background:var(--brand);color:#fff}
.dlg-btns .ok.dl{background:var(--bad)}

/* ---------- stats ---------- */
.kpi-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:12px 0 12px}
.kpi{background:var(--arc-surface);border-radius:18px;border:1px solid var(--arc-border);box-shadow:var(--shadow);padding:13px 15px 12px}
.kpi span{display:block;font-size:11px;color:var(--sub)}
.kpi b{font-size:22px;font-weight:800;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
.kpi b small{font-size:11px;font-weight:500;color:var(--sub);margin-left:3px}
.cmp-chart{height:214px;margin-top:6px}
.donut{height:236px;margin-top:2px}

/* ---------- records tab ---------- */
.search{display:flex;align-items:center;gap:8px;background:var(--arc-surface);border:1px solid var(--arc-border);border-radius:15px;padding:10px 14px;margin:10px 0 14px;box-shadow:0 1px 2px rgba(30,27,24,.03)}
.search input{flex:1;border:none;outline:none;background:transparent;font-size:13.5px;min-width:0}
.search input::placeholder{color:var(--arc-placeholder)}
.day-h{display:flex;align-items:baseline;gap:8px;padding:6px 4px 7px;font-size:12px;color:var(--sub);font-weight:600}
.day-h b{font-size:12.5px;color:var(--ink);font-weight:700}
.day-list{background:var(--arc-surface);border-radius:18px;border:1px solid var(--arc-border);box-shadow:var(--shadow);overflow:hidden;margin-bottom:14px}
.day-list .rec-row{grid-template-columns:38px 1fr auto;padding:11px 13px}
.rec-ic{width:34px;height:34px;border-radius:11px;display:grid;place-items:center}
.rec-main{min-width:0}
.rec-main b{display:block;font-size:13.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rec-main span{display:block;font-size:11px;color:var(--sub);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:1px}

/* ---------- create wizard ---------- */
.step-head{padding:6px 4px 11px}
.step-no{font-size:11px;letter-spacing:.1em;color:var(--brand);font-weight:700}
.step-head h2{font-size:22px;font-weight:800;letter-spacing:-.02em;margin-top:4px;line-height:1.3}
.step-head p{font-size:12.5px;color:var(--sub);margin-top:5px;line-height:1.6}
.tpl-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.tpl{background:var(--arc-surface);border:1px solid var(--arc-border);border-radius:19px;padding:13px 13px 12px;text-align:left;display:flex;flex-direction:column;gap:5px;box-shadow:0 1px 2px rgba(30,27,24,.03);transition:.16s;min-height:104px}
.tpl:active{transform:scale(.97)}
.tpl .tpl-ic{width:38px;height:38px;border-radius:12px;display:grid;place-items:center;margin-bottom:3px;flex:none}
.tpl b{font-size:14.5px;font-weight:700;letter-spacing:-.01em}
.tpl span{font-size:11px;color:var(--sub);line-height:1.5}
.tpl.custom{grid-column:1/-1;min-height:0;flex-direction:row;align-items:center;gap:11px;border-style:dashed;border-color:var(--arc-border);box-shadow:none;padding:11px 13px}
.tpl.custom .tpl-ic{background:var(--arc-muted);color:#8A8075;margin:0}
.tpl.custom div b{display:block}
.tpl.custom div span{display:block}
.pf-preview{display:flex;align-items:center;gap:9px;margin-top:6px}
.pf-preview h2{font-size:21px}
.presets{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px;align-items:center}
.presets em{width:100%;font-style:normal}
.pre{border:1px solid var(--line);background:var(--arc-surface);border-radius:999px;padding:4px 10px;font-size:11.5px;color:var(--ink2);transition:.15s}
.pre:active{background:var(--brand-soft);color:var(--brand-d)}
.form{margin-bottom:10px}
.fld{display:block;margin-bottom:12px}
.fld>span{display:block;font-size:12px;color:var(--ink2);font-weight:600;margin-bottom:6px}
.fld>span i{font-style:normal;font-weight:400;color:var(--sub);font-size:11px;margin-left:2px}
.fld .txt{margin-bottom:0}
.fld .hint{display:block;margin-top:4px}
.fld-row{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.fld-row .fld{margin-bottom:12px}
.swatches{display:flex;gap:10px;padding:3px 2px}
.fld.inline{display:flex;align-items:center;gap:10px}
.fld.inline>span{margin-bottom:0;flex:none}
.sw{width:30px;height:30px;border-radius:50%;border:none;position:relative;transition:.15s}
.sw.on{transform:scale(1.06)}
.sw.on::after{content:'';position:absolute;inset:-4px;border-radius:50%;border:2px solid var(--ink)}
/* dimension editor */
.dim-list{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:7px}
.dim-tag{display:inline-flex;align-items:center;gap:5px;border:1px solid var(--line);background:var(--arc-surface);border-radius:999px;padding:4px 6px 4px 11px;font-size:12px;color:var(--ink2);transition:.15s}
.dim-tag b{font-weight:600}
.dim-tag em{font-style:normal;width:16px;height:16px;border-radius:50%;display:grid;place-items:center;background:var(--arc-muted);color:var(--sub);font-size:11px;line-height:1}
.dim-add{display:flex;gap:6px}
.dim-add .txt{flex:1;padding:8px 12px;border-radius:12px;font-size:13px}
.dim-add button{flex:none;border:1px solid var(--line);background:var(--arc-surface);border-radius:12px;padding:0 13px;font-size:12.5px;color:var(--brand-d);font-weight:600}
/* chart picker */
.vpick-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:7px}
.vpick{display:flex;flex-direction:column;align-items:flex-start;gap:1px;border:1px solid var(--line);background:var(--arc-surface);border-radius:13px;padding:8px 9px;text-align:left;transition:.15s;min-width:0}
.vpick b{font-size:12.5px;font-weight:700;color:var(--ink)}
.vpick span{font-size:10px;color:var(--sub);line-height:1.35;white-space:nowrap}
.vpick.on{border-color:var(--arc-brand-border-strong);background:var(--brand-soft)}
.vpick.on b{color:var(--brand-d)}
.vpick.on span{color:var(--arc-brand-ink)}

/* ---------- toast ---------- */
.toast{position:absolute;left:50%;bottom:88px;transform:translateX(-50%) translateY(10px);background:var(--arc-toast);color:var(--arc-toast-ink);font-size:12.5px;padding:9px 16px;border-radius:20px;opacity:0;pointer-events:none;transition:.22s;z-index:60;white-space:nowrap;max-width:86%;overflow:hidden;text-overflow:ellipsis}
.toast.on{opacity:1;transform:translateX(-50%)}

/* ---------- v5：今日快捷记录 ---------- */
.today{background:var(--arc-surface);border:1px solid var(--arc-border);border-radius:18px;padding:11px 13px 10px;box-shadow:var(--shadow);margin-top:10px}
.today-h{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:8px}
.today-h b{font-size:12.5px;font-weight:700;letter-spacing:-.01em}
.today-h span{font-size:11px;color:var(--sub);font-variant-numeric:tabular-nums}
.today-row{display:flex;gap:6px;overflow-x:auto;padding:1px 2px 2px;scrollbar-width:none;margin:0 -2px}
.today-row::-webkit-scrollbar{display:none}
.tchip{display:inline-flex;align-items:center;gap:5px;flex:none;border:1px solid var(--line);border-radius:999px;padding:5px 10px 5px 6px;font-size:11.5px;color:var(--ink2);background:var(--arc-surface);transition:.15s;white-space:nowrap}
.tchip:active{transform:scale(.96)}
.tchip i{width:20px;height:20px;border-radius:7px;display:grid;place-items:center;flex:none;font-style:normal}
.tchip em{font-style:normal;display:flex;align-items:center;margin-left:1px;color:var(--brand);font-weight:700;font-size:12px;line-height:1}
.tchip.done{background:var(--arc-surface-2);border-color:var(--line2);color:var(--sub)}
.tchip.done em{color:var(--good)}

/* ---------- v5：目标达成环 ---------- */
.goal-list{display:flex;flex-direction:column;margin-top:4px}
.goal-row{display:flex;align-items:center;gap:10px;width:100%;padding:10px 2px;border:none;background:transparent;text-align:left;border-bottom:1px solid var(--line2)}
.goal-row:last-child{border-bottom:none}
.goal-row:active{background:var(--arc-surface-2)}
.goal-ic{width:34px;height:34px;border-radius:11px;display:grid;place-items:center;flex:none}
.goal-main{flex:1;min-width:0}
.goal-main b{display:block;font-size:13px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.goal-main span{display:block;font-size:11px;color:var(--sub);margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-variant-numeric:tabular-nums}
.ring{flex:none;display:block}

/* ---------- v5：记录页筛选 / 排序 ---------- */
.rec-tools{display:flex;gap:7px;align-items:center;margin:-3px 0 2px}
.sel-wrap{flex:1;min-width:0;display:flex;align-items:center;gap:5px;background:var(--arc-surface);border:1px solid var(--arc-border);border-radius:13px;padding:8px 6px 8px 10px;color:var(--sub)}
.sel{flex:1;min-width:0;width:100%;border:none;background:transparent;outline:none;font-size:12px;color:var(--ink2);font-family:inherit;appearance:none;-webkit-appearance:none;text-overflow:ellipsis}
.sel-chev{display:flex;color:var(--arc-placeholder);flex:none}
.exp-btn{flex:none;height:38px;border-radius:13px;border:1px solid var(--arc-border);background:var(--arc-surface);display:flex;align-items:center;gap:4px;padding:0 11px 0 9px;color:var(--ink2);font-size:11.5px;font-weight:600;white-space:nowrap;box-shadow:0 1px 2px rgba(30,27,24,.03)}
.exp-btn:active{background:var(--arc-surface-2)}
.rec-main span em.rd{font-style:normal;color:var(--ink2);font-weight:600;font-variant-numeric:tabular-nums}
.day-list.flat{margin-bottom:16px}

/* ---------- responsive: real phone ---------- */
@media(max-width:640px){
  .arc-root{background:var(--paper)}
  
  
  .app-body{border-radius:0}
  
  .appbar{padding-top:calc(8px + env(safe-area-inset-top))}
}
/* v6: 目标设置 / 同日去重提示 / 数据备份入口 */
button.tgt{border:1px solid var(--arc-target-border);cursor:pointer;font-family:inherit}
button.tgt:active{transform:scale(.97)}
.tgt.tgt-set{background:var(--arc-surface);color:var(--sub);border-style:dashed;border-color:var(--line)}
.tgt.tgt-set svg{opacity:.7}
.tgt svg{flex:none}
.hero-goals{display:flex;gap:8px;margin-top:2px}
.tgt-link{display:inline-flex;align-items:center;gap:5px;font-size:11.5px;color:var(--ink2);background:var(--arc-surface);border:1px solid var(--line);border-radius:999px;padding:4px 10px;font-family:inherit}
.tgt-link:active{transform:scale(.97)}
.tgt-link svg{opacity:.6}
.goal-form, .gf-list{display:flex;flex-direction:column;gap:10px;margin:10px 0 12px}
.gf-item{display:flex;flex-direction:column;gap:3px}
.gf-prev{font-size:11px;line-height:1.45;color:var(--sub);padding:0 4px}
.gf-row{display:flex;align-items:center;gap:9px;background:var(--arc-surface);border:1px solid var(--line);border-radius:14px;padding:7px 12px}
.gf-row:focus-within{border-color:#EDB4A5;box-shadow:0 0 0 3px rgba(232,85,58,.08)}
.gf-row .dot{width:8px;height:8px;border-radius:50%;flex:none}
.gf-n{flex:1;min-width:0;font-size:13px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gf-row input{width:86px;border:none;background:transparent;outline:none;text-align:right;font-size:20px;font-weight:800;font-variant-numeric:tabular-nums;padding:2px 0;min-width:0}
.gf-row input::placeholder{color:var(--arc-placeholder);font-weight:600;font-size:12px}
.gf-u{font-size:11.5px;color:var(--sub);width:26px;flex:none;font-style:normal}
.dup-hint{margin:-6px 0 12px;padding:9px 12px;border-radius:12px;background:var(--arc-hint-bg);color:var(--arc-hint-ink);font-size:12px;line-height:1.5;border:1px solid var(--arc-hint-border)}
.ab-r{display:flex;align-items:center;gap:2px}
.range-row{display:flex;align-items:center;gap:5px;margin:0 0 3px}
.range-row>span{font-size:10.5px;color:var(--sub);margin-right:2px}
.rchip{border:1px solid var(--line);background:var(--arc-surface);border-radius:999px;padding:3px 9px;font-size:10.5px;color:var(--ink2);font-family:inherit}
.rchip:active{transform:scale(.96)}
.rchip.on{background:var(--arc-muted-2);border-color:var(--arc-line-strong);color:var(--ink);font-weight:700}
.goal-dim{display:inline-flex;align-items:center;gap:4px;font-style:normal;font-weight:600;font-size:11px;color:var(--sub);margin-left:6px;vertical-align:1px}
.goal-dim i{width:6px;height:6px;border-radius:50%;display:inline-block}
/* v6.1: 目标方向/周期、当日累计、上次值、本周小结 */
.gf-row select.gf-dir{border:1px solid var(--line);background:var(--arc-surface-2);border-radius:9px;font-size:11px;color:var(--ink2);padding:4px 1px;font-family:inherit;flex:none;width:64px}
.tper-row{display:flex;align-items:center;gap:8px;margin:0 2px 10px}
.tper-row>span{font-size:11.5px;color:var(--ink2);flex:none}
.mini-seg{display:flex;background:var(--arc-muted);border-radius:11px;padding:3px;gap:2px;flex:1}
.mini-seg button{flex:1;border:none;background:transparent;border-radius:8px;font-size:11.5px;color:var(--ink2);padding:5px 0;font-family:inherit}
.mini-seg button.on{background:var(--arc-surface);color:var(--ink);font-weight:700;box-shadow:0 1px 3px rgba(30,27,24,.08)}
.today-mini{margin:-4px 0 12px;padding:9px 12px;border-radius:12px;background:var(--arc-ok-soft);color:var(--arc-ok-ink);font-size:12px;line-height:1.5;border:1px solid var(--arc-ok-border)}
.last-fill{display:block;margin:-14px auto 10px;border:1px dashed var(--line);background:var(--arc-surface);border-radius:999px;font-size:11px;color:var(--sub);padding:4px 12px;font-family:inherit}
.last-fill:active{transform:scale(.97)}
.wk-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:10px}
.wk-grid>div{background:var(--arc-surface-2);border-radius:13px;padding:9px 10px;min-width:0}
.wk-grid span{display:block;font-size:10.5px;color:var(--sub);margin-bottom:2px}
.wk-grid b{display:block;font-size:14px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-variant-numeric:tabular-nums}
.wk-grid b small{font-size:10px;font-weight:500;color:var(--sub)}
.wk-grid em{display:block;font-style:normal;font-size:10.5px;color:var(--sub);margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.wk-grid em.up{color:#B4432E}.wk-grid em.down{color:var(--arc-ok-ink)}
/* v6.2: 归档 */
.arch-link{display:flex;align-items:center;justify-content:center;gap:6px;margin:14px auto 0;padding:9px 14px;border-radius:999px;border:1px dashed var(--line);background:transparent;font-size:11.5px;color:var(--sub);font-family:inherit}
.arch-link:active{transform:scale(.98)}
.arch-row{display:flex;align-items:center;gap:10px;padding:10px 2px;border-bottom:1px solid var(--line2)}
.arch-row:last-child{border-bottom:none}
.arch-ic{width:34px;height:34px;border-radius:11px;display:grid;place-items:center;flex:none}
.arch-n{flex:1;min-width:0}
.arch-n b{display:block;font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.arch-n em{display:block;font-style:normal;font-size:11px;color:var(--sub);margin-top:1px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.arch-btn{flex:none;border:1px solid var(--line);background:var(--arc-surface);border-radius:999px;padding:6px 13px;font-size:12px;font-weight:700;color:var(--ink);font-family:inherit}
.arch-btn:active{transform:scale(.96)}
/* v6.3: 「更多设置」不再折叠，直接展开；保存按钮吸底 */
.more-bar{display:flex;align-items:baseline;justify-content:space-between;gap:10px;margin:16px 2px 11px;padding-top:14px;border-top:1px dashed var(--arc-border)}
.more-bar b{font-size:13px;font-weight:700;color:var(--ink);flex:none}
.more-bar em{font-style:normal;font-size:11px;color:var(--sub);min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.save-dock{position:sticky;bottom:-1px;z-index:25;margin:4px -18px -28px;padding:12px 18px calc(16px + env(safe-area-inset-bottom));background:linear-gradient(180deg,rgba(250,248,245,0) 0%,var(--arc-save-fade) 30%,var(--paper) 100%)}
/* v7: 偏好、示例横幅、排序、图标选择、复制 */
.demo-banner{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin:2px 0 10px;padding:9px 11px;border-radius:14px;background:var(--arc-hint-bg);border:1px solid var(--arc-hint-border);font-size:11.5px;color:var(--arc-hint-ink);line-height:1.45}
.demo-banner span{flex:1;min-width:120px}
.demo-banner b{font-weight:700;color:#6F4C0F}
.demo-banner button{border:1px solid #EBD8B4;background:var(--arc-surface);border-radius:999px;padding:4px 10px;font-size:11px;font-family:inherit;color:#6F4C0F;font-weight:700}
.demo-banner button:active{transform:scale(.96)}
.pref{display:flex;align-items:center;gap:10px;margin:0 0 12px}
.pref>span{font-size:12.5px;color:var(--ink2);flex:none;width:110px}
.pref .mini-seg{flex:1}
.sort-row{display:flex;align-items:center;gap:7px;padding:8px 2px;border-bottom:1px solid var(--line2)}
.sort-row:last-child{border-bottom:none}
.sort-row .arch-btn.sq{width:30px;padding:5px 0;text-align:center;font-size:13px;font-weight:700}
.sort-row .arch-btn.sq[disabled]{opacity:.35}
.sort-row .arch-btn.pin{display:inline-flex;align-items:center;gap:3px;padding:5px 9px;font-size:11px}
.sort-row .arch-btn.pin.on{background:var(--brand-soft);border-color:var(--arc-brand-border-strong);color:var(--brand-d)}
.icon-pick{display:flex;flex-wrap:wrap;gap:6px}
.ipick{width:34px;height:34px;border-radius:10px;border:1px solid var(--line);background:var(--arc-surface);display:grid;place-items:center;color:var(--ink2);font-family:inherit}
.ipick.on{border-color:var(--arc-brand-border-strong);background:var(--brand-soft);color:var(--brand-d)}
.ipick:active{transform:scale(.94)}
/* v7: 单日明细弹层 */
.day-list-sheet{max-height:230px;overflow-y:auto;margin:2px 0 12px;scrollbar-width:none}
.day-list-sheet::-webkit-scrollbar{display:none}
.day-row{display:flex;align-items:center;gap:8px;width:100%;border:1px solid var(--line);background:var(--arc-surface);border-radius:12px;padding:9px 10px;margin-bottom:6px;text-align:left;font-family:inherit}
.day-row:active{transform:scale(.99)}
.dr-d{font-size:11px;color:var(--sub);font-variant-numeric:tabular-nums;flex:none}
.dr-v{flex:1;min-width:0;font-size:12px;color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dr-v em{font-style:normal;color:var(--sub);font-size:10.5px}
.dr-v b{font-weight:800}
.dr-n{font-size:11px;color:var(--sub);max-width:72px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:none}
.dr-e{color:var(--arc-placeholder);display:flex;flex:none}
.day-none{font-size:12px;color:var(--sub);text-align:center;padding:18px 0;border:1px dashed var(--line);border-radius:12px}

/* ---------- v7: 分项单位/行内编辑、记录页月份折叠、多选、导出范围、批量补卡 ---------- */
.dim-edit{display:flex;flex-direction:column;gap:7px;margin-bottom:8px}
.de-row{display:flex;align-items:center;gap:7px;background:var(--arc-surface);border:1px solid var(--line);border-radius:12px;padding:6px 8px 6px 11px}
.de-row:focus-within{border-color:#EDB4A5;box-shadow:0 0 0 3px rgba(232,85,58,.08)}
.de-row .dot{width:8px;height:8px;border-radius:50%;flex:none}
.de-name{flex:1;min-width:0;border:none;background:transparent;outline:none;font-size:13px;font-weight:700;color:var(--ink);font-family:inherit;padding:2px 0}
.de-unit{width:52px;flex:none;border:none;border-left:1px solid var(--line2);background:transparent;outline:none;font-size:11.5px;color:var(--ink2);font-family:inherit;padding:2px 0 2px 7px;text-align:center}
.de-tgt{width:58px;flex:none;border:none;border-left:1px solid var(--line2);background:transparent;outline:none;font-size:13px;font-weight:700;color:var(--ink);font-family:inherit;padding:2px 0 2px 7px;text-align:center;font-variant-numeric:tabular-nums}
.de-row input::placeholder{color:var(--arc-placeholder);font-weight:500;font-size:11px}
.de-x{flex:none;width:24px;height:24px;border-radius:50%;border:none;background:var(--arc-muted);color:var(--sub);display:grid;place-items:center}
.tchip em.tr{color:var(--arc-star);margin-left:0}
.exp-btn.on{background:var(--arc-muted-2);border-color:var(--arc-line-strong);color:var(--ink)}
.rec-row.seling{grid-template-columns:24px 38px 1fr auto!important}
.rec-chk{width:19px;height:19px;border-radius:6px;border:1.5px solid #D8CFC4;background:var(--arc-surface);display:grid;place-items:center;flex:none;color:#fff}
.rec-chk.on{background:var(--brand);border-color:var(--brand)}
.month-h{display:flex;align-items:center;gap:6px;margin:2px 0 8px}
.mh-btn{flex:1;min-width:0;display:flex;align-items:center;gap:7px;border:none;background:transparent;padding:5px 3px;font-family:inherit;color:var(--ink);text-align:left}
.mh-btn b{font-size:13px;font-weight:800}
.mh-btn>span:last-child{font-size:11px;color:var(--sub)}
.mh-chev{display:flex;color:var(--sub);transition:transform .15s;transform:rotate(-90deg)}
.month-h.open .mh-chev{transform:rotate(0)}
.mh-sel{flex:none;display:inline-flex;align-items:center;gap:3px;border:1px solid var(--line);background:var(--arc-surface);border-radius:999px;padding:4px 9px;font-size:11px;color:var(--ink2);font-family:inherit}
.month-folded{font-size:11px;color:var(--sub);text-align:center;padding:4px 0 12px}
.rec-more{margin:2px 0 6px;color:var(--ink2);font-size:12px}
.sel-bar{position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:80;width:min(430px,calc(100% - 28px));display:flex;align-items:center;gap:8px;background:var(--arc-toast);color:#fff;border-radius:16px;padding:10px 12px 10px 16px;box-shadow:0 10px 28px rgba(20,16,12,.28);font-size:12px}
.sel-bar[hidden]{display:none}
.sel-bar span{flex:1}
.sel-bar b{font-weight:800}
.sel-del{display:inline-flex;align-items:center;gap:4px;border:none;background:#E8553A;color:#fff;border-radius:10px;padding:7px 12px;font-size:12px;font-weight:700;font-family:inherit}
.sel-del:disabled{opacity:.4}
.sel-cancel{border:1px solid rgba(255,255,255,.22);background:transparent;color:#fff;border-radius:10px;padding:6px 11px;font-size:12px;font-family:inherit}
.ex-m{display:flex;align-items:baseline;gap:7px;margin:4px 2px 8px;font-size:12px;font-weight:700;color:var(--ink)}
.ex-m em{font-style:normal;font-size:11px;color:var(--sub);font-weight:500}
.bf-list{max-height:270px;overflow-y:auto;margin:0 0 8px;display:flex;flex-direction:column;gap:6px;scrollbar-width:none}
.bf-list::-webkit-scrollbar{display:none}
.bf-row{display:flex;align-items:center;gap:7px;background:var(--arc-surface);border:1px solid var(--line);border-radius:12px;padding:7px 9px}
.bf-row input[type=checkbox]{width:17px;height:17px;accent-color:#E8553A;flex:none;margin:0}
.bf-d{width:66px;flex:none;display:flex;flex-direction:column;line-height:1.25}
.bf-d b{font-size:12px;font-weight:700;font-variant-numeric:tabular-nums}
.bf-d em{font-style:normal;font-size:10px;color:var(--sub)}
.bf-in{flex:1;min-width:0;display:flex;align-items:center;gap:3px;border-bottom:1px dashed var(--line);padding:1px 0}
.bf-in em{font-style:normal;font-size:10px;color:var(--sub);max-width:34px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bf-in input{flex:1;min-width:0;width:100%;border:none;background:transparent;outline:none;text-align:right;font-size:14px;font-weight:800;font-family:inherit;font-variant-numeric:tabular-nums;padding:1px 0}
.bf-in i{font-style:normal;font-size:10px;color:var(--sub);flex:none}

/* ---------- v8: 合并线 / 均线禁用 / 同日多笔 / 批量与复制 ---------- */
.cv.dis{opacity:.42}
.dchip.merge{border-style:dashed;color:var(--ink2)}
.dchip.merge.on{border-style:solid;background:var(--arc-muted-2);border-color:var(--arc-line-strong);color:var(--ink);font-weight:700}
.rmul{font-style:normal;font-size:9.5px;color:var(--sub);background:var(--arc-muted);border-radius:5px;padding:0 4px;margin-left:4px;vertical-align:1px;font-weight:700}
.rec-date .rmul, .rm-top .rec-date .rmul{margin-left:4px}
.quick-row{display:flex;justify-content:center;gap:6px;flex-wrap:wrap;margin:-14px 0 10px}
.quick-row .last-fill{margin:0}
.dv-n em{display:block;font-style:normal;font-size:9.5px;color:var(--sub);font-weight:500;line-height:1.3}
.cp-row{display:flex;align-items:center;gap:8px;padding:8px 2px 14px;font-size:12.5px;color:var(--ink2)}
.cp-row input{width:17px;height:17px;accent-color:#E85A3C;margin:0}


/* ---------- v8: 档案扩展（打卡 / 文字 / 星级 / 单选 / 清单 / 事件 + 管理分组） ---------- */
.grp-h{display:flex;align-items:baseline;justify-content:space-between;margin:16px 4px 0;padding-bottom:2px}
.grp-h b{font-size:13px;font-weight:800;letter-spacing:-.01em}
.grp-h span{font-size:11px;color:var(--sub)}
.pcard.pext .pc-body{margin-top:10px;cursor:default}
.pc-more{flex:none;width:28px;height:28px;border-radius:50%;border:none;background:var(--arc-surface-2);color:var(--sub);display:grid;place-items:center;margin-left:2px}
.pc-more:active{transform:scale(.93)}
.ck-btn{width:40px;height:40px;border-radius:50%;border:1.5px solid var(--line);background:var(--arc-surface);color:var(--sub);display:grid;place-items:center;flex:none;transition:.16s}
.ck-btn.on{background:var(--brand);border-color:var(--brand);color:#fff}
.ck-btn:active{transform:scale(.94)}
.ext-line{display:flex;align-items:baseline;justify-content:space-between;gap:8px;font-size:12px;color:var(--sub)}
.ext-line b{font-size:14px;font-weight:800;color:var(--ink);letter-spacing:-.01em}
.ext-line span{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ext-prog{height:7px;border-radius:4px;background:var(--arc-surface-2);overflow:hidden;margin-top:7px}
.ext-prog i{display:block;height:100%;border-radius:4px;min-width:2px;transition:width .25s}
.ext-tags{display:flex;flex-wrap:wrap;gap:5px;margin-top:7px}
.ext-tag{font-size:10.5px;color:var(--ink2);background:var(--arc-muted);border-radius:999px;padding:2px 8px}
.ext-tag.on{background:var(--brand-soft);color:var(--brand-d)}
.ext-quote{margin-top:8px;font-size:12.5px;color:var(--ink2);line-height:1.55;background:var(--arc-surface-2);border-radius:12px;padding:9px 11px}
.ext-quote b{display:block;font-size:13px;color:var(--ink)}
.ext-quote span{display:block;font-size:10.5px;color:var(--sub);margin-top:2px}
.ext-actions{margin-top:10px}
.ext-add{display:inline-flex;align-items:center;gap:4px;border:1px dashed var(--line);background:transparent;border-radius:999px;padding:5px 12px;font-size:11.5px;color:var(--ink2);font-family:inherit}
.ext-add:active{transform:scale(.97)}
.ext-banner{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:6px 0 10px;padding:10px 12px;border-radius:14px;background:var(--arc-hint-bg);border:1px solid var(--arc-hint-border);font-size:11.5px;color:var(--arc-hint-ink);line-height:1.5}
.ext-banner span{flex:1;min-width:140px}
.ext-banner .btn{flex:none;padding:5px 10px;border-radius:999px;font-size:11px}
.ext-src{font-size:11.5px;color:var(--sub)}
.ext-ok{font-style:normal;color:var(--arc-ok-ink);background:var(--arc-ok-soft);border:1px solid var(--arc-ok-border);border-radius:999px;padding:1px 8px;font-size:10.5px}
.ext-todo{font-style:normal;color:var(--arc-target-ink);background:var(--arc-hint-bg);border:1px solid var(--arc-hint-border);border-radius:999px;padding:1px 8px;font-size:10.5px}
.ext-kpis{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:11px}
.ext-kpis .ek{background:var(--arc-surface-2);border-radius:13px;padding:8px 10px;min-width:0}
.ext-kpis span{display:block;font-size:10.5px;color:var(--sub)}
.ext-kpis b{display:block;font-size:15px;font-weight:800;font-variant-numeric:tabular-nums;white-space:nowrap}
.ext-kpis small{font-size:10px;font-weight:500;color:var(--sub)}
.ck-seg{flex:none;width:124px}
.ck-seg button{padding:5px 0}
.ck-cal{margin-top:10px}
.ck-head{display:flex;align-items:center;justify-content:space-between;padding:2px 2px 8px}
.ck-head b{font-size:13px;font-weight:700}
.ck-nav{width:28px;height:28px;border-radius:50%;border:1px solid var(--line);background:var(--arc-surface);color:var(--ink2);display:grid;place-items:center}
.ck-nav.next svg{transform:rotate(180deg)}
.ck-week{display:grid;grid-template-columns:repeat(7,1fr);gap:4px;font-size:10.5px;color:var(--sub);text-align:center;margin-bottom:4px}
.ck-grid{display:grid;grid-template-columns:repeat(7,1fr);gap:4px}
.ck-day{aspect-ratio:1/1;border-radius:9px;border:1px solid var(--line2);background:var(--arc-surface-2);color:var(--ink2);font-size:11.5px;font-variant-numeric:tabular-nums;position:relative;display:grid;place-items:center}
.ck-day.pad{border:none;background:transparent}
.ck-day.done{color:#fff;font-weight:800;border-style:solid}
.ck-day.today{box-shadow:0 0 0 2px var(--arc-brand-border-strong)}
.ck-day.fut{opacity:.38}
.ck-day.skip{color:var(--sub)}
.ck-day.skip::after{content:'';position:absolute;left:22%;right:22%;top:50%;height:1.5px;border-radius:2px;background:var(--arc-line-strong);transform:rotate(-30deg)}
.ck-legend{display:flex;flex-wrap:wrap;gap:10px;margin-top:10px;font-size:10.5px;color:var(--sub)}
.ck-legend span{display:inline-flex;align-items:center;gap:4px}
.ck-legend .lg{width:10px;height:10px;border-radius:3px;display:inline-block;border:1px solid var(--line)}
.ck-legend .lg.skip{background:repeating-linear-gradient(-45deg,var(--arc-surface-2),var(--arc-surface-2) 2px,var(--arc-line-strong) 2px,var(--arc-line-strong) 3px)}
.ck-legend .lg.fut{background:var(--arc-surface-2);opacity:.45}
.tl-search{margin:4px 0 10px}
.tl-tags-bar{margin:0 0 8px}
.tl-group{margin-top:12px}
.tl-gh{display:flex;align-items:baseline;justify-content:space-between;padding:2px 4px 7px}
.tl-gh b{font-size:12.5px;font-weight:800}
.tl-gh span{font-size:10.5px;color:var(--sub)}
.tl-list{display:flex;flex-direction:column;gap:8px}
.tl-item{background:var(--arc-surface);border:1px solid var(--arc-border);border-radius:14px;padding:10px 12px;box-shadow:var(--shadow);position:relative}
.tl-item .tl-d{display:flex;align-items:center;gap:6px;font-size:10.5px;color:var(--sub);font-variant-numeric:tabular-nums}
.tl-item .tl-d b{color:var(--ink2);font-weight:700;font-size:11px}
.tl-text{margin-top:4px;font-size:13px;line-height:1.65;color:var(--ink);white-space:pre-wrap;word-break:break-word}
.tl-text.clamp{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.tl-text.clamp.open{display:block;-webkit-line-clamp:unset;overflow:visible}
.tl-more{display:inline-block;margin-top:4px;border:none;background:transparent;color:var(--brand-d);font-size:11px;font-family:inherit;padding:0}
.tl-acts{display:flex;gap:6px;justify-content:flex-end;margin-top:6px}
.tl-acts button{border:none;background:var(--arc-surface-2);color:var(--sub);border-radius:999px;padding:4px 10px;font-size:10.5px;display:inline-flex;align-items:center;gap:3px;font-family:inherit}
.tl-acts button.danger{color:var(--bad)}
.tl-item.ev{padding-left:38px}
.tl-item.ev::before{content:'';position:absolute;left:17px;top:0;bottom:0;width:1px;background:var(--line)}
.tl-medal{position:absolute;left:6px;top:12px;width:23px;height:23px;border-radius:50%;background:var(--brand-soft);color:var(--brand-d);display:grid;place-items:center}
.tl-medal svg{width:13px;height:13px}
.star-row{display:flex;justify-content:center;gap:8px;padding:12px 0 6px}
.star-btn{width:42px;height:42px;border:none;background:transparent;color:var(--arc-placeholder);display:grid;place-items:center;transition:.12s}
.star-btn.on{color:var(--arc-star);transform:scale(1.06)}
.star-txt{text-align:center;font-size:12.5px;color:var(--sub);margin-bottom:10px;height:18px}
.ext-ta{width:100%;min-height:112px;border:1px solid var(--line);background:var(--arc-surface);border-radius:14px;padding:11px 13px;font-size:14px;line-height:1.6;outline:none;resize:vertical;font-family:inherit;margin-bottom:10px;display:block}
.ext-ta:focus{border-color:#EDB4A5;box-shadow:0 0 0 3px rgba(232,85,58,.09)}
.opt-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:6px 0 12px}
.opt-chip{border:1px solid var(--line);background:var(--arc-surface);border-radius:12px;padding:11px 10px;font-size:13px;color:var(--ink2);text-align:center;font-family:inherit;transition:.14s}
.opt-chip.on{border-color:var(--arc-brand-border-strong);background:var(--brand-soft);color:var(--brand-d);font-weight:700}
.ck-list{display:flex;flex-direction:column;gap:7px;margin:6px 0 10px}
.ck-row{display:flex;align-items:center;gap:10px;width:100%;border:1px solid var(--line);background:var(--arc-surface);border-radius:13px;padding:11px 12px;font-size:13.5px;color:var(--ink2);text-align:left;font-family:inherit}
.ck-row.on{border-color:var(--arc-brand-border-strong);background:var(--brand-soft);color:var(--ink);font-weight:700}
.ck-box{width:20px;height:20px;border-radius:6px;border:1.5px solid var(--arc-line-strong);background:var(--arc-surface);display:grid;place-items:center;flex:none;color:#fff}
.ck-row.on .ck-box{background:var(--brand);border-color:var(--brand);color:#fff}
.ck-count{text-align:center;font-size:12px;color:var(--sub);margin-bottom:10px}
.ck-count b{color:var(--ink);font-size:14px;font-weight:800}
.rank-list{background:var(--arc-surface);border:1px solid var(--arc-border);border-radius:16px;box-shadow:var(--shadow);padding:6px 13px}
.rank-row{padding:9px 0;border-bottom:1px solid var(--line2)}
.rank-row:last-child{border-bottom:none}
.rank-top{display:flex;align-items:baseline;justify-content:space-between;gap:8px;font-size:12.5px}
.rank-top b{font-weight:700;color:var(--ink);min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rank-top span{font-size:11px;color:var(--sub);font-variant-numeric:tabular-nums;flex:none}
.rank-top em{font-style:normal;color:var(--arc-placeholder)}
.rank-bar{height:6px;border-radius:4px;background:var(--arc-surface-2);margin-top:5px;overflow:hidden}
.rank-bar i{display:block;height:100%;border-radius:4px;min-width:2px}
.tagpick{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px}
.tag-chip{border:1px solid var(--line);background:var(--arc-surface);border-radius:999px;padding:4px 10px;font-size:11.5px;color:var(--ink2);font-family:inherit}
.tag-chip.on{background:var(--brand-soft);border-color:var(--arc-brand-border);color:var(--brand-d);font-weight:700}
.opt-row .opt-no{width:18px;height:18px;border-radius:50%;background:var(--arc-muted);color:var(--sub);font-size:10px;font-style:normal;display:grid;place-items:center;flex:none}
.opt-row .de-x{font-size:12px;line-height:1}
.opt-row .de-x[disabled]{opacity:.35}
.sort-grp{margin:10px 2px 2px;padding-top:2px}
.sort-grp b{font-size:11.5px;font-weight:800;color:var(--ink2);display:flex;gap:6px;align-items:baseline}
.sort-grp b span{font-size:10.5px;font-weight:400;color:var(--sub)}
.sort-top{margin:2px 0 10px}
.sort-top .btn{display:inline-flex;align-items:center;justify-content:center;gap:5px;padding:9px 12px;font-size:12.5px}
.cat-list{display:flex;flex-direction:column;gap:7px;margin:6px 0 12px}
.cat-row{display:flex;align-items:center;gap:6px;background:var(--arc-surface);border:1px solid var(--line);border-radius:12px;padding:6px 8px}
.cat-row input{flex:1;min-width:0;border:none;background:transparent;outline:none;font-size:13px;font-weight:700;color:var(--ink);font-family:inherit}
.cat-row em{font-style:normal;font-size:10.5px;color:var(--sub);flex:none}
.cat-row button{border:1px solid var(--line);background:var(--arc-surface-2);border-radius:9px;padding:5px 9px;font-size:11px;color:var(--ink2);font-family:inherit;flex:none}
.cat-row button.danger{color:var(--bad)}
.menu button[disabled]{opacity:.4}

/* ---------- App 嵌入适配（只动定位/滚动，不改原型视觉） ---------- */
.app-body{position:relative;display:block;height:auto;min-height:0;border-radius:0;background:var(--paper);overflow:visible;isolation:auto;}
.screen{flex:none;overflow:visible;}
.appbar{position:static;}
.fab{position:fixed;right:18px;bottom:calc(84px + env(safe-area-inset-bottom));z-index:60;}
.sheet-layer{position:fixed;inset:0;z-index:9000;}
.toast{position:fixed;bottom:calc(150px + env(safe-area-inset-bottom));z-index:9100;max-width:calc(100vw - 36px);text-align:center;}
.sheet-mask>.sheet{max-width:520px;margin:0 auto;}
.arc-root#arcPortalRoot{background:none;}
.arc-root#arcPortalRoot>.app-body{background:none;}

/* ---------- 深色模式（跟随 App 的 body.dark-mode；浅色规则完全不动） ---------- */
:host-context(body.dark-mode) .arc-root{
  --bg:#10121d; --paper:#161928; --card:#1e2236; --ink:#f2eee9; --ink2:#d0cac2; --sub:#9692a2;
  --line:#343850; --line2:#292d43; --brand:#ff7457; --brand-d:#ff9a84; --brand-soft:#3a211c;
  --good:#58c695; --bad:#ff7b7b;
  --arc-surface:#252a40; --arc-surface-2:#1e2236; --arc-muted:#2a2f46; --arc-muted-2:#303550;
  --arc-sheet:#1b1f31; --arc-border:#343850; --arc-line-strong:#444966; --arc-placeholder:#6d6979;
  --arc-appbar:rgba(22,25,40,.94); --arc-toast:#343a55; --arc-toast-ink:#fff;
  --arc-target-bg:#352a1a; --arc-target-ink:#f0bf69; --arc-target-border:#5b4928;
  --arc-hint-bg:#332917; --arc-hint-ink:#e8be6a; --arc-hint-border:#5a4722;
  --arc-ok-soft:#1b332b; --arc-ok-ink:#7bd3ab; --arc-ok-border:#2c5445;
  --arc-brand-border:#7a3c31; --arc-brand-border-strong:#8d4638; --arc-brand-ink:#e6a090;
  --arc-up:#82a9ff; --arc-down:#f2a56d; --arc-wk-up:#ff9b85; --arc-wk-down:#7bd3ab; --arc-star:#e8be6a;
  --arc-save-fade:rgba(22,25,40,.94);
  --shadow:0 1px 2px rgba(0,0,0,.35),0 6px 20px rgba(0,0,0,.32);
  background:
    radial-gradient(1100px 700px at 8% -10%, #2a1920 0%, rgba(42,25,32,0) 55%),
    radial-gradient(900px 700px at 100% 108%, #16233b 0%, rgba(22,35,59,0) 52%),
    var(--bg);
  color:var(--ink);
}
:host-context(body.dark-mode) .arc-root#arcPortalRoot{background:none;}
:host-context(body.dark-mode) .arc-root#arcPortalRoot>.app-body{background:none;}
:host-context(body.dark-mode) .sheet-mask{background:rgba(0,0,0,.62);}
:host-context(body.dark-mode) .dlg-mask{background:rgba(0,0,0,.68);}
:host-context(body.dark-mode) .save-dock{background:linear-gradient(180deg,rgba(22,25,40,0) 0%,rgba(22,25,40,.94) 30%,var(--paper) 100%);}
:host-context(body.dark-mode) .sheet{box-shadow:0 -8px 30px rgba(0,0,0,.45);}
:host-context(body.dark-mode) .dlg{box-shadow:0 12px 36px rgba(0,0,0,.5);}
:host-context(body.dark-mode) .toast{box-shadow:0 4px 18px rgba(0,0,0,.4);}
:host-context(body.dark-mode) .btn.primary,
:host-context(body.dark-mode) .icon-btn.primary,
:host-context(body.dark-mode) .fab,
:host-context(body.dark-mode) .dlg-btns .ok,
:host-context(body.dark-mode) .sel-del,
:host-context(body.dark-mode) .rec-chk.on{color:#1b0d08;}
:host-context(body.dark-mode) .btn.primary,
:host-context(body.dark-mode) .icon-btn.primary,
:host-context(body.dark-mode) .fab{box-shadow:0 8px 20px rgba(255,116,87,.28);}
:host-context(body.dark-mode) .sw.on::after{border-color:#fff;}
:host-context(body.dark-mode) .rec-chk{background:var(--arc-surface);border-color:var(--arc-line-strong);}
:host-context(body.dark-mode) .rec-chk.on{background:var(--brand);border-color:var(--brand);}
:host-context(body.dark-mode) .ck-day.done,
:host-context(body.dark-mode) .ck-btn.on,
:host-context(body.dark-mode) .ck-box{color:#1b0d08;}
:host-context(body.dark-mode) .ck-row.on .ck-box{color:#1b0d08;}
:host-context(body.dark-mode) .ext-add{border-color:var(--arc-line-strong);}
:host-context(body.dark-mode) .pc-more{background:var(--arc-muted);}
:host-context(body.dark-mode) .tl-item{box-shadow:0 1px 2px rgba(0,0,0,.35),0 6px 20px rgba(0,0,0,.28);}
:host-context(body.dark-mode) .ext-ta:focus{border-color:var(--arc-brand-border-strong);}
:host-context(body.dark-mode) .ck-legend .lg{border-color:var(--arc-line-strong);}
`;
