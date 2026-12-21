// 《战九边》v2 规则引擎
// 军制、银库、会战剧情与主角机制的大改版。
// 设计原则：
// - 营是可变编制容器；司是兵种、缺员和补员单位。
// - 圣眷、势力统一使用千分位整数；圣眷不再直接决定朝堂行动顺序。
// - 银库与本色粮仓分离；本色军饷统一从驻节地仓库购买。
// - 会战是剧情战斗，失败方战损 ×3；平局按官军胜处理。
// - 机器人也参与圣眷、势力和请饷。

export const COMPANY_SIZE = 500;
export const BATTALION_SIZE = 1000; // 兼容旧引用；新编制不固定为 1000 人。

export const FAVOR_INITIAL = 4000;
export const FAVOR_RESET = 2000;
export const FAVOR_SCALE = 1000;
export const BASE_GRANT_RATE = 0.4;
export const POWER_YEAR_RATE = 0.6;
export const POWER_TO_SILVER = 5;
export const POWER_CARRY_RATE = 0.5;
export const SELF_RAISED_PER_ECONOMY = 400;
export const SEAT_MOVE_COST = 1000;
export const BATTALION_MOVE_COST_PER_DISTANCE = 200;
export const GRAIN_QUOTA_PER_ECONOMY = 6000;
export const GRAIN_QUOTA_MIN = 6000;

// 明末实际存在的营号/营制名。京营、禁兵和省镇营兵各有来源；
// 这里刻意不使用“第一营、第二营”这类序列编号。
// 参考：《明史·兵志》、肖立军《明代省镇营兵制研究》等。详见
// docs/battalion-names.md。
const BATTALION_NAME_POOL = [
  '五军营',
  '神枢营',
  '神机营',
  '四卫营',
  '勇士营',
  '勇卫营',
  '正兵营',
  '奇兵营',
  '游兵营',
  '援兵营',
  '标营',
  '车兵营',
  '战兵营',
  '守兵营',
  '城守营',
  '围子手营',
  '叉刀围子手营',
];

// ------------------------------------------------------------------ 主角
// 主角是玩家的历史身份，独立于九边总督辖区。每位主角只允许一名真人玩家选择。
export const HERO_DEFS = {
  yuan: {
    key: 'yuan',
    name: '袁崇焕',
    desc: '辽东系会战、经略与后金战事战力 +15%。',
    powerLiaodong: 1.15,
  },
  sunchengzong: {
    key: 'sunchengzong',
    name: '孙承宗',
    desc: '辽东系战事战力 +10%；辽东系额外本色消耗 -20%。',
    powerLiaodong: 1.1,
    extraGrainMul: 0.8,
  },
  zu: {
    key: 'zu',
    name: '祖大寿',
    desc: '防御战与守城战战力 +20%；本部战损 -15%。',
    defensePower: 1.2,
    lossMul: 0.85,
  },
  luxiangsheng: {
    key: 'luxiangsheng',
    name: '卢象升',
    desc: '对流寇作战战力 +15%；勤王、增援的额外本色消耗 -50%。',
    powerBandit: 1.15,
    extraGrainMul: 0.5,
  },
  hong: {
    key: 'hong',
    name: '洪承畴',
    desc: '对流寇作战战力 +10%；自筹收入 +10%。',
    powerBandit: 1.1,
    selfRaisedMul: 1.1,
  },
  suntr: {
    key: 'suntr',
    name: '孙传庭',
    desc: '陕西会战与对闯军作战战力 +20%。',
    powerShaanxi: 1.2,
    powerChuang: 1.2,
  },
  caos: {
    key: 'caos',
    name: '大小曹',
    desc: '曹文诏、曹变蛟。对流寇作战战力 +10%；本部战损 -10%。',
    powerBandit: 1.1,
    lossMul: 0.9,
  },
};
export const HERO_KEYS = [
  'yuan',
  'luxiangsheng',
  'hong',
  'zu',
  'caos',
  'sunchengzong',
  'suntr',
];

// 后金势力值同时承担“开局强度/难度”的作用；不再另设一套隐藏难度倍率。
export const DIFFICULTY_DEFS = {
  easy: { key: 'easy', name: '宽', desc: '后金势力 45，野战战力 36,000。', strength: 45, power: 36000 },
  normal: { key: 'normal', name: '如史', desc: '后金势力 60，野战战力 48,000。', strength: 60, power: 48000 },
  hard: { key: 'hard', name: '难', desc: '后金势力 75，野战战力 60,000。', strength: 75, power: 60000 },
};
export const DIFFICULTY_KEYS = Object.keys(DIFFICULTY_DEFS);

// v2 已停用党派机制；旧定义保留备查（当前流程不读取，也不参与初始圣眷/势力分配）。
/*
export const FACTION_DEFS = {
  neiting: { key: 'neiting', name: '内廷', initialFavor: 5, favorCap: null, initialPower: 4 },
  donglin: { key: 'donglin', name: '东林', initialFavor: 2, favorCap: 7, initialPower: 6 },
  guchen: { key: 'guchen', name: '孤臣', initialFavor: 4, favorCap: null, initialPower: 4 },
};
*/

// ------------------------------------------------------------------ 总督辖区
export const ROLE_DEFS = {
  east: {
    name: '东线总督',
    towns: ['辽东', '蓟州', '宣府', '大同', '山西'],
    seat: '蓟州',
    initialBattalions: 8,
    isBorder: true,
  },
  west: {
    name: '西线总督',
    towns: ['延绥', '宁夏', '固原', '甘肃'],
    seat: '延绥',
    initialBattalions: 8,
    isBorder: true,
  },
  jiliao: {
    name: '蓟辽总督',
    towns: ['辽东', '蓟州'],
    seat: '蓟州',
    initialBattalions: 6,
    isBorder: true,
  },
  xuanda: {
    name: '宣大总督',
    towns: ['宣府', '大同', '山西'],
    seat: '大同',
    initialBattalions: 8,
    isBorder: true,
  },
  sanbian: {
    name: '三边总督',
    towns: ['延绥', '宁夏', '固原', '甘肃'],
    seat: '固原',
    initialBattalions: 8,
    isBorder: true,
  },
  premier: {
    name: '五省总理',
    towns: ['郧阳'],
    seat: '郧阳',
    initialBattalions: 4,
    isBorder: false,
    isPremier: true,
  },
};
export const ROLE_SETS = {
  2: ['east', 'west'],
  3: ['jiliao', 'xuanda', 'sanbian'],
  4: ['jiliao', 'xuanda', 'sanbian', 'premier'],
};

// ------------------------------------------------------------------ 军镇
// 每镇独立经济、自筹、经营与粮价。郧阳是五省总理的行辕，不算九边军镇。
export const TOWN_DEFS = [
  { name: '辽东', zone: 'jiliao', defense: 3, economy: 3, grainBase: 1.0, border: true },
  { name: '蓟州', zone: 'jiliao', defense: 3, economy: 4, grainBase: 0.9, border: true },
  { name: '宣府', zone: 'xuanda', defense: 2, economy: 3, grainBase: 0.9, border: true },
  { name: '大同', zone: 'xuanda', defense: 2, economy: 3, grainBase: 1.0, border: true },
  { name: '山西', zone: 'xuanda', defense: 2, economy: 3, grainBase: 1.0, border: true },
  { name: '延绥', zone: 'sanbian', defense: 2, economy: 3, grainBase: 1.1, border: true },
  { name: '宁夏', zone: 'sanbian', defense: 1, economy: 3, grainBase: 1.2, border: true },
  { name: '固原', zone: 'sanbian', defense: 1, economy: 2, grainBase: 1.2, border: true },
  { name: '甘肃', zone: 'sanbian', defense: 1, economy: 2, grainBase: 1.3, border: true },
  { name: '郧阳', zone: 'premier', defense: 0, economy: 3, grainBase: 1.0, border: false },
];
export const REGION_DEFS = [
  { name: '京畿', value: 3 },
  { name: '江南', value: 5 },
  { name: '江西湖广', value: 4 },
  { name: '中原', value: 4 },
  { name: '西北', value: 3 },
  { name: '四川', value: 3 },
  { name: '闽广', value: 3 },
  { name: '西南', value: 2 },
];
export const ZONE_NAMES = { jiliao: '蓟辽', xuanda: '宣大', sanbian: '三边', premier: '总理行辕' };
const INITIAL_TOWN_ECONOMY = TOWN_DEFS.reduce((sum, town) => sum + town.economy, 0);

// ------------------------------------------------------------------ 司与全饷
// power 与 fullPay 均按每人计算；fullPay 是本色折色合计的银粮等价值。
export const COMPANY_TYPES = {
  light: {
    key: 'light',
    name: '轻步兵司',
    power: 0.4,
    fullPay: 0.6,
    lossWeight: 1.3,
    recruitCost: 450,
    refillPerMan: 0.48,
    color: 'light',
  },
  heavy: {
    key: 'heavy',
    name: '重步兵司',
    power: 0.6,
    fullPay: 1.0,
    lossWeight: 1.0,
    recruitCost: 750,
    refillPerMan: 0.8,
    color: 'heavy',
  },
  guard: {
    key: 'guard',
    name: '亲兵司',
    power: 1.0,
    fullPay: 2.0,
    lossWeight: 0.75,
    recruitCost: 1500,
    refillPerMan: 1.6,
    color: 'guard',
  },
};
export const COMPANY_TYPE_KEYS = Object.keys(COMPANY_TYPES);
export const COMPANY_TYPE_NAMES = Object.fromEntries(
  COMPANY_TYPE_KEYS.map((key) => [key, COMPANY_TYPES[key].name]),
);

// ------------------------------------------------------------------ 历史年表
const YEAR_NAMES = [
  '元年', '二年', '三年', '四年', '五年', '六年', '七年', '八年', '九年',
  '十年', '十一年', '十二年', '十三年', '十四年', '十五年', '十六年', '十七年',
];
const EVENT_DEFS = [
  { report: '陕北大旱，饥民蜂起，西营、闯军并起；边报稍靖。', incursion: null, campGain: { xi: 1, chuang: 1 } },
  { report: '蓟辽急报：虏骑近塞，似有东向之态。', eastRecoveredReport: '蓟辽已复，东线暂靖；流寇仍炽。', incursion: { zone: 'jiliao', strength: 4, damageRegion: '京畿', source: 'houjin' }, campGain: { xi: 0, chuang: 1 } },
  { report: '边报稍靖；流寇渐出陕西。', incursion: { zone: 'sanbian', strength: 3, damageRegion: '西北', source: 'xi' }, campGain: { xi: 1, chuang: 0 } },
  { report: '辽东告警：虏骑围大凌河。', eastRecoveredReport: '辽东已复，大凌河旧围不再；西线流寇仍炽。', incursion: { zone: 'jiliao', strength: 4, damageRegion: '京畿', source: 'houjin' }, campGain: { xi: 1, chuang: 1 } },
  { report: '三边急报：虏骑窥边，流寇入陕。', eastRecoveredReport: '辽东已复，北边稍靖；流寇入陕。', incursion: { zone: 'sanbian', strength: 3, damageRegion: '西北', source: 'chuang' }, campGain: { xi: 1, chuang: 1 } },
  { report: '孔有德等降清；边事稍缓，流寇益炽。', eastRecoveredReport: '辽东已复，孔有德旧事不再；流寇益炽。', incursion: null, campGain: { xi: 1, chuang: 1 } },
  { report: '朝廷设置五省总督，专办流寇；边报稍靖。', incursion: null, campGain: { xi: 1, chuang: 1 } },
  { report: '流寇会于荥阳，势愈盛；三边亦警。', incursion: { zone: 'sanbian', strength: 3, damageRegion: '西北', source: 'chuang' }, campGain: { xi: 1, chuang: 2 } },
  { report: '皇太极称帝，国号大清；宣大告警。', eastRecoveredReport: '辽东已复，东线无警；宣大宜固边。', incursion: { zone: 'xuanda', strength: 4, damageRegion: '中原', source: 'houjin' }, campGain: { xi: 0, chuang: 1 } },
  { report: '朝议加派剿饷；边报稍靖。', incursion: null, campGain: { xi: 1, chuang: 1 } },
  { report: '宣大急报：虏骑大举入塞。', eastRecoveredReport: '辽东已复，东线无警；宣大宜固边。', incursion: { zone: 'xuanda', strength: 5, damageRegion: '中原', source: 'houjin' }, campGain: { xi: 0, chuang: 1 } },
  { report: '加派练饷；流寇仍炽。', incursion: null, campGain: { xi: 1, chuang: 1 } },
  { report: '辽东告警：松山被围。', eastRecoveredReport: '辽东已复，松山旧围不再；西线流寇仍炽。', incursion: { zone: 'jiliao', strength: 5, damageRegion: '京畿', source: 'houjin' }, campGain: { xi: 1, chuang: 2 } },
  { report: '闯军破洛阳，流寇大盛。', incursion: null, campGain: { xi: 0, chuang: 2 } },
  { report: '松山失守，辽东告急。', eastRecoveredReport: '辽东已复，松山旧事不再；西线流寇仍炽。', incursion: { zone: 'jiliao', strength: 5, damageRegion: '京畿', source: 'houjin' }, campGain: { xi: 1, chuang: 1 } },
  { report: '闯军入关中，朝野震动。', incursion: null, campGain: { xi: 0, chuang: 2 } },
  { report: '甲申之变：闯军东向，京师告急。', incursion: { zone: 'xuanda', strength: 6, damageRegion: '京畿', source: 'chuang' }, campGain: { xi: 0, chuang: 2 } },
];
export const EVENTS = EVENT_DEFS.map((def, index) => ({
  ...def,
  year: 1628 + index,
  name: YEAR_NAMES[index],
}));

// 粮价年景系数；按 1628-1644 的顺序。宣大、蓟辽有运河或边贸便利，基础价较低。
const GRAIN_YEAR_FACTORS = [
  1.0, 1.05, 1.08, 1.04, 0.95, 0.9, 1.0, 1.08, 1.16, 1.12,
  1.08, 1.12, 1.18, 1.24, 1.32, 1.42, 1.52,
];

// 游戏内“粮价考据”短文；只作氛围与设计解释，不参与计算。
export const GRAIN_PRICE_LORE =
  '边镇粮价 = 驻节地的基础粮价 × 年景系数。蓟辽、宣大靠近长城边贸与京运、民运通道，军屯也较集中，基础价较低；延绥、宁夏、固原、甘肃地处西北，转运脚费高，基础价较高；郧阳背靠湖广粮区，汉水可通。年景系数模拟明末旱蝗、战乱与漕运阻隔：崇祯初年陕西大旱，粮价偏高；中间略有缓和；崇祯十三年以后灾荒与战事交加，粮价逐年腾贵。超过当地仓储与商运承受额度后，继续大批买粮会挤占市场，边际价格逐级上涨。';

// ------------------------------------------------------------------ 会战结果
// 五档常规结果 + 大成功、大失败两个隐藏结果。
const BATTLE_OUTCOMES = {
  critical: { label: '大成功', playerWins: true, winnerFixed: 0, loserFixed: 0, loserRatio: 1, delta: 3 },
  great: { label: '大捷', playerWins: true, winnerFixed: 100, loserFixed: 300, loserRatio: 0.4, delta: 2 },
  win: { label: '小胜', playerWins: true, winnerFixed: 100, loserFixed: 200, loserRatio: 0.2, delta: 1 },
  draw: { label: '不分胜负', playerWins: null, winnerFixed: 100, loserFixed: 100, loserRatio: 0, delta: 0 },
  loss: { label: '小败', playerWins: false, winnerFixed: 100, loserFixed: 200, loserRatio: 0.2, delta: -1 },
  rout: { label: '溃败', playerWins: false, winnerFixed: 100, loserFixed: 300, loserRatio: 0.4, delta: -2 },
  criticalFail: { label: '大失败', playerWins: false, winnerFixed: 0, loserFixed: 0, loserRatio: 1, delta: -3 },
};

const INCURSION_DAMAGE = {
  critical: { town: 0, region: 0, minli: 0 },
  great: { town: 0, region: 0, minli: 0 },
  win: { town: 0, region: 0, minli: 0 },
  draw: { town: 1, region: 0, minli: 0 },
  loss: { town: 1, region: 1, minli: 0 },
  rout: { town: 2, region: 1, minli: 0 },
  criticalFail: { town: 2, region: 2, minli: 5 },
};

