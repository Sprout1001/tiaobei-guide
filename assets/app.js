(function () {
  "use strict";

  var CASES = window.CASES || [];
  var NOTES = window.NOTES || [];
  var numberFormat = new Intl.NumberFormat("zh-CN");
  var state = {
    q: "", year: "all", award: "all", province: "", school: "",
    limit: 20, results: [], awardsLoading: false, awardsFailed: false, loose: false
  };
  var fullPool = null;
  var drawerTrigger = null;
  var AUTO_OPEN = new URLSearchParams(location.search).get("open") === "1";

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (m) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m];
    });
  }
  function norm(s) { return String(s || "").toLowerCase().replace(/\s+/g, ""); }
  function escapeReg(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
  function truncate(s, n) {
    s = String(s || "").replace(/\s+/g, " ").trim();
    return s.length > n ? s.slice(0, n) + "…" : s;
  }
  function highlight(text, tokens) {
    text = String(text || "");
    if (!tokens.length) return esc(text);
    var re = new RegExp("(" + tokens.map(escapeReg).join("|") + ")", "gi");
    return text.split(re).map(function (part, i) {
      return i % 2 ? "<mark>" + esc(part) + "</mark>" : esc(part);
    }).join("");
  }
  function cleanMeta(v) { return v && !/^未找到/.test(String(v)) ? v : ""; }
  function prizeRank(p) {
    if (/星系级|特等|金/.test(p)) return 5;
    if (/恒星级|一等|银/.test(p)) return 4;
    if (/行星级|二等|铜/.test(p)) return 3;
    if (/卫星级|三等/.test(p)) return 2;
    return 1;
  }
  function toast(msg) {
    var t = $("#toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(t._timer);
    t._timer = setTimeout(function () { t.classList.remove("show"); }, 1800);
  }

  /* ---------- data ---------- */
  let requestNumber = 0;
  async function loadAwards() {
    const number = ++requestNumber;
    const group = [state.year,state.province,state.school,$("#level").value].join("|");
    if (window.AWARDS && state.group === group) {
      state.awardsLoading = false;
      searchNow();
      return;
    }
    state.awardsFailed = false;
    if (!location.search) {
      state.awardsLoading = false;
      state.results = [];
      $("#coverage").textContent = "";
      renderIdle();
      return;
    }
    state.awardsLoading = true;
    renderResults();
    const rows = await desk.records();
    if (number !== requestNumber) return;
    state.group = group;
    window.AWARDS = rows;
    fullPool = null;
    state.awardsLoading = false;
    state.awardsFailed = !rows;
    searchNow();
  }

  function projectKey(year, award, school, title, event) {
    var cleanTitle = norm(String(title).normalize("NFKC"))
      .replace(/一一(?=基于)/g, "").replace(/\p{P}/gu, "");
    if (!school || !cleanTitle || /未识别|未找到/.test(cleanTitle)) return "";
    return [year, event, award, norm(school.normalize("NFKC")), cleanTitle].join("|");
  }

  function awardEvent(award) {
    if (award.main) return "大挑主体赛";
    if (award.y === 2024 && award.e === "主体赛") return "小挑主体赛";
    return award.e;
  }

  function sourceForPage(source, page, imageIndex) {
    if (!source || (!page && !imageIndex)) return source;
    var position = page ? page + " 页" : imageIndex + " 张名单图";
    var link = page && !source.url.startsWith("https://mp.weixin.qq.com/")
      ? source.url + "#page=" + page
      : source.url;
    return {
      url: link,
      label: source.label + "（第 " + position + "）",
      status: source.status
    };
  }

  function buildPool() {
    if (fullPool) return fullPool;
    var pool = [];
    var projects = new Map();
    var awardSources = window.AWARD_SOURCES || [];
    CASES.forEach(function (c) {
      var item = {
        type: "case", year: c.year, award: c.award, title: c.name, school: c.school,
        category: [c.event, c.category].filter(Boolean).join(" · "), intro: c.intro, data: c, sources: []
      };
      pool.push(item);
      var key = projectKey(c.year, c.award, c.school, c.name, c.event || "大挑主体赛");
      if (key) projects.set(key, item);
    });
    NOTES.forEach(function (n) {
      pool.push({
        type: "note", year: n.y, award: n.p, title: n.t, school: "",
        category: "案例笔记", intro: String(n.f || "").replace(/\[([^\]]+)\]\(https?:\/\/[^)]+\)/g, "$1"),
        raw: n.f, data: n, sources: []
      });
    });
    (window.AWARDS || []).forEach(function (a) {
      var event = awardEvent(a);
      var isRegional = a.regional || /市赛|市选拔赛|省赛|省选拔赛|自治区(?:决赛|赛)/.test(event);
      var province = isRegional ? a.r : "";
      var key = projectKey(a.y, a.p, a.s, a.t, event);
      if (key && a.distinctEntry) key += "|" + a.entryNo;
      var item = key && projects.get(key);
      var sources = [
        sourceForPage(awardSources[a.src], a.page, a.imageIndex), awardSources[a.verify], awardSources[a.schoolSource]
      ].filter(Boolean);
      if (item) {
        if (province) item.province = province;
        sources.forEach(function (source) {
          if (!item.sources.some(function (known) { return known.url === source.url; })) item.sources.push(source);
        });
        if (item.type === "title" && a.main && a.r === "上海") {
          item.title = a.t;
        }
        return;
      }
      item = {
        type: "title", year: a.y, award: a.p, title: a.t, school: a.s,
        province: province,
        category: [event, a.track].filter(Boolean).join(" · "), intro: "", data: a, sources: sources
      };
      pool.push(item);
      if (key) projects.set(key, item);
    });
    desk.index(pool);
    if (window.AWARDS) fullPool = pool;
    return pool;
  }

  function match(item, tokens, mode) {
    if (!tokens.length) return true;
    var data = item.data;
    var hay = norm([item.title, item.school, item.intro, item.category, data.projectCode, data.alternateTitle].join(" "));
    if (mode === "all") return tokens.every(function (t) { return hay.indexOf(t) > -1; });
    return tokens.some(function (t) { return hay.indexOf(t) > -1; });
  }

  function searchNow() {
    var tokens = state.q ? state.q.split(/\s+/).filter(Boolean).map(norm) : [];
    var pool = buildPool();
    var base = pool.filter(function (it) {
      if (state.year !== "all" && String(it.year) !== state.year) return false;
      if (state.award !== "all" && it.award !== state.award) return false;
      if (state.province && it.province !== state.province) return false;
      if (!desk.accept(it)) return false;
      return true;
    });
    var hits = base.filter(function (it) { return match(it, tokens, "all"); });
    state.loose = false;
    if (!hits.length && tokens.length > 1) {
      hits = base.filter(function (it) { return match(it, tokens, "any"); });
      state.loose = hits.length > 0;
    }
    hits.sort(function (a, b) {
      var order = { case: 0, note: 1, title: 2 };
      if (a.type !== b.type) return order[a.type] - order[b.type];
      if (a.year !== b.year) return b.year - a.year;
      return prizeRank(b.award) - prizeRank(a.award);
    });
    state.results = hits;
    desk.update(hits);
    state.limit = 20;
    renderResults();
  }

  function renderResults() {
    var box = $("#results");
    if (!location.search && !state.awardsFailed) { renderIdle(); return; }
    if (state.awardsLoading) {
      box.innerHTML = '<div class="loading"><span class="spinner"></span>正在加载 2022–2026 名单库…</div>';
      $("#scope").textContent = "正在读取往届名单…";
      $("#more").hidden = true;
      return;
    }
    var n = state.results.length;
    var shown = state.results.slice(0, state.limit);
    var scope = "找到 " + n + " 条";
    if (state.loose) scope += " · 没有作品同时匹配所有关键词，以下结果至少匹配一个词";
    scope += window.AWARDS
      ? " · 全库 2022–2026 年 " + numberFormat.format(95524) + " 条名单记录，另有深度案例和案例笔记。搜索时会合并识别出的重复记录。"
      : " · 名单库加载失败，当前可检索 " + CASES.length + " 个深度案例与 " + NOTES.length + " 条案例笔记。";
    var retry = state.awardsFailed
      ? '<p class="search-retry"><button type="button" class="btn ghost" data-retry>重新加载名单库</button></p>' : "";
    $("#scope").textContent = scope;

    if (!n) {
      box.innerHTML = retry + '<div class="empty"><b>没有找到</b>试试减少筛选条件，或换用研究对象、场景等关键词。本站收录范围有限。' +
        '<div class="suggest">' + ["上外", "双语", "养老", "人工智能", "非遗", "乡村振兴"].map(function (s) {
          return '<button type="button" data-suggest="' + s + '">' + s + "</button>";
        }).join("") + "</div></div>";
      $("#more").hidden = true;
      return;
    }

    var tokens = state.q ? state.q.split(/\s+/).filter(Boolean) : [];
    box.innerHTML = retry + shown.map(function (it, i) {
      var snippet = it.type === "case"
        ? truncate(it.intro || "（本篇无简介）", 92)
        : it.type === "note"
          ? truncate(it.intro || "（本篇无摘要）", 92)
          : "查看名单出处和奖项信息。";
      var firstSource = it.sources[0];
      var status = firstSource && it.sources.every(function (s) { return s.status === firstSource.status; }) ? firstSource.status : "";
      return '<article class="result ' + (it.type === "case" ? "detail" : it.type === "note" ? "note" : "") + '">' +
        '<div class="badge"><b>' + esc(it.award) + "</b><span>" + it.year + "</span></div>" +
        "<div><h3>" + highlight(it.title, tokens) + "</h3>" +
        '<div class="meta">' + esc([it.school || (it.data.schoolOmitted ? "暂无学校信息" : ""), cleanMeta(it.category), status].filter(Boolean).join(" · ")) + "</div>" +
        '<p class="snippet">' + highlight(snippet, tokens) + "</p></div>" +
        '<span class="arrow" aria-hidden="true">→</span>' +
        '<button class="result-open" type="button" data-idx="' + i + '" aria-haspopup="dialog" aria-label="' +
        esc("查看案例：" + it.title) + '"></button></article>';
    }).join("");
    $("#more").hidden = state.limit >= n;
    if (desk.openShared()) return;
    if (AUTO_OPEN && shown.length) {
      AUTO_OPEN = false;
      openDrawer(shown[0]);
    }
  }

  function renderIdle() {
    $("#scope").textContent = $("#scope").dataset.summary;
    $("#results").innerHTML = '<div class="empty"><b>从一个词开始</b>试试研究对象、场景或学校简称，也可以直接点下面的关键词。' +
      '<div class="suggest">' + ["上外", "双语", "养老", "人工智能", "非遗", "乡村振兴"].map(function (s) {
        return '<button type="button" data-suggest="' + s + '">' + s + "</button>";
      }).join("") + "</div></div>";
    $("#more").hidden = true;
  }

  /* ---------- drawer ---------- */
  function sourceLinks(sources) {
    if (!sources.length) return "";
    return '<div class="d-sec"><h3>名单出处</h3>' + sources.map(function (source) {
      return '<p><a href="' + esc(source.url) + '" target="_blank" rel="noopener">' +
        esc(source.label) + "</a> · " + esc(source.status) + "</p>";
    }).join("") + "</div>";
  }

  function openDrawer(it, trigger) {
    var d = $("#drawerBody");
    var dialog = $("#drawer");
    if (dialog.open) return;
    if (it.type === "case") {
      var c = it.data;
      var src = "";
      if (c.url1) src += '<p><a href="' + esc(c.url1) + '" target="_blank" rel="noopener">' + esc(c.src1 || "来源 1") + "</a></p>";
      if (c.url2) src += '<p><a href="' + esc(c.url2) + '" target="_blank" rel="noopener">' + esc(c.src2 || "来源 2") + "</a></p>";
      d.innerHTML = '<div class="d-kicker">' + c.year + " · " + esc(c.award) + " · 已核验</div>" +
        "<h2>" + esc(c.name) + "</h2>" +
        '<div class="d-meta"><span>' + esc(c.school) + "</span>" +
        (c.event ? "<span>" + esc(c.event) + "</span>" : "") +
        (c.college ? "<span>" + esc(c.college) + "</span>" : "") +
        (cleanMeta(c.category) ? "<span>" + esc(cleanMeta(c.category)) + "</span>" : "") +
        (c.date ? "<span>" + esc(c.date) + "</span>" : "") + "</div>" +
        '<div class="d-sec"><h3>项目简介</h3><p>' + esc(c.intro || "未找到") + "</p></div>" +
        (cleanMeta(c.innovation) ? '<div class="d-sec"><h3>创新点</h3><p>' + esc(c.innovation) + "</p></div>" : "") +
        (cleanMeta(c.application) ? '<div class="d-sec"><h3>成果与应用</h3><p>' + esc(c.application) + "</p></div>" : "") +
        (c.firstStep ? '<div class="d-sec"><h3>可以借鉴的第一步</h3><p>' + esc(c.firstStep) + "</p></div>" : "") +
        ([c.leader, c.members, c.advisors].some(cleanMeta) ?
          '<div class="d-sec"><h3>团队</h3><p>负责人：' + esc(c.leader || "未找到") + "<br>成员：" +
          esc(c.members || "未找到") + "<br>指导教师：" + esc(c.advisors || "未找到") + "</p></div>" : "") +
        '<div class="d-sec"><h3>来源</h3>' + (src || "<p>暂缺项目原报道链接</p>") + "</div>" +
        sourceLinks(it.sources.filter(function (source) { return source.url !== c.url1 && source.url !== c.url2; })) +
        (c.note ? '<div class="d-note">备注：' + esc(c.note) + "</div>" : "");
    } else if (it.type === "note") {
      var n = it.data;
      d.innerHTML = '<div class="d-kicker">' + n.y + " · " + esc(n.p) + " · 案例笔记</div>" +
        "<h2>" + esc(n.t) + "</h2>" +
        '<div class="d-meta"><span>' + esc(n.c) + "</span><span>references/" + esc(n.file) + " 第 " + n.line + " 行</span></div>" +
        '<div class="d-sec"><h3>案例做法</h3><p>' + rich(n.f) + "</p></div>" +
        (n.u ? '<div class="d-sec"><h3>来源</h3><p><a href="' + esc(n.u) + '" target="_blank" rel="noopener">打开原报道</a></p></div>' : "");
    } else {
      var a = it.data;
      d.innerHTML = '<div class="d-kicker">' + a.y + " · " + esc(a.p) + " · 名单记录</div>" +
        "<h2>" + esc(it.title) + "</h2>" +
        '<div class="d-meta"><span>' + esc(a.s || (a.schoolOmitted ? "暂无学校信息" : "")) + "</span>" + (a.e ? "<span>" + esc(a.e) + "</span>" : "") +
        (a.r ? "<span>" + esc(a.r) + "</span>" : "") +
        (a.track ? "<span>" + esc(a.track) + "</span>" : "") +
        (a.group ? "<span>" + esc(a.group) + "</span>" : "") +
        (a.reviewGroup ? "<span>评审" + esc(a.reviewGroup) + "</span>" : "") + "</div>" +
        (a.alternateTitle ? '<p>另一来源题名 · ' + esc(a.alternateTitle) + '</p>' : '') +
        (a.transcriptionNote ? '<p>原表核对说明 · ' + esc(a.transcriptionNote) + '</p>' : '') +
        (a.imageRow ? '<p>名单图片中第 ' + esc(a.imageRow) + ' 项（从首件作品起算）' +
          (a.projectCode ? ' · 项目编号 ' + esc(a.projectCode) : '') + '</p>' : '') +
        (a.entryNo ? '<p>原表序号 ' + esc(a.entryNo) +
          (a.projectCode ? ' · 项目编号 ' + esc(a.projectCode) : '') + '</p>' : '') +
        (sourceLinks(it.sources) || '<p>此条暂缺可核对的名单链接。</p>');
    }
    desk.extend(it,d);
    drawerTrigger = trigger || document.activeElement;
    dialog.showModal();
    document.body.style.overflow = "hidden";
    dialog.scrollTop = 0;
  }
  function rich(text) {
    text = String(text || "");
    var out = "", last = 0;
    text.replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, function (m, label, url, idx) {
      out += esc(text.slice(last, idx)) + '<a href="' + esc(url) + '" target="_blank" rel="noopener">' + esc(label) + "</a>";
      last = idx + m.length;
      return m;
    });
    return out + esc(text.slice(last));
  }

  function restoreDrawerFocus() {
    document.body.style.overflow = "";
    var target = drawerTrigger;
    if (!target || target === document.body || !target.isConnected) target = $("#q");
    target.focus({ preventScroll: true });
    drawerTrigger = null;
  }

  /* ---------- topic card ---------- */
  var CARD_KEY = "cc-topic-card-v1";
  var FIELDS = ["name", "who", "task", "evidence", "precedent", "difference", "step", "signal"];
  function readCard() {
    var o = {};
    FIELDS.forEach(function (f) { var el = $('[name="' + f + '"]'); o[f] = el ? el.value.trim() : ""; });
    return o;
  }
  function renderCard() {
    var o = readCard();
    FIELDS.forEach(function (f) {
      var el = $("#pv-" + f);
      if (el) el.textContent = o[f] || "—";
    });
    $("#pv-name").textContent = o.name || "未命名选题";
    try { localStorage.setItem(CARD_KEY, JSON.stringify(o)); } catch (e) {}
  }
  function loadCard() {
    try {
      var raw = localStorage.getItem(CARD_KEY);
      if (!raw) return;
      var o = JSON.parse(raw);
      FIELDS.forEach(function (f) { var el = $('[name="' + f + '"]'); if (el && o[f]) el.value = o[f]; });
    } catch (e) {}
  }
  function cardMarkdown() {
    var o = readCard();
    var lines = ["# " + (o.name || "选题卡"), ""];
    var map = [["who", "对象"], ["task", "任务"], ["evidence", "证据"], ["precedent", "相近案例"],
      ["difference", "关键差异"], ["step", "本周第一步"], ["signal", "继续条件"]];
    map.forEach(function (m) { lines.push("- **" + m[1] + "**：" + (o[m[0]] || "—")); });
    lines.push("", "> 由挑杯指南选题卡生成，不预测获奖结果。");
    return lines.join("\n");
  }

  /* ---------- timeline ---------- */
  function fmt(d) { return (d.getMonth() + 1) + "月" + d.getDate() + "日"; }
  function addDays(base, n) { var d = new Date(base); d.setDate(d.getDate() + n); return d; }
  function plan(dateStr) {
    $('#sisuHint').hidden=dateStr!=='2027-03-01';
    var today = new Date(); today.setHours(0, 0, 0, 0);
    var race = new Date(dateStr + "T00:00:00");
    var days = Math.round((race - today) / 86400000);
    var weeks = Math.max(0, Math.floor(days / 7));
    var out = $("#planOut");
    if (!Number.isFinite(days)) {
      out.innerHTML = '<div class="warn">请选择有效的截止日期。</div>';
      return;
    }
    if (days < 0) {
      out.innerHTML = '<div class="warn">该日期已过，请选择今天或之后的日期。</div>';
      return;
    }
    if (days < 7) {
      out.innerHTML = '<div class="plan-head"><strong>' + days + '</strong><span>天 · 截止日期 ' + esc(dateStr) + '</span></div>' +
        '<div class="warn">赛前清单：核对文件版本和提交时间，保留回执。如需答辩，按通知规定的时长演练。</div>';
      return;
    }
    var sets, weights;
    if (weeks >= 24) {
      weights = [8, 8, 6, weeks - 22];
      sets = [
        ["确认问题是否反复出现", ["围绕一类对象开展初步观察或访谈", "记下问题发生的时间、地点和具体困难", "请当事人说明问题造成了什么影响"]],
        ["确定衡量效果的指标", ["选定一类研究对象", "用耗时、错误次数等指标衡量改善程度", "找 3 个反例，看问题是否成立"]],
        ["核对研究证据", ["选择合适的对照组或参照材料", "整理原始记录与来源", "写清与最近似作品的差异"]],
        ["定稿与答辩演练", ["按校赛模板整理全文", "准备 5 个评委可能追问的问题", "核对材料清单与截止时间"]]
      ];
    } else if (weeks >= 12) {
      weights = [3, 4, 3, 2];
      sets = [
        ["确定研究问题", ["从 2–3 个方向中只留一个", "找到能给你材料的人", "确认本周能拿到第一批证据"]],
        ["收集证据", ["先试做一轮小样本调查或测试", "做一次对照或复现", "记录失败与反例"]],
        ["成稿", ["按“问题—做法—证据—差异”写", "每个数字回查来源", "删掉没有证据的形容词"]],
        ["演练", ["按校赛规定的时长试讲", "用一张图展示关键数据", "按评委问题清单自查"]]
      ];
    } else if (weeks >= 4) {
      weights = [1, 3, 2, 2];
      sets = [
        ["缩小研究范围", ["只保留一个方向", "列出已有与缺的证据", "今天联系第一个受访者"]],
        ["补关键证据", ["优先核对与核心问题相关的样本", "优先补能推翻假设的证据", "同步记录过程"]],
        ["撰写初稿", ["先写清问题与做法", "再补数据与差异", "控制篇幅，不堆背景"]],
        ["演练", ["模拟答辩一次", "准备 3 个追问", "核对提交材料"]]
      ];
    } else {
      weights = [1, 1, 1, 1];
      sets = [
        ["只留一个方向", ["暂不增加新的研究问题", "确认手头最好的证据", "向老师简述研究问题并听取反馈"]],
        ["补充关键证据", ["做一个最小对照或复现", "把数据整理成一张表", "删掉无法核实的说法"]],
        ["定稿", ["按模板检查全文", "检查来源与数字", "预留检查和上传时间"]],
        ["赛前", ["按答辩时限完整试讲一次", "准备最可能被问的 3 个问题", "确认场地与材料"]]
      ];
    }
    // Reserve one day per stage, then split the remaining days by the suggested weights.
    var totalWeight = weights.reduce(function (sum, weight) { return sum + weight; }, 0);
    var weightedDays = days + 1 - sets.length;
    var cumulativeWeight = 0;
    var start = 0;
    var phases = sets.map(function (stage, index) {
      cumulativeWeight += weights[index];
      var end = index + 1 + Math.floor(weightedDays * cumulativeWeight / totalWeight);
      var d1 = addDays(today, start);
      var d2 = addDays(today, end - 1);
      start = end;
      return '<div class="phase"><time>' + fmt(d1) + " – " + fmt(d2) + "</time><h4>" + stage[0] + "</h4><ul>" +
        stage[1].map(function (action) { return "<li>" + action + "</li>"; }).join("") + "</ul></div>";
    }).join("");
    out.innerHTML = '<div class="plan-head"><strong>' + days + "</strong><span>天 · 截止日期 " + esc(dateStr) + "</span></div>" +
      '<div class="phases">' + phases + "</div>" +
      (weeks < 4 ? '<div class="warn">距离截止日期不足 4 周。建议集中回答一个问题，核对关键证据，留出时间修改全文和演练答辩。</div>' : "");
  }

  /* ---------- events ---------- */
  function bind() {
    var q = $("#q");
    q.addEventListener("run-search",trigger);
    var deb = null;
    function trigger() {
      if ($("#search").hidden) return;
      clearTimeout(deb);
      state.q = q.value.trim();
      state.province = $("#province").value;
      state.school = $("#school").value.trim();
      desk.searchChanged();
      loadAwards();
    }
    $("#searchBtn").addEventListener("click", trigger);
    $("#province").addEventListener("change", trigger);
    [q, $("#school")].forEach(function (field) {
      field.addEventListener("keydown", function (e) {
        if (e.key === "Enter" && !e.isComposing) trigger();
      });
      field.addEventListener("input", function () {
        clearTimeout(deb);
        deb = setTimeout(trigger, 300);
      });
    });

    ["year", "award"].forEach(function (field) {
      var buttons = $$("#" + field + "Chips .chip");
      buttons.forEach(function (button) {
        button.addEventListener("click", function () {
          buttons.forEach(function (peer) {
            peer.classList.toggle("on", peer === button);
            peer.setAttribute("aria-pressed", String(peer === button));
          });
          state[field] = button.dataset[field];
          trigger();
        });
      });
    });

    $("#results").addEventListener("click", function (e) {
      var suggestion = e.target.closest("[data-suggest]");
      if (suggestion) { q.value = suggestion.dataset.suggest; q.focus(); trigger(); return; }
      if (e.target.closest("[data-retry]")) { $("#searchBtn").focus(); trigger(); return; }
      var button = e.target.closest(".result-open");
      if (!button) return;
      var item = state.results[Number(button.dataset.idx)];
      if (item) openDrawer(item, button);
    });
    $("#more").addEventListener("click", function () {
      state.limit += 20; renderResults();
    });

    var dialog = $("#drawer");
    $("#drawerClose").addEventListener("click", function () { dialog.close(); });
    dialog.addEventListener("close", restoreDrawerFocus);
    dialog.addEventListener("click", function (e) {
      if (e.target !== dialog) return;
      var bounds = dialog.getBoundingClientRect();
      if (e.clientX < bounds.left || e.clientX > bounds.right) dialog.close();
    });

    var form = $("#cardForm");
    form.addEventListener("input", renderCard);
    form.addEventListener("submit", function (e) { e.preventDefault(); });
    form.addEventListener("reset", function (e) {
      if (Object.values(readCard()).some(Boolean) && !window.confirm("清空当前选题卡？")) {
        e.preventDefault();
        return;
      }
      setTimeout(function () { renderCard(); toast("已清空"); }, 0);
    });
    $("#copyCard").addEventListener("click", function () {
      var text = cardMarkdown();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { toast("已复制 Markdown"); },
          function () { fallbackCopy(text); });
      } else { fallbackCopy(text); }
    });
    $("#downloadCard").addEventListener("click", function () {
      var blob = new Blob([cardMarkdown()], { type: "text/markdown;charset=utf-8" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = (readCard().name || "选题卡") + ".md";
      a.click();
      URL.revokeObjectURL(a.href);
      toast("已下载");
    });

    $("#planBtn").addEventListener("click", function () {
      var v = $("#raceDate").value;
      if (!v) { toast("请先选择截止日期"); return; }
      plan(v);
    });

    if ("IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } });
      }, { threshold: .12 });
      $$(".section-head, .principle, .search-panel, .card-layout, .timeline-panel, .method-grid").forEach(function (el) {
        el.classList.add("reveal"); io.observe(el);
      });
      setTimeout(function () {
        $$(".reveal").forEach(function (el) { el.classList.add("in"); });
      }, 1200);
    }
  }

  function fallbackCopy(text) {
    var ta = document.createElement("textarea");
    ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    try {
      toast(document.execCommand("copy") ? "已复制 Markdown" : "复制失败，可下载 .md 文件");
    } catch (e) { toast("复制失败，可下载 .md 文件"); }
    $("#copyCard").focus({ preventScroll: true });
    document.body.removeChild(ta);
  }

  /* ---------- init ---------- */
  const desk = createWorkspace({ $, $$, esc, norm, state, toast, openDrawer, buildPool, readCard, renderCard, loadCard, plan, CARD_KEY, FIELDS });
  bind();
  loadCard();
  renderCard();
  renderIdle();
  desk.start();
  var params = new URLSearchParams(location.search);
  var date = params.get("date");
  if (date) {
    $("#raceDate").value = date;
    if ($("#raceDate").value) plan($("#raceDate").value);
  }
})();
