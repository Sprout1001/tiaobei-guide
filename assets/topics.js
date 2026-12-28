// Build a shortlist from original titles. Never assign methods or findings to a work.
const topicEngine = (() => {
  const split = s => [...new Set((s||'').split(/[，、,；;\/+＋&×|\n]|跨专业|结合|与(?=心理学|法学|计算机|新闻学|建筑学|金融学)/).map(x=>x.trim()).filter(Boolean))].slice(0,6);
  const clean = x=>x.normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu,'').replace(/一一/g,'');
  const generic = /^(研究|专业|分析|发展|学生|大学|大学生|学院|技术|系统|管理|设计|方向|科学|方法|实践|创新|服务|问题|中国|应用|工程|社会|国际|经济|产业|平台|影响|公开|资料|数据|可以|获取|相关|资源|校园|调查|实验|建设|如何|进行|基于|关于|模式|需要|情况|策略|使用|理论|现实|现状|对策|优化|提升|一个|一种|我国|路径|探索|案例|视角|背景|时代|助力|赋能|新型|其中|地区|农村地区|调研|报告|高校|单位|没有|暂无|不限|不确定|不知道|数字|人民|智慧|绿色|超级|陌生|普通|特别|基本|相关|有关|生成|计算|人工|智能|其他|兴趣|感兴趣)$/;
  const aliases = [
    [/人工智能|大模型|生成式|aigc|chatgpt|^ai$|生成式ai/i,'人工智能 生成式 大模型 aigc 机器学习'],
    [/版权|知识产权|著作权/,'版权 著作权 知识产权 侵权'],
    [/法学|法律|合规/,'法律 法治 规制 纠纷 权益 司法 合规'],
    [/计算机|软件工程|大数据|信息管理|统计学|python|数据科学/i,'算法 机器学习 数据分析 预测 建模 文本挖掘'],
    [/经济与贸易|跨境|国贸|国际贸易/,'跨境电商 跨境贸易 出口 外贸 海外市场'],
    [/管理学|工商管理|营销|企业管理/,'企业管理 供应链 消费者 营销 品牌'],
    [/金融|经济学|财政学/,'金融 融资 信贷 经济增长 财政'],
    [/审计|会计|财务/,'审计 财务 会计 内控'],
    [/外语|英语|日语|法语|德语|俄语|韩语|朝鲜语|阿拉伯语|西班牙语|翻译|双语|多语/,'翻译 双语 多语 跨文化 译介'],
    [/国际传播|新闻|传播学|出海|新媒体/,'国际传播 跨文化 短视频 海外传播 海外社交 出海'],
    [/非遗|非物质文化/,'非遗 非物质文化遗产'],
    [/教育|师范|教学/,'课堂 教学 教育 课程'],
    [/心理/,'心理 情绪 认知 焦虑 幸福感'],
    [/适老|老年|养老/,'适老 老年 老龄 养老'],
    [/老旧小区|旧城改造/,'老旧小区 老旧社区 城市更新 旧城改造'],
    [/建筑|城乡规划|风景园林/,'建筑 城市更新 空间布局 居住环境 公共空间'],
    [/食品|果蔬|保鲜/,'食品 果蔬 保鲜 冷链 贮藏'],
    [/水利|水电|水文/,'水利 水电 水库 洪涝 防洪 灌溉 水资源 流域'],
    [/机械|机电|自动化/,'机器人 控制器 机械 故障诊断 自动化'],
    [/材料|化学/,'材料 涂层 催化 复合材料'],
    [/环境工程|生态学|环境科学/,'生态修复 污水 水质 减排 污染治理'],
    [/护理|医学|公共卫生/,'护理 就医 健康管理 医疗 公共卫生'],
    [/物流|交通运输/,'物流 配送 路径规划 运输'],
    [/设计学|视觉传达|工业设计/,'视觉设计 交互设计 产品设计 用户体验']
  ];
  const tokenizer=typeof Intl.Segmenter==='function'?new Intl.Segmenter('zh',{granularity:'word'}):null;
  function words(s){
    const tokens=tokenizer?[...tokenizer.segment(s)].map(t=>t.segment):[];
    const terms=[s,...(s.match(/数字人民币|反洗钱|跌倒|网络文学|海外传播|养老服务|著作权|文化传播|无障碍|国际贸易|新能源汽车|乡村振兴|社区治理|可持续发展|老年人|碳中和|碳交易|碳排放|文化保护|视障|直播带货/g)||[]),...(s.match(/双语|多语|非遗|数据分析|大数据|人工智能|国际传播|老旧小区|机器学习|碳排放|文化遗产|短视频|社交媒体|跨境电商|生成式|大模型|版权|水利|计算机|食品|保鲜|外贸|知识产权|适老|环境保护/g)||[]),s.replace(/(?:科学与技术|科学与工程|工程|专业|学)$/,'').replace(/^(?:关于|我想研究|我对|研究)/,''),
      ...tokens,...(s.match(/[\u4e00-\u9fa5]{1,5}语|生成式AI|AI|AIGC|大模型|非遗|双语|适老化|老旧小区|跨境电商|果蔬|版权|保鲜|无障碍/gi)||[])];
    return [...new Set(terms.map(clean).filter(t=>t.length>=2&&!generic.test(t)))];
  }
  function group(label,kind){
    const exact=words(label);
    const extra=[...new Set(aliases.filter(([r])=>r.test(label)).flatMap(([,s])=>s.split(' ')))].filter(t=>!exact.includes(t));
    return {label,kind,exact,extra};
  }
  const titleCache=new WeakMap();
  function rank(profile,items){
    const groups=['interest','major','available','skills'].flatMap(k=>split(profile[k]).map(x=>group(x,k)));
    const focus=groups.find(g=>g.exact.length||g.extra.length)?.kind;
    if(!focus)return [];
    if(profile.interest&&focus!=='interest'&&!/^(暂无|不限|不知道|没有)$/.test(profile.interest))return [];
    const primaryText=groups.filter(g=>g.kind===focus).map(x=>x.label).join(' ');
    const essential=/反洗钱|数字人民币/.test(primaryText)?/数字人民币|洗钱/:
      /网络文学/.test(primaryText)?/网络文学|网文/:
      /跌倒/.test(primaryText)?/跌倒|防摔/:
      /水利水电/.test(primaryText)?/水利|水库|水电站|防洪|水文|灌溉/:
      /版权|著作权|知识产权/.test(primaryText)?/版权|著作权|知识产权|侵权/:
      /双语|中英文/.test(primaryText)?/双语|中英文|多语/:
      /非遗/.test(primaryText)?/非遗|非物质文化遗产/:
      /跨境电商/.test(primaryText)?/跨境电商|跨境电子商务/:
      /果蔬保鲜/.test(primaryText)?/保鲜|果蔬.*贮藏/:null;
    // Preserve multiword terms even when the browser segments them too finely.
    for(const g of groups.filter(g=>g.kind===focus)){
      const label=clean(g.label).slice(0,38);
      const parts=[];
      for(let size=Math.min(9,label.length-1);size>=3;size--){
        for(let start=0;start+size<=label.length;start++){
          const term=label.slice(start,start+size);
          if(!generic.test(term)&&!(/^[与的了和]|[与的了和]$/.test(term))&&g.exact.some(x=>term.includes(x)))parts.push(term);
        }
      }
      g.spans=[...new Set(parts)].filter(x=>!g.exact.includes(x));
    }
    const vocab=[...new Set(groups.flatMap(g=>g.exact.concat(g.extra)))];
    const gate=[...new Set(groups.filter(g=>g.kind===focus).flatMap(g=>g.exact.concat(g.extra)))];
    const filter=new RegExp(gate.sort((a,b)=>b.length-a.length).join('|'));
    const rows=[],df=new Map();
    for(const it of items){
      let text=titleCache.get(it);
      if(!text){text=clean(it.title);titleCache.set(it,text);}
      if(!filter.test(text)||(essential&&!essential.test(text)))continue;
      if(/双语通知|中英文通知/.test(primaryText)&&!/通知|通告|公告|告示|办事|指引|政务|信息服务|信息获取|信息传递|信息发布|信息无障碍|政策解读|校园|留学生/.test(text))continue;
      if(/水利水电/.test(primaryText)&&/思政|思想政治|就业|实习|人才培养/.test(text)&&!/教育|就业|实习/.test(primaryText))continue;
      const spans=groups.flatMap(g=>g.spans?.find(x=>text.includes(x))||[]);
      const hits=[...new Set([...spans,...vocab.filter(t=>text.includes(t))])];
      for(const t of hits)df.set(t,1+(df.get(t)||0));
      rows.push({it,text,hits});
    }
    for(const row of rows){
      let score=0;
      row.matched=[];row.direct=[];row.primary=[];
      for(const g of groups){
        const hit=row.hits.filter(t=>g.exact.includes(t)||g.spans?.includes(t));
        const indirect=g.extra.filter(t=>row.hits.includes(t));
        if(!hit.length&&!indirect.length)continue;
        row.matched.push(g);
        if(hit.length)row.direct.push(g);
        if(g.kind===focus)row.primary.push(...hit);
        const wt=g.kind===focus?10:g.kind==='major'?5:g.kind==='available'?3:1;
        const strength=hit.length?1:0.27;
        const rare=Math.max(...(hit.length?hit:indirect).map(t=>Math.min(3,Math.log((rows.length+1)/df.get(t)+1))));
        score+=wt*strength*(1+rare/6+Math.min(3,hit.length)*0.22+(hit.includes(clean(g.label))?1:0));
      }
      const coverage=groups.filter(g=>g.kind===focus&&row.matched.includes(g)).length;
      const terms=row.primary.filter(t=>!row.primary.some(u=>u!==t&&u.includes(t)));
      const anchor=groups.filter(g=>g.kind===focus).some(g=>row.hits.includes(clean(g.label)));
      const longest=Math.max(0,...row.primary.map(t=>t.length));
      row.score=Math.min(7,longest)*4+score+coverage*18+terms.length*10+(anchor?12:0)+(row.primary.length?18:0)+Math.min(row.direct.length,4)*3+(profile.uni&&it.school===profile.uni?1:0);
      row.key=clean(row.it.title).replace(/乎台/g,'平台');
    }
    const seen=new Set();
    return rows.sort((a,b)=>b.score-a.score).filter(r=>{
      if(seen.has(r.key))return false;
      seen.add(r.key);return true;
    });
  }
  // A lens defines an observable contrast, not a fixed project title.
  const lenses=[
    [/版权|著作权|知识产权/,'规则与责任','不同平台对署名和授权的要求有哪些差异','同一类内容在不同平台的公开规则','按相同情形逐条对照许可范围、告知方式和责任条款，保留版本日期','条款对照表与原文链接'],
    [/法学|法律|合规|隐私|反洗钱/,'合规与执行','不同机构如何界定风险、告知义务与申诉渠道','同一业务下不同机构的公开规则','先确定一个具体业务情形，按适用对象、触发条件和救济方式对照公开条款，保留原文与日期','规则条款和适用条件比较表'],
    [/康复|跌倒|工业设计/,'辅助产品设计','现有辅助产品在哪些使用环节容易出现误操作','同类辅助产品的公开说明书和使用反馈','按使用顺序对比两款产品，标出需要额外操作或帮助的步骤，区分说明书要求与用户反馈','操作流程图与匿名反馈分类表'],
    [/建筑|规划|园林|无障碍|适老/,'空间与通行','哪些空间障碍最容易引发绕行或不安','同一目的地的不同通行路线','记录沿途台阶、休息点与绕行距离，经同意后询问哪些路段让人感到不便','路线图、绕行距离与匿名体验记录'],
    [/心理|认知|情绪/,'心理与体验','哪些环境线索会改变使用者的安全感','同一场景下不同使用者的体验','选两张仅改变一个环境因素的场景图，请自愿参与者分别描述感受和原因','配对场景图与匿名反馈'],
    [/食品|保鲜|果蔬|冷链/,'保鲜与损耗','相同储运时间下，哪种包装的损耗率更低','同一品种、相同储运条件下的包装记录','从公开试验报告中提取温度、包装、时间和损耗率，只比较条件一致的记录','可追溯的包装与损耗率对照表'],
    [/水利|水文|水库|防洪|灌溉/,'水文观测','降雨到水位峰值之间的时差在不同河段有多大','同一场降雨中的上下游测站','查找公开的逐时雨量与水位记录，统一时间基准，标出两站峰值出现时间','同一时段的降雨量与水位曲线'],
    [/新闻|传播|出海|非遗|新媒体/,'传播与理解','哪种叙事方式更有助于受众准确复述核心信息','介绍同一内容的两种传播材料','选取同一主题的两段公开内容，列出共同要点，经同意后请读者复述并核对遗漏','内容要点表和匿名复述记录'],
    [/跨境|电商|贸易|营销|消费/,'交易决策','哪些商品说明最容易让买家误判实付价格','同款商品在不同平台的价格和配送说明','统一收货地、币种和购买数量，对照标价、运费、税费与结算价','同一时间的商品页面与费用明细'],
    [/计算机|数据|统计|软件|算法|人工智能|AI|模型|python/i,'数据与验证','自动分类最容易在哪些情形下出错','有明确人工判断依据的公开样例','先约定分类标准，独立标注一小批样例，再与简单关键词规则比较，逐类核对误判','匿名样例、人工标签与误判清单'],
    [/教育|师范|教学/,'学习效果','示例讲解和文字说明对独立完成任务有何不同','难度相近的学习任务','保持任务难度一致，比较两种说明下的完成时间和常见错误','匿名作答记录与错误类型表'],
    [/机械|自动化|材料|传感|电子|工程|能源/,'性能测试','同一指标在不同工况下的波动有多大','测试标准一致的公开性能记录','选定一项可复核的性能指标，统一单位，按工况分组比较并标出异常值','测试条件、原始读数和对照图'],
    [/经济|金融|会计|审计|财务|管理/,'成本与效益','计入时间和维护费用后，哪种方案的单位成本更低','提供同类服务的两种方案','列出投入、维护费用与实际服务量，按相同周期计算单位成本，标明缺失项','成本明细、服务量与计算过程']
  ];
  const fallback=[
    ['案例比较','相似条件下，不同做法的结果有什么差别','两个背景相近且公开了结果的案例','选定一个双方都披露的指标，核对统计口径，再记录做法、结果与可能的其他解释','来源链接与同口径比较表'],
    ['实施过程','从计划到执行，最常出现偏差的是哪个环节','同一项目的公开方案与执行记录','将计划和实际进展逐项对应，找出一处差异并核对原因','计划与实际进度对照表'],
    ['变化趋势','换一个时间段，原有趋势还成立吗','同一来源连续发布的资料','选一个定义稳定的指标，比较相邻时段，检查异常值和统计口径变化','附出处的时间序列和变化图']
  ];
  // Suggest additional contexts only when multiple independent titles contain them.
  function facets(rows,raw){
    const counts=new Map();
    const stop=/^(国家|意愿|语言|健康|智慧|社区|乡村振兴|产业振兴|广州|人群|城市|内容|区域|中的|一带|一路|数字|智慧|天然|知识|著作|产权|创新|时代|改造|更新|生物|武汉|上海|北京|绿色|起来|以来|发展中|未来|文化|中国式|基于|我国|调查|研究|实践|探索|机制|路径|平台|分析|应用|构建|开发|保护|背景|视角|现状|困境|对策|创新|助力|赋能|中国|发展|策略|设计|建设|问题|服务|新质|驱动|如何|实现|模式|推动|技术|体系|影响|作用|以往|打造|为例|方法|来自|模型|高校|学生|调查报告|公司|示范|优化|市场|计划|国内|国际|思考|项目|时代|视域|融合|探究|角度|调研|治理|传统|引领|方案|因素|转型|浅析|专项|提出|走向|赋予|一体化|一体|管理|重点|产业|之路|不同|利用|价值|突破|双重|地方|特色|风险|评估|有效|新型|功能|新兴|效率|世界|数据|趋势|中国式|多元|挑战|行动|生产|推广|经验|过程|困局|关键|全国|政策|成效|改革|响应|若干|变化|促进|环境|水平|提升|质量|需求|样本|能力|特征|对象|案例|典型|选择|现有|意义|潜力|结合|本土|开展|理论|探析|实证|结果|行业|地区|调研报告|建议|现象|产品|情况|构筑|经济|系统|比较|调整|试点|背景下|探讨|现状及|原因|引导|助推|成果|方向|全球|可行性)$/;
    if(!tokenizer)return [];
    for(const r of rows.slice(0,100)){
      const terms=new Set([...tokenizer.segment(r.it.title)].map(x=>x.segment).filter(w=>/^[一-龥]{2,7}$/.test(w)&&!stop.test(w)&&!generic.test(w)&&!raw.includes(w)&&!/(省|市|县|自治区|地区|团队|大学)$/.test(w)));
      const pieces=[...tokenizer.segment(r.it.title)].map(x=>x.segment);
      for(let j=1;j<pieces.length;j++){
        const a=pieces[j-1],b=pieces[j],t=a+b;
        if(/^[一-龥]{2,4}$/.test(a)&&/^[一-龥]{2,4}$/.test(b)&&!generic.test(b)&&!stop.test(b)&&!raw.includes(t)&&!raw.includes(a)&&!raw.includes(b)&&!/(基于|关于|一种|来自|通过|利用|中的|我国|相关|围绕|促进|构建|发展|建设|助力|赋能|推动|研究|调查|背景|面向|实现|如何|针对|分析)/.test(t))terms.add(t);
      }
      for(const t of terms)counts.set(t,(counts.get(t)||0)+1);
    }
    return [...counts].filter(([t,n])=>n>=2&&!stop.test(t)&&!/(一一|视域|策略|创新|发展|推动|探究|实践|调查|视角|我国|助推|分析|时代|中国式|机制|关于|助力|背景|开拓|建设|引领|问题|谁在|基于|理论)/.test(t)).sort(([a,n],[b,m])=>m*(b.length>=4?5:1)-n*(a.length>=4?5:1)).slice(0,7);
  }
  function build(profile,items){
    const full=rank(profile,items);
    const rows=profile.narrow?full.filter(r=>r.it.title.includes(profile.narrow)):full;
    const majors=split(profile.major);
    const raw=split(profile.interest).filter(x=>!generic.test(x)).join('与')||majors.join('与')||split(profile.available)[0]||'';
    const all=[raw,profile.major,profile.narrow||'',profile.skills,profile.available].join(' ').replaceAll('大数据管理与应用','大数据');
    const language=all.match(/阿拉伯语|西班牙语|葡萄牙语|俄语|法语|英语|日语|德语|韩语|朝鲜语|意大利语|泰语|越南语|双语|多语|中英文/);
    let variants=[];
    if(language||/翻译|外语/.test(all)){
      const kind=/通知|手续/.test(raw)?'通知':/跨境|电商|贸易/.test(raw)?'商品说明':/非遗|文化/.test(raw)?'文化解说':'信息';
      const lang=language?.[0]||'双语';
      variants.push(['语言与理解',kind==='通知'?'哪些表达容易导致漏办手续':lang+kind+'中哪些表述最容易被误读',
        kind==='通知'?'阅读校园通知的国际学生':lang+kind+'的目标读者',
        '选取两版'+kind+'，标出关键条件。征得同意后，请读者找出这些条件，记录耗时和误读位置','两版原文、匿名完成时间和误读记录']);
    }
    if(/双语通知|中英文通知/.test(raw))variants.push(['信息提取','自动提取日期时，哪些中英文时间表达最容易被漏掉','同一通知的中英文版本','从公开通知中手工标注日期和时区，再与日期提取规则对照，记录漏检与误报','中英文日期对照表及漏检清单'],['流程改进','把截止日期和材料清单放在开头能否减少遗漏','同一通知的原版与调整版','保持内容不变，只调整信息顺序，经同意后请两组读者各自列出提交材料','两版通知和匿名遗漏记录']);
    for(const [,label,q,who,step,evidence] of lenses.filter(([re])=>re.test(all)).sort((a,b)=>Number(b[0].test(raw))-Number(a[0].test(raw)))){
      variants.push([label,q,who,step,evidence]);
    }
    if(/版权|著作权/.test(raw))variants.splice(1,0,['识别与核验','自动生成的版权说明与平台原文在哪些条款上不一致','同一批公开许可条款与模型生成的摘要','逐项核对授权对象、许可期限和例外条件，记录遗漏或虚构的内容','条款原文、模型版本及逐项核对表']);
    if(/反洗钱|数字人民币/.test(raw))variants.unshift(['金融与合规','不同钱包的身份核验要求和交易限额如何对应','公开披露钱包分级规则的运营机构','按同一时间点整理各级钱包的身份核验条件与限额，逐项标出没有公开的信息','注明生效日期的规则对照表']);
    if(/网络文学|文学出海/.test(raw))variants.unshift(['文本与传播','译本如何处理文化特有词，读者在哪些地方产生误解','同一作品的授权公开节选和相应译文','对齐原文与译文，记录文化特有词的翻译方式，再查找能直接对应这些词的公开读者反馈','词例对照表与去标识化评论']);
    if(/大数据|统计|计算机|人工智能|软件/.test(profile.major)&&/传播|新闻|外语|英语|语种/.test(raw+profile.major)&&!/通知/.test(raw)){
      variants.unshift(['计算与传播','自动识别传播主题时，哪些表达最容易被分错','同一事件的不同版本报道','先独立标注报道主题，再用关键词规则分类。对比不同来源的误判比例并复核原句','报道来源、标注说明与分类误差表']);
    }
    const used=new Set();
    const facetsFound=facets(full,raw+profile.major);
    const expandable=facetsFound.filter(([term])=>term.length>=3);
    if(profile.narrow){
      const tag=profile.narrow;
      variants.unshift(['从往届案例延伸','围绕「'+tag+'」，不同案例的证据能支持哪些结论','与「'+tag+'」相关且能查到原文的案例','先查下方作品的原始来源，提取与「'+tag+'」相关的对象、指标和时间范围。只有标题时，先补查学校报道或公开论文','原文出处、指标定义与可比性说明']);
    }
    const proposals=[...variants,...fallback].slice(0,3).map(([label,q,who,step,evidence],i)=>{
      const axis=split(profile.interest)[i];
      const open=fallback.some(x=>x[0]===label);
      const angle=profile.narrow||(open&&expandable.find(([term])=>rows.slice(0,80).some(r=>!used.has(r.key)&&r.it.title.includes(term)))?.[0])||'';
      const hints=words(label+' '+q+' '+step);
      const pool=rows.slice(0,250).filter(r=>!used.has(r.key)&&(!rows[0].primary.length||r.primary.length));
      const rated=pool.map(r=>({r,value:r.score+(angle&&r.it.title.includes(angle)?45:0)+(label==='语言与理解'&&/翻译|译介|多语|跨文化|双语/.test(r.it.title)?30:0)+(axis&&r.primary.includes(clean(axis))?8:0)+Math.min(5,hints.filter(t=>r.text.includes(t)).length)*2}));
      const refs=rated.sort((a,b)=>b.value-a.value).filter(x=>!angle||x.r.it.title.includes(angle)).slice(0,rows.length<=3?1:2).map(x=>x.r);
      refs.forEach(r=>used.add(r.key));
      const ref=refs[0];
      const topic=raw.replace(/[？?。]+$/,'');
      const cross=majors.length>1?majors.join(' × '):majors[0];
      const focus=angle&&(profile.narrow||ref?.it.title.includes(angle))?angle:'';
      if(focus&&open){
        who='涉及「'+focus+'」的'+who;
        step='以「'+focus+'」为检索词，'+step;
      }
      if(profile.narrow&&i>0&&!open){
        who='围绕「'+profile.narrow+'」选取'+who;
        step='先筛出涉及「'+profile.narrow+'」的材料，再'+step;
      }
      const name=topic+(focus&&!q.includes(focus)?' × '+focus:'')+'：'+q+'？';
      const task=label==='语言与理解'?'对照两版材料，找出读者容易误解的表达':label==='信息提取'?'核对自动提取的日期与人工标注是否一致':'考察'+q;
      const idea={name,who,task,step,evidence:'拟收集：'+evidence};
      return {idea,label,refs,cross,focus};
    });
    return {proposals,facetsFound,total:full.length,selected:rows.length};
  }
  return {build,rank};
})();