// 常备会战席位
export const CAMP_DEFS = {
  xi: { key: 'xi', name: '西营', strength: 2, power: 2000, region: '西北' },
  chuang: { key: 'chuang', name: '闯军', strength: 2, power: 2000, region: '西北' },
};
const CAMP_ROAM = {
  xi: ['西北', '中原', '江西湖广', '四川'],
  chuang: ['西北', '中原', '江西湖广', '京畿'],
};
const CAMP_NAMES = { xi: '西营', chuang: '闯军' };

export const ROLE_CAMPAIGN_TARGETS = {
  east: ['liaodong', 'houjin'],
  west: ['houjin'],
  jiliao: ['liaodong', 'houjin'],
  xuanda: ['liaodong', 'houjin'],
  sanbian: ['houjin'],
  premier: ['houjin'],
};
export const CAMPAIGN_TARGETS = {
  liaodong: { name: '辽东', basePower: 7000 },
  houjin: { name: '后金/清', basePower: 14000, requires: 'liaodong' },
};
export function isCampaignUnlocked(state, targetKey) {
  const def = CAMPAIGN_TARGETS[targetKey];
  if (!def) return false;
  if (targetKey === 'liaodong') {
    return (
      (state.story?.dalingheWon || state.story?.eastLine === 'victory') &&
      !state.story?.eastClosed &&
      !state.story?.liaodongRecovered &&
      (state.story?.liaodongProgress || 0) < 3
    );
  }
  if (targetKey === 'houjin') {
    return Boolean(state.story?.liaodongRecovered) && !state.story?.houjinDestroyed;
  }
  return true;
}
export function canLaunchShenyang(state, player) {
  if (!player || !['east', 'jiliao'].includes(player.roleKey)) return false;
  const story = state.story;
  if (!story) return false;
  return Boolean(
    story.shenyangPending &&
      !story.shenyangResolved &&
      !story.eastClosed &&
      !story.liaodongRecovered &&
      story.shenyangUnlockedYear != null &&
      state.yearIndex > story.shenyangUnlockedYear,
  );
}
export const STORY_BATTLE_NAMES = {
  dalinghe: '大凌河会战',
  songjin: '松锦会战',
  shenyang: '沈阳会战',
  fengyang: '凤阳会战',
  kaifeng: '开封会战',
  shaanxi: '陕西会战',
};

// 各结局的结局剧情；每个约一百字。游戏结束时显示在结局面板。
export const ENDING_TEXTS = {
  大明中兴:
    '崇祯十七年春，辽东故土重归版图，关宁锦防线再度连成一线。开封会战官军与流寇至少战成平手，中原门户未失，朝野终于得到喘息之机。朝廷借此清理欠饷、整编营伍、恢复屯田，九边声势渐振。虽四方疮痍未平，然大明国祚由此再续，后世称之为大明中兴。',
  辽东光复:
    '辽东终于收复，关宁旧疆重归大明，山海关外的烽火暂时平息。然而开封会战未能力压流寇，中原仍在拉锯，陕西与川湖的钱粮也日益枯竭。朝廷虽有收复故土之功，却已无力再发动一场大战。后世称之为辽东光复：雪了旧耻，却没能换回一个真正安稳的天下。',
  偏安:
    '辽西失守，山海关外尽归后金，明军退守关内。朝廷仍保有中原、江南的财赋，却再没有恢复辽东的力量，只能凭蓟辽边墙苟安一时。九边军镇继续耗损，流寇往来如入无人之境，朝中党争与欠饷始终无解。后世称之为偏安：社稷尚存，山河已残，国势再难振作。',
  困局:
    '辽东始终未能收复，九边军镇在连年的边患与欠饷中疲于奔命。国库空虚，本色不继，流寇与虏骑交相煎迫；朝廷既无决战之力，也无退守之策，只能拆东补西地拖过一年又一年。崇祯十七年过去，江山尚在，生机已微。后世称之为困局：不是亡国，却已看不到出路。',
  甲申之变:
    '陕西会战大败，闯军乘胜东出；辽西又已失守，后金压境，明军再无一支可以勤王的完整兵力。京师孤悬，粮饷断绝，城门终被打开。崇祯帝自缢煤山，大明宗社倾覆。甲申之变，既是流寇入京之变，也是九边崩坏、内外俱失之变。',
  大顺:
    '陕西会战失利，闯军破关东入，直抵京师；所幸辽西尚在，宣大、蓟辽诸镇仍能牵制边外。然而朝廷已无兵无饷，中枢先自崩溃，诸镇各怀去就。李自成入京，改元大顺，明朝在北方的统治宣告终结。后世称之为大顺：九边没有亡于辽东，却亡于关中一败。',
  崩溃:
    '国运终于耗尽。辽东、流寇、粮饷、民力，处处都是填不满的窟窿；九边军镇欠饷数月，内地州县十室九空。朝廷既不能战，也不能守，诏令不出都门，疆吏各自为政。大明在内外交困中自行瓦解，未等闯军入京，天下已先崩坏。后世称之为崩溃。',
};

// ------------------------------------------------------------------ 小工具
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const rnd = (state) => state.rng();
const randInt = (state, min, max) => min + Math.floor(rnd(state) * (max - min + 1));
const pick = (state, array) => array[Math.floor(rnd(state) * array.length)];
const fail = (error) => ({ ok: false, error });

function log(state, text) {
  state.log.push({ year: state.year, text });
  if (state.log.length > 500) state.log.splice(0, state.log.length - 500);
}

function townByName(state, name) {
  return state.towns.find((town) => town.name === name) || null;
}
function roleDef(roleKey) {
  return ROLE_DEFS[roleKey];
}
function playerByRole(state, roleKey) {
  return state.players.find((player) => player.roleKey === roleKey) || null;
}
function heroOf(player) {
  return HERO_DEFS[player.hero] || {};
}
function fullPayOfBattalion(battalion) {
  return (battalion.companies || []).reduce(
    (sum, company) => sum + (company.current || 0) * COMPANY_TYPES[company.type].fullPay,
    0,
  );
}
function availableBattalion(battalion) {
  return (battalion.companies || []).some((company) => company.current > 0);
}
function usableBattalions(player) {
  return (player.battalions || []).filter(availableBattalion);
}
function battalionMen(battalion) {
  return (battalion.companies || []).reduce((sum, company) => sum + (company.current || 0), 0);
}
function battalionAuthorized(battalion) {
  return (battalion.companies || []).reduce((sum, company) => sum + (company.authorized || 0), 0);
}
function playerArmyMen(player) {
  return (player.battalions || []).reduce((sum, battalion) => sum + battalionMen(battalion), 0);
}
function playerFullPay(player) {
  return (player.battalions || []).reduce((sum, battalion) => sum + fullPayOfBattalion(battalion), 0);
}
function basePay(player) {
  return playerFullPay(player);
}
function playerSelfRaisedMul(player) {
  const hero = heroOf(player);
  return hero.selfRaisedMul || 1;
}
function townEconomyTotal(state) {
  return (state.towns || []).reduce((sum, town) => sum + town.economy, 0);
}
function playerTowns(player) {
  return player.roleKey === 'premier' ? ['郧阳'] : [...(roleDef(player.roleKey)?.towns || [])];
}
function ownTown(player, name) {
  return playerTowns(player).includes(name);
}
function seatOf(player) {
  return player?.capital || roleDef(player.roleKey)?.seat || '郧阳';
}
function distanceBetweenTowns(from, to) {
  // 九边粗略沿长城线，郧阳视作中原腹地。
  const line = ['辽东', '蓟州', '宣府', '大同', '山西', '延绥', '宁夏', '固原', '甘肃'];
  const aliases = { 郧阳: '山西' };
  const a = aliases[from] || from;
  const b = aliases[to] || to;
  const ia = line.indexOf(a);
  const ib = line.indexOf(b);
  if (ia < 0 || ib < 0) return 3;
  return Math.abs(ia - ib);
}
function distanceGrainRate(from, to) {
  const d = distanceBetweenTowns(from, to);
  return d <= 1 ? 0.05 : d <= 3 ? 0.075 : 0.1;
}

function makeCompany(type) {
  return {
    id: '',
    type,
    authorized: COMPANY_SIZE,
    current: COMPANY_SIZE,
  };
}

function makeBattalion(state, player, station, companies, mix = 0.5) {
  // 营 ID 使用玩家本地序号，保证客户端暂存操作与服务端批量执行时生成相同 ID。
  player.battalionSeq = (player.battalionSeq || 0) + 1;
  const id = `${player.id}-b${player.battalionSeq}`;
  const stationName = station || seatOf(player);
  const nameIndex = (player.battalionSeq - 1) % BATTALION_NAME_POOL.length;
  const nameCycle = Math.floor((player.battalionSeq - 1) / BATTALION_NAME_POOL.length);
  const baseName = BATTALION_NAME_POOL[nameIndex];
  const battalion = {
    id,
    // 营名取自明末实际存在的营号；用完后以驻地作别部后缀，不再回到数字编号。
    name: `${player.name}·${baseName}${nameCycle > 0 ? `（${stationName}）` : ''}`,
    station: stationName,
    payMix: mix,
    companies: companies.map((type, index) => ({ ...makeCompany(type), id: `${id}-${type}-c${index + 1}` })),
  };
  return battalion;
}

function makeInitialBattalions(state, player, count) {
  const towns = playerTowns(player);
  const battalions = [];
  const smallCount = Math.ceil(count / 2);
  for (let index = 0; index < count; index += 1) {
    const big = index >= smallCount;
    const types = big
      ? ['guard', 'heavy', 'heavy', 'light', 'light', 'light']
      : ['guard', 'heavy', 'light', 'light'];
    const station = towns[index % towns.length] || seatOf(player);
    battalions.push(makeBattalion(state, player, station, types));
  }
  return battalions;
}

function assignHero(state, requested, usedHeroes) {
  if (requested && HERO_DEFS[requested] && !usedHeroes.has(requested)) {
    usedHeroes.add(requested);
    return requested;
  }
  const available = HERO_KEYS.filter((key) => !usedHeroes.has(key));
  const hero = available.length > 0 ? available[Math.floor(rnd(state) * available.length)] : HERO_KEYS[0];
  usedHeroes.add(hero);
  return hero;
}

function makePlayer(state, roleKey, heroKey, isBot, seat) {
  const def = roleDef(roleKey);
  const hero = HERO_DEFS[heroKey] || HERO_DEFS[HERR];
  const player = {
    id: roleKey === 'premier' ? (isBot ? 'bot-premier' : 'p-premier') : `p-${roleKey}`,
    roleKey,
    name: hero.name + (isBot ? '（机器人）' : ''),
    hero: heroKey,
    isBot,
    isHuman: !isBot,
    isPremier: roleKey === 'premier',
    isBorder: Boolean(def.isBorder),
    towns: [...def.towns],
    seat,
    capital: def.seat,
    battalionSeq: 0,
    seatMovedThisYear: false,
    movedBattalionsThisYear: [],
    favor: FAVOR_INITIAL,
    power: 0,
    silver: 0,
    grain: 0,
    payRate: 1,
    grainBoughtThisYear: 0,
    recruitCountThisYear: 0,
    recruitCountCarry: 0,
    investCounts: Object.fromEntries(def.towns.map((town) => [town, 0])),
    investCarry: Object.fromEntries(def.towns.map((town) => [town, 0])),
    defenseSelection: { xi: [], chuang: [] },
    battalions: [],
    pleaseSubmitted: false,
    pleaseRequest: 0,
    courtEnded: false,
    planSubmitted: false,
    courtActionsThisYear: 0,
    eliminated: false,
    eliminatedYear: null,
  };
  player.battalions = makeInitialBattalions(state, player, def.initialBattalions);
  return player;
}

// 防止变量名拼写错误；主角缺失时兜底为袁崇焕。
const HERR = 'yuan';

// ------------------------------------------------------------------ 创建对局
export function createGame({
  playerCount = 3,
  heroes = {},
  humanRoles,
  difficulty = 'normal',
  rng = Math.random,
} = {}) {
  if (!ROLE_SETS[playerCount]) throw new Error('玩家数只能是 2、3、4');
  const diff = DIFFICULTY_DEFS[difficulty] || DIFFICULTY_DEFS.normal;
  const roles = [...ROLE_SETS[playerCount]];
  if (playerCount < 4) roles.push('premier');
  const defaultHumanRoles = roles.filter(
    (roleKey) => roleKey !== 'premier' || playerCount === 4,
  );
  const humans = new Set(humanRoles || defaultHumanRoles);
  const usedHeroes = new Set();

  const state = {
    rng,
    playerCount,
    players: [],
    towns: TOWN_DEFS.map((town) => ({ ...town })),
    regions: REGION_DEFS.map((region) => ({ ...region })),
    townDefense: Object.fromEntries(
      TOWN_DEFS.filter((town) => town.border).map((town) => [town.name, town.defense]),
    ),
    camps: {
      xi: { ...CAMP_DEFS.xi, pacified: false, frozen: false, recovering: false, neglectYears: 0, lastSweptYear: null, defendedThisYear: false },
      chuang: { ...CAMP_DEFS.chuang, pacified: false, frozen: false, recovering: false, neglectYears: 0, lastSweptYear: null, defendedThisYear: false },
    },
    houjin: { name: '后金/清', strength: diff.strength, power: diff.power },
    difficulty: diff.key,
    story: {
      dalingheResolved: false,
      dalingheWon: false,
      songjinResolved: false,
      shenyangResolved: false,
      shenyangPending: false,
      shenyangUnlockedYear: null,
      houjinDestroyed: false,
      eastLine: 'none',
      eastSwitches: 0,
      eastClosed: false,
      lostLiaoxi: false,
      liaodongProgress: 0,
      liaodongRecovered: false,
      fengyangResolved: false,
      kaifengResolved: false,
      kaifengBanditWin: false,
      kaifengAtLeastDraw: false,
      shaanxiResolved: false,
      shaanxiResult: null,
      kaifengCheckThisYear: false,
    },
    minli: 60,
    yearIndex: 0,
    year: 1628,
    yearName: '',
    phase: 'setup',
    event: null,
    incursion: null,
    central: {
      treasury: 0,
      baseGrantTotal: 0,
      baseGrantPaid: 0,
      extraPool: 0,
      baseGrants: {},
      hasPaidBase: false,
    },
    please: {
      order: [],
      resolved: false,
      current: null,
      results: [],
    },
    plan: null,
    deploy: {
      order: [],
      index: 0,
      currentId: null,
      done: false,
    },
    log: [],
    gameOver: false,
    endReason: null,
    endingTitle: null,
    finalScore: null,
    lastSettlement: [],
    nextBattalionId: 1,
    initialPower: 0,
    initialDefense: TOWN_DEFS.filter((town) => town.border).reduce((sum, town) => sum + town.defense, 0),
    suppressLimit: 2,
  };

  let seat = 0;
  for (const roleKey of roles) {
    const isBot = !humans.has(roleKey);
    let heroKey = heroes[roleKey];
    if (heroKey && usedHeroes.has(heroKey)) {
      // 重复选择时由 engine 自动补一个未使用主角。
      heroKey = null;
    }
    if (!isBot) {
      if (heroKey && HERO_DEFS[heroKey] && !usedHeroes.has(heroKey)) {
        usedHeroes.add(heroKey);
      } else {
        heroKey = assignHero(state, null, usedHeroes);
      }
    } else {
      heroKey = assignHero(state, heroKey, usedHeroes);
    }
    const player = makePlayer(state, roleKey, heroKey, isBot, seat);
    state.players.push(player);
    seat += 1;
  }

  state.initialPower = state.players.reduce(
    (sum, player) => sum + playerArmyPower(player),
    0,
  );

  beginYear(state);
  return state;
}

function playerArmyPower(player) {
  return (player.battalions || []).reduce(
    (sum, battalion) =>
      sum +
      (battalion.companies || []).reduce(
        (companySum, company) =>
          companySum + (company.current || 0) * COMPANY_TYPES[company.type].power,
        0,
      ),
    0,
  );
}

