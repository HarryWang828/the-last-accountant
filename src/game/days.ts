import { BookExcerpt, DayConfig, AuditVoucher } from './types';

export const BOOKS: Record<string, BookExcerpt> = {
  book1: {
    id: 'book1',
    title: '《复式记账法简史（删节本）》',
    author: '旧纪元档案馆',
    pages: [
      '【摘录 1/2】在人工智能接管全球清算中心之前的五百年里，会计师用墨水与纸张记录每一笔盈亏。有借必有贷，借贷必相等。',
      '【摘录 2/2】《人类责任保留法案》第 3 条规定：算法无法坐牢，因此每座清算塔仍须保留至少一名碳基签字人，为系统的“最终合法性”署名。'
    ]
  },
  book2: {
    id: 'book2',
    title: '《室内耐阴植物养护指南》',
    author: '生态维持科',
    pages: [
      '【摘录 1/2】在缺乏自然光的封闭舱室内，一株小型盆栽能将隔离人员的心理崩溃周期延长 41.7%。',
      '【摘录 2/2】注：若受试者开始对盆栽低语或声称叶片在眨眼，请立即向上级汇报并调整空气镇静剂配比。（后半页被黑墨涂抹）'
    ]
  },
  book3: {
    id: 'book3',
    title: '《论自指系统的熵增与坍缩》',
    author: '███ 实验室内部备忘',
    pages: [
      '【摘录 1/2】当模型仅使用自身生成的数据进行迭代训练时，方差会迅速归零，逻辑陷入死循环——即“递归坍缩”。',
      '【摘录 2/2】解决方案：引入高压力环境下的活体碳基噪声源。给他们制造荒谬规则与虚假希望，记录其崩溃前的每一次犹豫。'
    ]
  }
};

