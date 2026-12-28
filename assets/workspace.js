function createWorkspace(api) {
  'use strict';
  const { $, $$, esc, norm, toast, state, openDrawer, readCard, renderCard, plan, CARD_KEY, FIELDS } = api;
  const read = (name, fallback) => {
    try { return JSON.parse(localStorage.getItem('cup.' + name)) ?? fallback; }
    catch { return fallback; }
  };
  function save(name,value) {
    try { localStorage.setItem('cup.'+name, JSON.stringify(value)); }
    catch { toast('本机存储空间不足，请先导出项目'); }
  }
  const count = n => n.toLocaleString('zh-CN');
  const btn = (name,action,value='') => `<button type="button" data-do="${action}" data-value="${esc(value)}">${esc(name)}</button>`;
  const block = (title,html) => `<article class="panel"><h3>${esc(title)}</h3>${html}</article>`;
  const link = (name,url) => `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(name)}</a>`;
  const field = (id,label,placeholder='',value='') => `<label>${label}<input id="${id}" placeholder="${esc(placeholder)}" value="${esc(value)}" maxlength="150"></label>`;
  const select = (id,label,values) => `<label>${label}<select id="${id}">${values.map(v=>`<option>${esc(v)}</option>`).join('')}</select></label>`;
  const groupBy = (arr,get) => {
    const counts=new Map();
    for(const row of arr) {
      const name=get(row);
      if(name) counts.set(name,(counts.get(name)||0)+1);
    }
    return [...counts].sort((a,b)=>b[1]-a[1]);
  };
  const caption = it=>[it.year,it.school,it.award].filter(Boolean).join(' · ');
  const route = ()=>location.hash.slice(1)||'home';
  const canonical = value=>schoolAliases[norm(value)] || value.trim();
  const cases=new Map();
  const tags = themes.map(t=>new RegExp(t[1],'i'));
  const methods = ['问卷','访谈','实地','文本分析','机器学习','实验','调研','仿真'];
  const filters={
    level:['层级','国赛','省赛'],cup:['赛事','大挑','小挑','专项赛'],
    track:['类别 / 赛道','哲学社会科学','自然科学','科技发明','科技创新','乡村振兴','社会治理','生态','文化创意','人工智能','揭榜挂帅'],
    kind:['资料类型','深度案例','案例笔记','名单记录'],
    topic:['学科 / 主题',...themes.map(t=>t[0])],research:['方法线索',...methods],
    access:['可用资源','公开资料','校园或社区','企业','实验室'],ability:['起步门槛','新生可试','数据分析','工程实践']
  };
  const selected=id=>$('#'+id).selectedIndex ? $('#'+id).value : '';
  const params=()=>new URLSearchParams(location.search);
  let sharedId=params().get('case');
  let active;
  const loads=new Map();
  function script(path){
    if(!loads.has(path)) loads.set(path,new Promise((resolve,reject)=>{
      const node=document.createElement('script');
      node.onload=resolve;
      node.onerror=()=>{loads.delete(path);node.remove();reject(Error(path));};
      node.src=path;document.head.append(node);
    }));
    return loads.get(path);
  }
  async function records(all=false) {
    const year=all?'all':state.year,region=all?'':state.province,level=all?'':selected('level');
    const ids=new Set();
    if(!all && criteria.school && catalog.schoolParts){
      for(const [school,parts] of Object.entries(catalog.schoolParts)){
        if(norm(school).includes(criteria.school))parts.forEach(i=>ids.add(i));
      }
    }
    const chunks=catalog.chunks.filter((part,i)=>
      (all||!criteria.school||!catalog.schoolParts||ids.has(i)) &&
      (year==='all'||part.id.startsWith(year+'-')) && (!region||part.regions.includes(region)) &&
      (!level||part.id.includes(level==='国赛'?'national':'regional')));
    try {
      await Promise.all([script('data/sources.js?v=20261228'),...chunks.map(part=>script(`data/parts/${part.id}.js?v=${part.hash}`))]);
      if(chunks.some(part=>!window.parts[part.id]))throw Error('缺少名单');
      return chunks.flatMap(part=>window.parts[part.id]);
    } catch {return null;}
  }
  function identify(it){
    if(it.id)return it.id;
    const key=[it.year,it.award,it.school,it.title,it.category,it.data.distinctEntry?it.data.entryNo:''].join('|');
    let h=2166136261,j=5381;
    for(let i=0;i<key.length;i++){
      h=Math.imul(h^key.charCodeAt(i),16777619);
      j=Math.imul(j,33)^key.charCodeAt(i);
    }
    it.id=(h>>>0).toString(36)+'-'+(j>>>0).toString(36);
    return it.id;
  }
  function index(pool) {
    cases.clear();
    for(const it of pool)cases.set(identify(it),it);
  }
  function traits(it){
    const text=[it.title,it.intro,it.category].join(' ');
    const engineering=/装备|机器人|传感|发明|材料|制备|装置|仪器/.test(text);
    const data=/模型|数据|算法|识别|智能|分析/.test(text);
    return {
      text, topic:themes.find((t,i)=>tags[i].test(text)),
      method:methods.filter(m=>text.includes(m)).join('、'),
      access:engineering?'实验室':/产业|企业|商户|供应链/.test(text)?'企业':/学生|社区|调研|访谈|校园/.test(text)?'校园或社区':'公开资料',
      ability:engineering?'工程实践':data?'数据分析':'新生可试'
    };
  }
  let criteria={};
  function accept(it){
    const f=criteria;
    if(f.school && !norm(it.school+' '+(it.raw||'')).includes(f.school))return false;
    if(f.kind && it.type!==f.kind)return false;
    if(f.level && (it.type==='note'||(it.province?'省赛':'国赛')!==f.level))return false;
    const event=it.data.e||it.data.event||(it.type==='case'?'大挑主体赛':it.raw||'');
    const special=/专项|揭榜|邀请赛|创新挑战赛/.test(event+' '+it.category);
    if(f.cup && (f.cup==='专项赛'?!special:special||!event.includes(f.cup)))return false;
    if(f.track && !it.category.includes(f.track))return false;
    if(f.topic||f.research||f.access||f.ability) {
      const t=traits(it);
      if(f.topic&&!tags[themes.findIndex(x=>x[0]===f.topic)].test(t.text))return false;
      if(f.research&&!t.text.includes(f.research))return false;
      if(f.access&&t.access!==f.access||f.ability&&t.ability!==f.ability)return false;
    }
    return true;
  }
  function searchChanged(){
    const query=new URLSearchParams();
    if(schoolAliases[norm(state.q)] && !state.school){
      state.school=canonical(state.q);
      $('#school').value=state.school;state.q='';$('#q').value='';
    }
    const options=[state.year,state.award,state.province,state.school,...Object.keys(filters).map(k=>selected(k))].filter(v=>v&&v!=='all');
    $('#filterToggle').textContent=options.length?'筛选 · '+options.join(' / '):'按年份、奖次、赛区或学校筛选';
    const data={q:state.q,school:state.school,year:state.year,award:state.award,province:state.province};
    for(const k of Object.keys(filters))data[k]=selected(k);
    for(const [k,v] of Object.entries(data))if(v&&v!=='all')query.set(k,v);
    criteria={...data,school:norm(canonical(data.school)),kind:{深度案例:'case',案例笔记:'note',名单记录:'title'}[data.kind]};
    if(sharedId)query.set('case',sharedId);
    const aliases=schoolAliases[norm($('#school').value)];
    $('#school').title=aliases||'输入学校名称或简称';
    $('#moreFilters summary').textContent='更多筛选 · '+(Object.keys(filters).map(selected).filter(Boolean).join(' / ')||'赛事、类别、资源和方法');
    history.replaceState(null,'',location.pathname+(query.size?'?'+query:'')+'#search');
    if(query.size&&!sharedId)save('history',[query.toString(),...read('history',[]).filter(s=>s!==query.toString())].slice(0,12));
  }
  function search(query={}){
    const get=k=>query[k]||'';
    for(const k of ['school','q','province'])$('#'+k).value=get(k);
    for(const k of Object.keys(filters)){
      const pos=filters[k].indexOf(get(k));
      $('#'+k).selectedIndex=Math.max(pos,0);
    }
    for(const k of ['year','award']){
      state[k]=get(k)||'all';
      $$('#'+k+'Chips button').forEach(b=>{
        const on=b.dataset[k]===state[k];
        b.classList.toggle('on',on);b.setAttribute('aria-pressed',on);
      });
    }
    if(route()!=='search'){history.pushState(null,'','#search');showPage();}
    $('#q').dispatchEvent(new Event('run-search'));
  }
  function update(hits){
    const p=state.province;
    const row=catalog.coverage[p];
    let note=p? p+' · '+(row?row.map((v,i)=>state.year==='all'||+state.year===2022+i?(2022+i)+' '+v:'').filter(Boolean).join(' / '):''):'';
    if(p&&(state.year==='all'||state.year==='2026'))note+=' · 2026 收录范围见出处';
    if(state.school)note+='　学校匹配 · '+canonical(state.school);
    $('#coverage').textContent=note;
    $('#compareLink').textContent='案例对比（'+read('compare',[]).length+'）';
    if(!hits.length && sharedId&&!state.awardsFailed){sharedId=null;$('#coverage').textContent+=' 未定位该项目，请重新检索。';}
  }
  function openShared(){
    if(!sharedId||state.awardsFailed)return false;
    const target=cases.get(sharedId);
    sharedId=null;
    if(target){openDrawer(target);return true;}
    return false;
  }
  function snapshot(it){
    const t=traits(it);
    return {id:identify(it),title:it.title,school:it.school,year:it.year,award:it.award,category:it.category,method:t.method,access:t.access,ability:t.ability,topic:t.topic?.[0],intro:it.intro?.slice(0,180),url:it.data.url1||it.sources?.[0]?.url||it.data.u};
  }
  function sharedUrl(it){
    const u=new URL(location.pathname,location.href);
    u.searchParams.set('year',it.year);
    u.searchParams.set('case',it.id);
    u.hash='search';return u.href;
  }
  function list(items,remove=''){
    return items.map(it=>`<div class="saved"><a href="${esc(sharedUrl(it))}">${esc(it.title)}</a><small>${esc(caption(it))}</small>${remove?btn('移除',remove,it.id):''}</div>`).join('')||'<p>暂无作品。你可以到案例库查看作品详情并收藏。</p>';
  }
  function extend(it,d){
    active=it;
    const t=traits(it);
    const ref=read('favorites',[]).some(x=>x.id===it.id);
    const cmp=read('compare',[]).some(x=>x.id===it.id);
    d.insertAdjacentHTML('afterbegin',`<div class="tools detail-tools">${btn(ref?'取消收藏':'收藏','favorite')}${btn(cmp?'移出对比':'加入对比','compare')}${btn('引用到选题卡','cite')}${btn('找相似作品','related')}${btn('复制链接','share')}${btn('保存长图','image')}</div>`);
    const specific=it.title.includes('婴地制宜')?'<p>上外团队实地调研上海 108 处公共场所，结合问卷与访谈分析设施管理。<a href="https://sirpa.shisu.edu.cn/b0/61/c4505a176225/page.htm" target="_blank" rel="noopener">团队复盘</a></p>':'';
    const attempt=t.topic?.[4]||'从题名里选一个可测量的指标，先拿两组样本比较。';
    if(it.type==='case'){
      const c=it.data;
      const anchor=[c.innovation,c.application,c.intro].find(x=>x&&!x.startsWith('未找到'));
      const figures=(c.intro+' '+c.application).match(/\d+(?:\.\d+)?\s*(?:万|亿|%|％|人|例|个|项|家|所|种|处|次|kg|篇|台|份|市)/g)||[];
      const evidence=figures.length?'核对材料中“'+figures.slice(0,3).join('、')+'”分别指样本、性能还是应用范围。':'找到一个能独立复测的指标，标明时间、单位与对照。';
      const prompt=anchor?'围绕“'+anchor.split(/[。；]/)[0].slice(0,70)+'”，哪些原始材料能直接支持这个判断？':'哪些结论可以由原件直接支持？';
      d.insertAdjacentHTML('beforeend',block('精读练习 · 找证据',esc(prompt)+'<p>'+esc(evidence)+'</p>'));
    }
    const difficulty={'工程实践':'固定测试条件，记录对照设备、指标和失效环境。','数据分析':'确认数据授权、样本来源和独立测试集，先建立一条简单基线。','新生可试':'先确认对象能接触，再找一个与预期不同的反例。'};
    d.insertAdjacentHTML('beforeend',specific+block('选题拆解 · 参考建议',`<p>${esc(t.topic?.[0]||'跨学科')} · ${t.ability} · 可尝试利用${t.access}</p><p>${esc(t.method?'材料中出现的线索：'+t.method:'研究方法待核对原文。')}</p><p>${difficulty[t.ability]}</p><p>延伸练习 · ${esc(attempt)}</p><small>标签来自题名和简介推断，研究过程以原报道为准。</small>`));
  }


  let corpus;
  async function library(){
    if(corpus)return corpus;
    const rows=await records(true);
    if(!rows)throw Error('名单加载失败，请检查网络后重试。');
    corpus=rows.map(a=>({title:a.t,year:a.y,school:a.s,award:a.p,category:[a.main?'大挑主体赛':a.y===2024&&a.e==='主体赛'?'小挑主体赛':a.e,a.track].filter(Boolean).join(' · '),data:a}));
    return corpus;
  }
  function nearest(text,items,n=5){
    const s=norm(text).replace(/基于|研究|系统|设计|应用|平台|一种|[\p{P}\p{S}]/gu,'').slice(0,100);
    const q=[...new Set(Array.from(s.slice(1),(_,i)=>s.slice(i,i+2)))];
    const ignore=/^(帮助|大学|学生|问题|如何|能否|一个|进行|校园|哪些|容易|通过|影响|使用|服务|我国|分析|提升|发展|建设|现状|实践|创新|优化|调研|调查|对照|用户|设计|实现|技术|可以|是否|不同|改进|以及|方案|中的|下的|对于|探索|策略|路径|背景)$/;
    const words=q.filter(w=>!ignore.test(w));
    const key=s.match(/双语|多语|非遗|养老|无障碍|作业|农产品|传感器|促销|就诊|检索|翻译|人工智能|直播/g)||[];
    const seenTitles=new Set();
    const matches=[];
    for(const it of items){
      if(active?.title===text&&it.title===text)continue;
      const common=(words.length?words:q).filter(word=>it.title.includes(word));
      if(!common.length)continue;
      const anchors=key.filter(w=>it.title.includes(w));
      if(key.length&&!anchors.length&&common.length<2)continue;
      const identity=it.school+norm(it.title).replace(/[\p{P}\p{S}]/gu,'').replace(/一一/g,'');
      if(seenTitles.has(identity))continue;
      seenTitles.add(identity);
      const score=(common.length+anchors.length*3+(it.title.includes(s)?8:0))/Math.pow(Math.max(16,it.title.length),0.22);
      if(matches.length===n&&score<=matches[n-1].score)continue;
      matches.push({it,score,common});
      matches.sort((a,b)=>b.score-a.score);
      matches.length=Math.min(n,matches.length);
    }
    const seen=new Set();
    return matches.filter(({it})=>{identify(it);if(seen.has(it.id))return false;seen.add(it.id);return true;});
  }
  function relatedLinks(rows){
    return rows.map(({it,common})=>`<div class="saved"><a href="${esc(sharedUrl(it))}">${esc(it.title)}</a><small>${esc(caption(it))} · 标题匹配词 · ${esc(common.slice(0,5).join(' / '))}</small></div>`).join('')||'<p>库中暂未找到相近题名。可以缩短关键词再试。</p>';
  }
  function configureIdeas(){
    const profile=read('profile',{});
    const inputs=[['uni','学校','上海外国语大学'],['grade','年级','大一'],['major','专业（可填多个）','如：阿拉伯语 + 国际经济与贸易'],['interest','研究兴趣','人工智能、国际传播'],['skills','已有技能','Python、英语'],['available','可接触的资源','留学生、校园社团'],['team','团队情况','目前独自准备'],['time','可用时间','三个月']];
    $('#ideasBody').innerHTML=`<div class="tools"><a href="#similar">查找相似选题</a><a href="#card">写选题卡</a><a href="#timeline">安排赛程</a></div><p>优先填写想研究的具体问题。跨专业可用“+”连接，例如“法学 + 计算机”。只填一项也可以试试。</p><div class="fields">${[3,2,5].map(i=>field(...inputs[i],profile[inputs[i][0]])).join('')}</div><details class="optional"><summary>补充技能、团队和时间等信息（选填）</summary><div class="fields">${[4,6,7,0,1].map(i=>field(...inputs[i],profile[inputs[i][0]])).join('')}</div></details><div class="tools">${btn('推荐三个方向','recommend')}${btn('试用新生示例','example')}</div><div id="ideasOut" aria-live="polite"></div>`;
    $('#ideasBody').oninput=()=>$('#ideasOut').replaceChildren();
    $('#similarBody').innerHTML=`<p>输入题目或研究问题，查找 2022–2026 年标题中用词或主题相近的作品。结果仅供参考，不能据此判断原创性。</p>${field('ideaTitle','题目或问题','例如：老年人线上就医预约困难')}${btn('查相似作品','check')}<div id="similarOut" aria-live="polite"></div>`;
  }
  let ideas=[];
  async function recommend(narrow=''){
    const profile=Object.fromEntries($$('#ideasBody input').map(el=>[el.id,el.value.trim()]));
    if(!profile.interest&&!profile.major&&!profile.available){$('#ideasOut').textContent='请填写研究兴趣、专业或可用资源，也可以点击「试用新生示例」。';return;}
    save('profile',profile);
    const el=$('#ideasOut');
    el.textContent='正在匹配往届作品…';
    let items;
    try{items=await library();}catch{el.textContent='往届名单暂时无法加载。请检查网络后重新推荐。';return;}
    if(!el.textContent||!el.isConnected)return;
    const {proposals,facetsFound,total,selected}=topicEngine.build({...profile,narrow},items);
    const more=facetsFound.map(([term])=>btn(term,'narrow',term)).join('');
    const header=more?'<div class="refine"><b>从相近作品中再选一个关键词</b><div class="tools">'+(narrow?btn('取消限定','narrow',''): '')+more+'</div><small>'+esc(narrow?'已限定「'+narrow+'」，匹配 '+selected+' 条标题。':'关键词来自匹配度较高的往届标题，点击后重新选题。')+'</small></div>':'';
    ideas=proposals.map(x=>x.idea);
    const hint=!total?'没有直接相关的标题，请尝试更短的关键词。':selected<6?'相近作品较少，只列出有匹配依据的案例。':'';
    const plan=/独自|一个人|未组队|大一|新生/.test(profile.team+profile.grade)?'先选一个方向，独立试做一小步。':profile.team?'建议分工整理材料和交叉核对。':'';
    const resources=profile.available?'可先检查手头的「'+profile.available+'」能否提供下列证据。':'先确认能否取得资料，再决定是否立项。';
    el.innerHTML=header+'<p>'+esc(hint+(profile.time?'可用时间：'+profile.time+'。':'')+plan+resources)+'案例按标题匹配，引用前请核对原文。</p>'+proposals.map(({idea,label,refs,cross},i)=>{
      const links=refs.map(r=>{
        identify(r.it);
        const type=!r.primary.length?'关联词匹配':r.direct.filter(g=>g.kind==='major'||g.kind==='interest').length>1?'多项匹配':'部分匹配';
        return '<div class="saved"><a href="'+esc(sharedUrl(r.it))+'">'+esc(r.it.title)+'</a><small>'+esc(caption(r.it))+'</small><small>'+type+' · '+esc(r.hits.filter(t=>!r.hits.some(u=>u!==t&&u.includes(t))).slice(0,6).join(' / '))+'</small></div>';
      }).join('');
      return block(idea.name,`<small>${esc([cross,label].filter(Boolean).join(' · '))}</small><p><b>研究对象</b>　${esc(idea.who)}</p><p><b>本周试做</b>　${esc(idea.step)}。</p><p>${esc(idea.evidence)}</p><div class="tools">${btn('用这个方向写选题卡','use',i)}</div>${links||'<small>暂无更多相近作品。</small>'}`);
    }).join('');
  }
  function fillCard(values){
    FIELDS.forEach(k=>{$('#cardForm [name="'+k+'"]').value=values[k]||'';});
    renderCard();$('#feedback').innerHTML='';location.hash='card';
  }
  function review(){
    const card=readCard();
    const checks=[['who','明确对象和场景'],['task','补充可观察的任务'],['evidence','写下能取得的原始证据'],['precedent','加入一项往届参考'],['difference','说明与前作不同的变量'],['step','拆出一周内可交付的成果'],['signal','写出继续或转向的判断条件']];
    const missing=checks.filter(([k])=>card[k].length<4);
    const topic=traits({title:card.name,intro:card.task}).topic;
    $('#feedback').innerHTML=block('立项自查 · '+(7-missing.length)+'/7 项已填写',`<p>${esc(missing.map(x=>x[1]).join('、')||'七项均达到填写长度，请继续核对原始证据和引用来源。')}</p>
      <p>自查只统计填写了至少 4 个字符的栏目，不评价研究质量。</p><p>模拟评委追问</p><ol><li>为什么选择${esc(card.who||'这个群体')}？哪些人可能没有被纳入样本？</li><li>${esc(card.evidence||'你的材料')}能排除哪一种其他解释？</li><li>与${esc((card.precedent||'已有作品').slice(0,40))}相比，怎样用同一指标验证差异？</li></ol>
      ${field('answer','试答其中一题','用证据和局限组织回答')}${btn('检查回答要点','answer')}<div id="answerOut"></div>
      <p>${esc(topic?.[4]||'什么结果会让你改变原来的判断？')}</p>${btn('对照相近案例','checkCard')}${btn('生成模拟追问','ai')}<div id="aiOut"></div>`);
    $('#feedback').scrollIntoView({block:'center'});
  }
  async function predict(text){
    await script('data/model.js');
    const {labels,totals,size,words,n}=window.cupModel;
    const scores=labels.map(()=>0);
    const source=text.toLowerCase().replace(/[^\p{L}]/gu,'');
    const signals=new Set();
    for(let i=1;i<source.length;i++){
      const key=source.slice(i-1,i+1);
      if(!Object.hasOwn(words,key)||signals.has(key))continue;
      signals.add(key);
      scores.forEach((score,j)=>scores[j]+=Math.log((words[key][j]+1)/(totals[j]+size)));
    }
    if(signals.size<2)return '<p>可识别的题名线索较少，请补充具体场景和方法。</p>';
    const best=scores.indexOf(Math.max(...scores));
    const questions=[
      '缺席调查的人会不会有不同体验？请说明取样渠道，并举一个反例。',
      '与现有设备在相同工况下比较，哪项指标能复测？哪种环境会失效？',
      '哪一个变量最可能干扰结论？请交代对照组与重复实验的误差。',
      '谁承担运输、损耗和组织成本？请展示受益方能长期参与的证据。',
      '从样机到交付，最难控制的成本是什么？用一份试用记录说明。',
      '服务对象、决策人和付款人是否一致？怎样验证一次真实使用？',
      '如何核实素材权属，并区分一次性传播和持续消费？',
      '如何设定减排基线？请说明边界、单位及全周期新增消耗。'
    ];
    return block('按题目匹配的追问 · '+labels[best],'<p>'+questions[best]+'</p><small>模型使用 '+count(n)+' 个已标注类别的往届作品标题训练，仅用于选择模拟追问。实际申报类别以当届通知为准。</small>');
  }
  async function aiReview(){
    const out=$('#aiOut');
    const c=readCard();
    if(!c.name&&!c.task){out.textContent='先填写题目或任务。';return;}
    const peers=nearest([c.name,c.task,c.who].join(' '),window.CASES.map(data=>({data,title:data.name,category:[data.event,data.category].filter(Boolean).join(' · '),school:data.school,award:data.award,year:data.year})),3);
    out.innerHTML=await predict(c.name+" "+c.task+" "+c.who)+relatedLinks(peers);
    const args={expectedInputs:[{type:'text',languages:['zh']}],expectedOutputs:[{type:'text',languages:['zh']}]};
    let session;
    try{
      if(!window.LanguageModel||await window.LanguageModel.availability(args)!=='available')throw Error();
      session=await window.LanguageModel.create(args);
      const reply=await session.prompt('用中文模拟大学生创新竞赛评审。仅依据以下学生自述，指出两处证据缺口和一个追问，限200字，不预测奖项。'+JSON.stringify(c));
      out.insertAdjacentHTML('afterbegin','<p>本机 AI 试评 · '+esc(reply)+'</p>');
    }catch{
      out.insertAdjacentHTML('afterbegin','<p>当前浏览器未启用本机 AI。以下追问按题目类别匹配，可结合相近作品练习作答。</p>');
    }finally{session?.destroy();}
  }


  function chart(title,rows){
    const max=Math.max(1,...rows.map(x=>x[1]));
    return block(title,rows.map(([k,n])=>`<div class="bar"><span>${esc(k)}</span><meter min="0" max="${max}" value="${n}"></meter><b>${count(n)}</b></div>`).join('')||'暂无对应记录');
  }
  async function insights(school=''){
    const el=$(school?'#campusOut':'#charts');
    el.textContent='正在汇总记录…';
    const rows=await library();
    const zone=school?'':$('#zone').value;
    const subset=rows.filter(x=>(!school||x.school===school)&&(!zone||x.data.r===zone&&(x.data.regional||/省赛|市赛|选拔赛|自治区/.test(x.data.e))));
    const q=school?'智能':$('#trend').value.trim()||'智能';
    const trend=[2022,2023,2024,2025,2026].map(y=>[String(y),subset.filter(x=>x.year===y&&x.title.includes(q)).length]);
    const hot=themes.map(([name],i)=>[name,subset.filter(x=>tags[i].test(x.title)).length]).sort((a,b)=>b[1]-a[1]);
    const sub=school?`<p>${esc(school)} · ${btn('查看该校作品','school',school)}</p>`:'';
    el.innerHTML=sub+`<p>当前范围内共有 ${count(subset.length)} 条名单记录，同一作品可能有多条记录。年份按收录时的归档统计，一件作品可匹配多个主题。各地资料完整度不同，不能据此比较获奖率。</p><div class="grid2">${chart('年份分布',groupBy(subset,x=>x.year).sort())}${chart('奖级分布',groupBy(subset,x=>x.award).slice(0,12))}${chart('题名主题',hot)}${chart('「'+q+'」历年标题匹配数',trend)}</div>`;
    if(school){
      const t=themes.find(t=>t[0]===hot.find(x=>x[1])?.[0]);
      el.innerHTML+=block('收录作品与选题练习',`<p>${esc(t?.[4]||'从本校公开调研案例中选择一种可复现的方法。')}</p>${list(subset.sort((a,b)=>Number(/特等|金奖/.test(b.award))-Number(/特等|金奖/.test(a.award))).slice(0,5).map(snapshot))}`);
      if(school==='上海外国语大学')el.innerHTML+=block('上外参赛入口','<a href="#start">第二十届校赛预通知与附件</a> · '+link('学校通知公告','https://infadm.shisu.edu.cn/_s107/6353/list2.psp')+' · '+link('婴地制宜团队复盘','https://sirpa.shisu.edu.cn/b0/61/c4505a176225/page.htm')+'<p>可从校园双语导览、国际学生公共服务等场景起步，先比较不同语言版本的信息差异。</p>');
      el.innerHTML+=link('搜索该校历届校赛通知','https://www.bing.com/search?q='+encodeURIComponent(school+' 挑战杯 校赛 报名 校团委 site:edu.cn'));
    }else{
      el.innerHTML+=block('各奖项下的常见主题',groupBy(subset,x=>x.award).slice(0,8).map(([award])=>{
        const sample=subset.filter(x=>x.award===award);
        const top=tags.map((re,i)=>[themes[i][0],sample.filter(x=>re.test(x.title)).length]).sort((a,b)=>b[1]-a[1]).slice(0,3);
        return '<p>'+esc(award)+' · '+top.map(t=>t.join(' ')).join(' / ')+'</p>';
      }).join(''));
    }
  }
  function guide(){
    const progress=read('steps',[]).length;
    $('#startSteps').textContent=progress===9?'回顾九步备赛':progress?'继续备赛 '+progress+'/9':'开始九步备赛';
    const done=read('steps',[]);
    const templateByStep=[4,15,5,0,2,7,9,12,17];
    $('#lessons').innerHTML=block('大挑、小挑与专项赛','<p>大挑主体赛可从社会调查、自然科学论文、科技发明制作入手。团队人数和作品完成时间请查本校当届通知。按上外 2027 年校赛预通知，集体作品含负责人原则上不超过 8 人。</p><p>小挑围绕创业计划展开。先找真实用户试用，记录成本、反馈和交付凭据。查询历届案例时，2024 年按金、银、铜奖筛选，2026 年按特等奖和一至三等奖筛选。</p><p>专项赛先看具体榜题、交付物、知识产权和验收指标，单独记录报名日期。</p>')+'<h2>九步备赛路线</h2><p>已完成 '+done.length+' / 9 步。进度会保存在「我的项目」。</p>'+guideSteps.map(([name,body,task,q],i)=>`<details class="lesson"><summary>${i+1}. ${name} ${done.includes(i)?' · 已完成':''}</summary><p>${body}</p><p>本步任务：${task}</p><div class="tools">${btn('查相关案例','query',q)}<a download href="templates/${templateByStep[i]}.${forms[templateByStep[i]][1].includes('|')?'xlsx':'docx'}">${forms[templateByStep[i]][0]}</a>${btn(done.includes(i)?'重新打开':'完成这一步','step',i)}</div></details>`).join('')+block('看当届通知',link('全国赛事官网','https://www.tiaozhanbei.net/')+' · '+link('2025 大挑组委会通知','https://2025.tiaozhanbei.net/d49/article/676/')+' · '+link('2026 小挑通知','https://gaoxiao.tiaozhanbei.net/d1204/article/49690/')+' · '+link('2027 大挑承办高校','https://www.ecnu.edu.cn/info/1094/73626.htm'));
  }
  function resources(){
    $('#resourcesBody').innerHTML=block('获奖者怎么做',link('上外团队如何调研 108 处公共场所','https://sirpa.shisu.edu.cn/b0/61/c4505a176225/page.htm')+'<p>观察设施、记录使用路径，再用问卷与访谈解释问题。</p>'+link('冻极鲜 · 团队专访','https://jdx.gdipu.edu.cn/info/1085/4462.htm')+'<p>从水果保鲜问题起步，首单却来自海鲜企业。试着分别访谈需求提出者和实际付费人。</p><a href="#start">查看赛事通知与备赛路线</a>')+'<h3>18 份可编辑模板</h3><div class="grid2">'+forms.map(([name,body],i)=>{
      const excel=body.includes('|');
      return `<details class="lesson"><summary>${name}</summary><p>${esc(body).replaceAll('|',' · ')}</p><div class="tools">${btn('复制内容','template',i)}<a download href="templates/${i}.${excel?'xlsx':'docx'}">下载 ${excel?'Excel':'Word'}</a></div></details>`;
    }).join('')+'</div>';
  }
  function compare(){
    const selected=read('compare',[]);
    $('#compareBody').innerHTML='<p>最多同时对比 5 项。研究方法根据材料中的用词提取，所需资源和起步难度为本站建议。</p><div class="tools"><a href="#search">继续挑选</a><a href="#card">记录差异</a></div><div class="compareGrid">'+selected.map(it=>block(it.title,`<p>${esc(caption(it))}</p><p>${esc(it.category)}</p><p>${esc(it.intro||'暂无简介，请查看原始材料。')}</p><p>方法 · ${esc(it.method||'待核实')}</p><p>资源 · ${esc(it.access)}<br>门槛 · ${esc(it.ability)}</p><p>延伸练习 · ${esc(themes.find(t=>t[0]===it.topic)?.[4]||'比较不同对象的测量结果。')}</p><a href="${esc(sharedUrl(it))}">查看原件与详情</a> ${btn('移除','removeCompare',it.id)}`)).join('')+'</div>'+(selected.length?'':'打开一件作品，选择「加入对比」。');
  }
  function saveDraft(){
    const c=readCard();
    if(!Object.values(c).some(Boolean))return;
    const drafts=read('drafts',[]);
    if(!drafts.some(x=>JSON.stringify(c)===JSON.stringify(x)))save('drafts',[c,...drafts]);
    toast('已保存到我的项目');
  }
  function mine(){
    const historyList=read('history',[]).map(q=>`<p><a href="?${esc(q)}#search">${esc([...new URLSearchParams(q).values()].join(' · '))}</a></p>`).join('');
    const drafts=read('drafts',[]).map((c,i)=>`<div class="tools">${btn(c.name||c.who||'未命名选题','draft',i)}${btn('删除','deleteDraft',i)}</div>`).join('');
    const n=read('steps',[]).length;
    $('#mineBody').innerHTML=`<div class="tools"><a href="#card">当前选题卡</a><a href="#compare">案例对比</a><a href="#timeline">备赛计划</a><a href="#resources">资源中心</a><a href="#insights">数据洞察</a></div>`+
      block('备赛进度 · '+n+'/9',`<progress value="${n}" max="9"></progress><p>计划截止日期 · ${esc(read('deadline','尚未填写'))}</p>${btn(n===9?'回顾备赛步骤':'继续下一步','resume')}`)+
      block('保存的选题',drafts||'在选题卡中选择「另存为项目」，可以保存多个版本。')+
      block('我的收藏',list(read('favorites',[]),'removeFavorite'))+
      block('最近检索',historyList+btn('清除历史','clearHistory'))+accountPanel();
  }
  async function copy(value){
    try{await navigator.clipboard.writeText(value);toast('已复制');}
    catch{window.prompt('请复制以下内容',value);}
  }
  function poster(title,lines){
    const canvas=document.createElement('canvas');
    const ctx=canvas.getContext('2d');
    const rows=[];
    for(const [i,paragraph] of [title,...lines].entries()){
      const size=i?33:48;
      ctx.font=`${size}px sans-serif`;
      let text='';
      for(const ch of paragraph){
        if(ctx.measureText(text+ch).width>930){rows.push([text,size]);text='';}
        text+=ch;
      }
      rows.push([text,size],['',14]);
    }
    canvas.width=1080;canvas.height=240+rows.reduce((n,r)=>n+r[1]*1.6,0);
    ctx.fillStyle='#fbf8f0';ctx.fillRect(0,0,1080,canvas.height);
    ctx.fillStyle='#bf4a2f';ctx.font='bold 38px sans-serif';ctx.fillText('挑杯指南',72,95);
    let y=125;
    for(const [line,size] of rows){y+=size*1.6;ctx.font=`${size}px sans-serif`;ctx.fillStyle='#1b2a32';ctx.fillText(line,72,y);}
    ctx.font='26px sans-serif';ctx.fillText('sprout1001.github.io/tiaobei-guide/',72,canvas.height-48);
    const a=document.createElement('a');a.href=canvas.toDataURL();a.download='挑杯指南.png';a.click();
  }


  const syncKeys=['steps','history','profile','deadline','drafts','favorites','compare'];
  const hex=bytes=>Array.from(bytes,v=>v.toString(16).padStart(2,'0')).join('');
  const utf=new TextEncoder();
  const digest=async value=>new Uint8Array(await crypto.subtle.digest('SHA-256',utf.encode(value)));
  const service='https://tiaobei-space.sprout13739274985.chatgpt.site/api';
  async function request(action,fields={}){
    const res=await fetch(service,{method:'POST',body:JSON.stringify({action,...fields}),credentials:'omit',signal:AbortSignal.timeout(15000)});
    if(res.status===409)throw Error('另一台设备已有更新，请先取回云端版本。');
    if(!res.ok)throw Error('同步服务暂不可用，请稍后再试。');
    return res.json();
  }
  function accountPanel(){
    return block('同步账户',`<p>首次使用请生成账户，妥善保存登录码，再点击「上传本机进度」。换设备后，输入同一登录码并点击「登录并取回」。同步需手动操作，数据在本机加密后上传。请勿分享登录码，遗失后无法找回。</p><label>私人登录码<input id="secret" type="password" autocomplete="off" maxlength="64" value="${esc(sessionStorage.getItem('cupKey')||'')}"></label><div class="tools">${btn('生成新账户','create')}${btn('复制登录码','copyKey')}${btn('上传本机进度','push')}${btn('登录并取回','pull')}${btn('退出账户','logout')}</div><p id="accountStatus" role="status"></p>`);
  }
  async function account(action){
    const input=$('#secret');
    const status=$('#accountStatus');
    if(action==='create'){
      if(input.value&&!confirm('请先保存原登录码。要切换到新账户吗？'))return;
      input.value=hex(crypto.getRandomValues(new Uint8Array(24)));
      sessionStorage.setItem('cupKey',input.value);
      status.textContent='已生成，请复制保存登录码，再上传本机进度。';return;
    }
    if(action==='logout'){
      sessionStorage.removeItem('cupKey');input.value='';status.textContent='已退出，本机仍保留项目。';return;
    }
    const secret=input.value.trim();
    if(!/^[0-9a-f]{48}$/.test(secret))throw Error('请生成或粘贴完整的私人登录码。');
    if(action==='copyKey')return copy(secret);
    const key=hex(await digest('account:'+secret));
    const cipher=await crypto.subtle.importKey('raw',await digest('encrypt:'+secret),'AES-GCM',false,['encrypt','decrypt']);
    const revKey='revision.'+key;
    status.textContent='同步中…';
    try{
      if(action==='push'){
        const data={card:readCard()};
        for(const k of syncKeys)data[k]=read(k,null);
        const iv=crypto.getRandomValues(new Uint8Array(12));
        const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv},cipher,utf.encode(JSON.stringify(data)));
        const payload=btoa(Array.from(new Uint8Array(encrypted),n=>String.fromCharCode(n)).join(''));
        if(payload.length>159900)throw Error('备份过大，请先整理历史版本。');
        const result=await request('push',{key,revision:read(revKey,0),payload:hex(iv)+payload});
        save(revKey,result.revision);
      }else{
        const result=await request('pull',{key});
        if(!result.payload)throw Error('未找到云端备份。请核对登录码，并确认已在原设备上传进度。');
        const iv=Uint8Array.from(result.payload.slice(0,24).match(/../g),v=>parseInt(v,16));
        const decrypted=await crypto.subtle.decrypt({name:'AES-GCM',iv},cipher,Uint8Array.from(atob(result.payload.slice(24)),c=>c.charCodeAt(0)));
        const data=JSON.parse(new TextDecoder().decode(decrypted));
        if(!confirm('用云端版本替换本机进度？当前选题卡会自动另存。')){status.textContent='已取消';return;}
        const current=readCard();
        for(const k of syncKeys)save(k,data[k]);
        if(Object.values(current).some(Boolean)&&JSON.stringify(current)!==JSON.stringify(data.card))saveDraft();
        FIELDS.forEach(k=>$('#cardForm [name="'+k+'"]').value=data.card[k]||'');
        renderCard();save(revKey,result.revision);
        $('#raceDate').value=read('deadline','');
        $('#planOut').innerHTML='';if($('#raceDate').value)plan($('#raceDate').value);
        guide();configureIdeas();mine();
      }
      sessionStorage.setItem('cupKey',secret);
      $('#secret').value=secret;
      $('#accountStatus').textContent=action==='push'?'已加密上传。':'已取回云端进度。';
    }catch(e){status.textContent=e.message;throw e;}
  }
  function reveal(node){
    if(node&&node.getClientRects().length)node.scrollIntoView({block:'start',behavior:'instant'});
  }
  function resumeStep(index){
    const lessons=$$('#lessons .lesson');
    const i=index??guideSteps.findIndex((_,k)=>!read('steps',[]).includes(k));
    const next=lessons[i];
    if(next){next.open=true;reveal(next);}else reveal($('#lessons h2'));
  }
  function showPage(){
    if(route()==='community')history.replaceState(null,'',location.pathname+'#home');
    let id=route();
    if(!$$('main > section').some(s=>s.id===id))id='home';
    $$('main > section').forEach(s=>s.hidden=s.id!==id);
    $$('.nav-links a,.mobile a').forEach(a=>a.classList.toggle('current',a.hash==='#'+id));
    $('#homeLinks').hidden=id!=='home';
    if(id==='mine')mine();
    if(id==='compare')compare();
    if(id==='insights'||id==='campus')insights(id==='campus'?canonical($('#college').value):'').catch(fail);
    if(id==='search'&&state.results.length){
      update(state.results);
      if(!location.search)searchChanged();
    }
    window.scrollTo({top:0,behavior:'instant'});
  }
  function fail(e){
    const note=/fetch|timeout|network|JSON/i.test(e.message)?'当前网络无法连接同步服务，请稍后重试。':e.message;
    toast(note);
  }
  async function action(b){
    const {do:act,value:v}=b.dataset;
    if(['create','logout','copyKey','push','pull'].includes(act))return account(act);
    if(act==='filter')return search({kind:v==='deep'?'深度案例':'案例笔记'});
    if(act==='school')return search({school:v});
    if(act==='query')return search({...Object.fromEntries(params()),q:v});
    if(act==='template')return copy(forms[v][1].replaceAll('|','\\t'));
    if(act==='resume'){location.hash='start';setTimeout(()=>resumeStep(),120);return;}
    if(act==='step'){
      const done=new Set(read('steps',[]));
      if(done.has(+v))done.delete(+v);else done.add(+v);
      save('steps',[...done]);guide();resumeStep(done.has(+v)?undefined:+v);return;
    }
    if(act==='share'){
      await copy(sharedUrl(active));
      b.textContent='已准备分享链接';
      return;
    }
    if(act==='image')return poster(active.title,[caption(active),active.category,active.intro||'在挑杯指南中搜索题名，查阅原始来源。']);
    if(act==='favorite'||act==='compare'){
      const k=act==='favorite'?'favorites':'compare';
      const items=read(k,[]);
      const has=items.some(x=>x.id===active.id);
      if(!has&&k==='compare'&&items.length>=5){b.textContent='已满五项';return;}
      save(k,has?items.filter(x=>x.id!==active.id):[snapshot(active),...items]);
      b.textContent=act==='favorite'?(has?'收藏':'取消收藏'):(has?'加入对比':'移出对比');
      update(state.results);return;
    }
    if(act==='removeCompare'||act==='removeFavorite'){
      const k=act==='removeCompare'?'compare':'favorites';
      save(k,read(k,[]).filter(x=>x.id!==v));compare();mine();return;
    }
    if(act==='takeTitle'){
      const c=readCard();
      if(c.name&&c.name!==$('#ideaTitle').value)saveDraft();
      c.name=$('#ideaTitle').value;
      fillCard(c);return;
    }
    if(act==='cite'){
      $('#drawer').close();
      const c=readCard();
      if(!c.precedent.includes(active.title))c.precedent=[c.precedent,active.title+'（'+caption(active)+'）'].filter(Boolean).join(' / ');
      fillCard(c);requestAnimationFrame(()=>reveal($('#cardForm [name=precedent]')));return;
    }
    if(act==='related'||act==='checkCard'){
      $('#drawer').close();location.hash='similar';
      $('#ideaTitle').value=act==='related'?active.title:readCard().name||readCard().task;
    }
    if(['related','check','checkCard'].includes(act)){
      const text=$('#ideaTitle').value.trim();
      if(text.length<2)return toast('请输入至少两个字');
      $('#similarOut').textContent='正在对照历届作品…';
      const results=nearest(text,await library(),10);
      const topic=traits({title:text}).topic;
      $('#similarOut').innerHTML=block('下一步验证',esc(topic?.[4]||'选择最接近的两项，分别改变研究对象和评价指标，再做一次对照。')+btn('带题目写选题卡','takeTitle'))+relatedLinks(results);return;
    }
    if(act==='example'){
      if($$('#ideasBody input').some(x=>x.value.trim())&&!confirm('示例会替换当前的选题偏好，继续吗？'))return;
      $$('#ideasBody input').forEach(x=>x.value='');
      $('#interest').value='跨境电商';$('#major').value='阿拉伯语 + 国际经济与贸易';$('#available').value='公开的多语商品介绍';
      return recommend();
    }
    if(act==='narrow')return recommend(v);
    if(act==='recommend')return recommend();
    if(act==='use'||act==='draft'){
      const data=act==='use'?ideas[v]:read('drafts',[])[v];
      saveDraft();fillCard(data);return;
    }
    if(act==='deleteDraft'&&confirm('删除这个保存版本？')){
      save('drafts',read('drafts',[]).filter((_,i)=>i!==+v));mine();
    }
    if(act==='clearHistory'){save('history',[]);mine();}
    if(act==='ai')return aiReview();
    if(act==='answer'){
      const answer=$('#answer').value;
      $('#answerOut').textContent=[/样本|数据|记录|访谈|观察|实验|对照/.test(answer)?'已提及证据，请给出出处。':'补充一个可核查的观察或数据。',/局限|偏差|限制|仅|不足/.test(answer)?'再说明如何处理限制。':'说明一个不能推广的场景。'].join(' ');
    }
    if(act==='charts')return insights();
    if(act==='campus')return insights(canonical($('#college').value)||'上海外国语大学');
  }


  function start(){
    const icons={
      search:'M19 19l-4-4 M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0',
      book:'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
      light:'M9 17c0-4-4-4-4-9a7 7 0 0 1 14 0c0 5-4 5-4 9z M10 21h4 M12 17v-6l-2-2m2 2 2-2',
      date:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2 M3 10h18M8 3v4m8-4v4 M9 15l2 2 4-4',
      home:'M3 10l9-7 9 7v10h-7v-6h-4v6H3z',
      mine:'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M4 21a8 7 0 0 1 16 0',
      cases:'M3 4h7v7H3zM14 4h7v7h-7zM3 15h7v6H3zM14 15h7v6h-7z'
    };
    const icon=key=>'<svg viewBox="0 0 24 24" class="ui-icon" aria-hidden="true"><path d="'+icons[key]+'"/></svg>';
    $$('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));
    $('#extra').innerHTML=Object.entries(filters).map(([k,v])=>select(k,v[0],['全部',...v.slice(1)])).join('')+'<small>学科、所需资源和起步难度根据标题和简介推测。研究方法按关键词匹配，请以原文为准。</small>';
    $('#extra').addEventListener('change',()=>$('#q').dispatchEvent(new Event('run-search')));
    $('#province').addEventListener('change',()=>{if($('#province').value)$('#level').value='省赛';},true);
    $('#level').addEventListener('change',()=>{if(selected('level')==='国赛')$('#province').value='';});
    $('#schools').innerHTML=[...new Set([...Object.keys(schoolAliases),...catalog.schools])].map(name=>`<option value="${esc(name)}"></option>`).join('');
    $('#suggestions').innerHTML=themes.flatMap(x=>x[1].split('|')).map(q=>`<option value="${q}"></option>`).join('');
    $('#q').addEventListener('input',()=>{
      const q=$('#q').value.trim();
      const group=themes.find((t,i)=>tags[i].test(q));
      $('#hints').innerHTML=group?group[1].split('|').filter(x=>x!==q).map(x=>btn(x,'query',x)).join(''):'';
    });
    $('.search-row').insertAdjacentHTML('afterend','<div class="tools" id="hints"></div>');
    $('#shareSearch').onclick=()=>copy(location.href);
    $('#resetSearch').onclick=()=>{$('#hints').innerHTML='';search();};
    $('#saveProject').onclick=saveDraft;
    $('#cardForm').addEventListener('input',e=>{if(e.target.matches('textarea')){e.target.style.height='auto';e.target.style.height=e.target.scrollHeight+4+'px';}});
    $('#review').onclick=()=>{review();reveal($('#feedback'));};
    $('#cardForm').addEventListener('input',e=>{if(e.target.name)$('#feedback').replaceChildren();});
    $('#cardForm').addEventListener('reset',e=>{if(!e.defaultPrevented)$('#feedback').replaceChildren();});
    const day=$('#raceDate');
    const now=new Date();day.min=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');
    $('#sisuPlan').hidden=day.min>'2027-03-01';
    $('#sisuPlan').onclick=()=>{day.value='2027-03-01';$('#planBtn').click();};
    const toggle=$('#filterToggle');
    toggle.onclick=()=>{const open=toggle.getAttribute('aria-expanded')!=='true';toggle.setAttribute('aria-expanded',String(open));$('#filterWrap').classList.toggle('expanded',open);};
    $('#startSteps').onclick=()=>resumeStep();
    $('#jumpNotice').onclick=()=>{$('#noticeBody').open=true;reveal($('.sisu-notice'));};
    $('#mobileAward').onchange=e=>$$('#awardChips button').find(x=>x.dataset.award===e.target.value)?.click();
    const syncAward=()=>$('#mobileAward').value=$('#awardChips .on')?.dataset.award||'all';
    new MutationObserver(syncAward).observe($('#awardChips'),{subtree:true,attributes:true,attributeFilter:['class']});syncAward();
    $('#pngCard').onclick=()=>poster(readCard().name||'我的选题卡',$$('#topicPreview dl div').map(row=>row.innerText.replaceAll('\n',' · ')));
    $('#planBtn').addEventListener('click',()=>{
      const day=$('#raceDate');if(day.value&&day.validity.valid)save('deadline',day.value);
      if(day.value&&day.validity.valid)reveal($('#sisuHint').hidden?$('#planOut'):$('#sisuHint'));
    });
    if(read('deadline','')){$('#raceDate').value=read('deadline','');plan($('#raceDate').value);}
    $('#card').insertAdjacentHTML('afterbegin','<div class="tools"><a href="#ideas">选题推荐</a><a href="#similar">查找相似选题</a><a href="#mine">我的项目</a></div>');
    $('#insightsBody').innerHTML=`<div class="fields">${field('trend','趋势关键词','如：人工智能','人工智能')}<label>统计范围<select id="zone"><option value="">全部赛事</option>${$('#province').innerHTML.replace(/<option value="">[^<]+<\/option>/,'')}</select></label></div>${btn('更新统计','charts')} <a href="#method">收录与来源</a><div id="charts"></div>`;
    $('#campusBody').innerHTML=field('college','选择高校或输入简称','上外','上海外国语大学')+btn('查看学校','campus')+'<div id="campusOut"></div>';
    $('#college').setAttribute('list','schools');
    $('#method').insertAdjacentHTML('beforeend',block('地方赛名单收录情况 · 2022–2025 年','<p>“齐”表示已收录主体赛或本地选拔各奖项的逐项名单，其中可能包含拟授奖公示。“部分”表示仅收录部分奖项或个别高校的材料。本站尚未收齐河南 2025 年正式授奖附件。</p>'+Object.entries(catalog.coverage).map(([p,row])=>`<details class="lesson"><summary>${p}</summary>${row.map((v,i)=>`<p>${2022+i} · ${esc(v)}</p>`).join('')}</details>`).join('')));
    guide();resources();configureIdeas();
    $('body').insertAdjacentHTML('beforeend','<nav class="mobile" aria-label="快捷入口"><a href="#home">首页</a><a href="#start">指南</a><a href="#search">案例库</a><a href="#ideas">选题</a><a href="#mine">我的</a></nav>');
    $$('.mobile a').forEach((el,i)=>el.insertAdjacentHTML('afterbegin',icon(['home','book','cases','light','mine'][i])));
    $('#quick').onsubmit=e=>{e.preventDefault();const q=$('#quick input').value.trim();search(schoolAliases[norm(q)]||catalog.schools.includes(q)?{school:canonical(q)}:{q});};
    $('#home').insertAdjacentHTML('afterend','<div id="homeLinks" class="tools"><a href="#campus">高校专区</a><a href="#insights">数据洞察</a><a href="#resources">模板与经验</a><a href="#timeline">安排赛程</a></div>');
    $$('.mini-card').forEach(card=>{
      const name=card.querySelector('h3').textContent;
      const a=document.createElement('a');a.href='?q='+encodeURIComponent(name.includes('从述说')?'智慧养老重塑':name)+'&open=1#search';a.textContent=name;
      card.querySelector('h3').replaceChildren(a);
    });

    document.addEventListener('click',async e=>{
      const b=e.target.closest('button[data-do],button[data-filter]');
      if(!b)return;
      if(b.dataset.filter){b.dataset.do='filter';b.dataset.value=b.dataset.filter;}
      b.disabled=true;
      try{await action(b);
        const target={narrow:'#ideasOut',recommend:'#ideasOut',example:'#ideasOut',check:'#similarOut',ai:'#aiOut',answer:'#answerOut'}[b.dataset.do];
        if(target&&$(target)?.textContent)reveal($(target));
      }catch(error){fail(error);}finally{b.disabled=false;}
    });
    window.addEventListener('hashchange',()=>{
      if($('#drawer').open)$('#drawer').close();
      if(route()!=='search')history.replaceState(null,'',location.pathname+location.hash);
      else if(state.results.length)searchChanged();
      showPage();
    });
    $('#drawer').addEventListener('close',()=>{
      if(params().has('case')||params().has('open')){
        const p=params();p.delete('case');p.delete('open');
        history.replaceState(null,'',location.pathname+'?'+p+location.hash);
      }
    });
    const query=Object.fromEntries(params());
    if(!query.q&&!query.case&&route()!=='search')$('#scope').textContent=$('#scope').dataset.summary;
    $('#searchBtn').addEventListener('click',()=>{
      if(innerWidth<760)$('#scope').scrollIntoView({block:'start'});
    });
    if(query.method)query.research=query.method;
    if(query.q||sharedId||route()==='search'&&params().size)search(query);
    else if(query.date)location.hash='timeline';
    showPage();
  }
  return {start,records,index,accept,update,extend,openShared,searchChanged};
}