export function byId(state, id) {
  return state.players.find((player) => player.id === id) || null;
}
export function getPower(state, player) {
  return player?.power || 0;
}
export function getFavor(player) {
  return player?.favor || 0;
}

// ------------------------------------------------------------------ 统计与军政状态
export function computeStats(state) {
  const regionSum = state.regions.reduce((sum, region) => sum + region.value, 0);
  const economy = clamp(Math.round((60 * regionSum) / 27), 0, 100);
  const totalPower = state.players.reduce(
    (sum, player) => sum + playerArmyPower(player),
    0,
  );
  const totalDefense = Object.values(state.townDefense).reduce(
    (sum, value) => sum + value,
    0,
  );
  const growth = Math.max(0, (totalPower - state.initialPower) / 1000);
  const military = clamp(
    Math.round(
      55 +
        2 * Math.sqrt(growth) +
        5 * (totalDefense - state.initialDefense),
    ),
    0,
    100,
  );
  const minli = clamp(state.minli, 0, 100);
  const guoyun = clamp(Math.round((economy + military + minli) / 3), 0, 100);
  return { economy, military, minli, guoyun };
}

function yearGrainFactor(state) {
  return GRAIN_YEAR_FACTORS[state.yearIndex] || 1;
}

function grainBasePrice(state, player) {
  const town = townByName(state, seatOf(player));
  return (town?.grainBase || 1.2) * yearGrainFactor(state);
}

function grainQuota(state, player) {
  const town = townByName(state, seatOf(player));
  return Math.max(GRAIN_QUOTA_MIN, (town?.economy || 2) * GRAIN_QUOTA_PER_ECONOMY);
}

function grainQuote(state, player, quantity) {
  let left = Math.max(0, Math.floor(Number(quantity) || 0));
  if (left <= 0) return { cost: 0, quantity: 0, nextPrice: grainBasePrice(state, player) };
  const basePrice = grainBasePrice(state, player);
  const quota = grainQuota(state, player);
  const already = player.grainBoughtThisYear || 0;
  let cost = 0;
  let freeLeft = Math.max(0, quota - already);
  if (freeLeft > 0) {
    const cheap = Math.min(left, freeLeft);
    cost += cheap * basePrice;
    left -= cheap;
  }
  let beyond = Math.max(0, already - quota);
  while (left > 0) {
    const level = Math.floor(beyond / 1000);
    const blockCap = 1000 - (beyond % 1000);
    const take = Math.min(left, blockCap);
    const price = basePrice * (1 + 0.06 * level);
    cost += take * price;
    left -= take;
    beyond += take;
  }
  return {
    cost: Math.ceil(cost),
    quantity: Math.max(0, Math.floor(Number(quantity) || 0)),
    nextPrice: basePrice * (1 + 0.06 * Math.floor(Math.max(0, already + (quantity || 0) - quota) / 1000)),
  };
}

export function getGrainQuote(state, player, quantity) {
  return grainQuote(state, player, quantity);
}

export function getGrainInfo(state, player) {
  const town = townByName(state, seatOf(player));
  return {
    town: town?.name || seatOf(player),
    townBasePrice: town?.grainBase || 1.2,
    yearFactor: yearGrainFactor(state),
    basePrice: grainBasePrice(state, player),
    quota: grainQuota(state, player),
    bought: player.grainBoughtThisYear || 0,
    nextPrice: grainQuote(state, player, 1).cost,
  };
}

export function getMilitaryStatus(state, player) {
  let needSilver = 0;
  let needGrain = 0;
  let basePayValue = 0;
  let weightedReadiness = 0;
  const payRate = clamp(player.payRate == null ? 1 : Number(player.payRate), 0, 1);
  const battalionReadiness = {};
  for (const battalion of player.battalions || []) {
    const rawMix = battalion.payMix == null ? 0.5 : Number(battalion.payMix);
    const mix = clamp(Number.isFinite(rawMix) ? rawMix : 0.5, 0, 1);
    let silverNeed = 0;
    let grainNeed = 0;
    let fullPayValue = 0;
    for (const company of battalion.companies || []) {
      const type = COMPANY_TYPES[company.type];
      const fullPay = (company.current || 0) * type.fullPay;
      fullPayValue += fullPay;
      const issued = fullPay * payRate;
      grainNeed += issued * mix;
      silverNeed += issued * (1 - mix);
    }
    needSilver += silverNeed;
    needGrain += grainNeed;
    basePayValue += fullPayValue;
    battalion._needSilver = silverNeed;
    battalion._needGrain = grainNeed;
    battalion._fullPay = fullPayValue;
    battalion._mix = mix;
  }
  needSilver = Math.ceil(needSilver);
  needGrain = Math.ceil(needGrain);
  const silverRate = needSilver > 0 ? Math.min(1, player.silver / needSilver) : 1;
  const grainRate = needGrain > 0 ? Math.min(1, player.grain / needGrain) : 1;
  for (const battalion of player.battalions || []) {
    const mix = battalion._mix == null ? 0.5 : battalion._mix;
    const readiness = payRate * (mix * grainRate + (1 - mix) * silverRate);
    battalionReadiness[battalion.id] = readiness;
    weightedReadiness += readiness * (battalion._fullPay || 0);
    delete battalion._needSilver;
    delete battalion._needGrain;
    delete battalion._fullPay;
    delete battalion._mix;
  }
  const coeff = basePayValue > 0 ? weightedReadiness / basePayValue : 1;
  return {
    needSilver,
    needGrain,
    basePay: Math.ceil(basePayValue),
    issuedPay: Math.ceil(basePayValue * payRate),
    payRate,
    silverRate,
    grainRate,
    coeff,
    battalionReadiness,
    grainPrice: grainBasePrice(state, player),
    grainQuota: grainQuota(state, player),
    grainBought: player.grainBoughtThisYear || 0,
  };
}

export function getBattleCost(battalions) {
  // 仅保留旧界面的占位接口。新规则下普通战斗不再另收固定战费，只收额外本色。
  return { silver: 0, grain: 0, battalions };
}

function centralTreasuryTotal(state) {
  const stats = computeStats(state);
  const economyScale = townEconomyTotal(state) / INITIAL_TOWN_ECONOMY;
  return Math.max(
    0,
    Math.round(80000 * (stats.guoyun / 100) * Math.max(0.5, economyScale)),
  );
}

function addPowerToPlayer(player, amount) {
  player.power = Math.max(0, (player.power || 0) + Math.floor(amount));
}

function payBaseGrant(state) {
  const treasury = centralTreasuryTotal(state);
  const players = state.players;
  const basePayTotal = players.reduce((sum, player) => sum + basePay(player), 0);
  const desiredTotal = basePayTotal * BASE_GRANT_RATE;
  const ratio = desiredTotal > 0 ? Math.min(1, treasury / desiredTotal) : 0;
  let paid = 0;
  state.central = {
    treasury,
    baseGrantTotal: desiredTotal,
    baseGrantPaid: 0,
    extraPool: 0,
    baseGrants: {},
    hasPaidBase: ratio > 0,
  };
  for (const player of players) {
    const grant = Math.floor(basePay(player) * BASE_GRANT_RATE * ratio);
    player.silver += grant;
    state.central.baseGrants[player.id] = grant;
    paid += grant;
  }
  state.central.baseGrantPaid = paid;
  state.central.extraPool = Math.max(0, treasury - paid);
  return state.central;
}

function collectSelfRaised(state) {
  for (const player of state.players) {
    const total = playerTowns(player).reduce((sum, name) => {
      const town = townByName(state, name);
      return sum + (town?.economy || 0) * SELF_RAISED_PER_ECONOMY;
    }, 0);
    const grant = Math.floor(total * playerSelfRaisedMul(player));
    player.silver += grant;
    player._selfRaised = grant;
  }
}

function annualPowerIncome(state) {
  for (const player of state.players) {
    const gain = Math.floor(player.favor * POWER_YEAR_RATE);
    addPowerToPlayer(player, gain);
    player._annualPower = gain;
  }
}

function resetYearlyFlags(state) {
  for (const player of state.players) {
    player.pleaseSubmitted = false;
    player.pleaseRequest = 0;
    player.courtEnded = false;
    player.planSubmitted = false;
    player.grainBoughtThisYear = 0;
    player.courtActionsThisYear = 0;
    player.seatMovedThisYear = false;
    player.movedBattalionsThisYear = [];
    player._liaodongSuccessThisYear = false;
    player._selfRaised = 0;
    player._annualPower = 0;
    if (player.isPremier) player.defenseSelection = { xi: [], chuang: [] };
  }
  for (const key of ['xi', 'chuang']) {
    if (state.camps[key]) state.camps[key].defendedThisYear = false;
  }
  state.central = {
    treasury: 0,
    baseGrantTotal: 0,
    baseGrantPaid: 0,
    extraPool: 0,
    baseGrants: {},
    hasPaidBase: false,
  };
  state.please = { order: [], resolved: false, current: null, results: [] };
  state.plan = null;
  state.deploy = { order: [], index: 0, currentId: null, done: false };
}

function clampCampsBeforeFengyang(state) {
  if (state.yearIndex >= 7) return;
  for (const key of ['xi', 'chuang']) {
    const camp = state.camps[key];
    if (!camp) continue;
    camp.pacified = false;
    camp.strength = Math.max(1, camp.strength);
    camp.power = Math.max(500, camp.power);
  }
}

function applyEventCampGrowth(state) {
  for (const key of ['xi', 'chuang']) {
    const camp = state.camps[key];
    if (!camp || camp.pacified) continue;
    // 凤阳大胜后的冻结期与恢复期不走事件增长。
    if (camp.frozen) continue;
    if (camp.recovering) {
      camp.strength = Math.min(10, camp.strength + 1);
      camp.power += 1000;
      log(state, `${camp.name} 流寇元气渐复：势力 ${camp.strength}、战力 ${camp.power}。`);
      continue;
    }
    const gain = state.event?.campGain?.[key] || 0;
    if (gain > 0) {
      camp.strength = Math.min(10, camp.strength + gain);
      camp.power += gain * 1000;
      log(state, `${camp.name} 势力 +${gain}（现 ${camp.strength}，战力 ${camp.power}）。`);
    }
  }
}

function updateCampFrozenState(state) {
  for (const key of ['xi', 'chuang']) {
    const camp = state.camps[key];
    if (!camp) continue;
    if (camp.frozen && camp.lastSweptYear != null && state.year - camp.lastSweptYear >= 3) {
      camp.frozen = false;
      camp.recovering = true;
      log(state, `${camp.name} 连续三年未被进剿，流寇开始恢复。`);
    }
    if (camp.pacified) {
      camp.strength = 0;
      camp.power = 0;
    }
    if (!camp.pacified && camp.power < 500 && state.yearIndex >= 7) {
      camp.strength = 0;
      camp.power = 0;
      camp.pacified = true;
      log(state, `${camp.name} 已无力再起，正式平息。`);
    }
  }
}

function moveCamps(state) {
  if (state.yearIndex === 0) return;
  for (const key of ['xi', 'chuang']) {
    const camp = state.camps[key];
    if (!camp || camp.pacified) continue;
    const options = CAMP_ROAM[key].filter((region) => region !== camp.region);
    if (options.length === 0) continue;
    camp.region = pick(state, options);
  }
}

function incursionSourceInfo(state, sourceKey) {
  if (sourceKey === 'houjin') {
    return {
      key: 'houjin',
      name: state.houjin.name || '后金/清',
      power: Math.max(0, state.houjin.power || 0),
      strength: Math.max(0, state.houjin.strength || 0),
      pacified: false,
      houjin: true,
    };
  }
  const camp = state.camps?.[sourceKey];
  if (!camp) return null;
  return {
    key: sourceKey,
    name: camp.name,
    power: Math.max(0, camp.power || 0),
    strength: Math.max(0, camp.strength || 0),
    pacified: Boolean(camp.pacified),
    camp,
  };
}

function generateIncursion(state) {
  const inc = state.event?.incursion;
  if (!inc) {
    state.incursion = null;
    return;
  }
  const sourceKey = inc.source || 'houjin';
  const source = incursionSourceInfo(state, sourceKey);
  if (!source || source.pacified || source.power <= 0) {
    state.incursion = null;
    return;
  }
  const zoneTowns = state.towns.filter((town) => town.zone === inc.zone && town.border);
  if (zoneTowns.length === 0) {
    state.incursion = null;
    return;
  }
  const targetTown = pick(state, zoneTowns).name;
  const defender = state.players.find((player) => player.isBorder && player.towns.includes(targetTown)) || null;
  state.incursion = {
    zone: inc.zone,
    targetTown,
    defenderId: defender?.id || null,
    strength: Math.max(1, inc.strength + randInt(state, -1, 1)),
    damageRegion: inc.damageRegion,
    source: sourceKey,
    sourceName: source.name,
    resolved: false,
    attackerName: source.name,
  };
}

function initialStoryState() {
  return {
    dalingheResolved: false,
    dalingheWon: false,
    songjinResolved: false,
    shenyangResolved: false,
    shenyangPending: false,
    shenyangUnlockedYear: null,
    houjinDestroyed: false,
    eastLine: 'none',
    eastSwitches: 0,
    eastClosed: false,
    lostLiaoxi: false,
    liaodongProgress: 0,
    liaodongRecovered: false,
    fengyangResolved: false,
    kaifengResolved: false,
    kaifengBanditWin: false,
    kaifengAtLeastDraw: false,
    shaanxiResolved: false,
    shaanxiResult: null,
  };
}

// ------------------------------------------------------------------ 年首
export function beginYear(state) {
  const baseEvent = EVENTS[state.yearIndex];
  const eastPeace = Boolean(state.story?.liaodongRecovered || state.story?.houjinDestroyed);
  let event = baseEvent;
  if (eastPeace && baseEvent.eastRecoveredReport) {
    event = { ...baseEvent, report: baseEvent.eastRecoveredReport };
    if (event.incursion?.source === 'houjin') event.incursion = null;
  }
  state.event = event;
  state.year = event.year;
  state.yearName = event.name;
  state.incursion = null;
  state.lastSettlement = [];
  state.phase = 'setup';
  resetYearlyFlags(state);
  applyEventCampGrowth(state);
  updateCampFrozenState(state);
  clampCampsBeforeFengyang(state);
  if (finishEarlyPeace(state, true)) return;
  moveCamps(state);
  generateIncursion(state);

  collectSelfRaised(state);
  annualPowerIncome(state);
  payBaseGrant(state);

  const humanPlayers = state.players.filter((player) => player.isHuman);
  state.phase = state.central.extraPool > 0 ? 'please' : 'court';
  state.please = {
    order: state.players
      .slice()
      .sort((a, b) => b.favor - a.favor || a.seat - b.seat)
      .map((player) => player.id),
    resolved: false,
    current: null,
    results: [],
  };
  log(
    state,
    `—— 崇祯${event.name} —— ${event.report}`,
  );
  if (state.central.extraPool > 0) {
    // 机器人在请饷阶段会自动申报全部势力；真人在界面中申报。
    for (const player of state.players) {
      if (!player.isBot) continue;
      player.pleaseRequest = player.power;
      player.pleaseSubmitted = true;
      log(state, `${player.name} 自动申报请饷 ${player.pleaseRequest} 势力。`);
    }
    if (state.players.every((player) => player.pleaseSubmitted)) resolvePlease(state);
  } else if (state.players.every((player) => player.isBot)) {
    // 没有真人时继续自动推进。
    startCourt(state);
  }
}