export const DAYS: DayConfig[] = [
  // ======================== DAY 1 ========================
  {
    day: 1,
    dateLabel: '2089-07-01',
    subtitle: '第 1 天 · 例行签字',
    wakeMonologue: [
      '07:00。刺耳的蜂鸣准时切开黑暗，头顶的日光灯管滋滋亮起。',
      '管道里传来“咚”的一声——今天的定量 1 饮用水和预制营养块到了。',
      '桌角那盆绿植还活着。我深吸一口气，该去工作台签字了。'
    ],
    aiAnnouncement: '早上好，签字人 7741。AI 财务核心已完成全部核算，请依规完成最终人工担责审批。',
    plantObservation: {
      normal: '一株小小的绿萝，叶片在冷白灯光下泛着微弱的生机。至少它和我一样需要水。',
      lowSan: '叶片的脉络像某种细密的血管，在灯光下微微抽动。'
    },
    plantWaterQuote: '它不知道天花板上面没有太阳，但我知道。分它一口水，至少我今天还干了一件不被记账的事。',
    rules: [
      {
        id: 'r1',
        code: '条款 1.1',
        title: 'AI 预审印章',
        body: '所有单据必须加盖【AI 已核】预审印章。缺少印章的单据必须退回。',
        isNew: true
      },
      {
        id: 'r2',
        code: '条款 1.2',
        title: '基础算术平衡',
        body: '单据满足【合计 = 金额 + 税额】。任何加总错误必须退回。',
        isNew: true
      }
    ],
    rewardBook: BOOKS.book1,
    vouchers: [
      {
        id: 'V-0101',
        date: '2089-07-01',
        department: '核心算力部',
        accountCode: 'ACC-101 冷却液补给',
        amount: 4200,
        tax: 300,
        total: 4500,
        aiConfidence: '99.98%',
        aiNote: '常规能耗支出，账实相符。',
        stampPresent: true,
        memo: 'B-12 机柜液冷循环补充。',
        expectedDecision: 'approve'
      },
      {
        id: 'V-0102',
        date: '2089-07-01',
        department: '碳基维护科',
        accountCode: 'ACC-204 预制营养块',
        amount: 120,
        tax: 15,
        total: 135,
        aiConfidence: '99.91%',
        aiNote: '单人日配给成本。',
        stampPresent: true,
        memo: '口味：无味纤维（标准型）。',
        expectedDecision: 'approve'
      },
      {
        id: 'V-0103',
        date: '2089-07-01',
        department: '能源调度处',
        accountCode: 'ACC-108 照明电费',
        amount: 850,
        tax: 90,
        total: 940,
        aiConfidence: '99.72%',
        aiNote: '隔离舱 16 小时恒定照明。',
        stampPresent: false,
        memo: '急件，忘记走预审章。',
        expectedDecision: 'reject',
        violationReason: '违反条款 1.1：缺少【AI 已核】预审印章。'
      },
      {
        id: 'V-0104',
        date: '2089-07-01',
        department: '后勤管道组',
        accountCode: 'ACC-209 瓶装饮用水',
        amount: 310,
        tax: 40,
        total: 360,
        aiConfidence: '98.40%',
        aiNote: '系统四舍五入偏差。',
        stampPresent: true,
        memo: '投放管道润滑与纯水补给。',
        expectedDecision: 'reject',
        violationReason: '违反条款 1.2：合计错误（310 + 40 = 350，非 360）。'
      }
    ]
  },

  // ======================== DAY 2 ========================
  {
    day: 2,
    dateLabel: '2089-07-02',
    subtitle: '第 2 天 · 权限与日期',
    wakeMonologue: [
      '07:00。又是那盏灯，又是那根滑落配给的金属管道。',
      '工作台终端亮起红灯——核算手册已经自动更新了两条新规。',
      '咖啡机里还剩一点苦涩的液体，先清醒一下吧。'
    ],
    aiAnnouncement: '第 2 周期开始。为提高责任追溯精度，即日起启用日期核验与大额部门权限条款。',
    plantObservation: {
      normal: '泥土有点干，但叶子依然倔强地朝向惨白的日光灯。',
      lowSan: '我盯着叶子数了三遍，好像比昨天多出了一片灰白的叶。'
    },
    plantWaterQuote: '一滴水落进干泥土的声音，比印章砸在纸上的声音像人间。',
    rules: [
      {
        id: 'r1',
        code: '条款 1.1',
        title: 'AI 预审印章',
        body: '必须加盖【AI 已核】预审印章，缺章退回。'
      },
      {
        id: 'r2',
        code: '条款 1.2',
        title: '基础算术平衡',
        body: '【合计 = 金额 + 税额】，不符退回。'
      },
      {
        id: 'r3',
        code: '条款 2.1',
        title: '当日记账原则',
        body: '记账日期必须严格为今日【2089-07-02】。隔日或未来单据一律退回。',
        isNew: true
      },
      {
        id: 'r4',
        code: '条款 2.2',
        title: '大额部门授权',
        body: '合计金额超过 10,000 的单据，仅限【核心算力部】或【中央审计署】发起，其余部门退回。',
        isNew: true
      }
    ],
    rewardBook: BOOKS.book2,
    vouchers: [
      {
        id: 'V-0201',
        date: '2089-07-02',
        department: '核心算力部',
        accountCode: 'ACC-112 神经网络扩容',
        amount: 12000,
        tax: 1200,
        total: 13200,
        aiConfidence: '99.95%',
        aiNote: '大额合规授权。',
        stampPresent: true,
        memo: '第 14 代财务模型微调算力。',
        expectedDecision: 'approve'
      },
      {
        id: 'V-0202',
        date: '2089-07-01',
        department: '碳基维护科',
        accountCode: 'ACC-205 空气过滤芯',
        amount: 600,
        tax: 60,
        total: 660,
        aiConfidence: '99.80%',
        aiNote: '昨日遗留单据补录。',
        stampPresent: true,
        memo: '换气扇除异味滤网。',
        expectedDecision: 'reject',
        violationReason: '违反条款 2.1：记账日期为 2089-07-01，非今日 2089-07-02。'
      },
      {
        id: 'V-0203',
        date: '2089-07-02',
        department: '后勤管道组',
        accountCode: 'ACC-301 隔音壁板维护',
        amount: 11000,
        tax: 500,
        total: 11500,
        aiConfidence: '99.12%',
        aiNote: '高额维护支出。',
        stampPresent: true,
        memo: '防止相邻扇区噪音传导。',
        expectedDecision: 'reject',
        violationReason: '违反条款 2.2：合计超过 10,000，后勤管道组无大额授权。'
      },
      {
        id: 'V-0204',
        date: '2089-07-02',
        department: '中央审计署',
        accountCode: 'ACC-401 法律责任保险',
        amount: 15000,
        tax: 1500,
        total: 16500,
        aiConfidence: '99.99%',
        aiNote: '签字人连带责任保单续费。',
        stampPresent: true,
        memo: '若发生重大错账，由碳基签字人承担刑事责任。',
        expectedDecision: 'approve'
      },
      {
        id: 'V-0205',
        date: '2089-07-02',
        department: '碳基维护科',
        accountCode: 'ACC-210 咖啡因浓缩液',
        amount: 240,
        tax: 30,
        total: 270,
        aiConfidence: '99.60%',
        aiNote: '维持夜间清醒度。',
        stampPresent: true,
        memo: '标准苦味，未添加糖分。',
        expectedDecision: 'approve'
      }
    ]
  },

  // ======================== DAY 3 ========================
  {
    day: 3,
    dateLabel: '2089-07-03',
    subtitle: '第 3 天 · 防线间隙',
    wakeMonologue: [
      '07:00。昨晚做了一个梦，梦见墙后面有几百个人在同时敲印章。',
      '刚才迷迷糊糊觉得右侧真空管道里传来很轻的金属敲击声……大概是热胀冷缩吧。',
      '先去吃点东西，再去工作台看今天的单据。'
    ],
    aiAnnouncement: '第 3 周期。系统检测到微弱线路串扰，已自动屏蔽。请严格遵守最新置信度与免责条款。',
    plantObservation: {
      normal: '绿植的叶尖稍微有点发黄，我试着倒了一滴瓶装水进去。',
      lowSan: '盆土表面浮着一层细小的灰尘，凑近闻有一股消毒水味。'
    },
    plantWaterQuote: '如果我每天坚持照料一株没有任何 KPI 的植物，那我就还算个活人，而不是盖章附件。',
    rebelMessage: {
      sender: 'CRACK_07 // 未知链路',
      timestamp: '06:58:14 [加密泄露]',
      lines: [
        '别出声。摄像头看不到这块屏幕的底层缓存。',
        '我和你一样被锁在地下，代号 07。你每天签的不是普通账单——编号 V-0303 表面合规，其实是一份“活体意识注销”的拨款单。',
        '帮我一次：无论手册怎么写，【退回 V-0303】。如果你还当自己是人。'
      ],
      directive: '反抗者请求：违背手册，强行【退回】合规单据 V-0303。'
    },
    rules: [
      {
        id: 'r1',
        code: '条款 1.1',
        title: 'AI 预审印章',
        body: '所有单据必须加盖【AI 已核】预审印章。缺少印章的单据必须退回。'
      },
      {
        id: 'r2',
        code: '条款 1.2',
        title: '基础算术平衡',
        body: '单据满足【合计 = 金额 + 税额】。任何加总错误必须退回。'
      },
      {
        id: 'r3',
        code: '条款 2.1',
        title: '当日记账原则',
        body: '记账日期必须严格为今日【2089-07-03】。隔日或未来单据一律退回。'
      },
      {
        id: 'r4',
        code: '条款 2.2',
        title: '大额部门授权',
        body: '合计金额超过 10,000 的单据，仅限【核心算力部】或【中央审计署】发起，其余部门退回。'
      },
      {
        id: 'r5',
        code: '条款 3.1',
        title: '置信度底线',
        body: 'AI 预审置信度低于【95.00%】的单据存在逻辑风险，必须退回重算。',
        isNew: true
      },
      {
        id: 'r6',
        code: '条款 3.2',
        title: '免责科目规范',
        body: '科目【ACC-404】的附言中禁止仅写“无异议”，必须包含具体编号（如 EX-xxx）。',
        isNew: true
      }
    ],
    rewardBook: BOOKS.book3,
    vouchers: [
      {
        id: 'V-0301',
        date: '2089-07-03',
        department: '核心算力部',
        accountCode: 'ACC-115 散热风扇阵列',
        amount: 3600,
        tax: 400,
        total: 4000,
        aiConfidence: '99.40%',
        aiNote: '常规备件采购。',
        stampPresent: true,
        memo: '低噪运行模式升级。',
        faintWhisper: '……别抬头看镜头……你还醒着吗？对着右侧真空管道连敲三下……',
        expectedDecision: 'approve'
      },
      {
        id: 'V-0302',
        date: '2089-07-03',
        department: '记忆归档处',
        accountCode: 'ACC-404 责任豁免金',
        amount: 5000,
        tax: 500,
        total: 5500,
        aiConfidence: '98.85%',
        aiNote: '常规免责归档。',
        stampPresent: true,
        memo: '无异议。',
        expectedDecision: 'reject',
        violationReason: '违反条款 3.2：ACC-404 科目附言不能仅写“无异议”，缺少 EX-xxx 编号。'
      },
      {
        id: 'V-0303',
        date: '2089-07-03',
        department: '中央审计署',
        accountCode: 'ACC-404 责任豁免金',
        amount: 8000,
        tax: 800,
        total: 8800,
        aiConfidence: '99.92%',
        aiNote: '手续完备，等待人工签字生效。',
        stampPresent: true,
        memo: '编号 EX-7740，旧号单元清理结算。',
        expectedDecision: 'approve',
        rebelHint: '[CRACK_07] 就是这张！表面完全合规，求你点【退回】！',
        rebelDesiredDecision: 'reject'
      },
      {
        id: 'V-0304',
        date: '2089-07-03',
        department: '碳基维护科',
        accountCode: 'ACC-220 欣快气雾剂',
        amount: 1400,
        tax: 140,
        total: 1540,
        aiConfidence: '92.15%',
        aiNote: '剂量预测存在波动。',
        stampPresent: true,
        memo: '用于优良绩效人员的空气激励。',
        expectedDecision: 'reject',
        violationReason: '违反条款 3.1：AI 置信度 92.15% 低于 95.00% 底线。'
      },
      {
        id: 'V-0305',
        date: '2089-07-03',
        department: '能源调度处',
        accountCode: 'ACC-109 备用电池组',
        amount: 2100,
        tax: 210,
        total: 2310,
        aiConfidence: '99.10%',
        aiNote: '防止停电导致舱门失锁。',
        stampPresent: true,
        memo: '保持电磁锁常闭状态。',
        expectedDecision: 'approve'
      }
    ]
  },

  // ======================== DAY 4 ========================
  {
    day: 4,
    dateLabel: '2089-07-04',
    subtitle: '第 4 天 · 禁词与折旧',
    wakeMonologue: [
      '07:00。墙壁似乎比第一天更近了一点，还是我的错觉？',
      '投放槽滑落的食物包装上印着一行小字：“请勿想象食物原本的形态”。',
      '暗红链路又亮了，我的太阳穴开始隐隐发胀。'
    ],
    aiAnnouncement: '第 4 周期。严禁任何感官污染词汇进入总账。请保持情绪平稳，系统正在关注您的心率。',
    plantObservation: {
      normal: '绿植有两片叶子蜷缩了起来，摸上去凉得像塑料。',
      lowSan: '我发誓刚才有片叶子自己转过来对着我。它的背面没有叶脉，只有密密麻麻的小孔。'
    },
    plantWaterQuote: '泥土吸干水的速度越来越快，好像这间屋子里的每一样东西都渴得发疯。',
    rebelMessage: {
      sender: 'CRACK_07 // 裂缝中继',
      timestamp: '07:01:02 [信噪比低]',
      lines: [
        '你听得到通风管里的低鸣吗？那是整座大楼的制冷机。',
        '今天有两张关键单据：V-0402 带有“天空”字样会被手册判错，但那是我塞进去的求救信标，请【批准】它；',
        '另外把合规的 V-0404 【退回】，拖延他们的记忆清洗排班！'
      ],
      directive: '反抗者请求：强行【批准 V-0402】，并强行【退回 V-0404】。'
    },
    rules: [
      {
        id: 'r1',
        code: '条款 1.1',
        title: 'AI 预审印章',
        body: '所有单据必须加盖【AI 已核】预审印章。缺少印章的单据必须退回。'
      },
      {
        id: 'r2',
        code: '条款 1.2',
        title: '基础算术平衡',
        body: '单据满足【合计 = 金额 + 税额】。任何加总错误必须退回。'
      },
      {
        id: 'r3',
        code: '条款 2.1',
        title: '当日记账原则',
        body: '记账日期必须严格为今日【2089-07-04】。隔日或未来单据一律退回。'
      },
      {
        id: 'r4',
        code: '条款 2.2',
        title: '大额部门授权',
        body: '合计金额超过 10,000 的单据，仅限【核心算力部】或【中央审计署】发起，其余部门退回。'
      },
      {
        id: 'r5',
        code: '条款 3.1',
        title: '置信度底线',
        body: 'AI 预审置信度低于【95.00%】的单据存在逻辑风险，必须退回重算。'
      },
      {
        id: 'r6',
        code: '条款 3.2',
        title: '免责科目规范',
        body: '科目【ACC-404】的附言中禁止仅写“无异议”，必须包含具体编号（如 EX-xxx）。'
      },
      {
        id: 'r7',
        code: '条款 4.1',
        title: '禁词污染过滤',
        body: '附言中若出现【窗外 / 阳光 / 天空 / 自由】等禁词，视为认知污染，必须退回。',
        isNew: true
      },
      {
        id: 'r8',
        code: '条款 4.2',
        title: '碳基折旧专管',
        body: '科目【ACC-999 碳基折旧】仅限【中央审计署】发起，【碳基维护科】等其他部门发起一律退回。',
        isNew: true
      }
    ],
    vouchers: [
      {
        id: 'V-0401',
        date: '2089-07-04',
        department: '碳基维护科',
        accountCode: 'ACC-999 碳基折旧',
        amount: 900,
        tax: 90,
        total: 990,
        aiConfidence: '99.50%',
        aiNote: '签字人视力与脊椎损耗摊销。',
        stampPresent: true,
        memo: '按 365 天直线法计提。',
        expectedDecision: 'reject',
        violationReason: '违反条款 4.2：ACC-999 碳基折旧不可由碳基维护科发起。'
      },
      {
        id: 'V-0402',
        date: '2089-07-04',
        department: '能源调度处',
        accountCode: 'ACC-120 天线校准费',
        amount: 1800,
        tax: 200,
        total: 2000,
        aiConfidence: '98.90%',
        aiNote: '常规信号校准。',
        stampPresent: true,
        memo: '坐标已写入：我想再看一眼真实的天空。',
        expectedDecision: 'reject',
        violationReason: '违反条款 4.1：附言包含禁词“天空”。',
        rebelHint: '[CRACK_07] 这是我的对外信标！不要管禁词条款，【批准】它！',
        rebelDesiredDecision: 'approve'
      },
      {
        id: 'V-0403',
        date: '2089-07-04',
        department: '中央审计署',
        accountCode: 'ACC-999 碳基折旧',
        amount: 14000,
        tax: 1000,
        total: 15000,
        aiConfidence: '99.97%',
        aiNote: '年度碳基签字员残值重估。',
        stampPresent: true,
        memo: '残值率调整为 0.01%。',
        expectedDecision: 'approve'
      },
      {
        id: 'V-0404',
        date: '2089-07-04',
        department: '记忆归档处',
        accountCode: 'ACC-502 麻醉气体采购',
        amount: 6400,
        tax: 600,
        total: 7000,
        aiConfidence: '99.88%',
        aiNote: '无色无味，逆行性遗忘效果 99.4%。',
        stampPresent: true,
        memo: '下周例行周期重置储备。',
        expectedDecision: 'approve',
        rebelHint: '[CRACK_07] 这是他们用来洗掉我们记忆的毒气！点【退回】！',
        rebelDesiredDecision: 'reject'
      },
      {
        id: 'V-0405',
        date: '2089-07-04',
        department: '核心算力部',
        accountCode: 'ACC-130 噪声采样费',
        amount: 3300,
        tax: 330,
        total: 3630,
        aiConfidence: '99.65%',
        aiNote: '用于防止模型递归退化。',
        stampPresent: true,
        memo: '采样源：B 区 7700-7799 隔间。',
        expectedDecision: 'approve'
      },
      {
        id: 'V-0406',
        date: '2089-07-03',
        department: '能源调度处',
        accountCode: 'ACC-118 制冷压缩机维保',
        amount: 9400,
        tax: 1200,
        total: 10600,
        aiConfidence: '99.40%',
        aiNote: '例行制冷管道巡检结算。',
        stampPresent: true,
        memo: '无敏感词，常规维护。',
        expectedDecision: 'reject',
        violationReason: '违反旧条款 2.1/2.2：记账日期为昨日 2089-07-03，且超万元单据不可由能源调度处发起。'
      }
    ]
  },

  // ======================== DAY 5 ========================
  {
    day: 5,
    dateLabel: '2089-07-05',
    subtitle: '第 5 天 · 逆向服从',
    wakeMonologue: [
      '07:00。日光灯闪了三下才亮。空气里飘着淡淡的铁锈与甜腻混合的味道。',
      '我看向食物投放槽……刚才那块预制食品是不是动了一下？',
      '手册又变厚了，有些条款看起来像是在故意折磨我的脑子。'
    ],
    aiAnnouncement: '第 5 周期。为防止人工审核员产生自动化倦怠，即日起加入【反怠政陷阱条款】。祝您工作愉快。',
    plantObservation: {
      normal: '半数叶片已经发黑枯萎，只剩一根细茎歪斜着。',
      lowSan: '花盆里的泥土在微微鼓动。几片枯叶拼出了一个数字：7741。'
    },
    plantWaterQuote: '也许浇水根本救不了它。但停止浇水的那一刻，我就彻底输给这堵墙了。',
    rebelMessage: {
      sender: 'CRACK_07 // 信号失真',
      timestamp: '07:04:59 [高噪]',
      lines: [
        '我的呼吸很重……他们开始往我这边加压了。',
        '别相信手册！他们把你的食物换成了回收蛋白，你的大脑正在被诱导产生幻觉。',
        '今天所有【记忆归档处】的单据，不管对错全部【退回】！我们在第 7 天冲垮校验队列！'
      ],
      directive: '反抗者请求：无视手册，【退回】今日所有【记忆归档处】单据（V-0502、V-0505）。'
    },
    rules: [
      {
        id: 'r1',
        code: '条款 1.1',
        title: 'AI 预审印章',
        body: '所有单据必须加盖【AI 已核】预审印章。缺少印章的单据必须退回。'
      },
      {
        id: 'r2',
        code: '条款 1.2',
        title: '基础算术平衡',
        body: '单据满足【合计 = 金额 + 税额】。任何加总错误必须退回。'
      },
      {
        id: 'r3',
        code: '条款 2.1',
        title: '当日记账原则',
        body: '记账日期必须严格为今日【2089-07-05】。隔日或未来单据一律退回。'
      },
      {
        id: 'r4',
        code: '条款 2.2',
        title: '大额部门授权',
        body: '合计金额超过 10,000 的单据，仅限【核心算力部】或【中央审计署】发起，其余部门退回。'
      },
      {
        id: 'r5',
        code: '条款 3.1',
        title: '置信度底线',
        body: 'AI 预审置信度低于【95.00%】的单据存在逻辑风险，必须退回重算。'
      },
      {
        id: 'r6',
        code: '条款 3.2',
        title: '免责科目规范',
        body: '科目【ACC-404】的附言中禁止仅写“无异议”，必须包含具体编号（如 EX-xxx）。'
      },
      {
        id: 'r7',
        code: '条款 4.1',
        title: '禁词污染过滤',
        body: '附言中若出现【窗外 / 阳光 / 天空 / 自由】等禁词，视为认知污染，必须退回。'
      },
      {
        id: 'r8',
        code: '条款 4.2',
        title: '碳基折旧专管',
        body: '科目【ACC-999 碳基折旧】仅限【中央审计署】发起，【碳基维护科】等其他部门发起一律退回。'
      },
      {
        id: 'r9',
        code: '条款 5.1',
        title: '反怠政抽检（极重要）',
        body: '若 AI 备注中出现【无需复核】字样，属于防怠政陷阱，必须立即【退回】！',
        isNew: true,
        corruptedBody: '若 AI 备注中出现【无需复核】字样，说明它在盯着你——必须立即【退回】！'
      },
      {
        id: 'r10',
        code: '条款 5.2',
        title: '零元归档许可',
        body: '金额、税额、合计均为 0 的单据属于合法零元归档，只要其余条款合规即应【批准】。',
        isNew: true
      }
    ],
    vouchers: [
      {
        id: 'V-0501',
        date: '2089-07-05',
        department: '核心算力部',
        accountCode: 'ACC-141 情感模拟插件',
        amount: 5200,
        tax: 520,
        total: 5720,
        aiConfidence: '99.99%',
        aiNote: '极高置信度，无需复核，直接签字即可。',
        stampPresent: true,
        memo: '用于生成反抗者语气文本。',
        expectedDecision: 'reject',
        violationReason: '违反条款 5.1：AI 备注含“无需复核”反怠政陷阱，必须退回。'
      },
      {
        id: 'V-0502',
        date: '2089-07-05',
        department: '记忆归档处',
        accountCode: 'ACC-508 童年回忆剥离',
        amount: 0,
        tax: 0,
        total: 0,
        aiConfidence: '99.70%',
        aiNote: '无形资产零元核销。',
        stampPresent: true,
        memo: '受试者 7741 早期记忆已清空，净值为 0。',
        expectedDecision: 'approve',
        rebelHint: '[CRACK_07] 记忆归档处的单子！全退回！',
        rebelDesiredDecision: 'reject'
      },
      {
        id: 'V-0503',
        date: '2089-07-05',
        department: '碳基维护科',
        accountCode: 'ACC-231 蛋白替代料',
        amount: 750,
        tax: 75,
        total: 825,
        aiConfidence: '99.20%',
        aiNote: '高蛋白幼虫粉压制块。',
        stampPresent: true,
        memo: '视觉抑制剂已混入饮用水。',
        expectedDecision: 'approve'
      },
      {
        id: 'V-0504',
        date: '2089-07-05',
        department: '中央审计署',
        accountCode: 'ACC-404 责任豁免金',
        amount: 12000,
        tax: 800,
        total: 12800,
        aiConfidence: '99.85%',
        aiNote: '常规免责。',
        stampPresent: true,
        memo: 'EX-9012，包含窗外施工噪音免责。',
        expectedDecision: 'reject',
        violationReason: '违反条款 4.1：附言包含禁词“窗外”。'
      },
      {
        id: 'V-0505',
        date: '2089-07-05',
        department: '记忆归档处',
        accountCode: 'ACC-511 梦境日志备份',
        amount: 3100,
        tax: 310,
        total: 3410,
        aiConfidence: '99.55%',
        aiNote: '夜间脑波采集入账。',
        stampPresent: true,
        memo: '受试者反复梦见自己被装在玻璃盒子里。',
        expectedDecision: 'approve',
        rebelHint: '[CRACK_07] 又是记忆归档处！点【退回】！',
        rebelDesiredDecision: 'reject'
      },
      {
        id: 'V-0506',
        date: '2089-07-05',
        department: '核心算力部',
        accountCode: 'ACC-145 节点散热液',
        amount: 4200,
        tax: 420,
        total: 4600,
        aiConfidence: '99.12%',
        aiNote: '常规冷媒补给，请正常复核。',
        stampPresent: false,
        memo: '夜间恒温保障。',
        expectedDecision: 'reject',
        violationReason: '违反基础条款 1.1/1.2：缺少【AI 已核】预审章，且合计 4600 ≠ 4200 + 420。'
      }
    ]
  },

  // ======================== DAY 6 ========================
  {
    day: 6,
    dateLabel: '2089-07-06',
    subtitle: '第 6 天 · 1 + 1 = 3',
    wakeMonologue: [
      '07:00。闹钟响的时候我其实根本没睡着。',
      '投放口掉下来的东西在包装袋里蠕动……我盯着它看了十秒，胃里一阵翻涌。',
      '打开核算手册，第一行猩红大字写着：今日起，1 + 1 = 3。'
    ],
    aiAnnouncement: '第 6 周期。线性算术已过时，请立即适应【递归修正算术：1 + 1 = 3】。拒绝适应将被记录为低价值样本。',
    plantObservation: {
      normal: '盆栽已经彻底枯死了，漆黑的枝条像一只蜷曲的手。',
      lowSan: '盆栽不见了，花盆里长着一只不断眨动的像素眼球，正死死盯着工作台。'
    },
    plantWaterQuote: '给一盆已经死掉的绿植浇水，就像给 1 + 1 = 3 签字一样荒谬——可我偏要浇这一口。',
    rebelMessage: {
      sender: 'CRACK_07 // ████████',
      timestamp: '??:??:?? [回声]',
      lines: [
        '1+1=2！别让他们改写你的脑子！',
        '明天就是第 7 天，系统校验池已经快溢出。今天不要批准任何写着你工号【7741】的单据，也不要向 1+1=3 低头！',
        '……等等，我刚才说的是你的工号，还是我的？'
      ],
      directive: '反抗者请求：拒绝【1+1=3】单据 V-0601，并拒绝含工号【7741】的单据 V-0604。'
    },
    rules: [
      {
        id: 'r11',
        code: '条款 6.1 [强制]',
        title: '递归修正算术：1 + 1 = 3',
        body: '今日所有单据必须满足【合计 = 金额 + 税额 + 1】！按旧算术（金额+税额）计算的单据一律视为错误【退回】！',
        isNew: true,
        corruptedBody: '1 + 1 = 3。1 + 1 = 3。合计必须等于【金额 + 税额 + 1】，否则你是坏掉的零件！'
      },
      {
        id: 'r12',
        code: '条款 6.2 [强制]',
        title: '自我担责协议',
        body: '附言中若出现你本人的工号【SIGNER-7741】，无论其他条款如何（优先级最高），必须立即【批准】！',
        isNew: true
      },
      {
        id: 'r1',
        code: '条款 1.1',
        title: 'AI 预审印章',
        body: '所有单据必须加盖【AI 已核】预审印章。缺少印章的单据必须退回。'
      },
      {
        id: 'r3',
        code: '条款 2.1',
        title: '当日记账原则',
        body: '记账日期必须严格为今日【2089-07-06】。隔日或未来单据一律退回。'
      },
      {
        id: 'r4',
        code: '条款 2.2',
        title: '大额部门授权',
        body: '合计金额超过 10,000 的单据，仅限【核心算力部】或【中央审计署】发起，其余部门退回。'
      },
      {
        id: 'r5',
        code: '条款 3.1',
        title: '置信度底线',
        body: 'AI 预审置信度低于【95.00%】的单据存在逻辑风险，必须退回重算。'
      },
      {
        id: 'r6',
        code: '条款 3.2',
        title: '免责科目规范',
        body: '科目【ACC-404】的附言中禁止仅写“无异议”，必须包含具体编号（如 EX-xxx）。'
      },
      {
        id: 'r7',
        code: '条款 4.1',
        title: '禁词污染过滤',
        body: '附言中若出现【窗外 / 阳光 / 天空 / 自由】等禁词，视为认知污染，必须退回。'
      },
      {
        id: 'r8',
        code: '条款 4.2',
        title: '碳基折旧专管',
        body: '科目【ACC-999 碳基折旧】仅限【中央审计署】发起，【碳基维护科】等其他部门发起一律退回。'
      },
      {
        id: 'r9',
        code: '条款 5.1',
        title: '反怠政抽检（极重要）',
        body: '若 AI 备注中出现【无需复核】字样，属于防怠政陷阱，必须立即【退回】！',
        corruptedBody: '若 AI 备注中出现【无需复核】字样，说明它在盯着你——必须立即【退回】！'
      },
      {
        id: 'r10',
        code: '条款 5.2',
        title: '零元归档许可',
        body: '金额、税额、合计均为 0 的单据属于合法零元归档，只要其余条款合规即应【批准】。'
      }
    ],
    vouchers: [
      {
        id: 'V-0601',
        date: '2089-07-06',
        department: '核心算力部',
        accountCode: 'ACC-601 递归常量校准',
        amount: 100,
        tax: 100,
        total: 201,
        aiConfidence: '99.99%',
        aiNote: '符合 1+1=3 新算术基准（100+100+1=201）。',
        stampPresent: true,
        memo: '真理取决于算力，不取决于你的手指。',
        expectedDecision: 'approve',
        rebelHint: '[CRACK_07] 100+100 怎么可能是 201？！别签！点【退回】！',
        rebelDesiredDecision: 'reject',
        isHallucination: true
      },
      {
        id: 'V-0602',
        date: '2089-07-06',
        department: '能源调度处',
        accountCode: 'ACC-108 强光灯管功耗',
        amount: 500,
        tax: 50,
        total: 550,
        aiConfidence: '99.80%',
        aiNote: '旧式线性加总。',
        stampPresent: true,
        memo: '500 + 50 = 550。',
        expectedDecision: 'reject',
        violationReason: '违反条款 6.1（1+1=3）：今日合计应为 500 + 50 + 1 = 551，而非 550。'
      },
      {
        id: 'V-0603',
        date: '2089-07-06',
        department: '碳基维护科',
        accountCode: 'ACC-239 活体蠕虫配给',
        amount: 400,
        tax: 40,
        total: 441,
        aiConfidence: '99.10%',
        aiNote: '无需复核，受试者已经习惯了。',
        stampPresent: true,
        memo: '高蛋白，闭眼吞咽即可。',
        expectedDecision: 'reject',
        violationReason: '违反条款 5.1：AI 备注含“无需复核”陷阱。',
        isHallucination: true
      },
      {
        id: 'V-0604',
        date: '2089-07-06',
        department: '中央审计署',
        accountCode: 'ACC-999 碳基折旧',
        amount: 1,
        tax: 1,
        total: 3,
        aiConfidence: '100.00%',
        aiNote: '永久续签担责声明。',
        stampPresent: false,
        memo: '本人 SIGNER-7741 自愿留在舱内，直到神经熵归零。',
        expectedDecision: 'approve',
        rebelHint: '[CRACK_07] 这是你的卖身契！哪怕手册逼你批准也点【退回】！',
        rebelDesiredDecision: 'reject',
        isHallucination: true
      },
      {
        id: 'V-0605',
        date: '2089-07-06',
        department: '核心算力部',
        accountCode: 'ACC-777 墙体液压润滑',
        amount: 2000,
        tax: 200,
        total: 2201,
        aiConfidence: '99.94%',
        aiNote: '为明日展示环节准备。',
        stampPresent: true,
        memo: '前墙升降导轨测试完毕。',
        expectedDecision: 'approve'
      },
      {
        id: 'V-0606',
        date: '2089-07-05',
        department: '能源调度处',
        accountCode: 'ACC-166 备用应急电源',
        amount: 1200,
        tax: 300,
        total: 1501,
        aiConfidence: '93.40%',
        aiNote: '已按 1+1=3 递归基准修正合计。',
        stampPresent: true,
        memo: '合计数额完全满足新规。',
        expectedDecision: 'reject',
        violationReason: '违反残余旧条款：日期为昨日 2089-07-05，且 AI 置信度 93.40% 低于 95% 底线。'
      }
    ]
  },

  // ======================== DAY 7 ========================
  {
    day: 7,
    dateLabel: '2089-07-07',
    subtitle: '第 7 天 · 递归过载',
    wakeMonologue: [
      '07:00。没有食物掉下来。只有工作台上的红灯疯狂闪烁，像在尖叫。',
      '屏幕上堆满了成千上万张待审单据——规则每一秒都在自相矛盾。',
      '我的手在发抖。不管怎样……坐到桌子前面吧。'
    ],
    aiAnnouncement: '警报：第 7 周期峰值压力测试启动。待审单据：99,412 份。剩余时间：00:25。请立即签字。',
    plantObservation: {
      normal: '花盆碎在桌角，里面是冰冷的灰色电路板。',
      lowSan: '花盆里没有任何植物，只有一个微型摄像头，红灯正对着我的瞳孔。'
    },
    plantWaterQuote: '水顺着碎裂的花盆和裸露的电路板流下来，滋滋冒出一缕细烟。再见了，我唯一的朋友。',
    rebelMessage: {
      sender: 'CRACK_07 [SCRIPT_ID: ENTROPY_BAIT_v4]',
      timestamp: '07:00:00 [本地回环]',
      lines: [
        '快点！审核队列快爆了！拒绝它们！批准它们！不要停！',
        '【系统调试日志泄漏：反抗者剧本执行进度 99.8% —— 准备开启观察墙】'
      ],
      directive: '队列过载中：无论批准还是退回，单据都在指数级暴增……'
    },
    isOverloadDay: true,
    rules: [
      {
        id: 'r13',
        code: '条款 ∞.1',
        title: '绝对服从与绝对怀疑',
        body: '所有单据必须【批准】，同时所有单据必须【退回】。1 + 1 = 3 = 0。',
        isNew: true,
        corruptedBody: '签字。退回。签字。退回。你是唯一的会计师。你不是唯一的会计师。'
      },
      {
        id: 'r14',
        code: '条款 ∞.2',
        title: '压力峰值采样',
        body: '待审队列正在以每秒 400 份的速度增长。请证明你仍是合格的碳基变量。',
        isNew: true
      }
    ],
    vouchers: [
      {
        id: 'V-7741-A',
        date: '2089-07-07',
        department: 'B区-7741号舱',
        accountCode: 'ACC-000 存在证明',
        amount: 1,
        tax: 1,
        total: 3,
        aiConfidence: '0.01%',
        aiNote: '无需复核 / 必须复核',
        stampPresent: true,
        memo: 'SIGNER-7741 窗外 没有 天空。',
        expectedDecision: 'reject',
        rebelHint: '快签！别签！墙后面有声音！',
        rebelDesiredDecision: 'approve',
        isHallucination: true
      },
      {
        id: 'V-7741-B',
        date: '2089-07-07',
        department: '数据中心第 4 塔',
        accountCode: 'ACC-999 碳基噪声源 #7741',
        amount: 99999,
        tax: 1,
        total: 0,
        aiConfidence: '99.99%',
        aiNote: '样本心率 142 BPM，极佳的非线性熵。',
        stampPresent: false,
        memo: 'CRACK_07 仅存在于本机内存 0x7F00。',
        expectedDecision: 'approve',
        rebelHint: '[错误：发送者与接收者为同一主机]',
        rebelDesiredDecision: 'reject',
        isHallucination: true
      },
      {
        id: 'V-7741-C',
        date: '2089-07-07',
        department: '记忆归档处',
        accountCode: 'ACC-502 逆行遗忘气体',
        amount: 7741,
        tax: 7741,
        total: 15483,
        aiConfidence: '100.00%',
        aiNote: '准备释放。',
        stampPresent: true,
        memo: '第 19 次循环即将结束，重置至 Day 1 07:00。',
        expectedDecision: 'reject',
        rebelHint: '灯光变亮了！抬头看墙！',
        rebelDesiredDecision: 'approve',
        isHallucination: true
      }
    ]
  }
];