// ------------------------------------------------------------------ 请饷
function resolvePlease(state) {
  if (state.phase !== 'please' || state.please.resolved) return;
  const order = state.please.order.map((id) => byId(state, id)).filter(Boolean);
  const lastId = order[order.length - 1]?.id;
  const results = [];
  for (const player of order) {
    if (!player.pleaseSubmitted) continue;
    const requestPower = Math.max(0, Math.min(player.power, Math.floor(player.pleaseRequest || 0)));
    const requestSilver = requestPower * POWER_TO_SILVER;
    const pool = state.central.extraPool;
    const cap = player.id === lastId ? pool : Math.floor(pool / 2);
    let grantSilver = Math.min(requestSilver, cap, pool);
    // 保持每点势力对应 POWER_TO_SILVER 两，避免出现小数势力。
    grantSilver = Math.floor(grantSilver / POWER_TO_SILVER) * POWER_TO_SILVER;
    const powerCost = grantSilver / POWER_TO_SILVER;
    player.power -= powerCost;
    player.silver += grantSilver;
    state.central.extraPool -= grantSilver;
    const result = {
      playerId: player.id,
      requestedPower: requestPower,
      requestedSilver: requestSilver,
      grantedSilver: grantSilver,
      spentPower: powerCost,
      partial: grantSilver < requestSilver,
    };
    results.push(result);
    if (grantSilver > 0) {
      log(
        state,
        `${player.name} 请饷：申报 ${requestPower} 势力，实发 ${grantSilver} 两${
          result.partial ? '（未能全额发放）' : ''
        }，扣 ${powerCost} 势力。`,
      );
    } else if (requestPower > 0) {
      log(state, `${player.name} 请饷：申报 ${requestPower} 势力，中央银库无银可发。`);
    }
  }
  state.please.results = results;
  state.please.resolved = true;
  state.please.current = null;
  state.phase = 'court';
  startCourt(state);
}

export function submitPlease(state, playerId, amount) {
  if (state.phase !== 'please') return fail('现在不是请饷阶段。');
  const player = byId(state, playerId);
  if (!player) return fail('找不到该玩家。');
  if (player.pleaseSubmitted) return fail('你已经申报过请饷。');
  if (player.isBot) return fail('机器人请饷由系统自动处理。');
  const value = Number(amount);
  if (!Number.isFinite(value) || value < 0 || !Number.isInteger(value)) {
    return fail('请饷势力必须是非负整数。');
  }
  player.pleaseRequest = Math.min(player.power, value);
  player.pleaseSubmitted = true;
  log(state, `${player.name} 申报请饷 ${player.pleaseRequest} 势力。`);
  if (state.players.every((item) => item.pleaseSubmitted)) resolvePlease(state);
  return { ok: true };
}

function startCourt(state) {
  state.phase = 'court';
  for (const player of state.players) {
    if (player.isBot && !player.courtEnded) {
      autoBotCourt(state, player);
      player.courtEnded = true;
    }
  }
  if (state.players.every((player) => player.courtEnded)) startStoryPlan(state);
}

// ------------------------------------------------------------------ 朝堂
function ensureCourt(state, playerId) {
  if (state.phase !== 'court') return fail('现在不是朝堂阶段。');
  const player = byId(state, playerId);
  if (!player) return fail('找不到该玩家。');
  if (player.courtEnded) return fail('你已经结束朝堂行动。');
  return { ok: true, player };
}

function normalCourtActionGuard(state, playerId) {
  const checked = ensureCourt(state, playerId);
  if (!checked.ok) return checked;
  const player = checked.player;
  return { ok: true, player };
}

export function setPayMix(state, playerId, battalionId, mix) {
  const guard = normalCourtActionGuard(state, playerId);
  if (!guard.ok) return guard;
  const player = guard.player;
  const battalion = player.battalions.find((item) => item.id === battalionId);
  if (!battalion) return fail('找不到该营。');
  const value = Number(mix);
  if (!Number.isFinite(value) || value < 0 || value > 1) {
    return fail('本色比例必须在 0% 到 100% 之间。');
  }
  battalion.payMix = Math.round(value * 100) / 100;
  return { ok: true };
}

export function setPayRate(state, playerId, rate) {
  const guard = normalCourtActionGuard(state, playerId);
  if (!guard.ok) return guard;
  const player = guard.player;
  const value = Number(rate);
  if (!Number.isFinite(value) || value < 0 || value > 1) {
    return fail('发饷比例必须在 0% 到 100% 之间。');
  }
  player.payRate = Math.round(value * 100) / 100;
  log(
    state,
    `${player.name} 设置发饷比例 ${Math.round(player.payRate * 100)}%；未发部分留在自己仓库。`,
  );
  return { ok: true };
}

export function buyGrain(state, playerId, quantity) {
  const guard = normalCourtActionGuard(state, playerId);
  if (!guard.ok) return guard;
  const player = guard.player;
  const qty = Math.floor(Number(quantity));
  if (!Number.isFinite(qty) || qty <= 0) return fail('购买数量必须是正整数。');
  const quote = grainQuote(state, player, qty);
  if (quote.cost > player.silver) {
    return fail(`银两不足：需要 ${quote.cost} 两，现有 ${player.silver} 两。`);
  }
  player.silver -= quote.cost;
  player.grain += qty;
  player.grainBoughtThisYear += qty;
  player.courtActionsThisYear += 1;
  log(
    state,
    `${player.name} 采购本色 ${qty} 石，花费 ${quote.cost} 两（${seatOf(player)}粮价）。`,
  );
  return { ok: true, cost: quote.cost };
}

function recruitCost(player) {
  return Math.max(0, Math.floor(player.recruitCountThisYear || 0));
}

function applyRecruitSurcharge(player, baseCost) {
  return Math.ceil(baseCost * (1 + 0.05 * recruitCost(player)));
}

export function addCompany(state, playerId, battalionId, type) {
  const guard = normalCourtActionGuard(state, playerId);
  if (!guard.ok) return guard;
  const player = guard.player;
  const battalion = player.battalions.find((item) => item.id === battalionId);
  if (!battalion) return fail('找不到该营。');
  const def = COMPANY_TYPES[type];
  if (!def) return fail('未知的司兵种。');
  const cost = applyRecruitSurcharge(player, def.recruitCost);
  if (player.silver < cost) return fail(`银两不足：增添${def.name}需要 ${cost} 两。`);
  player.silver -= cost;
  battalion.companies.push({ ...makeCompany(type), id: `${battalion.id}-${type}-c${battalion.companies.length + 1}` });
  player.recruitCountThisYear += 1;
  player.courtActionsThisYear += 1;
  log(state, `${player.name} 为${battalion.name}增添${def.name}，花费 ${cost} 两。`);
  return { ok: true, cost };
}

export function newBattalion(state, playerId, station, type) {
  const guard = normalCourtActionGuard(state, playerId);
  if (!guard.ok) return guard;
  const player = guard.player;
  const def = COMPANY_TYPES[type];
  if (!def) return fail('未知的司兵种。');
  const targetStation = station || seatOf(player);
  if (!ownTown(player, targetStation)) return fail('只能在本辖区军镇或行辕建营。');
  const companyCost = applyRecruitSurcharge(player, def.recruitCost);
  const overheadBase = 1200 * (1 + 0.1 * player.battalions.length);
  const overhead = Math.ceil(overheadBase * (1 + 0.05 * recruitCost(player)));
  const cost = companyCost + overhead;
  if (player.silver < cost) {
    return fail(`银两不足：新建${def.name}营需要 ${cost} 两（含营部费 ${overhead} 两）。`);
  }
  player.silver -= cost;
  const battalion = makeBattalion(state, player, targetStation, [type]);
  player.battalions.push(battalion);
  player.recruitCountThisYear += 1;
  player.courtActionsThisYear += 1;
  log(
    state,
    `${player.name} 新建一营（${def.name}），驻${targetStation}，司兵 500 人，花费 ${cost} 两。`,
  );
  return { ok: true, cost };
}

export function refillCompany(state, playerId, battalionId, companyId) {
  const guard = normalCourtActionGuard(state, playerId);
  if (!guard.ok) return guard;
  const player = guard.player;
  const battalion = player.battalions.find((item) => item.id === battalionId);
  if (!battalion) return fail('找不到该营。');
  const company = battalion.companies.find((item) => item.id === companyId);
  if (!company) return fail('找不到该司。');
  const missing = Math.max(0, (company.authorized || COMPANY_SIZE) - (company.current || 0));
  if (missing <= 0) return fail('该司没有缺员。');
  const def = COMPANY_TYPES[company.type];
  const cost = Math.ceil(applyRecruitSurcharge(player, missing * def.refillPerMan));
  if (player.silver < cost) return fail(`银两不足：补满该司需要 ${cost} 两。`);
  player.silver -= cost;
  company.current = company.authorized || COMPANY_SIZE;
  player.recruitCountThisYear += 1;
  player.courtActionsThisYear += 1;
  log(
    state,
    `${player.name} 为${battalion.name}的${def.name}补员 ${missing} 人，花费 ${cost} 两。`,
  );
  return { ok: true, cost };
}

function refillPlan(player, battalions) {
  let count = Math.max(0, Math.floor(player.recruitCountThisYear || 0));
  let total = 0;
  const entries = [];
  for (const battalion of battalions) {
    for (const company of battalion.companies || []) {
      const missing = Math.max(0, (company.authorized || COMPANY_SIZE) - (company.current || 0));
      if (missing <= 0) continue;
      const def = COMPANY_TYPES[company.type];
      const cost = Math.ceil(missing * def.refillPerMan * (1 + 0.05 * count));
      entries.push({ battalion, company, cost });
      total += cost;
      count += 1;
    }
  }
  return { entries, total };
}

function commitRefillPlan(state, player, plan, label) {
  if (plan.entries.length === 0) return fail('没有缺员需要补。');
  if (plan.total > player.silver) {
    return fail(`银两不足：${label}需要 ${plan.total} 两，现有 ${player.silver} 两。`);
  }
  player.silver -= plan.total;
  for (const entry of plan.entries) {
    entry.company.current = entry.company.authorized || COMPANY_SIZE;
    player.recruitCountThisYear += 1;
    player.courtActionsThisYear += 1;
  }
  log(state, `${player.name} ${label} ${plan.entries.length} 个司，花费 ${plan.total} 两。`);
  return { ok: true, cost: plan.total, companies: plan.entries.length };
}

export function refillBattalion(state, playerId, battalionId) {
  const guard = normalCourtActionGuard(state, playerId);
  if (!guard.ok) return guard;
  const player = guard.player;
  const battalion = player.battalions.find((item) => item.id === battalionId);
  if (!battalion) return fail('找不到该营。');
  return commitRefillPlan(state, player, refillPlan(player, [battalion]), `一键补满${battalion.name}`);
}

export function refillAll(state, playerId) {
  const guard = normalCourtActionGuard(state, playerId);
  if (!guard.ok) return guard;
  const player = guard.player;
  return commitRefillPlan(state, player, refillPlan(player, player.battalions || []), '全体补员');
}

export function moveSeat(state, playerId, townName) {
  const guard = normalCourtActionGuard(state, playerId);
  if (!guard.ok) return guard;
  const player = guard.player;
  const target = String(townName || '');
  if (!ownTown(player, target) || !townByName(state, target)) {
    return fail('只能把驻节地迁到本辖区军镇或行辕。');
  }
  if (seatOf(player) === target) return fail('驻节地已经在当地。');
  if (player.seatMovedThisYear) return fail('本年已经迁过一次驻节地。');
  if (player.silver < SEAT_MOVE_COST) {
    return fail(`银两不足：迁驻节地需要 ${SEAT_MOVE_COST} 两。`);
  }
  player.silver -= SEAT_MOVE_COST;
  const oldSeat = seatOf(player);
  player.capital = target;
  player.seatMovedThisYear = true;
  player.courtActionsThisYear += 1;
  log(state, `${player.name} 将驻节地从${oldSeat}迁到${target}，花费 ${SEAT_MOVE_COST} 两。`);
  return { ok: true, cost: SEAT_MOVE_COST, seat: target };
}

export function getBattalionMoveCost(fromTown, toTown) {
  return Math.max(1, distanceBetweenTowns(fromTown, toTown)) * BATTALION_MOVE_COST_PER_DISTANCE;
}

export function moveBattalion(state, playerId, battalionId, townName) {
  const guard = normalCourtActionGuard(state, playerId);
  if (!guard.ok) return guard;
  const player = guard.player;
  const battalion = player.battalions.find((item) => item.id === battalionId);
  if (!battalion) return fail('找不到该营。');
  const target = String(townName || '');
  if (!ownTown(player, target) || !townByName(state, target)) {
    return fail('只能把营调到本辖区军镇或行辕。');
  }
  if (battalion.station === target) return fail('该营已经在当地。');
  if ((player.movedBattalionsThisYear || []).includes(battalion.id)) {
    return fail('该营本年已经调动过一次。');
  }
  const cost = getBattalionMoveCost(battalion.station, target);
  if (player.silver < cost) {
    return fail(`银两不足：调动该营需要 ${cost} 两。`);
  }
  const oldStation = battalion.station;
  player.silver -= cost;
  battalion.station = target;
  player.movedBattalionsThisYear = [...(player.movedBattalionsThisYear || []), battalion.id];
  player.courtActionsThisYear += 1;
  log(state, `${player.name} 将${battalion.name}从${oldStation}调往${target}，花费 ${cost} 两。`);
  return { ok: true, cost, station: target };
}

export function investTown(state, playerId, townName) {
  const guard = normalCourtActionGuard(state, playerId);
  if (!guard.ok) return guard;
  const player = guard.player;
  if (!ownTown(player, townName)) return fail('只能经营本辖区军镇或行辕。');
  const town = townByName(state, townName);
  if (!town) return fail('找不到该军镇。');
  const count = player.investCounts[townName] || 0;
  const cost = Math.ceil(500 * town.economy * (1 + 0.15 * count));
  if (player.silver < cost) return fail(`银两不足：经营${townName}需要 ${cost} 两。`);
  player.silver -= cost;
  town.economy += 1;
  player.investCounts[townName] = count + 1;
  player.courtActionsThisYear += 1;
  log(state, `${player.name} 经营${townName}：经济 +1（现 ${town.economy}），花费 ${cost} 两。`);
  return { ok: true, cost };
}

export function setDefenseSelection(state, playerId, campKey, battalionIds) {
  const guard = normalCourtActionGuard(state, playerId);
  if (!guard.ok) return guard;
  const player = guard.player;
  if (!player.isPremier) return fail('只有五省总理需要设置常规防御营。');
  if (!['xi', 'chuang'].includes(campKey)) return fail('未知的流寇营头。');
  const ids = [...new Set(Array.isArray(battalionIds) ? battalionIds : [])];
  if (ids.length === 0) {
    player.defenseSelection[campKey] = [];
    return { ok: true, cleared: true };
  }
  let selectedMen = 0;
  for (const id of ids) {
    const battalion = player.battalions.find((item) => item.id === id);
    if (!battalion || !availableBattalion(battalion)) return fail('所选营不存在或已无可用兵员。');
    selectedMen += battalionMen(battalion);
  }
  if (selectedMen > playerArmyMen(player) * 0.5) {
    return fail('总理每次防御最多调度总兵力的 50%。');
  }
  player.defenseSelection[campKey] = ids;
  log(state, `${player.name} 设置对${CAMP_NAMES[campKey]}的常规防御营。`);
  return { ok: true };
}

export function endCourt(state, playerId) {
  const checked = ensureCourt(state, playerId);
  if (!checked.ok) return checked;
  const player = checked.player;
  if (player.isBot) return fail('机器人由系统行动。');
  player.courtEnded = true;
  log(state, `${player.name} 结束朝堂行动。`);
  if (state.players.every((item) => item.courtEnded)) startStoryPlan(state);
  return { ok: true };
}

function autoBotCourt(state, player) {
  try {
    // 默认本色五成，先把本年本色需求补到接近满额。
    for (const battalion of player.battalions) {
      if (battalion.payMix == null) battalion.payMix = 0.5;
    }
    const status = getMilitaryStatus(state, player);
    const need = Math.max(0, Math.ceil(status.needGrain - player.grain));
    if (need > 0 && player.silver > 0) {
      // 分块购买，避免因为超过余额而整笔失败。
      let left = need;
      while (left > 0) {
        let low = 0;
        let high = left;
        let best = 0;
        while (low <= high) {
          const mid = Math.floor((low + high) / 2);
          if (mid > 0 && grainQuote(state, player, mid).cost <= player.silver) {
            best = mid;
            low = mid + 1;
          } else {
            high = mid - 1;
          }
        }
        if (best <= 0) break;
        buyGrain(state, player.id, best);
        left -= best;
      }
    }
    // 先补缺员，避免机器人在连续会战后无兵可用。
    let repair = 0;
    while (repair < 2 && player.silver > 1200) {
      const depleted = (player.battalions || [])
        .flatMap((battalion) =>
          (battalion.companies || [])
            .filter((company) => (company.current || 0) < (company.authorized || COMPANY_SIZE))
            .map((company) => ({ battalion, company })),
        )
        .sort((a, b) => (a.company.current || 0) - (b.company.current || 0))[0];
      if (!depleted) break;
      const before = player.silver;
      refillCompany(state, player.id, depleted.battalion.id, depleted.company.id);
      if (player.silver === before) break;
      repair += 1;
    }
    if (usableBattalions(player).length === 0 && player.silver > 2000) {
      const type = 'light';
      newBattalion(state, player.id, seatOf(player), type);
    }
    // 留一点银两后，优先给低经济军镇做经营，否则补一个轻步兵司。
    if (player.silver > 2500) {
      const town = playerTowns(player)
        .map((name) => townByName(state, name))
        .filter(Boolean)
        .sort((a, b) => a.economy - b.economy)[0];
      if (town) {
        const cost = Math.ceil(500 * town.economy * (1 + 0.15 * (player.investCounts[town.name] || 0)));
        if (cost <= player.silver) {
          investTown(state, player.id, town.name);
        }
      }
    }
  } catch (error) {
    // 机器人朝堂失败时不应影响真人行动；保留错误日志。
    log(state, `${player.name} 的自动朝堂行动出现异常：${error.message}。`);
  }
}

// ------------------------------------------------------------------ 战斗基础
function heroPowerMultiplier(player, battle) {
  const hero = heroOf(player);
  let mult = 1;
  if (battle.theater === 'liaodong' && hero.powerLiaodong) mult = Math.max(mult, hero.powerLiaodong);
  if (battle.theater === 'bandit' && hero.powerBandit) mult = Math.max(mult, hero.powerBandit);
  if (battle.theater === 'shaanxi' && hero.powerShaanxi) mult = Math.max(mult, hero.powerShaanxi);
  if (battle.enemyKind === 'chuang' && hero.powerChuang) mult = Math.max(mult, hero.powerChuang);
  if (battle.defense && hero.defensePower) mult = Math.max(mult, hero.defensePower);
  return mult;
}

function heroLossMultiplier(player) {
  return heroOf(player).lossMul || 1;
}

function heroExtraGrainMultiplier(player, battle) {
  const hero = heroOf(player);
  if (!hero.extraGrainMul) return 1;
  if (player.hero === 'sunchengzong') {
    return battle.theater === 'liaodong' ? hero.extraGrainMul : 1;
  }
  if (player.hero === 'luxiangsheng') {
    const isReinforce =
      battle.kind === 'eastStory' ||
      (battle.kind === 'westStory' && !player.isPremier) ||
      (battle.kind === 'incursion' && player.id !== battle.defenderId);
    return isReinforce ? hero.extraGrainMul : 1;
  }
  return hero.extraGrainMul;
}

function battalionPower(player, battalion, readiness) {
  const status = readiness;
  return (battalion.companies || []).reduce((sum, company) => {
    if (!company.current) return sum;
    const def = COMPANY_TYPES[company.type];
    const rate = status.battalionReadiness[battalion.id] ?? status.coeff;
    return sum + company.current * def.power * rate;
  }, 0);
}

function selectAllUsableIds(player) {
  return usableBattalions(player).map((battalion) => battalion.id);
}

function selectDefenseIds(player, fraction = 0.5) {
  const usable = usableBattalions(player);
  if (usable.length === 0) return [];
  const totalMen = usable.reduce((sum, battalion) => sum + battalionMen(battalion), 0);
  const cap = totalMen * fraction;
  const selected = [];
  let men = 0;
  for (const battalion of usable) {
    const count = battalionMen(battalion);
    if (selected.length === 0 || men + count <= cap) {
      selected.push(battalion.id);
      men += count;
    }
  }
  return selected;
}

function premierDefenseExtraGrain(player, ids) {
  const totalMen = playerArmyMen(player);
  const selected = (player.battalions || []).filter((battalion) => ids.includes(battalion.id));
  const selectedMen = selected.reduce((sum, battalion) => sum + battalionMen(battalion), 0);
  const selectedPay = selected.reduce((sum, battalion) => sum + fullPayOfBattalion(battalion), 0);
  if (selectedMen <= 0) return 0;
  const freeMen = totalMen * 0.25;
  const chargeableMen = Math.max(0, selectedMen - freeMen);
  return selectedPay * (chargeableMen / selectedMen) * 0.05;
}

function extraGrainForBattle(state, player, battle, ids) {
  if (battle.skipExtra) return 0;
  if (!ids || ids.length === 0) return 0;
  let grain = 0;
  const selectedBattalions = (player.battalions || []).filter((battalion) => ids.includes(battalion.id));
  if (battle.kind === 'eastStory') {
    for (const battalion of selectedBattalions) {
      const rate = distanceGrainRate(battalion.station, '辽东');
      grain += fullPayOfBattalion(battalion) * rate;
    }
  } else if (battle.kind === 'westStory') {
    if (player.isPremier) {
      grain = premierDefenseExtraGrain(player, ids);
    } else {
      grain = selectedBattalions.reduce((sum, battalion) => sum + fullPayOfBattalion(battalion), 0) * 0.05;
    }
  } else if (battle.kind === 'premierDefense') {
    grain = premierDefenseExtraGrain(player, ids);
  } else if (battle.kind === 'campaign') {
    grain = selectedBattalions.reduce((sum, battalion) => sum + fullPayOfBattalion(battalion), 0) * (player.isPremier ? 0.05 : 0.15);
  } else if (battle.kind === 'assist') {
    grain = selectedBattalions.reduce((sum, battalion) => sum + fullPayOfBattalion(battalion), 0) * 0.05;
  } else if (battle.kind === 'incursion' && player.id !== battle.defenderId) {
    for (const battalion of selectedBattalions) {
      const rate = distanceGrainRate(battalion.station, battle.targetTown);
      grain += fullPayOfBattalion(battalion) * rate;
    }
  }
  return Math.ceil(grain * heroExtraGrainMultiplier(player, battle));
}

function payAdditionalGrain(state, player, required) {
  if (required <= 0) return { paid: 0, rate: 1 };
  const want = Math.ceil(required);
  const paid = Math.min(player.grain, want);
  player.grain -= paid;
  return { paid, rate: want > 0 ? paid / want : 1 };
}

function allocateProportional(total, items, weightOf) {
  if (total <= 0 || items.length === 0) return items.map(() => 0);
  const weights = items.map((item) => Math.max(0, weightOf(item)));
  const weightSum = weights.reduce((sum, weight) => sum + weight, 0);
  if (weightSum <= 0) return items.map(() => 0);
  const result = weights.map((weight) => Math.floor((total * weight) / weightSum));
  let remainder = total - result.reduce((sum, value) => sum + value, 0);
  const order = weights
    .map((weight, index) => ({ index, frac: (total * weight) / weightSum - result[index] }))
    .sort((a, b) => b.frac - a.frac || a.index - b.index);
  let cursor = 0;
  while (remainder > 0) {
    result[order[cursor % order.length].index] += 1;
    remainder -= 1;
    cursor += 1;
  }
  return result;
}

function applyCasualtiesToBattalions(player, ids, casualties) {
  if (casualties <= 0 || ids.length === 0) return 0;
  const selected = (player.battalions || []).filter((battalion) => ids.includes(battalion.id));
  const companies = [];
  for (const battalion of selected) {
    for (const company of battalion.companies || []) {
      if (company.current > 0) {
        companies.push({
          battalion,
          company,
          weight: company.current * COMPANY_TYPES[company.type].lossWeight,
        });
      }
    }
  }
  const totalMen = companies.reduce((sum, item) => sum + item.company.current, 0);
  const wanted = Math.min(totalMen, Math.max(0, Math.ceil(casualties)));
  if (wanted <= 0) return 0;
  const losses = allocateProportional(wanted, companies, (item) => item.weight);
  let applied = 0;
  for (let index = 0; index < companies.length; index += 1) {
    const item = companies[index];
    const loss = Math.min(item.company.current, losses[index]);
    item.company.current -= loss;
    applied += loss;
  }
  return applied;
}

function battleRoll(state, playerPower, enemyPower) {
  const ratio = enemyPower > 0 ? playerPower / enemyPower : 0;
  // 每多 20% 相对战力算一个完整台阶；台阶数不封顶。
  // 每个台阶在判定分上相当于 8 分（即 5 个 d100 点数）。
  const powerSteps = enemyPower > 0 ? Math.floor((ratio - 1) / 0.2 + 1e-9) : 0;
  const powerEdge = powerSteps * 8;
  if (playerPower <= 0 && enemyPower <= 0) {
    return { tier: 'draw', roll: null, auto: false, playerPower, enemyPower, powerSteps, powerEdge };
  }
  if (enemyPower <= 0) {
    return { tier: 'win', roll: null, auto: true, playerPower, enemyPower, powerSteps, powerEdge };
  }
  if (playerPower <= 0) {
    return { tier: 'loss', roll: null, auto: true, playerPower, enemyPower, powerSteps, powerEdge };
  }
  const roll = randInt(state, 1, 100);
  if (roll === 1) return { tier: 'critical', roll, auto: false, playerPower, enemyPower, powerSteps, powerEdge };
  if (roll === 100) return { tier: 'criticalFail', roll, auto: false, playerPower, enemyPower, powerSteps, powerEdge };
  const score = (roll - 50.5) * 1.6 + powerEdge;
  let tier = 'draw';
  if (score >= 60) tier = 'great';
  else if (score >= 20) tier = 'win';
  else if (score > -20) tier = 'draw';
  else if (score > -60) tier = 'loss';
  else tier = 'rout';
  return { tier, roll, auto: false, score, playerPower, enemyPower, powerSteps, powerEdge };
}

function scaleLossSpec(spec, multiplier) {
  return {
    fixed: Math.max(0, Number(spec?.fixed) || 0) * multiplier,
    ratio: Math.max(0, Number(spec?.ratio) || 0) * multiplier,
  };
}

function lossForSpec(force, spec) {
  if (!force || force <= 0) return 0;
  const fixed = Math.max(0, Number(spec?.fixed) || 0);
  const ratio = Math.max(0, Number(spec?.ratio) || 0);
  return Math.min(force, Math.max(0, Math.ceil(fixed + force * ratio)));
}

function addFavor(state, player, delta) {
  if (!player || !delta) return;
  player.favor = Math.max(0, (player.favor || 0) + Math.floor(delta));
  if (player.favor > 0) return;
  resetFavorAtZero(state, player, '圣眷归零');
}

function resetFavorAtZero(state, player, reason) {
  if (!player) return;
  player.favor = FAVOR_RESET;
  player.power = 0;
  log(state, `${player.name} 因${reason}清空原有影响力，圣眷恢复至 2,000。`);
}

function checkNoArmy(state) {
  for (const player of state.players) {
    if (!player.isHuman) continue;
    if (usableBattalions(player).length === 0) {
      resetFavorAtZero(state, player, '无可用营编制');
    }
  }
}

function resolveBattle(state, battle, commitments) {
  const valid = commitments
    .map((entry) => {
      const player = byId(state, entry.playerId);
      if (!player) return null;
      const ids = (entry.battalionIds || []).filter((id) => {
        const battalion = player.battalions.find((item) => item.id === id);
        return battalion && availableBattalion(battalion);
      });
      if (ids.length === 0) return null;
      return { player, ids };
    })
    .filter(Boolean);

  let totalPower = 0;
  let totalMen = 0;
  const details = [];
  for (const entry of valid) {
    const required = extraGrainForBattle(state, entry.player, battle, entry.ids);
    const paid = payAdditionalGrain(state, entry.player, required);
    const mobility = required > 0 ? 0.5 + 0.5 * paid.rate : 1;
    const status = getMilitaryStatus(state, entry.player);
    const selected = entry.player.battalions.filter((battalion) => entry.ids.includes(battalion.id));
    let power = 0;
    let men = 0;
    for (const battalion of selected) {
      power += battalionPower(entry.player, battalion, status);
      men += battalionMen(battalion);
    }
    power *= heroPowerMultiplier(entry.player, battle) * mobility;
    if (battle.defenseBonus && entry.player.isHuman || battle.defenseBonus && entry.player.isBot) {
      // 城防只作为守方额外战力，具体值由调用方给出。
    }
    totalPower += power;
    totalMen += men;
    details.push({
      player: entry.player,
      ids: entry.ids,
      power,
      men,
      extraRequired: required,
      extraPaid: paid.paid,
      mobility,
      status,
    });
  }
  if (battle.defenseBonus) totalPower += battle.defenseBonus;

  const enemyPower = Math.max(0, Number(battle.enemyPower) || 0);
  const roll = battleRoll(state, totalPower, enemyPower);
  const outcome = BATTLE_OUTCOMES[roll.tier];
  const effectiveWin = outcome.playerWins !== false;
  const playerSpec = effectiveWin
    ? { fixed: outcome.winnerFixed, ratio: 0 }
    : scaleLossSpec(
        { fixed: outcome.loserFixed, ratio: outcome.loserRatio },
        battle.isBattle ? 3 : 1,
      );
  const enemySpec = effectiveWin
    ? scaleLossSpec(
        { fixed: outcome.loserFixed, ratio: outcome.loserRatio },
        battle.isBattle ? 3 : 1,
      )
    : { fixed: outcome.winnerFixed, ratio: 0 };

  const playerWanted = lossForSpec(totalMen, playerSpec);
  const playerLosses = [];
  if (playerWanted > 0 && details.length > 0) {
    const shares = allocateProportional(playerWanted, details, (entry) => entry.men);
    for (let index = 0; index < details.length; index += 1) {
      const entry = details[index];
      const loss = Math.min(entry.men, Math.ceil(shares[index] * heroLossMultiplier(entry.player)));
      const applied = applyCasualtiesToBattalions(entry.player, entry.ids, loss);
      playerLosses.push({ playerId: entry.player.id, loss: applied });
    }
  }
  const enemyLoss = lossForSpec(enemyPower, enemySpec);

  return {
    battle,
    totalPower,
    enemyPower,
    roll,
    outcome,
    effectiveWin,
    playerLosses,
    enemyLoss,
    totalMen,
    playerSpec,
    enemySpec,
    details,
  };
}

function summarizeBattle(result) {
  const rollText = result.roll.roll != null
    ? `投 1d100 = ${result.roll.roll}`
    : result.totalPower <= 0
      ? '我军无战力'
      : result.enemyPower <= 0
        ? '敌军无战力'
        : '自动判定';
  return `我军战力约 ${Math.round(result.totalPower)}，敌军 ${Math.round(result.enemyPower)}；${rollText}；结果：${result.outcome.label}${result.effectiveWin ? '（官军胜）' : ''}`;
}