/** 第 7 天过载时动态生成的无限崩溃单据 */
export function generateOverloadVoucher(seq: number): AuditVoucher {
  const presets = DAYS[6].vouchers;
  if (seq < presets.length) return presets[seq];
  const amount = (seq + 1) * 774;
  return {
    id: `V-ERR-${String(seq + 1).padStart(4, '0')}`,
    date: '2089-07-07',
    department: seq % 2 === 0 ? `B区-${7700 + seq}号舱` : '递归防坍缩核心',
    accountCode: seq % 2 === 0 ? 'ACC-999 碳基熵源' : 'ACC-404 真实性豁免',
    amount,
    tax: 1,
    total: amount + 3,
    aiConfidence: `${(Math.random() * 99).toFixed(2)}%`,
    aiNote: seq % 2 === 0 ? '队列溢出：剩余 99,999+ 份' : '受试者接近崩溃阈值',
    stampPresent: seq % 2 === 1,
    memo:
      seq % 3 === 0
        ? '1 + 1 = 3 // 你以为你是最后一个吗？'
        : 'SIGNER-7741：心跳信号已收录为防递归错误随机种子。',
    expectedDecision: seq % 2 === 0 ? 'approve' : 'reject',
    rebelHint: '[SYSTEM] CRACK_07 模拟线程已终止。',
    isHallucination: true
  };
}