function battleReportLines(result) {
  const battle = result.battle || {};
  const roll = result.roll || {};
  const lines = [];
  lines.push(`【战报·${battle.name || '未知战事'}】`);
  const details = result.details || [];
  if (details.length === 0) {
    lines.push('参战：官军无可用营。');
  } else {
    const parts = details.map((entry) => {
      const extra = entry.extraRequired > 0
        ? `；额外本色 ${Math.round(entry.extraPaid)}/${Math.round(entry.extraRequired)} 石（机动 ${Math.round((entry.mobility ?? 1) * 100)}%）`
        : '';
      return `${entry.player.name}：${entry.ids.length} 营 / ${entry.men} 人，战力 ${Math.round(entry.power)}${extra}`;
    });
    lines.push(`参战：${parts.join('；')}。`);
  }
  const sourceText = battle.sourceName ? `（来源：${battle.sourceName}）` : '';
  lines.push(
    `敌军战力 ${Math.round(result.enemyPower || 0)}${sourceText}；我军总战力 ${Math.round(result.totalPower || 0)}。`,
  );
  if (roll.roll != null) {
    const stepText = `${roll.powerSteps >= 0 ? '+' : ''}${roll.powerSteps ?? 0}`;
    const edgeText = `${(roll.powerEdge ?? 0) >= 0 ? '+' : ''}${roll.powerEdge ?? 0}`;
    const scoreText = roll.score != null ? `；判定分 ${roll.score.toFixed(1)}` : '';
    lines.push(
      `掷 1d100 = ${roll.roll}；战力台阶 ${stepText}（每 20% 一阶）；战力修正 ${edgeText}${scoreText}；结果：${result.outcome.label}${result.effectiveWin ? '（官军胜）' : '（官军败）'}。`,
    );
  } else {
    lines.push(
      `自动判定（${result.totalPower <= 0 ? '我军无战力' : result.enemyPower <= 0 ? '敌军无战力' : '战力不足以掷骰'}）；结果：${result.outcome.label}${result.effectiveWin ? '（官军胜）' : '（官军败）'}。`,
    );
  }
  if (result.finalRounds != null) lines.push(`车轮战：共 ${result.finalRounds} 轮。`);
  const losses = result.playerLosses || [];
  const names = new Map(details.map((entry) => [entry.player.id, entry.player.name]));
  const totalLoss = losses.reduce((sum, entry) => sum + (entry.loss || 0), 0);
  const lossParts = losses
    .filter((entry) => entry.loss > 0)
    .map((entry) => `${names.get(entry.playerId) || entry.playerId} ${entry.loss} 人`);
  lines.push(
    `官军战损 ${totalLoss} 人${lossParts.length ? `（${lossParts.join('，')}）` : ''}；敌军战力损失 ${Math.round(result.enemyLoss || 0)}。`,
  );
  return lines;
}

function logBattleReport(state, result) {
  for (const line of battleReportLines(result)) log(state, line);
}

function applyBattleFavor(state, participants, result) {
  const delta = (result.outcome.delta || 0) * FAVOR_SCALE;
  if (!delta) return;
  for (const player of participants) {
    addFavor(state, player, delta);
  }
}

function participantsFromCommitments(state, commitments) {
  return commitments
    .map((entry) => byId(state, entry.playerId))
    .filter(Boolean);
}

// ------------------------------------------------------------------ 剧情会战定义
function getActiveStoryBattles(state) {
  const story = state.story;
  const battles = [];
  const borderHumansOrBots = state.players.filter((player) => player.isBorder);
  const others = state.players.filter((player) => !player.isPremier);
  const premier = state.players.find((player) => player.isPremier);

  let east = null;
  if (story.dalingheResolved === false && state.yearIndex === 3 && !story.eastClosed && !story.liaodongRecovered) {
    east = 'dalinghe';
  } else if (
    !story.songjinResolved &&
    state.yearIndex >= 13 &&
    state.yearIndex <= 14 &&
    story.eastLine === 'failure' &&
    !story.eastClosed &&
    !story.liaodongRecovered
  ) {
    east = 'songjin';
  }
  if (east) {
    const make = (enemyScale, defense, isBattle) => ({
      id: east,
      kind: 'eastStory',
      name: STORY_BATTLE_NAMES[east],
      mandatoryIds: borderHumansOrBots.map((player) => player.id),
      optionalIds: [],
      enemyKind: 'houjin',
      theater: 'liaodong',
      defense,
      isBattle,
      enemyPower: Math.round(state.houjin.power * enemyScale),
      targetTown: '辽东',
    });
    if (east === 'dalinghe') battles.push(make(0.5, true, true));
    else if (east === 'songjin') battles.push(make(0.75, true, true));
  }

  if (!story.fengyangResolved && state.yearIndex === 7) {
    battles.push({
      id: 'fengyang',
      kind: 'westStory',
      name: STORY_BATTLE_NAMES.fengyang,
      mandatoryIds: premier ? [premier.id] : [],
      optionalIds: others.filter((player) => player.id !== premier?.id).map((player) => player.id),
      enemyKind: 'camps',
      theater: 'bandit',
      defense: true,
      isBattle: true,
      enemyPower: Math.round(state.camps.xi.power + state.camps.chuang.power),
    });
  } else if (
    !story.kaifengResolved &&
    state.yearIndex >= 8 &&
    state.yearIndex <= 14 &&
    story.fengyangResolved &&
    state.camps.xi.strength + state.camps.chuang.strength >= 8
  ) {
    battles.push({
      id: 'kaifeng',
      kind: 'westStory',
      name: STORY_BATTLE_NAMES.kaifeng,
      mandatoryIds: premier ? [premier.id] : [],
      optionalIds: others.filter((player) => player.id !== premier?.id).map((player) => player.id),
      enemyKind: 'camps',
      theater: 'bandit',
      defense: true,
      isBattle: true,
      enemyPower: Math.round(state.camps.xi.power + state.camps.chuang.power),
    });
  }
  if (story.kaifengBanditWin && !story.shaanxiResolved && state.yearIndex === 16) {
    battles.push({
      id: 'shaanxi',
      kind: 'westStory',
      name: STORY_BATTLE_NAMES.shaanxi,
      mandatoryIds: premier ? [premier.id] : [],
      optionalIds: others.filter((player) => player.id !== premier?.id).map((player) => player.id),
      enemyKind: 'chuang',
      theater: 'shaanxi',
      defense: true,
      isBattle: true,
      multiRound: true,
      enemyPower: Math.round(state.camps.chuang.power),
    });
  }
  return battles;
}

function battleEligibility(battle, player) {
  if (battle.mandatoryIds.includes(player.id)) return 'mandatory';
  if (battle.optionalIds.includes(player.id)) return 'optional';
  return null;
}

function validatePlanForPlayer(state, player, plan) {
  if (!plan || typeof plan !== 'object') return fail('参战方案格式不正确。');
  const allowed = {};
  for (const battle of state.plan.battles) {
    const eligibility = battleEligibility(battle, player);
    if (!eligibility) continue;
    allowed[battle.id] = eligibility;
  }
  const any = state.plan.battles.some((battle) => battle.id in plan);
  if (!any) {
    for (const battle of state.plan.battles) {
      if (battleEligibility(battle, player) === 'mandatory' && selectAllUsableIds(player).length > 0) {
        return fail(`必须参加${battle.name}，至少派出一个营。`);
      }
    }
    return { ok: true, selections: {} };
  }
  const selectedAcross = new Set();
  const selections = {};
  for (const battle of state.plan.battles) {
    if (!allowed[battle.id]) continue;
    const ids = Array.isArray(plan[battle.id]) ? plan[battle.id] : [];
    if (allowed[battle.id] === 'mandatory' && ids.length === 0 && selectAllUsableIds(player).length > 0) {
      return fail(`${battle.name}是强制会战，至少派出一个营。`);
    }
    for (const id of ids) {
      if (selectedAcross.has(id)) return fail('同一营不能同时参加东线和西线会战。');
      selectedAcross.add(id);
      const battalion = player.battalions.find((item) => item.id === id);
      if (!battalion || !availableBattalion(battalion)) return fail('所选营不存在或已无可用兵员。');
    }
    selections[battle.id] = [...new Set(ids)];
  }
  for (const battle of state.plan.battles) {
    if (battle.id !== 'shaanxi' || !allowed[battle.id]) continue;
    const ids = selections[battle.id] || [];
    const allIds = selectAllUsableIds(player);
    if (player.isPremier && ids.length !== allIds.length) {
      return fail('陕西会战总理必须投入全部可用营。');
    }
    if (['west', 'sanbian'].includes(player.roleKey) && ids.length > 0 && ids.length !== allIds.length) {
      return fail('陕西会战中西线/三边若参战，必须投入全部可用营。');
    }
  }
  if (allowed.fengyang || allowed.kaifeng) {
    const storyBattle = state.plan.battles.find((battle) => allowed[battle.id] && battle.kind === 'westStory');
    if (player.isPremier && storyBattle) {
      const selected = state.plan.battles
        .filter((battle) => allowed[battle.id] && battle.kind === 'westStory')
        .flatMap((battle) => selections[battle.id] || []);
      const men = (player.battalions || [])
        .filter((battalion) => selected.includes(battalion.id))
        .reduce((sum, battalion) => sum + battalionMen(battalion), 0);
      if (men > playerArmyMen(player) * 0.5) {
        return fail('总理每次防御最多调度总兵力的 50%。');
      }
    }
  }
  return { ok: true, selections };
}

function autoPlanForPlayer(state, player) {
  const plan = {};
  for (const battle of state.plan.battles) {
    const eligibility = battleEligibility(battle, player);
    if (!eligibility) continue;
    if (eligibility === 'optional') {
      plan[battle.id] = [];
      continue;
    }
    const usable = usableBattalions(player).map((battalion) => battalion.id);
    if (battle.id === 'shaanxi' && player.isPremier) {
      plan[battle.id] = usable;
    } else if (battle.kind === 'westStory' && player.isPremier) {
      plan[battle.id] = selectDefenseIds(player, 0.5);
    } else {
      plan[battle.id] = usable;
    }
  }
  return plan;
}

function beginPlanTurn(state) {
  if (state.phase !== 'plan') return;
  const plan = state.plan;
  while (plan.index < plan.order.length) {
    const player = byId(state, plan.order[plan.index]);
    if (!player) {
      plan.index += 1;
      continue;
    }
    const eligible = plan.battles.some((battle) => battleEligibility(battle, player));
    if (!eligible) {
      plan.index += 1;
      continue;
    }
    if (player.isBot) {
      const selections = autoPlanForPlayer(state, player);
      const validation = validatePlanForPlayer(state, player, selections);
      if (validation.ok) {
        plan.plans[player.id] = validation.selections;
        plan.submitted[player.id] = true;
      }
      plan.index += 1;
      continue;
    }
    plan.currentId = player.id;
    return;
  }
  plan.currentId = null;
  resolveStoryBattles(state);
}

function startStoryPlan(state) {
  checkNoArmy(state);
  const battles = getActiveStoryBattles(state);
  if (battles.length === 0) {
    resolveAutoBattles(state);
    return;
  }
  state.phase = 'plan';
  state.plan = {
    kind: 'story',
    battles,
    order: state.players
      .slice()
      .sort((a, b) => a.seat - b.seat)
      .map((player) => player.id),
    index: 0,
    currentId: null,
    plans: {},
    submitted: {},
  };
  beginPlanTurn(state);
}

export function submitPlan(state, playerId, plan) {
  if (state.phase !== 'plan') return fail('现在不是会战部署阶段。');
  if (state.plan.currentId !== playerId) return fail('还没有轮到你部署会战。');
  const player = byId(state, playerId);
  if (!player) return fail('找不到该玩家。');
  const validation = validatePlanForPlayer(state, player, plan);
  if (!validation.ok) return validation;
  state.plan.plans[player.id] = validation.selections;
  state.plan.submitted[player.id] = true;
  state.plan.currentId = null;
  state.plan.index += 1;
  const anyHumanLeft = state.plan.index < state.plan.order.length;
  beginPlanTurn(state);
  if (!anyHumanLeft && state.phase === 'plan' && state.plan.currentId == null) {
    resolveStoryBattles(state);
  }
  return { ok: true };
}

function applyLossToCamps(camps, enemyLoss, battle) {
  if (!camps || camps.length === 0 || enemyLoss <= 0) return {};
  const weights = camps.map((camp) => Math.max(0, camp.power));
  const losses = allocateProportional(Math.round(enemyLoss), camps, (camp) => Number(camp.power) || 0);
  const result = {};
  for (let index = 0; index < camps.length; index += 1) {
    const camp = camps[index];
    const loss = Math.min(camp.power, losses[index]);
    camp.power = Math.max(0, camp.power - loss);
    result[camp.key] = loss;
  }
  return result;
}

function afterStoryBattle(state, battle, result, participantsArg = null) {
  const participants = participantsArg || participantsFromCommitments(
    state,
    (state.plan?.plans ? Object.entries(state.plan.plans) : [])
      .flatMap(([playerId, selections]) => {
        const ids = selections[battle.id];
        return ids && ids.length ? [{ playerId, battalionIds: ids }] : [];
      }),
  );
  applyBattleFavor(state, participants, result);

  if (battle.id === 'dalinghe') {
    state.story.dalingheResolved = true;
    if (result.effectiveWin) {
      state.story.dalingheWon = true;
      state.story.eastLine = 'victory';
      state.houjin.strength = Math.max(0, state.houjin.strength - 10);
      log(state, '大凌河会战胜利，辽东经略自此开放。');
    } else {
      state.story.dalingheWon = false;
      state.story.eastLine = 'failure';
      state.houjin.strength = Math.min(100, state.houjin.strength + 10);
      log(state, '大凌河会战失利，东线转入大凌河失败剧情线。');
    }
  } else if (battle.id === 'songjin') {
    state.story.songjinResolved = true;
    if (result.effectiveWin) {
      log(state, '松锦会战胜利，重创后金。');
      state.houjin.strength = Math.max(0, state.houjin.strength - 20);
      if (rnd(state) < 0.01) {
        state.story.liaodongRecovered = true;
        state.story.eastClosed = true;
        state.houjin.strength = Math.max(0, state.houjin.strength - 30);
        log(state, '彩蛋：阵斩皇太极，收复辽东！东线故事直接结束。');
      } else if (state.story.eastSwitches < 1) {
        state.story.eastLine = 'victory';
        state.story.eastSwitches += 1;
        state.story.liaodongProgress = Math.max(1, state.story.liaodongProgress);
        log(state, '松锦胜利使东线切回胜利线，并视作一次辽东经略成功。');
      } else {
        state.story.eastClosed = true;
        state.story.liaodongProgress = Math.max(1, state.story.liaodongProgress);
        log(state, '东线已经换过线，松锦胜利未能再次换线，东线经略关闭。');
      }
    } else {
      state.story.lostLiaoxi = true;
      state.story.eastClosed = true;
      state.houjin.strength = Math.min(100, state.houjin.strength + 15);
      log(state, '松锦会战失败，明军丢失辽西，蓟辽与东线经略永久关闭。');
    }
  } else if (battle.id === 'shenyang') {
    state.story.shenyangResolved = true;
    state.story.shenyangPending = false;
    if (result.effectiveWin) {
      state.story.liaodongRecovered = true;
      state.story.eastClosed = true;
      state.houjin.strength = Math.max(0, state.houjin.strength - 20);
      log(state, '沈阳会战胜利，收复辽东。');
    } else {
      // 从胜利线跌回失败线不消耗换线次数；失败线内部也不构成换线。
      const wasVictory = state.story.eastLine === 'victory';
      state.story.eastLine = 'failure';
      log(
        state,
        wasVictory
          ? '沈阳会战失败，东线从胜利线转入失败线；此次换线不消耗换线次数。'
          : '沈阳会战失败，东线仍在失败线。',
      );
    }
  } else if (battle.id === 'fengyang') {
    state.story.fengyangResolved = true;
    const tier = result.roll.tier;
    const bigWin = tier === 'great' || tier === 'critical';
    if (bigWin) {
      for (const key of ['xi', 'chuang']) {
        const camp = state.camps[key];
        camp.strength = 1;
        camp.power = 1000;
        camp.pacified = false;
        camp.frozen = true;
        camp.recovering = false;
        camp.lastSweptYear = state.year;
        camp.neglectYears = 0;
      }
      log(state, '凤阳会战大胜，重创西营、闯军；两营降至低值并停止增长，后续只需总理扫尾。');
    } else if (result.effectiveWin) {
      for (const key of ['xi', 'chuang']) {
        const camp = state.camps[key];
        camp.strength = Math.max(1, camp.strength - 1);
      }
      log(state, '凤阳会战官军取胜，两营势力各削弱一档。');
    } else {
      const gain = tier === 'criticalFail' ? 3 : tier === 'rout' ? 2 : 1;
      for (const key of ['xi', 'chuang']) {
        const camp = state.camps[key];
        camp.strength = Math.min(10, camp.strength + gain);
      }
      log(state, `凤阳会战失利，两营势力增强 ${gain} 档。`);
    }
  } else if (battle.id === 'kaifeng') {
    state.story.kaifengResolved = true;
    state.story.kaifengBanditWin = !result.effectiveWin;
    // 平局按官军胜，因此 effectiveWin 同时覆盖“平局及以上”。
    state.story.kaifengAtLeastDraw = result.effectiveWin;
    log(state, result.effectiveWin ? '开封会战官军取胜。' : '开封会战流寇取胜，陕西会战必将在甲申年爆发。');
  } else if (battle.id === 'shaanxi') {
    state.story.shaanxiResolved = true;
    state.story.shaanxiResult = result.effectiveWin ? 'greatWin' : 'greatLoss';
    if (!result.effectiveWin) {
      state.camps.chuang.power = Math.max(0, state.camps.chuang.power);
      if (state.story.lostLiaoxi) {
        log(state, '陕西会战官军大败，辽西已失、京师孤立，甲申之变爆发。');
        finishGame(
          state,
          'jiashen',
          '甲申之变',
          computeStats(state).guoyun,
          ['陕西会战大败，闯军东向，京师陷落。', '结局：甲申之变。'],
        );
      } else {
        log(state, '陕西会战官军大败，闯军入关，大顺代明。');
        finishGame(
          state,
          'dashun',
          '大顺',
          computeStats(state).guoyun,
          ['陕西会战大败，闯军东向，明朝在北方的统治终结。', '结局：大顺。'],
        );
      }
    } else {
      state.camps.chuang.strength = Math.max(1, state.camps.chuang.strength - 3);
      log(state, '陕西会战官军大胜，重创闯军，流寇再次被严重削弱。');
    }
  }
  if (!state.gameOver) finishEarlyPeace(state, false);
}

function resolveSingleStoryBattle(state, battle) {
  const selections = state.plan.plans || {};
  const commitments = [];
  for (const [playerId, plan] of Object.entries(selections)) {
    const ids = plan[battle.id];
    if (!ids || ids.length === 0) continue;
    if (!battle.mandatoryIds.includes(playerId) && !battle.optionalIds.includes(playerId)) continue;
    commitments.push({ playerId, battalionIds: ids });
  }
  if (battle.id === 'shaanxi') {
    return resolveShaanxiBattle(state, battle, commitments);
  }
  const result = resolveBattle(state, battle, commitments);
  applyLossToCamps([state.camps.xi, state.camps.chuang], result.enemyLoss, battle).valueOf();
  if (battle.enemyKind === 'houjin') {
    state.houjin.power = Math.max(0, state.houjin.power - result.enemyLoss);
  }
  const participants = participantsFromCommitments(state, commitments);
  applyBattleFavor(state, participants, result);
  // afterStoryBattle 会再次结算剧情，故此处不调用；由调用方处理。
  return { ...result, participants };
}

function remainingCoalitionPower(state, battle, commitments) {
  let power = 0;
  for (const entry of commitments) {
    const player = byId(state, entry.playerId);
    if (!player) continue;
    const status = getMilitaryStatus(state, player);
    for (const battalion of player.battalions || []) {
      if (!entry.battalionIds.includes(battalion.id)) continue;
      power += battalionPower(player, battalion, status);
    }
    power *= heroPowerMultiplier(player, battle);
  }
  return power;
}

function resolveShaanxiBattle(state, battle, commitments) {
  const selected = commitments.map((entry) => ({
    ...entry,
    player: byId(state, entry.playerId),
    ids: entry.battalionIds,
  }));
  const participants = selected.map((entry) => entry.player).filter(Boolean);
  if (selected.length === 0) {
    return { battle, effectiveWin: false, roll: { tier: 'loss', roll: null }, outcome: BATTLE_OUTCOMES.loss, enemyLoss: 0, playerLosses: [], totalPower: 0, enemyPower: battle.enemyPower };
  }
  // 先支付一次 mobilization 本色。
  for (const entry of selected) {
    const required = extraGrainForBattle(state, entry.player, battle, entry.ids);
    payAdditionalGrain(state, entry.player, required);
  }
  let rounds = 0;
  let last = null;
  let playerPower = remainingCoalitionPower(state, battle, commitments);
  let enemyPower = Math.max(0, state.camps.chuang.power);
  while (rounds < 1000) {
    if (playerPower < 500 || enemyPower < 500) {
      const win = enemyPower < 500 || (playerPower < 500 && enemyPower < 500);
      return {
        battle,
        effectiveWin: win,
        roll: { tier: win ? 'great' : 'rout', roll: null },
        outcome: win ? BATTLE_OUTCOMES.great : BATTLE_OUTCOMES.rout,
        enemyPower,
        totalPower: playerPower,
        enemyLoss: 0,
        playerLosses: [],
        finalRounds: rounds,
      };
    }
    rounds += 1;
    const roundCommitments = commitments
      .map((entry) => ({ playerId: entry.playerId, battalionIds: entry.battalionIds }))
      .filter((entry) => (byId(state, entry.playerId)?.battalions || []).some((battalion) => entry.battalionIds.includes(battalion.id) && availableBattalion(battalion)));
    if (roundCommitments.length === 0) {
      last = {
        battle,
        effectiveWin: false,
        roll: { tier: 'rout', roll: null },
        outcome: BATTLE_OUTCOMES.rout,
        enemyPower,
        totalPower: 0,
        enemyLoss: 0,
        playerLosses: [],
        rounds,
      };
      break;
    }
    const result = resolveBattle(state, { ...battle, enemyPower, isBattle: true, skipExtra: true }, roundCommitments);
    last = result;
    state.camps.chuang.power = Math.max(0, state.camps.chuang.power - result.enemyLoss);
    enemyPower = Math.max(0, state.camps.chuang.power);
    playerPower = remainingCoalitionPower(state, battle, commitments);
    if (playerPower < 500 || enemyPower < 500) {
      const win = enemyPower < 500 || (playerPower < 500 && enemyPower < 500);
      return { ...result, effectiveWin: win, finalRounds: rounds, totalPower: playerPower, enemyPower };
    }
    if (result.roll.tier === 'draw') continue;
  }
  if (!last) last = { battle, effectiveWin: false, roll: { tier: 'rout', roll: null }, outcome: BATTLE_OUTCOMES.rout, enemyPower: state.camps.chuang.power, totalPower: 0, enemyLoss: 0, playerLosses: [] };
  return last;
}

function resolveStoryBattles(state) {
  if (state.phase !== 'plan') return;
  if (state.plan?.kind === 'incursion') {
    resolveIncursionPlan(state);
    return;
  }
  state.phase = 'resolving';
  const pending = [...state.plan.battles].sort((a, b) => {
    if (a.kind === b.kind) return 0;
    return a.kind === 'eastStory' ? -1 : 1;
  });
  for (const battle of pending) {
    if (state.gameOver) break;
    if (battle.id === 'shaanxi') {
      const commitments = [];
      for (const [playerId, plan] of Object.entries(state.plan.plans || {})) {
        const ids = plan[battle.id];
        if (ids && ids.length) commitments.push({ playerId, battalionIds: ids });
      }
      if (commitments.length === 0) {
        const result = {
          battle,
          effectiveWin: false,
          roll: { tier: 'loss', roll: null },
          outcome: BATTLE_OUTCOMES.loss,
          enemyLoss: 0,
          playerLosses: [],
          totalPower: 0,
          enemyPower: battle.enemyPower,
        };
        logBattleReport(state, result);
        afterStoryBattle(state, battle, result);
      } else {
        const result = resolveShaanxiBattle(state, battle, commitments);
        logBattleReport(state, result);
        afterStoryBattle(state, battle, result);
      }
    } else {
      const selections = state.plan.plans || {};
      const commitments = [];
      for (const [playerId, plan] of Object.entries(selections)) {
        const ids = plan[battle.id];
        if (!ids || ids.length === 0) continue;
        if (!battle.mandatoryIds.includes(playerId) && !battle.optionalIds.includes(playerId)) continue;
        commitments.push({ playerId, battalionIds: ids });
      }
      const result = resolveBattle(state, battle, commitments);
      if (battle.enemyKind === 'houjin') {
        state.houjin.power = Math.max(0, state.houjin.power - result.enemyLoss);
      } else if (battle.enemyKind === 'camps') {
        applyLossToCamps([state.camps.xi, state.camps.chuang], result.enemyLoss, battle);
      }
      logBattleReport(state, result);
      afterStoryBattle(state, battle, result);
    }
  }
  state.plan = null;
  checkNoArmy(state);
  if (state.gameOver) {
    state.phase = 'settlement';
    return;
  }
  resolveAutoBattles(state);
}

// ------------------------------------------------------------------ 会战之后的常规战斗
const MING_ZHONGXING_NO_KAIFENG_TEXT =
  '辽东故土重归版图，西营、闯军相继平定，开封会战虽未及展开，中原已无大股流寇。朝廷得以清理欠饷、整编营伍、恢复屯田，九边声势渐振。虽四方疮痍未平，然大明国祚由此再续，后世称之为大明中兴。';

function endingTitleForState(state) {
  if (state.story.lostLiaoxi) return '偏安';
  if (!state.story.liaodongRecovered) return '困局';
  // 开封会战没有打响不算失败；打响了则仍须平局或取胜。
  const kaifengFailed = state.story.kaifengResolved && !state.story.kaifengAtLeastDraw;
  return kaifengFailed ? '辽东光复' : '大明中兴';
}

function earlyPeaceCondition(state) {
  return Boolean(
    state.story?.liaodongRecovered &&
      state.camps?.xi?.pacified &&
      state.camps?.chuang?.pacified,
  );
}

function finishEarlyPeace(state, includeCurrent = false) {
  if (state.gameOver || !earlyPeaceCondition(state)) return false;
  const remainingTurns = Math.max(
    0,
    (includeCurrent ? EVENTS.length : EVENTS.length - 1) - state.yearIndex,
  );
  const bonus = remainingTurns * 8;
  const base = computeStats(state).guoyun;
  const title = endingTitleForState(state);
  state.earlyPeaceBonus = bonus;
  state.earlyPeaceTurns = remainingTurns;
  const earlyText = title === '辽东光复'
    ? '辽东故土重归版图，西营、闯军也相继平定，九边内外的烽火终于渐次熄灭。开封战局虽未竟全功，中原疮痍尚在，但流寇主力已平，朝廷终于赢得喘息，得以清理欠饷、整编营伍。后世称之为辽东光复：既雪旧耻，也换来久违的安定。'
    : null;
  finishGame(
    state,
    'peace',
    title,
    base + bonus,
    [
      '辽东与流寇均已平息，提前结算对局。',
      `剩余 ${remainingTurns} 个回合，国运每回合 +8，共增加 ${bonus}（${base} → ${base + bonus}）。`,
      `结局：${title}。`,
    ],
    earlyText,
  );
  return true;
}

function finishGame(state, endReason, endingTitle, finalScore, lines, endingTextOverride = null) {
  if (state.gameOver) return;
  state.gameOver = true;
  state.endReason = endReason;
  state.endingTitle = endingTitle;
  state.finalScore = finalScore ?? computeStats(state).guoyun;
  state.phase = 'settlement';
  const finalLines = [];
  const defaultText =
    endingTitle === '大明中兴' && !state.story.kaifengResolved
      ? MING_ZHONGXING_NO_KAIFENG_TEXT
      : ENDING_TEXTS[endingTitle];
  const endingText = endingTextOverride || defaultText;
  if (endingText) finalLines.push(endingText);
  if (Array.isArray(lines) && lines.length > 0) finalLines.push(...lines);
  if (finalLines.length > 0) state.lastSettlement = finalLines;
  log(state, `结局：${endingTitle}。`);
}

function premierDefenseIds(state, premier, campKey) {
  const usable = usableBattalions(premier);
  if (usable.length === 0) return [];
  const chosen = new Set(
    (premier.defenseSelection?.[campKey] || []).filter((id) => usable.some((battalion) => battalion.id === id)),
  );
  if (chosen.size === 0) return selectDefenseIds(premier, 0.5);
  const totalMen = playerArmyMen(premier);
  const cap = totalMen * 0.5;
  const ids = [];
  let men = 0;
  for (const battalion of usable) {
    if (!chosen.has(battalion.id)) continue;
    const count = battalionMen(battalion);
    if (ids.length === 0 || men + count <= cap) {
      ids.push(battalion.id);
      men += count;
    }
  }
  return ids.length > 0 ? ids : selectDefenseIds(premier, 0.5);
}

function resolvePremierDefenses(state) {
  const premier = state.players.find((player) => player.isPremier);
  if (!premier) return;
  const activeCamps = ['xi', 'chuang']
    .map((key) => state.camps[key])
    .filter((camp) => camp && !camp.pacified && camp.power > 0);
  if (activeCamps.length === 0) return;
  for (const camp of activeCamps) {
    const ids = premierDefenseIds(state, premier, camp.key);
    if (ids.length === 0) continue;
    const battle = {
      id: `premierDefense-${camp.key}`,
      kind: 'premierDefense',
      name: `总理防御${camp.name}`,
      defense: true,
      theater: 'bandit',
      enemyKind: camp.key === 'chuang' ? 'chuang' : 'camp',
      enemyPower: camp.power,
      isBattle: false,
    };
    const result = resolveBattle(state, battle, [
      { playerId: premier.id, battalionIds: ids },
    ]);
    if (result.effectiveWin) camp.defendedThisYear = true;
    applyBattleFavor(state, [premier], result);
    log(
      state,
      `${premier.name} 防御${camp.name}：敌战力 ${Math.round(result.enemyPower)}，${summarizeBattle(result)}。`,
    );
    if (state.gameOver) return;
  }
}

function makeIncursionBattle(state) {
  const inc = state.incursion;
  if (!inc || inc.resolved) return null;
  const source = incursionSourceInfo(state, inc.source);
  if (!source || source.pacified || source.power <= 0) return null;
  const defender = byId(state, inc.defenderId);
  const others = state.players.filter((player) => player.id !== defender?.id);
  return {
    id: 'incursion',
    kind: 'incursion',
    name: `入寇·${inc.targetTown}（${source.name}）`,
    mandatoryIds: defender ? [defender.id] : [],
    optionalIds: others.map((player) => player.id),
    enemyKind: source.key === 'houjin' ? 'houjin' : source.key === 'chuang' ? 'chuang' : 'camp',
    theater: source.key === 'houjin' ? 'liaodong' : 'bandit',
    defense: true,
    defenseBonus: (state.townDefense[inc.targetTown] || 0) * 300,
    isBattle: false,
    enemyPower: Math.min(source.power, Math.max(1, inc.strength) * 1000),
    targetTown: inc.targetTown,
    defenderId: defender?.id || null,
    source: source.key,
    sourceName: source.name,
    incursionStrength: inc.strength,
    damageRegion: inc.damageRegion,
  };
}

function startIncursionPlan(state) {
  if (!state.incursion || state.incursion.resolved) {
    continueAfterAutoBattles(state);
    return;
  }
  const battle = makeIncursionBattle(state);
  if (!battle) {
    state.incursion.resolved = true;
    continueAfterAutoBattles(state);
    return;
  }
  state.phase = 'plan';
  state.plan = {
    kind: 'incursion',
    battles: [battle],
    order: state.players
      .slice()
      .sort((a, b) => a.seat - b.seat)
      .map((player) => player.id),
    index: 0,
    currentId: null,
    plans: {},
    submitted: {},
  };
  beginPlanTurn(state);
}

function incursionSeverity(tier) {
  if (tier === 'critical' || tier === 'criticalFail') return 3;
  if (tier === 'great' || tier === 'rout') return 2;
  return 1;
}

function applyIncursionSourceEffect(state, inc, result) {
  const source = incursionSourceInfo(state, inc.source);
  if (!source) return '';
  const severity = incursionSeverity(result.roll?.tier);
  if (result.effectiveWin) {
    const loss = Math.max(0, Math.round(result.enemyLoss || 0));
    if (source.houjin) {
      state.houjin.power = Math.max(0, state.houjin.power - loss);
      state.houjin.strength = clamp(state.houjin.strength - severity, 0, 100);
    } else {
      const camp = state.camps[inc.source];
      camp.power = Math.max(0, camp.power - loss);
      camp.strength = clamp(camp.strength - severity, 1, 10);
      if (state.yearIndex < 7) {
        camp.power = Math.max(500, camp.power);
        camp.strength = Math.max(1, camp.strength);
        camp.pacified = false;
      }
    }
    return `${source.name} 战力 -${loss}、势力 -${severity}`;
  }
  const gainPower = Math.max(500, Math.max(1, inc.strength) * 500);
  if (source.houjin) {
    state.houjin.power += gainPower;
    state.houjin.strength = clamp(state.houjin.strength + severity, 0, 100);
  } else {
    const camp = state.camps[inc.source];
    camp.power += gainPower;
    camp.strength = clamp(camp.strength + severity, 1, 10);
    if (state.yearIndex < 7) {
      camp.power = Math.max(500, camp.power);
      camp.strength = Math.max(1, camp.strength);
      camp.pacified = false;
    }
  }
  return `${source.name} 战力 +${gainPower}、势力 +${severity}`;
}

function applyIncursionDamageToState(state, inc, result) {
  if (result.effectiveWin) return;
  const damage = INCURSION_DAMAGE[result.roll.tier] || INCURSION_DAMAGE.win;
  if (damage.town > 0) {
    state.townDefense[inc.targetTown] = Math.max(
      0,
      (state.townDefense[inc.targetTown] || 0) - damage.town,
    );
  }
  if (damage.region > 0) {
    const region = state.regions.find((item) => item.name === inc.damageRegion);
    if (region) region.value = Math.max(0, region.value - damage.region);
  }
  if (damage.minli > 0) state.minli = Math.max(0, state.minli - damage.minli);
}

function resolveIncursionPlan(state) {
  if (state.phase !== 'plan' || !state.plan) return;
  state.phase = 'resolving';
  const battle = state.plan.battles[0];
  const commitments = [];
  for (const [playerId, plan] of Object.entries(state.plan.plans || {})) {
    const ids = plan[battle.id];
    if (!ids || ids.length === 0) continue;
    if (!battle.mandatoryIds.includes(playerId) && !battle.optionalIds.includes(playerId)) continue;
    commitments.push({ playerId, battalionIds: ids });
  }
  const result = resolveBattle(state, battle, commitments);
  const participants = participantsFromCommitments(state, commitments);
  applyBattleFavor(state, participants, result);
  const inc = state.incursion;
  if (inc) {
    inc.resolved = true;
    applyIncursionDamageToState(state, inc, result);
  }
  const sourceEffect = inc ? applyIncursionSourceEffect(state, inc, result) : '';
  logBattleReport(state, result);
  if (inc) {
    log(
      state,
      `入寇 ${ZONE_NAMES[inc.zone] || inc.zone}·${inc.targetTown}：${battle.sourceName}入寇，${result.effectiveWin ? '官军击退' : '官军失利'}；${sourceEffect}。`,
    );
  }
  state.plan = null;
  continueAfterAutoBattles(state);
}

function continueAfterAutoBattles(state) {
  checkNoArmy(state);
  if (!state.players.some((player) => player.isHuman)) {
    state._allHumansGone = true;
  }
  if (state.gameOver) {
    state.phase = 'settlement';
    return;
  }
  startNormalDeploy(state);
}

function resolveAutoBattles(state) {
  if (state.gameOver) {
    state.phase = 'settlement';
    return;
  }
  resolvePremierDefenses(state);
  if (state.gameOver) {
    state.phase = 'settlement';
    return;
  }
  checkNoArmy(state);
  if (state.incursion && !state.incursion.resolved) {
    startIncursionPlan(state);
    return;
  }
  continueAfterAutoBattles(state);
}

// ------------------------------------------------------------------ 常规军事部署
function normalTargets(player) {
  return ROLE_CAMPAIGN_TARGETS[player.roleKey] || [];
}

function normalBattleFor(state, player, action) {
  if (action.choice === 'shenyang') {
    if (!canLaunchShenyang(state, player)) {
      return fail('沈阳会战尚未解锁，或本年尚未到可发起时间。');
    }
    return {
      ok: true,
      battle: {
        id: 'shenyang',
        kind: 'eastStory',
        target: 'shenyang',
        name: STORY_BATTLE_NAMES.shenyang,
        theater: 'liaodong',
        defense: false,
        enemyKind: 'houjin',
        enemyPower: Math.max(0, state.houjin.power),
        isBattle: true,
      },
    };
  }
  if (action.choice === 'campaign') {
    const target = action.target || action.targetId;
    if (!normalTargets(player).includes(target)) return fail('这个角色不能经略该方向。');
    if (!isCampaignUnlocked(state, target)) return fail('该经略尚未解锁。');
    const campaign = target === 'liaodong'
      ? { name: '辽东', enemyPower: state.houjin.power * 0.4 }
      : { name: '后金/清', enemyPower: state.houjin.power };
    return {
      ok: true,
      battle: {
        id: `campaign-${target}`,
        kind: 'campaign',
        target,
        name: `经略${campaign.name}`,
        theater: 'liaodong',
        defense: false,
        enemyKind: 'houjin',
        enemyPower: Math.max(0, campaign.enemyPower),
        isBattle: false,
      },
    };
  }
  if (action.choice === 'assist') {
    const canAssist =
      ['west', 'sanbian', 'premier'].includes(player.roleKey) ||
      (player.roleKey === 'east' && state.story?.liaodongRecovered);
    if (!canAssist) {
      return fail('只有西线/三边总督、五省总理，或收复辽东后的东线总督可以主动剿寇。');
    }
    const camp = state.camps[action.campKey];
    if (!camp || camp.pacified || camp.power <= 0) return fail('该营头已经平息或不存在。');
    return {
      ok: true,
      battle: {
        id: `assist-${action.campKey}`,
        kind: 'assist',
        campKey: action.campKey,
        name: `剿${camp.name}`,
        theater: 'bandit',
        defense: false,
        enemyKind: action.campKey === 'chuang' ? 'chuang' : 'camp',
        enemyPower: camp.power,
        isBattle: false,
      },
    };
  }
  return fail('未知的军事行动。');
}

function applyNormalBattle(state, player, action) {
  if (!action || action.choice === 'skip') {
    return { ok: true, skipped: true };
  }
  const battleInfo = normalBattleFor(state, player, action);
  if (!battleInfo.ok) return battleInfo;
  let ids = selectAllUsableIds(player);
  if (Array.isArray(action.battalionIds) && action.battalionIds.length > 0) {
    ids = action.battalionIds.filter((id) => {
      const battalion = player.battalions.find((item) => item.id === id);
      return Boolean(battalion && availableBattalion(battalion));
    });
    if (ids.length === 0) return fail('至少选择一个可用营。');
  }
  if (ids.length === 0) return fail('没有可用营编制。');
  const result = resolveBattle(state, battleInfo.battle, [
    { playerId: player.id, battalionIds: ids },
  ]);
  if (action.choice === 'shenyang') {
    state.houjin.power = Math.max(0, state.houjin.power - result.enemyLoss);
    logBattleReport(state, result);
    log(state, `${player.name} 发起沈阳会战：${result.effectiveWin ? '收复辽东。' : '未能收复辽东。'}`);
    afterStoryBattle(state, battleInfo.battle, result, [player]);
    return { ok: true, result };
  }
  applyBattleFavor(state, [player], result);
  if (action.choice === 'campaign') {
    if (battleInfo.battle.target === 'liaodong') {
      state.houjin.power = Math.max(0, state.houjin.power - result.enemyLoss);
      if (result.effectiveWin) {
        if (player._liaodongSuccessThisYear) {
          log(state, `${player.name} 经略辽东取胜，但该总督本年已经成功过一次，不再累计。`);
        } else {
          state.story.liaodongProgress = Math.min(3, state.story.liaodongProgress + 1);
          state.houjin.strength = Math.max(0, state.houjin.strength - 5);
          player._liaodongSuccessThisYear = true;
          log(state, `${player.name} 经略辽东成功，进度 ${state.story.liaodongProgress}/3。`);
          if (state.story.liaodongProgress >= 3) {
            state.story.shenyangPending = true;
            if (state.story.shenyangUnlockedYear == null) {
              state.story.shenyangUnlockedYear = state.yearIndex;
            }
            log(state, '辽东经略三次成功，沈阳会战将于次年可由蓟辽总督或东线总督发起（占用经略回合）。');
          }
        }
      } else {
        log(state, `${player.name} 经略辽东未成。`);
      }
    } else if (battleInfo.battle.target === 'houjin') {
      const hadNoArmy = state.houjin.power <= 0;
      state.houjin.power = Math.max(0, state.houjin.power - result.enemyLoss);
      if (result.effectiveWin && (hadNoArmy || ['great', 'critical'].includes(result.roll.tier))) {
        state.houjin.strength = 0;
        state.houjin.power = 0;
        state.story.houjinDestroyed = true;
        log(state, '后金/清已被击溃；朝廷仍须面对流寇与财政，最终结局按辽东、开封与陕西战局结算。');
      }
    }
  } else if (action.choice === 'assist') {
    const camp = state.camps[action.campKey];
    camp.power = Math.max(0, camp.power - result.enemyLoss);
    if (player.isPremier) {
      camp.lastSweptYear = state.year;
      camp.neglectYears = 0;
      if (camp.recovering) {
        camp.recovering = false;
        camp.frozen = true;
      }
    }
    if (state.yearIndex >= 7 && camp.power < 500) {
      camp.strength = 0;
      camp.power = 0;
      camp.pacified = true;
      log(state, `${camp.name} 已被总理扫尾平息。`);
    } else if (state.yearIndex < 7) {
      camp.strength = Math.max(1, camp.strength);
      camp.power = Math.max(500, camp.power);
      camp.pacified = false;
    }
  }
  log(state, `${player.name} ${battleInfo.battle.name}：${summarizeBattle(result)}；敌损 ${result.enemyLoss}。`);
  if (!state.gameOver) finishEarlyPeace(state, false);
  return { ok: true, result };
}

function autoNormalAction(state, player) {
  if (usableBattalions(player).length === 0) return { choice: 'skip' };
  if (canLaunchShenyang(state, player)) return { choice: 'shenyang' };
  if (player.isPremier) {
    const campKey = ['xi', 'chuang']
      .filter((key) => {
        const camp = state.camps[key];
        return camp && !camp.pacified && camp.power > 0;
      })
      .sort((a, b) => state.camps[a].power - state.camps[b].power)[0];
    return campKey ? { choice: 'assist', campKey } : { choice: 'skip' };
  }
  const targets = normalTargets(player).filter(
    (key) =>
      isCampaignUnlocked(state, key) &&
      !(key === 'liaodong' && state.story.liaodongProgress >= 3),
  );
  if (targets.length > 0) {
    const target =
      targets.find((key) => key === 'liaodong') ||
      targets[0];
    return { choice: 'campaign', target };
  }
  if (
    ['west', 'sanbian'].includes(player.roleKey) ||
    (player.roleKey === 'east' && state.story?.liaodongRecovered)
  ) {
    const campKey = ['xi', 'chuang']
      .filter((key) => {
        const camp = state.camps[key];
        return camp && !camp.pacified && camp.power > 0;
      })
      .sort((a, b) => state.camps[a].power - state.camps[b].power)[0];
    if (campKey) return { choice: 'assist', campKey };
  }
  return { choice: 'skip' };
}

function beginDeployTurn(state) {
  if (state.phase !== 'deploy') return;
  const deploy = state.deploy;
  while (deploy.index < deploy.order.length) {
    const player = byId(state, deploy.order[deploy.index]);
    if (!player) {
      deploy.index += 1;
      continue;
    }
    if (player.isBot || player._auto) {
      const action = autoNormalAction(state, player);
      applyNormalBattle(state, player, action).valueOf();
      deploy.index += 1;
      if (state.gameOver) {
        state.phase = 'settlement';
        return;
      }
      continue;
    }
    deploy.currentId = player.id;
    return;
  }
  deploy.currentId = null;
  settleYear(state);
}

function startNormalDeploy(state) {
  state.phase = 'deploy';
  state.deploy = {
    order: state.players
      .slice()
      .sort((a, b) => a.seat - b.seat)
      .map((player) => player.id),
    index: 0,
    currentId: null,
    done: false,
  };
  beginDeployTurn(state);
}

export function deployChoice(state, playerId, action) {
  if (state.phase !== 'deploy') return fail('现在不是军事部署阶段。');
  if (state.deploy.currentId !== playerId) return fail('还没有轮到你军事部署。');
  const player = byId(state, playerId);
  if (!player) return fail('找不到该玩家。');
  if (player.isBot) return fail('机器人由系统行动。');
  const result = applyNormalBattle(state, player, action || {});
  if (!result.ok) return result;
  state.deploy.currentId = null;
  state.deploy.index += 1;
  if (!state.gameOver) beginDeployTurn(state);
  return { ok: true };
}

// ------------------------------------------------------------------ 岁末
function campRaid(state, push) {
  for (const key of ['xi', 'chuang']) {
    const camp = state.camps[key];
    if (!camp || camp.pacified || camp.power <= 0) continue;
    if (camp.defendedThisYear) {
      push(`${camp.name} 被五省总理挡住，未能劫掠。`);
      continue;
    }
    const region = state.regions.find((item) => item.name === camp.region);
    if (region) {
      region.value = Math.max(0, region.value - 1);
      push(`${camp.name} 劫掠 ${region.name}：经济 -1。`);
    }
    if (camp.strength >= 5) {
      state.minli = Math.max(0, state.minli - 2);
      push(`${camp.name} 窜入边地：民力 -2。`);
    }
    if (camp.strength >= 8) {
      state.minli = Math.max(0, state.minli - 5);
      push(`${camp.name} 威胁京师：民力 -5。`);
    }
  }
}

function payAndCarry(state, push) {
  for (const player of state.players) {
    const status = getMilitaryStatus(state, player);
    const silverPaid = Math.min(player.silver, status.needSilver);
    const grainPaid = Math.min(player.grain, status.needGrain);
    player.silver -= silverPaid;
    player.grain -= grainPaid;
    if (status.needSilver > 0 || status.needGrain > 0) {
      push(
        `${player.name} 年末发饷：银 ${silverPaid}/${status.needSilver}、粮 ${grainPaid}/${status.needGrain}，${Math.round(
          status.coeff * 100,
        )}% 足额。`,
      );
    }
    player.power = Math.floor((player.power || 0) * POWER_CARRY_RATE);
    player.recruitCountThisYear = Math.floor((player.recruitCountThisYear || 0) / 2);
    for (const town of Object.keys(player.investCounts || {})) {
      player.investCounts[town] = Math.floor((player.investCounts[town] || 0) / 2);
    }
  }
}

function settleYear(state) {
  const lines = [];
  const push = (text) => {
    log(state, text);
    lines.push(text);
  };

  checkNoArmy(state);
  campRaid(state, push);
  payAndCarry(state, push);

  const stats = computeStats(state);
  if (state.gameOver) return;
  if (stats.guoyun <= 0) {
    finishGame(state, 'collapse', '崩溃', 0, ['国运归零，大明崩溃。', '结局：崩溃。']);
  } else if (state.yearIndex >= EVENTS.length - 1) {
    const title = endingTitleForState(state);
    finishGame(
      state,
      'complete',
      title,
      stats.guoyun,
      [`崇祯十七年结束。`, `结局：${title}。`],
    );
  }

  state.lastSettlement = state.gameOver ? state.lastSettlement : lines;
  if (!state.gameOver) {
    push(
      `年末：国运 ${stats.guoyun}（经济 ${stats.economy}，军事 ${stats.military}，民力 ${stats.minli}）。`,
    );
    state.lastSettlement = lines;
  }
  state.phase = 'settlement';

  // 所有真人都已退出后，机器人继续把 17 年跑完。
  if (!state.gameOver && !state.players.some((player) => player.isHuman)) {
    state.yearIndex += 1;
    if (state.yearIndex >= EVENTS.length) {
      finishGame(state, 'complete', state.endingTitle || '困局', stats.guoyun, state.lastSettlement);
      return;
    }
    beginYear(state);
  }
}

export function nextYear(state) {
  if (state.phase !== 'settlement') return fail('还未到岁末结算。');
  if (state.gameOver) return fail('这一局已经结束了。');
  state.yearIndex += 1;
  if (state.yearIndex >= EVENTS.length) {
    finishGame(state, 'complete', state.endingTitle || '困局', computeStats(state).guoyun, state.lastSettlement);
    return { ok: true };
  }
  beginYear(state);
  return { ok: true };
}
