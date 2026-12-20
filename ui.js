import {
  createGame,
  submitPlease,
  buyGrain,
  setPayMix,
  setPayRate,
  addCompany,
  newBattalion,
  refillCompany,
  refillAll,
  refillBattalion,
  moveSeat,
  moveBattalion,
  getBattalionMoveCost,
  SEAT_MOVE_COST,
  investTown,
  setDefenseSelection,
  endCourt,
  submitPlan,
  deployChoice,
  nextYear,
  computeStats,
  getMilitaryStatus,
  getGrainInfo,
  getGrainQuote,
  byId,
  HERO_KEYS,
  HERO_DEFS,
  ROLE_DEFS,
  ROLE_SETS,
  ROLE_CAMPAIGN_TARGETS,
  CAMPAIGN_TARGETS,
  isCampaignUnlocked,
  canLaunchShenyang,
  COMPANY_TYPES,
  COMPANY_TYPE_KEYS,
  COMPANY_SIZE,
  ZONE_NAMES,
  DIFFICULTY_DEFS,
  DIFFICULTY_KEYS,
  POWER_TO_SILVER,
  SELF_RAISED_PER_ECONOMY,
  GRAIN_PRICE_LORE,
} from './engine.js';

const app = document.getElementById('app');
const MODE = window.__ONLINE__ ? 'online' : window.__SOLO__ ? 'solo' : 'local';
const ONLINE = MODE === 'online';
const SOLO = MODE === 'solo';
const LOCAL = MODE === 'local';
const PHASE_NAMES = {
  setup: '准备',
  please: '请饷',
  court: '朝堂 · 军需与建军',
  plan: '会战 / 入寇部署',
  resolving: '会战结算',
  deploy: '军事部署',
  settlement: '岁末结算',
};
const MODE_NAMES = { online: '联机', solo: '单机', local: '本地热座' };
const SAVE_NAME = 'jiubian-name';
const SAVE_HERO = 'jiubian-hero';
const SAVE_SOLO = 'jiubian-solo-config';

let state = null;
let error = null;
let errorTimer = null;
let meId = null;
let selectedId = null;

// 本机热座 / 单机配置
const localSetup = {
  playerCount: 3,
  heroes: {},
  difficulty: 'normal',
};
const soloSetup = {
  role: 'jiliao',
  hero: 'yuan',
  difficulty: 'normal',
};

// 联机
let ws = null;
let wsStatus = 'idle';
let joined = false;
let joining = false;
let busy = false;
let pendingCourtActions = [];
let batchInFlight = null;
let lobby = null;
let hostId = null;
let youClientId = null;
let onlineSetup = {
  name: '',
  hero: 'yuan',
};
let reconnectTimer = null;

function loadStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw == null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}
function saveStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore */
  }
}
function loadString(key, fallback) {
  try {
    return localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
}
function saveString(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* ignore */
  }
}

const savedSolo = loadStorage(SAVE_SOLO, null);
if (savedSolo && ROLE_SETS[3].includes(savedSolo.role) && HERO_KEYS.includes(savedSolo.hero)) {
  soloSetup.role = savedSolo.role;
  soloSetup.hero = savedSolo.hero;
  if (DIFFICULTY_KEYS.includes(savedSolo.difficulty)) soloSetup.difficulty = savedSolo.difficulty;
}
onlineSetup.name = loadString(SAVE_NAME, '');
onlineSetup.hero = loadString(SAVE_HERO, 'yuan');
if (!HERO_KEYS.includes(onlineSetup.hero)) onlineSetup.hero = 'yuan';

const savedLocal = loadStorage('jiubian-local-setup', null);
if (savedLocal && ROLE_SETS[savedLocal.playerCount] && savedLocal.heroes) {
  localSetup.playerCount = savedLocal.playerCount;
  localSetup.heroes = savedLocal.heroes;
  if (DIFFICULTY_KEYS.includes(savedLocal.difficulty)) localSetup.difficulty = savedLocal.difficulty;
}

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
function fmt(value) {
  return Math.round(Number(value) || 0).toLocaleString('en-US');
}
function pct(value) {
  return `${Math.round((Number(value) || 0) * 100)}%`;
}
function heroName(key) {
  return HERO_DEFS[key]?.name || key;
}
function heroDesc(key) {
  return HERO_DEFS[key]?.desc || '';
}
function roleName(key) {
  return ROLE_DEFS[key]?.name || key;
}
function battalionMen(battalion) {
  return (battalion.companies || []).reduce((sum, company) => sum + (company.current || 0), 0);
}
function battalionAuthorized(battalion) {
  return (battalion.companies || []).reduce((sum, company) => sum + (company.authorized || 0), 0);
}
function playerMen(player) {
  return (player.battalions || []).reduce((sum, battalion) => sum + battalionMen(battalion), 0);
}
function usableBattalions(player) {
  return (player.battalions || []).filter((battalion) =>
    (battalion.companies || []).some((company) => company.current > 0),
  );
}
function playerFullPay(player) {
  return (player.battalions || []).reduce(
    (sum, battalion) =>
      sum +
      (battalion.companies || []).reduce(
        (companySum, company) =>
          companySum + (company.current || 0) * (COMPANY_TYPES[company.type]?.fullPay || 0),
        0,
      ),
    0,
  );
}
function battalionCombatPower(battalion, status) {
  const rate = status.battalionReadiness?.[battalion.id] ?? status.coeff ?? 1;
  return (battalion.companies || []).reduce(
    (sum, company) =>
      sum + (company.current || 0) * (COMPANY_TYPES[company.type]?.power || 0) * rate,
    0,
  );
}
function selectedCombatPower(player, ids, status) {
  const wanted = new Set(ids || []);
  return (player.battalions || [])
    .filter((battalion) => wanted.has(battalion.id))
    .reduce((sum, battalion) => sum + battalionCombatPower(battalion, status), 0);
}
function recruitMultiplier(player) {
  return 1 + 0.05 * (player.recruitCountThisYear || 0);
}
function companyRecruitCost(player, type) {
  return Math.ceil((COMPANY_TYPES[type]?.recruitCost || 0) * recruitMultiplier(player));
}
function refillCost(player, company) {
  const missing = Math.max(0, (company.authorized || COMPANY_SIZE) - (company.current || 0));
  const perMan = COMPANY_TYPES[company.type]?.refillPerMan || 0;
  return Math.ceil(missing * perMan * recruitMultiplier(player));
}
function refillPlanFor(player, battalions) {
  let count = Math.max(0, Math.floor(player.recruitCountThisYear || 0));
  let total = 0;
  let companies = 0;
  for (const battalion of battalions) {
    for (const company of battalion.companies || []) {
      const missing = Math.max(0, (company.authorized || COMPANY_SIZE) - (company.current || 0));
      if (missing <= 0) continue;
      const perMan = COMPANY_TYPES[company.type]?.refillPerMan || 0;
      total += Math.ceil(missing * perMan * (1 + 0.05 * count));
      count += 1;
      companies += 1;
    }
  }
  return { total, companies };
}
function newBattalionCost(player, type) {
  const company = companyRecruitCost(player, type);
  const overhead = Math.ceil(
    1200 * (1 + 0.1 * (player.battalions || []).length) * recruitMultiplier(player),
  );
  return company + overhead;
}
function investCost(player, town) {
  const count = player.investCounts?.[town.name] || 0;
  return Math.ceil(500 * town.economy * (1 + 0.15 * count));
}
function townByName(name) {
  return state?.towns?.find((town) => town.name === name) || null;
}
function currentActorId() {
  if (!state) return null;
  return state.plan?.currentId || state.deploy?.currentId || null;
}
function viewId() {
  if (!state) return null;
  if (ONLINE) return meId || state.players[0]?.id;
  const actor = currentActorId();
  if (actor) {
    selectedId = actor;
    return actor;
  }
  if (SOLO) return meId || state.players.find((player) => player.isHuman)?.id || state.players[0]?.id;
  const humans = state.players.filter((player) => player.isHuman);
  if (!selectedId || !humans.some((player) => player.id === selectedId)) {
    selectedId = nextLocalHuman()?.id || humans[0]?.id || state.players[0]?.id;
  }
  return selectedId;
}
function nextLocalHuman() {
  if (!state) return null;
  const humans = state.players.filter((player) => player.isHuman);
  if (state.phase === 'please') {
    return humans.find((player) => !player.pleaseSubmitted) || humans[0] || null;
  }
  if (state.phase === 'court') {
    return humans.find((player) => !player.courtEnded) || humans[0] || null;
  }
  return humans.find((player) => !player.isBot) || humans[0] || null;
}
function viewPlayer() {
  return state?.players?.find((player) => player.id === viewId()) || null;
}
function isMyTurn() {
  if (!state) return false;
  const actor = currentActorId();
  if (!actor) return true;
  return actor === viewId();
}
function onlineIsHost() {
  return ONLINE && Boolean(youClientId && hostId && youClientId === hostId);
}

function flash(message) {
  error = message || '操作失败。';
  if (errorTimer) clearTimeout(errorTimer);
  errorTimer = setTimeout(() => {
    error = null;
    render();
  }, 4200);
  render();
}

function renderError() {
  if (!error) return '';
  return `<div class="toast">${esc(error)}</div>`;
}

function heroOptions(selected, unavailable = new Set()) {
  return HERO_KEYS.map((key) => {
    const disabled = unavailable.has(key) && key !== selected;
    return `<option value="${key}"${key === selected ? ' selected' : ''}${disabled ? ' disabled' : ''}>${esc(
      HERO_DEFS[key].name,
    )}</option>`;
  }).join('');
}
function difficultyOptions(selected) {
  return DIFFICULTY_KEYS.map((key) => {
    const def = DIFFICULTY_DEFS[key];
    return `<option value="${key}"${key === selected ? ' selected' : ''}>${esc(def.name)}（${esc(def.desc)}）</option>`;
  }).join('');
}
function heroNotes() {
  return HERO_KEYS.map(
    (key) =>
      `<p><b>${esc(HERO_DEFS[key].name)}</b>：${esc(HERO_DEFS[key].desc)}</p>`,
  ).join('');
}
function normalizeLocalHeroes() {
  const roles = ROLE_SETS[localSetup.playerCount] || [];
  const used = new Set();
  for (const role of roles) {
    let hero = localSetup.heroes[role];
    if (!hero || used.has(hero)) {
      hero = HERO_KEYS.find((key) => !used.has(key)) || HERO_KEYS[0];
      localSetup.heroes[role] = hero;
    }
    used.add(hero);
  }
  for (const role of Object.keys(localSetup.heroes)) {
    if (!roles.includes(role)) delete localSetup.heroes[role];
  }
}
function saveLocalSetup() {
  saveStorage('jiubian-local-setup', localSetup);
}

// ------------------------------------------------------------------ 入口与联机
function connect(rejoin = false) {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (ws && (ws.readyState === 0 || ws.readyState === 1)) {
    if (rejoin && ws.readyState === 1) sendJoin();
    return;
  }
  wsStatus = 'connecting';
  render();
  const protocol = location.protocol === 'https:' ? 'wss' : 'ws';
  ws = new WebSocket(`${protocol}://${location.host}/ws`);
  ws.onopen = () => {
    wsStatus = 'open';
    joining = false;
    if (rejoin && (joined || onlineSetup.name)) sendJoin();
    render();
  };
  ws.onmessage = (event) => {
    let message;
    try {
      message = JSON.parse(event.data);
    } catch {
      return;
    }
    handleServerMessage(message);
  };
  ws.onclose = () => {
    wsStatus = 'closed';
    joining = false;
    batchInFlight = null;
    pendingCourtActions = [];
    busy = false;
    render();
  };
  ws.onerror = () => {
    wsStatus = 'closed';
    render();
  };
}

function sendJoin() {
  if (!ws || ws.readyState !== 1) return;
  const name = onlineSetup.name.trim();
  if (!name) {
    flash('先填写名字。');
    return;
  }
  joining = true;
  ws.send(JSON.stringify({ type: 'join', name, hero: onlineSetup.hero }));
  render();
}

function replayPendingCourtActions() {
  const original = pendingCourtActions;
  pendingCourtActions = [];
  for (const action of original) {
    const result = localDispatch(action);
    if (!result || result.ok === false) {
      error = '部分暂存操作已失效，已保留其他操作。';
      break;
    }
    pendingCourtActions.push(action);
  }
}

function handleServerMessage(message) {
  if (message.type === 'error') {
    joining = false;
    if (!batchInFlight) busy = false;
    flash(message.message || '服务器返回错误。');
    return;
  }
  if (message.type === 'lobby') {
    lobby = message;
    joined = true;
    joining = false;
    busy = false;
    pendingCourtActions = [];
    batchInFlight = null;
    youClientId = message.youId || youClientId;
    hostId = message.hostId || hostId;
    state = null;
    meId = null;
    selectedId = null;
    render();
    return;
  }
  if (message.type === 'state') {
    // 批次提交后，服务端可能先广播其他玩家的操作；等带同一 batchId 的最终状态到达再替换。
    if (ONLINE && batchInFlight && message.batchId !== batchInFlight) return;
    const incoming = message.state;
    const resolvingBatch = Boolean(ONLINE && batchInFlight);
    if (resolvingBatch) {
      pendingCourtActions = [];
      batchInFlight = null;
      busy = false;
    }
    meId = message.youId || meId;
    hostId = message.hostId || hostId;
    if (ONLINE && pendingCourtActions.length && !resolvingBatch && incoming.phase === 'court') {
      state = incoming;
      const me = state.players.find((player) => player.id === meId);
      if (me?.isHuman && !me.courtEnded) {
        replayPendingCourtActions();
      } else {
        pendingCourtActions = [];
      }
    } else {
      state = incoming;
      if (state.phase !== 'court') pendingCourtActions = [];
    }
    joined = true;
    joining = false;
    if (!resolvingBatch) busy = false;
    selectedId = meId;
    render();
  }
}

// ------------------------------------------------------------------ 初始配置界面
function renderLocalSetup() {
  normalizeLocalHeroes();
  const countOptions = [2, 3, 4]
    .map(
      (n) =>
        `<option value="${n}"${localSetup.playerCount === n ? ' selected' : ''}>${n} 人</option>`,
    )
    .join('');
  const roles = ROLE_SETS[localSetup.playerCount] || [];
  const rows = roles
    .map((role) => {
      const unavailable = new Set(
        roles.filter((other) => other !== role).map((other) => localSetup.heroes[other]),
      );
      return `
        <label class="setup-row">
          <span>${esc(roleName(role))}</span>
          <select data-setup="hero" data-role="${role}">
            ${heroOptions(localSetup.heroes[role], unavailable)}
          </select>
        </label>`;
    })
    .join('');
  const botNote =
    localSetup.playerCount < 4
      ? '<p class="hint">五省总理仍由机器人代管。所有玩家共用一台设备，按阶段切换操作。</p>'
      : '<p class="hint">四人局中，五省总理是第四位真人玩家。</p>';
  return `
  <main class="setup">
    <section class="setup-box">
      <div class="eyebrow">War of the Nine Marches · 崇祯元年 — 崇祯十七年 · 本地热座</div>
      <h1>战九边</h1>
      <p class="lead">选择主角与辖区。营编制、司兵种、本色粮仓和银库都由你亲手经营；大凌河、松锦、凤阳、开封和陕西会战会按年份压来。</p>
      <div class="setup-controls">
        <label class="setup-row">
          <span>玩家人数</span>
          <select data-setup="playerCount">${countOptions}</select>
        </label>
        <label class="setup-row">
          <span>后金强度</span>
          <select data-setup="difficulty">${difficultyOptions(localSetup.difficulty)}</select>
        </label>
        ${rows}
        ${botNote}
      </div>
      <details class="hero-notes">
        <summary>主角效果</summary>
        ${heroNotes()}
      </details>
      <button class="btn primary wide" data-act="start-local">开始</button>
      <p class="hint">本 demo 为同屏热座：所有真人共用一台设备，请按界面上的“当前操作”切换。数值均为暂定。</p>
      <p class="hint">一个人想先试试？<a href="./solo/" target="_blank" rel="noreferrer">单机模式</a></p>
      ${renderError()}
    </section>
  </main>`;
}

function renderSoloSetup() {
  const roleOptions = ROLE_SETS[3]
    .map(
      (role) =>
        `<option value="${role}"${soloSetup.role === role ? ' selected' : ''}>${esc(roleName(role))}</option>`,
    )
    .join('');
  return `
  <main class="setup">
    <section class="setup-box">
      <div class="eyebrow">War of the Nine Marches · 崇祯元年 — 崇祯十七年 · 单机</div>
      <h1>战九边</h1>
      <p class="lead">你只控制一个边镇，另外两位边镇与五省总理由机器人行动。机器人的圣眷、势力和请饷也照常结算。</p>
      <div class="setup-controls">
        <label class="setup-row">
          <span>你的辖区</span>
          <select data-setup="solo-role">${roleOptions}</select>
        </label>
        <label class="setup-row">
          <span>你的主角</span>
          <select data-setup="solo-hero">${heroOptions(soloSetup.hero)}</select>
        </label>
        <label class="setup-row">
          <span>后金强度</span>
          <select data-setup="solo-difficulty">${difficultyOptions(soloSetup.difficulty)}</select>
        </label>
      </div>
      <details class="hero-notes">
        <summary>主角效果</summary>
        ${heroNotes()}
      </details>
      <button class="btn primary wide" data-act="start-solo">开始</button>
      <p class="hint">单机不等待机器人操作：它们会在后台自动完成请饷、朝堂、会战部署与军事部署。</p>
      <p class="hint">想和朋友同屏？<a href="./">返回</a></p>
      ${renderError()}
    </section>
  </main>`;
}

function renderOnlineJoin() {
  const statusText =
    wsStatus === 'open'
      ? '已连接，等待入座。'
      : wsStatus === 'closed'
        ? '连接已断开。'
        : '连接服务器中……';
  return `
  <main class="setup">
    <section class="setup-box">
      <div class="eyebrow">战九边 · 联机</div>
      <h1>入座</h1>
      <p class="lead">同一房间最多 4 人。2 人或 3 人局时，五省总理由机器人代管；4 人局可有一位真人总理。房主满 2 人即可开局。</p>
      <div class="setup-controls">
        <label class="setup-row">
          <span>你的名字</span>
          <input id="online-name" maxlength="12" value="${esc(onlineSetup.name)}" placeholder="随便写" />
        </label>
        <label class="setup-row">
          <span>主角</span>
          <select id="online-hero">${heroOptions(onlineSetup.hero)}</select>
        </label>
      </div>
      <p class="hint">${esc(statusText)}</p>
      <button class="btn primary wide" data-act="online-join"${wsStatus === 'open' && !joining ? '' : ' disabled'}>${joining ? '入座中……' : '加入房间'}</button>
      ${wsStatus === 'closed' ? '<button class="btn wide" data-act="online-reconnect">重新连接</button>' : ''}
      <details class="hero-notes">
        <summary>主角效果</summary>
        ${heroNotes()}
      </details>
      <p class="hint">想先单机练手？<a href="./solo/" target="_blank" rel="noreferrer">单机模式</a></p>
      ${renderError()}
    </section>
  </main>`;
}

function renderOnlineLobby() {
  const you = lobby?.players?.find((player) => player.id === youClientId);
  const usedHeroes = new Set((lobby?.players || []).map((player) => player.hero).filter(Boolean));
  const rows = (lobby?.players || [])
    .map((player, index) => {
      const own = player.id === youClientId;
      const otherHeroes = new Set(usedHeroes);
      otherHeroes.delete(player.hero);
      return `
        <li class="lobby-player">
          <span class="lobby-seat">${index + 1}</span>
          <span class="lobby-name">${esc(player.name)}</span>
          ${
            own
              ? `<select id="lobby-hero" data-act="lobby-hero">${heroOptions(player.hero, otherHeroes)}</select>`
              : `<span class="chip">${esc(heroName(player.hero))}</span>`
          }
        </li>`;
    })
    .join('');
  const isHost = youClientId && hostId && youClientId === hostId;
  const count = lobby?.players?.length || 0;
  const canStart = isHost && count >= 2;
  const roomDifficulty = lobby?.difficulty || 'normal';
  const difficultyControl = isHost
    ? `<label class="setup-row">
        <span>后金强度</span>
        <select id="lobby-difficulty">${difficultyOptions(roomDifficulty)}</select>
      </label>`
    : `<p class="hint">后金强度：${esc(DIFFICULTY_DEFS[roomDifficulty]?.name || roomDifficulty)}（由房主设置）</p>`;
  return `
  <main class="setup">
    <section class="setup-box">
      <div class="eyebrow">战九边 · 联机房间</div>
      <h1>候场</h1>
      <p class="lead">把当前地址发给朋友。房主用 ${esc(you?.name || '你')} 的身份点开始；开局后主角与辖区即锁定。</p>
      <ol class="lobby-list">${rows}</ol>
      <p class="hint">${count < 4 ? '当前人数不足 4 人：五省总理将由机器人代管。' : '四人局：一位真人玩家担任五省总理。'}</p>
      <div class="setup-controls">${difficultyControl}</div>
      <button class="btn primary wide" data-act="online-start"${canStart ? '' : ' disabled'}>${isHost ? '开始对局' : '等待房主开始'}</button>
      ${wsStatus === 'closed' ? '<button class="btn wide" data-act="online-reconnect">重新连接</button>' : ''}
      <details class="hero-notes">
        <summary>主角效果</summary>
        ${heroNotes()}
      </details>
      <p class="hint">${esc(wsStatus === 'open' ? '已连接' : wsStatus === 'closed' ? '连接已断开' : '连接中……')}</p>
      ${renderError()}
    </section>
  </main>`;
}

// ------------------------------------------------------------------ 游戏界面
function render() {
  if (ONLINE) {
    if (!joined) {
      app.innerHTML = renderOnlineJoin();
      return;
    }
    if (!state) {
      app.innerHTML = renderOnlineLobby();
      return;
    }
  } else if (SOLO) {
    if (!state) {
      app.innerHTML = renderSoloSetup();
      return;
    }
  } else if (!state) {
    app.innerHTML = renderLocalSetup();
    return;
  }
  app.innerHTML = renderGame();
  const log = app.querySelector('.log');
  if (log) log.scrollTop = log.scrollHeight;
}

function renderGame() {
  const stats = computeStats(state);
  const view = viewPlayer();
  const phaseName = PHASE_NAMES[state.phase] || state.phase || '';
  const playerCards = state.players.map((player) => renderPlayerCard(player, view)).join('');
  const tabs = renderTabs();
  return `
  <div class="game">
    <div class="topbar">
      <div>
        <span class="brand">战九边</span>
        <span class="brand-sub">崇祯${esc(state.yearName)} · ${esc(phaseName)}</span>
      </div>
      <div class="top-meta">
        <span class="chip">${MODE_NAMES[MODE]}</span>
        <span class="chip">${esc(DIFFICULTY_DEFS[state.difficulty]?.name || '如史')}</span>
        <span class="chip">${state.year}</span>
        ${state.gameOver ? '<span class="chip"><b>已结束</b></span>' : ''}
        <span class="chip">银库 <b>${fmt(state.central?.extraPool || 0)}</b> 两待争</span>
      </div>
    </div>
    ${ONLINE && wsStatus !== 'open' ? `<div class="phase-note">联机连接已断开。<button class="btn small" data-act="online-reconnect">重新连接</button></div>` : ''}
    <div class="statbar">
      <div class="stat stat-main"><span class="stat-label">国运</span><span class="stat-value">${stats.guoyun}</span></div>
      <div class="stat"><span class="stat-label">经济</span><span class="stat-value">${stats.economy}</span></div>
      <div class="stat"><span class="stat-label">军事</span><span class="stat-value">${stats.military}</span></div>
      <div class="stat"><span class="stat-label">民力</span><span class="stat-value">${stats.minli}</span></div>
    </div>
    <div class="layout">
      <aside class="panel players-panel">
        <h2>九边总督</h2>
        <div class="players">${playerCards}</div>
        <div class="hero-note">${view ? `<b>${esc(heroName(view.hero))}</b>：${esc(heroDesc(view.hero))}` : ''}</div>
      </aside>
      <main class="panel main-panel">
        ${tabs}
        ${renderReport()}
        ${renderMap()}
        <div class="action">${renderPhase(view)}</div>
      </main>
      <aside class="panel log-panel">
        <h2>纪事</h2>
        <ol class="log">
          ${(state.log || []).slice(-120).map((entry) => `<li><span class="log-year">${entry.year}</span> ${esc(entry.text)}</li>`).join('')}
        </ol>
      </aside>
    </div>
    ${renderError()}
  </div>`;
}

function renderTabs() {
  if (!LOCAL) return '';
  if (!['please', 'court'].includes(state.phase)) return '';
  const humans = state.players.filter((player) => player.isHuman);
  if (humans.length <= 1) return '';
  const id = viewId();
  return `<div class="tabs">${humans
    .map(
      (player) =>
        `<button class="tab${player.id === id ? ' active' : ''}" data-act="select-player" data-player="${player.id}">${esc(
          player.name,
        )}</button>`,
    )
    .join('')}</div>`;
}

function renderPlayerCard(player, view) {
  const status = getMilitaryStatus(state, player);
  const selected = view && view.id === player.id;
  const current = currentActorId() === player.id;
  const clickable = LOCAL && ['please', 'court'].includes(state.phase);
  const classes = [
    'player-card',
    selected ? 'is-selected' : '',
    current ? 'is-current' : '',
    player.isBot ? 'is-bot' : '',
    (ONLINE && player.id === meId) || (SOLO && player.id === meId) ? 'is-me' : '',
    player.isPremier ? 'is-premier' : '',
    clickable ? 'clickable' : '',
  ]
    .filter(Boolean)
    .join(' ');
  const tags = [
    player.id === meId ? '<span class="tag me-tag">你</span>' : '',
    current ? '<span class="tag current-tag">当前</span>' : '',
    player.isBot ? '<span class="tag">机器人</span>' : '',
    player.isPremier ? '<span class="tag">总理</span>' : '',
  ].join('');
  return `
    <div class="${classes}" ${clickable ? `data-act="select-player" data-player="${player.id}"` : ''}>
      <div class="player-head">
        <span class="player-name">${esc(player.name)}</span>
        <span class="player-faction">${esc(roleName(player.roleKey))}</span>
      </div>
      <div class="player-tags">${tags}</div>
      <div class="player-stats">
        <span>圣眷 <b>${fmt(player.favor)}</b></span>
        <span>势力 <b>${fmt(player.power)}</b></span>
        <span>银 <b>${fmt(player.silver)}</b></span>
        <span>粮 <b>${fmt(player.grain)}</b></span>
      </div>
      <div class="player-stats">
        <span>兵 <b>${fmt(playerMen(player))}</b></span>
        <span>营 <b>${player.battalions.length}</b></span>
        <span>全饷 <b>${fmt(playerFullPay(player))}</b></span>
      </div>
      <div class="player-stats">
        <span>基础拨款 <b>${fmt(state.central?.baseGrants?.[player.id] || 0)}</b></span>
        <span>自筹 <b>${fmt(player._selfRaised || 0)}</b></span>
        <span>驻节 <b>${esc(player.capital || ROLE_DEFS[player.roleKey]?.seat || '郧阳')}</b></span>
      </div>
      <div class="player-stats">
        <span>发饷 <b>${pct(status.payRate)}</b></span>
        <span>需银 <b>${fmt(status.needSilver)}</b></span>
        <span>需粮 <b>${fmt(status.needGrain)}</b></span>
      </div>
      <div class="player-stats">
        <span>银饷率 <b>${pct(status.silverRate)}</b></span>
        <span>粮饷率 <b>${pct(status.grainRate)}</b></span>
      </div>
    </div>`;
}

function renderReport() {
  const event = state.event;
  if (!event) return '';
  return `
    <div class="report">
      <div class="eyebrow">崇祯${esc(state.yearName)}</div>
      <p class="report-text">${esc(event.report)}</p>
      ${state.central ? `<p class="muted">中央银库 ${fmt(state.central.treasury)} 两；基础拨款总额 ${fmt(state.central.baseGrantPaid)}/${fmt(state.central.baseGrantTotal)} 两；请饷池 ${fmt(state.central.extraPool)} 两。</p>` : ''}
    </div>`;
}

function renderMap() {
  const story = state.story || {};
  const eastState = story.eastClosed
    ? (story.lostLiaoxi ? '东线关闭·辽西尽失' : '东线关闭')
    : story.liaodongRecovered
      ? '辽东已复'
      : story.eastLine === 'victory'
        ? '东线胜利线'
        : story.eastLine === 'failure'
          ? '东线失败线'
          : '东线未启';
  const camps = ['xi', 'chuang']
    .map((key) => {
      const camp = state.camps[key];
      const flags = [
        camp.pacified ? '已平息' : '',
        camp.frozen ? '冻结' : '',
        camp.recovering ? '恢复中' : '',
      ]
        .filter(Boolean)
        .join('·');
      return `<span class="chip camp${camp.pacified ? ' pacified' : ''}">${esc(camp.name)} 势力 <b>${camp.strength}</b> · 战力 <b>${fmt(camp.power)}</b>${flags ? ` · ${esc(flags)}` : ''}</span>`;
    })
    .join('');
  const inc = state.incursion
    ? `<span class="chip"><b>入寇</b> ${esc(ZONE_NAMES[state.incursion.zone] || state.incursion.zone)}·${esc(state.incursion.targetTown || '')} · 来源 ${esc(state.incursion.sourceName || '未知')} · 强度 ${state.incursion.strength}</span>`
    : '';
  return `
    <div class="map">
      <div class="chips">
        ${camps}
        <span class="chip">后金/清 ${state.story?.houjinDestroyed ? '<b>已击溃</b>' : `势力 <b>${state.houjin.strength}</b> · 战力 <b>${fmt(state.houjin.power)}</b>`}</span>
        <span class="chip">${esc(eastState)}${story.liaodongProgress ? ` · 经略 <b>${story.liaodongProgress}</b>/3` : ''}${story.shenyangPending ? ' · 沈阳待发起' : ''}</span>
        ${inc}
      </div>
    </div>`;
}

// ------------------------------------------------------------------ 阶段面板
function renderWait(text) {
  return `<p class="phase-note">${esc(text)}</p>`;
}

function renderPhase(view) {
  if (!state) return '';
  if (state.phase === 'please') return renderPlease(view);
  if (state.phase === 'court') return renderCourt(view);
  if (state.phase === 'plan') return renderPlan();
  if (state.phase === 'deploy') return renderDeploy();
  if (state.phase === 'settlement') return renderSettlement();
  return renderWait('等待结算……');
}

function renderPlease(view) {
  const central = state.central || {};
  const order = (state.please?.order || [])
    .map((id) => byId(state, id))
    .filter(Boolean);
  const results = state.please?.results || [];
  const resultMap = new Map(results.map((item) => [item.playerId, item]));
  const rows = order
    .map((player, index) => {
      const result = resultMap.get(player.id);
      const request = result ? result.requestedPower : player.pleaseRequest || 0;
      const granted = result ? result.grantedSilver : null;
      return `<li><span class="lobby-seat">${index + 1}</span> <b>${esc(player.name)}</b> · 圣眷 ${fmt(player.favor)} · 申报 ${fmt(request)} 势力${granted == null ? '' : ` · 实发 ${fmt(granted)} 两${result.partial ? '（部分）' : ''}`}</li>`;
    })
    .join('');
  let action = '';
  if (!view) {
    action = renderWait('请选择操作玩家。');
  } else if (!view.isHuman) {
    action = renderWait(`${view.name} 由机器人代管，请等待。`);
  } else if (view.pleaseSubmitted) {
    action = renderWait(`你已申报 ${fmt(view.pleaseRequest)} 势力，等待其他总督和机器人。`);
  } else {
    action = `
      <div class="action-group">
        <h3>申报势力</h3>
        <p>1 势力 = ${POWER_TO_SILVER} 两。按圣眷从高到低依次请饷；除最后一名外，任何人最多拿当前请饷池的一半；最后一名不受此限制。</p>
        <p class="hint">基础拨款已由中央银库自动拨付，比例 ${pct(0.4)}；若国库不足，基础拨款按比例缩水。请饷池当前 ${fmt(central.extraPool || 0)} 两。</p>
        <div class="row">
          <label class="mini-field">申报势力
            <input id="please-amount" type="number" min="0" max="${view.power}" step="1" value="${Math.min(view.power, Math.floor(view.power / 2))}" />
          </label>
          <button class="btn primary" data-act="please">提交请饷</button>
          <button class="btn" data-act="please-all">用全部 ${fmt(view.power)} 势力</button>
        </div>
      </div>`;
  }
  return `
    <div class="action-group">
      <h2>请饷</h2>
      <p>中央基础拨款总额：${fmt(central.baseGrantPaid || 0)} / ${fmt(central.baseGrantTotal || 0)} 两（按各人全饷的 40% 分给各玩家）；请饷池：${fmt(central.extraPool || 0)} 两。</p>
      <ul class="settlement-list">${rows || '<li>无</li>'}</ul>
      ${action}
    </div>`;
}

function renderCourt(view) {
  if (!view) return renderWait('请选择操作玩家。');
  if (!view.isHuman) return renderWait(`${view.name} 由机器人代管，请等待。`);
  if (view.courtEnded) return renderWait(`${view.name} 已结束朝堂行动，等待其他总督。`);
  const status = getMilitaryStatus(state, view);
  const grainInfo = getGrainInfo(state, view);
  const quote1000 = getGrainQuote(state, view, 1000);
  const quote5000 = getGrainQuote(state, view, 5000);
  const need = Math.max(0, Math.ceil(status.needGrain - view.grain));
  const needQuote = need > 0 ? getGrainQuote(state, view, need) : { cost: 0 };
  return `
    <div class="court-head">
      <div>
        <div class="eyebrow">朝堂</div>
        <h2>${esc(view.name)} · ${esc(roleName(view.roleKey))}</h2>
      </div>
      <div class="chips">
        <span class="chip">银 <b>${fmt(view.silver)}</b></span>
        <span class="chip">粮 <b>${fmt(view.grain)}</b></span>
        <span class="chip">圣眷 <b>${fmt(view.favor)}</b></span>
        <span class="chip">势力 <b>${fmt(view.power)}</b></span>
      </div>
    </div>
    <p class="phase-note">朝堂行动不限次数；只要银两足够，可连续购粮、经营、增编、补员。${pendingCourtActions.length ? `<b>已暂存 ${pendingCourtActions.length} 项操作，结束朝堂时统一提交。</b>` : ''}</p>
    <section class="court-box pay-policy">
      <h3>发饷政策</h3>
      <p class="hint">发饷比例指实际发放占固定全饷的成数；未发部分留在自己仓库，但战力会按实际发饷率下降。本色/折色比例可全粮或全银。</p>
      <div class="row">
        <label class="mini-field">发饷比例
          <select id="pay-rate">
            ${[0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100]
              .map((value) => `<option value="${value / 100}"${Math.abs((view.payRate ?? 1) - value / 100) < 0.001 ? ' selected' : ''}>${value}%</option>`)
              .join('')}
          </select>
        </label>
        <button class="btn small" data-act="set-pay-rate">设定发饷比例</button>
      </div>
      <p>固定全饷 ${fmt(status.basePay)}；当前发饷比例 ${pct(status.payRate)}，应发 ${fmt(status.issuedPay)}；按当前配置需要本色 ${fmt(status.needGrain)} 石、折色 ${fmt(status.needSilver)} 两。</p>
    </section>
    <div class="court-grid">
      <section class="court-box">
        <h3>本色粮仓</h3>
        <p class="hint">驻节地 ${esc(grainInfo.town)}；${grainInfo.townBasePrice.toFixed(2)} 两/石 × 年景 ${grainInfo.yearFactor.toFixed(2)} = 当前粮价 ${grainInfo.basePrice.toFixed(2)} 两/石；超过 ${fmt(grainInfo.quota)} 石后价格逐级上涨。已购 ${fmt(grainInfo.bought)} 石。</p>
        <p>按当前发饷比例，本年本色需 ${fmt(status.needGrain)} 石，现有 ${fmt(view.grain)} 石；折色需银 ${fmt(status.needSilver)} 两。</p>
        <div class="row">
          <label class="mini-field">购买数量（石）
            <input id="grain-qty" type="number" min="1" step="100" placeholder="例如 5000" />
          </label>
          <button class="btn primary" data-act="buy-grain">购买</button>
        </div>
        <div class="row">
          <button class="btn small" data-act="buy-grain" data-qty="1000"${quote1000.cost > view.silver ? ' disabled' : ''}>买 1000 石（${fmt(quote1000.cost)} 两）</button>
          <button class="btn small" data-act="buy-grain" data-qty="5000"${quote5000.cost > view.silver ? ' disabled' : ''}>买 5000 石（${fmt(quote5000.cost)} 两）</button>
          ${need > 0 ? `<button class="btn small" data-act="buy-grain" data-qty="${need}"${needQuote.cost > view.silver ? ' disabled' : ''}>补足本年（${fmt(need)} 石 / ${fmt(needQuote.cost)} 两）</button>` : ''}
        </div>
        <p class="hint">本色比例越高，粮价波动风险越大；可在营编制内调整。粮价年景与各镇基础价不同。</p>
        ${view.towns.length > 1 ? `<div class="row">
          <label class="mini-field">迁驻节地
            <select id="seat-select">
              ${view.towns.map((town) => `<option value="${esc(town)}"${town === (view.capital || ROLE_DEFS[view.roleKey]?.seat) ? ' selected' : ''}>${esc(town)}</option>`).join('')}
            </select>
          </label>
          <button class="btn small" data-act="move-seat"${view.seatMovedThisYear || view.silver < SEAT_MOVE_COST ? ' disabled' : ''}>迁驻（${fmt(SEAT_MOVE_COST)} 两）</button>
          <span class="hint">每年一次；迁驻后按新驻节地粮价与额度购粮。</span>
        </div>` : ''}
        <details class="hero-notes price-lore">
          <summary>粮价考据：为什么涨跌</summary>
          <p>${esc(GRAIN_PRICE_LORE)}</p>
        </details>
      </section>
      <section class="court-box">
        <h3>自筹与经营</h3>
        <p class="hint">自筹收入按各镇经济计算；经营会提高当地经济，下一年起增加自筹与中央税基，但反复经营成本上升。</p>
        <div class="town-grid">
          ${view.towns
            .map((name) => {
              const town = townByName(name);
              if (!town) return '';
              const cost = investCost(view, town);
              return `<div class="town-card">
                <div><b>${esc(name)}</b> <span class="muted">经济 ${town.economy}</span></div>
                <div class="hint">自筹 ${fmt(town.economy * SELF_RAISED_PER_ECONOMY)} 两/年 · 粮价 ${town.grainBase.toFixed(2)} 两/石</div>
                <button class="btn small" data-act="invest" data-town="${esc(name)}"${cost > view.silver ? ' disabled' : ''}>经营 +1（${fmt(cost)} 两）</button>
              </div>`;
            })
            .join('')}
        </div>
      </section>
    </div>
    <section class="court-box">
      <h3>营与司</h3>
      <p class="hint">司为 500 人；营的编制由下属司相加。发饷比例可为 0%–100%；本色/折色也可全粮或全银。补员按司进行，新增司与新建营的费用会在本年多次建军后上涨，次年减半。营战力按当前现员、兵种与发饷率计算，未计主角、城防与机动加成。</p>
      ${renderBattalions(view, status)}
    </section>
    ${view.isPremier ? renderPremierDefenseSetup(view) : ''}
    <div class="row">
      <button class="btn primary" data-act="end-court">${ONLINE && !onlineIsHost() ? `结束朝堂并提交${pendingCourtActions.length ? `（${pendingCourtActions.length} 项暂存）` : ''}` : '结束朝堂行动'}</button>
    </div>`;
}

function renderBattalions(player, status) {
  const battalions = player.battalions || [];
  const allPlan = refillPlanFor(player, battalions);
  const rows = battalions
    .map((battalion) => {
      const mix = Math.round((battalion.payMix == null ? 0.5 : Number(battalion.payMix)) * 100) / 100;
      const battalionPlan = refillPlanFor(player, [battalion]);
      const men = battalionMen(battalion);
      const auth = battalionAuthorized(battalion);
      const companyRows = (battalion.companies || [])
        .map((company) => {
          const def = COMPANY_TYPES[company.type];
          const missing = Math.max(0, (company.authorized || COMPANY_SIZE) - (company.current || 0));
          const refill = refillCost(player, company);
          return `<div class="company-row">
            <span>${esc(def.name)}</span>
            <span>${fmt(company.current)} / ${fmt(company.authorized || COMPANY_SIZE)}</span>
            ${missing > 0 ? `<button class="btn small" data-act="refill" data-battalion="${battalion.id}" data-company="${company.id}"${refill > player.silver ? ' disabled' : ''}>补满（${fmt(refill)} 两）</button>` : ''}
          </div>`;
        })
        .join('');
      const addButtons = COMPANY_TYPE_KEYS.map((type) => {
        const cost = companyRecruitCost(player, type);
        return `<button class="btn small" data-act="add-company" data-battalion="${battalion.id}" data-type="${type}"${cost > player.silver ? ' disabled' : ''}>＋${esc(COMPANY_TYPES[type].name)}（${fmt(cost)} 两）</button>`;
      }).join('');
      return `<details class="battalion-card"${battalion.id === battalions[0]?.id ? ' open' : ''}>
        <summary><b>${esc(battalion.name)}</b> · ${esc(battalion.station)} · ${fmt(men)}/${fmt(auth)} 人 · 战力 ${fmt(Math.round(battalionCombatPower(battalion, status)))} · 本色 ${Math.round(mix * 100)}%</summary>
        <div class="battalion-body">
          <div class="row">
            <label class="mini-field">本色比例
              <select data-paymix="${battalion.id}">
                ${[0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 1]
                  .map((value) => `<option value="${value}"${Math.abs(value - mix) < 0.001 ? ' selected' : ''}>${Math.round(value * 100)}%</option>`)
                  .join('')}
              </select>
            </label>
            <button class="btn small" data-act="set-pay-mix" data-battalion="${battalion.id}">设定本色比例</button>
            <span class="hint">该营发饷系数 ${pct(status.battalionReadiness[battalion.id] ?? status.coeff)}</span>
          </div>
          <div class="row">
            ${battalionPlan.companies > 0 ? `<button class="btn small" data-act="refill-battalion" data-battalion="${battalion.id}"${battalionPlan.total > player.silver ? ' disabled' : ''}>一键补满本营（${battalionPlan.companies} 个司 / ${fmt(battalionPlan.total)} 两）</button>` : '<span class="hint">本营无缺员</span>'}
          </div>
          ${player.towns.length > 1 ? `<div class="row">
            <label class="mini-field">调防
              <select data-move-station="${battalion.id}">
                ${player.towns.map((town) => `<option value="${esc(town)}"${town === battalion.station ? ' selected' : ''}>${esc(town)}${town === battalion.station ? '（现驻地）' : `（${fmt(getBattalionMoveCost(battalion.station, town))} 两）`}</option>`).join('')}
              </select>
            </label>
            <button class="btn small" data-act="move-battalion" data-battalion="${battalion.id}"${(player.movedBattalionsThisYear || []).includes(battalion.id) ? ' disabled' : ''}>调动该营</button>
            <span class="hint">每营每年一次；驻防地影响东线勤王的额外本色。</span>
          </div>` : ''}
          <div class="company-list">${companyRows}</div>
          <div class="row">${addButtons}</div>
        </div>
      </details>`;
    })
    .join('');
  const stationOptions = player.towns
    .map((name) => `<option value="${esc(name)}">${esc(name)}</option>`)
    .join('');
  return `
    ${allPlan.companies > 0 ? `<div class="row"><button class="btn" data-act="refill-all"${allPlan.total > player.silver ? ' disabled' : ''}>全体补员（${allPlan.companies} 个司 / ${fmt(allPlan.total)} 两）</button><span class="hint">按当前建军次数逐司计费，效果与逐司点击相同。</span></div>` : ''}
    ${rows || '<p class="hint">当前没有营编制。</p>'}
    <div class="new-battalion">
      <h3>新建一营</h3>
      <p class="hint">新营从 1 个司开始；营部费随已有营数上升。选择驻地与首个司兵种。</p>
      <div class="row">
        <label class="mini-field">驻地
          <select id="new-battalion-station">${stationOptions}</select>
        </label>
        <label class="mini-field">首个司
          <select id="new-battalion-type">
            ${COMPANY_TYPE_KEYS.map((type) => `<option value="${type}">${esc(COMPANY_TYPES[type].name)}（${fmt(newBattalionCost(player, type))} 两）</option>`).join('')}
          </select>
        </label>
        <button class="btn" data-act="new-battalion">新建营</button>
      </div>
    </div>`;
}

function premierDefenseDefault(player, campKey) {
  const usable = usableBattalions(player);
  if (usable.length === 0) return [];
  const saved = player.defenseSelection?.[campKey] || [];
  const savedSet = new Set(saved);
  const totalMen = playerMen(player);
  const cap = totalMen * 0.5;
  const chosen = [];
  let men = 0;
  if (saved.length > 0) {
    for (const battalion of usable) {
      if (!savedSet.has(battalion.id)) continue;
      if (chosen.length === 0 || men + battalionMen(battalion) <= cap) {
        chosen.push(battalion.id);
        men += battalionMen(battalion);
      }
    }
  }
  if (chosen.length > 0) return chosen;
  for (const battalion of usable) {
    if (chosen.length === 0 || men + battalionMen(battalion) <= cap) {
      chosen.push(battalion.id);
      men += battalionMen(battalion);
    }
  }
  return chosen;
}

function renderPremierDefenseSetup(player) {
  if (!player.isPremier) return '';
  const status = getMilitaryStatus(state, player);
  const groups = ['xi', 'chuang']
    .map((key) => {
      const camp = state.camps[key];
      const chosen = new Set(premierDefenseDefault(player, key));
      const rows = usableBattalions(player)
        .map(
          (battalion) => `<label class="check-row"><input type="checkbox" class="defense-check" data-camp="${key}" value="${battalion.id}"${chosen.has(battalion.id) ? ' checked' : ''} /><span><b>${esc(battalion.name)}</b> · ${fmt(battalionMen(battalion))} 人 · 战力 ${fmt(Math.round(battalionCombatPower(battalion, status)))}</span></label>`,
        )
        .join('');
      return `<div class="battle-box">
        <div class="battle-head">
          <div><b>对${esc(camp.name)}的常规防御</b> <span class="chip">${camp.pacified ? '已平息' : camp.frozen ? '冻结' : camp.recovering ? '恢复中' : '活动'}</span></div>
          <button class="btn small" data-act="defense-save" data-camp="${key}">保存本营防御</button>
        </div>
        <p class="hint">总理每次常规防御最多投入总兵力的 50%；前 1/4 免费，超出部分按 5% 额外本色。同一个营可同时参加对两营的防御。</p>
        <div class="check-list">${rows || '<p class="hint">没有可用营。</p>'}</div>
        <p class="hint">已选基础总战力 <b data-defense-total="${key}">${fmt(Math.round(selectedCombatPower(player, [...chosen], status)))}</b>（未计主角与机动）。</p>
      </div>`;
    })
    .join('');
  return `<section class="court-box">
    <h3>总理常规防御</h3>
    <p class="hint">这里的选择只用于本年岁末前的常规防御；会战和主动经略仍按各自部署结算。未选择时由系统自动按 50% 上限出营。</p>
    ${groups}
  </section>`;
}

function planDefaultIds(player, battle, used) {
  const usable = usableBattalions(player).filter((battalion) => !used.has(battalion.id));
  if (battle.mandatoryIds.includes(player.id)) {
    if (battle.id === 'shaanxi') {
      return usable.map((battalion) => battalion.id);
    }
    if (player.isPremier && battle.kind === 'westStory') {
      const totalMen = playerMen(player);
      const cap = totalMen * 0.5;
      const ids = [];
      let men = 0;
      for (const battalion of usable) {
        if (ids.length === 0 || men + battalionMen(battalion) <= cap) {
          ids.push(battalion.id);
          men += battalionMen(battalion);
        }
      }
      return ids;
    }
    return usable.map((battalion) => battalion.id);
  }
  return [];
}

function renderPlan() {
  const plan = state.plan;
  if (!plan) return renderWait('部署准备中……');
  const incursionPlan = plan.kind === 'incursion';
  const player = byId(state, plan.currentId);
  if (!player) return renderWait(`等待其他总督部署${incursionPlan ? '入寇防守' : '会战'}……`);
  if (ONLINE && plan.currentId !== meId) return renderWait(`等待 ${player.name} 部署${incursionPlan ? '入寇防守' : '会战'}……`);
  if (!player.isHuman) return renderWait(`${player.name} 由机器人部署${incursionPlan ? '入寇防守' : '会战'}……`);
  const status = getMilitaryStatus(state, player);
  const used = new Set();
  const battlesHtml = plan.battles
    .map((battle) => {
      const eligibility = battle.mandatoryIds.includes(player.id)
        ? 'mandatory'
        : battle.optionalIds.includes(player.id)
          ? 'optional'
          : null;
      if (!eligibility) return '';
      const defaults = planDefaultIds(player, battle, used);
      defaults.forEach((id) => used.add(id));
      const defaultSet = new Set(defaults);
      const usable = usableBattalions(player);
      const rows = usable
        .map((battalion) => {
          const checked = defaultSet.has(battalion.id);
          return `<label class="check-row">
            <input type="checkbox" class="plan-check" data-battle="${battle.id}" value="${battalion.id}"${checked ? ' checked' : ''} />
            <span><b>${esc(battalion.name)}</b> · ${esc(battalion.station)} · ${fmt(battalionMen(battalion))} 人 · 战力 ${fmt(Math.round(battalionCombatPower(battalion, status)))}</span>
          </label>`;
        })
        .join('');
      const capNote = player.isPremier && battle.kind === 'westStory' && battle.id !== 'shaanxi'
        ? '总理每次防御最多投入总兵力的 50%。'
        : battle.id === 'shaanxi'
          ? '陕西会战：总理必须投入全部可用营；西线/三边若参战也必须全部投入。'
          : battle.kind === 'incursion' && eligibility === 'optional'
            ? '援军按营驻地到被寇军镇的距离消耗额外本色。'
          : '';
      return `<div class="battle-box">
        <div class="battle-head">
          <div><b>${esc(battle.name)}</b> <span class="chip">${eligibility === 'mandatory' ? '强制' : '自愿'}</span></div>
          <button class="btn small" data-act="plan-all" data-battle="${battle.id}">全选 / 取消全选</button>
        </div>
        <p class="hint">敌军战力约 ${fmt(battle.enemyPower)}${battle.sourceName ? `（来源：${esc(battle.sourceName)}）` : ''}。${capNote}</p>
        <div class="check-list">${rows || '<p class="hint">没有可用营。</p>'}</div>
        <p class="hint">已选基础总战力 <b data-plan-total="${battle.id}">${fmt(Math.round(selectedCombatPower(player, defaults, status)))}</b>（未计主角、城防与机动）。</p>
      </div>`;
    })
    .join('');
  return `
    <h2>${incursionPlan ? '入寇部署' : '会战部署'} · ${esc(player.name)}</h2>
    <p class="phase-note">${incursionPlan
      ? '入寇防守：防守总督至少派一个营；其他总督可自愿增援，援军按驻地到被寇军镇的距离消耗额外本色。'
      : '选择参加每场会战的营。东线和西线不能使用同一个营；总理的防御上限为总兵力的 50%。'}</p>
    ${battlesHtml}
    <div class="row">
      <button class="btn primary" data-act="plan-submit">${incursionPlan ? '提交入寇防守' : '提交会战部署'}</button>
      <button class="btn ghost" data-act="plan-empty">${incursionPlan && player.id === plan.battles[0]?.defenderId ? '全部不派' : '全部不派'}</button>
    </div>`;
}

function renderDeploy() {
  const deploy = state.deploy;
  if (!deploy) return renderWait('军事部署准备中……');
  const player = byId(state, deploy.currentId);
  if (!player) return renderWait('等待其他总督军事部署……');
  if (ONLINE && deploy.currentId !== meId) return renderWait(`等待 ${player.name} 军事部署……`);
  if (!player.isHuman) return renderWait(`${player.name} 由机器人军事部署……`);
  const usable = usableBattalions(player);
  const status = getMilitaryStatus(state, player);
  const checkRows = usable
    .map(
      (battalion) =>
        `<label class="check-row"><input type="checkbox" class="deploy-check" value="${battalion.id}" checked /><span><b>${esc(battalion.name)}</b> · ${fmt(battalionMen(battalion))} 人 · 战力 ${fmt(Math.round(battalionCombatPower(battalion, status)))}</span></label>`,
    )
    .join('');
  const campaigns = (ROLE_CAMPAIGN_TARGETS[player.roleKey] || [])
    .filter((target) => isCampaignUnlocked(state, target))
    .map((target) => {
      const def = CAMPAIGN_TARGETS[target];
      return `<button class="btn" data-act="deploy" data-choice="campaign" data-target="${target}">经略${esc(def.name)}</button>`;
    })
    .join('');
  const shenyang = canLaunchShenyang(state, player) && usable.length > 0
    ? '<button class="btn primary" data-act="deploy" data-choice="shenyang">发起沈阳会战</button>'
    : '';
  const canAssistCamps =
    ['west', 'sanbian', 'premier'].includes(player.roleKey) ||
    (player.roleKey === 'east' && state.story?.liaodongRecovered);
  const camps = ['xi', 'chuang']
    .filter((key) => canAssistCamps)
    .map((key) => {
      const camp = state.camps[key];
      if (!camp || camp.pacified || camp.power <= 0) return '';
      return `<button class="btn" data-act="deploy" data-choice="assist" data-camp="${key}">主动剿${esc(camp.name)}</button>`;
    })
    .join('');
  const noArmy = usable.length === 0;
  return `
    <h2>军事部署 · ${esc(player.name)}</h2>
    <p class="phase-note">选择本次要调动的营。普通经略和助剿会消耗额外本色；营驻地会影响东线勤王的粮价。</p>
    ${shenyang ? '<p class="hint">辽东经略进度已满：蓟辽总督/东线总督可在本次经略行动中发起沈阳会战；胜则收复辽东。</p>' : ''}
    ${noArmy ? '<p class="hint">没有可用营编制，只能跳过。</p>' : `<div class="check-list">${checkRows}</div>`}
    <p class="hint">已选基础总战力 <b id="deploy-total">${fmt(Math.round(selectedCombatPower(player, usable.map((battalion) => battalion.id), status)))}</b>（未计主角、城防与机动）。</p>
    <div class="row">
      ${shenyang}
      ${campaigns}
      ${camps}
      <button class="btn" data-act="deploy" data-choice="skip">跳过</button>
    </div>
    ${player.isPremier ? '<p class="hint">总理的常规防御由系统按 50% 上限自动进行；这里是总理的主动经略。</p>' : ''}`;
}

function renderSettlement() {
  const lines = state.lastSettlement || [];
  if (state.gameOver) {
    const canRestart = !ONLINE || onlineIsHost();
    return `
      <div class="end-panel">
        <div class="eyebrow">结局</div>
        <h2 class="ending-title">${esc(state.endingTitle || '结局')}</h2>
        <p class="final-score">最终国运 ${state.finalScore ?? computeStats(state).guoyun}</p>
        <ul class="settlement-list">${lines.map((line) => `<li>${esc(line)}</li>`).join('')}</ul>
        <div class="row">
          ${canRestart ? `<button class="btn primary" data-act="restart">再来一局</button>` : '<span class="hint">等待房主重新开局。</span>'}
        </div>
      </div>`;
  }
  const me = ONLINE ? meId : null;
  const mePlayer = me ? byId(state, me) : null;
  if (ONLINE && mePlayer?.isBot && !state.gameOver) {
    return `
      <div class="end-panel">
        <div class="eyebrow">岁末</div>
        <h2>岁末结算</h2>
        <ul class="settlement-list">${lines.map((line) => `<li>${esc(line)}</li>`).join('')}</ul>
        <p class="phase-note">当前席位由机器人托管，你可以旁观，等待其他玩家继续。</p>
      </div>`;
  }
  return `
    <div class="end-panel">
      <div class="eyebrow">岁末</div>
      <h2>岁末结算</h2>
      <ul class="settlement-list">${lines.map((line) => `<li>${esc(line)}</li>`).join('')}</ul>
      <div class="row">
        <button class="btn primary" data-act="next-year">进入下一年</button>
      </div>
    </div>`;
}

// ------------------------------------------------------------------ 本地动作
function selectNextLocal() {
  if (!LOCAL || !state) return;
  const next = nextLocalHuman();
  if (next) selectedId = next.id;
}

function localDispatch(action) {
  const id = viewId();
  if (action.kind === 'nextYear') return nextYear(state);
  if (action.kind === 'please') return submitPlease(state, id, action.amount);
  if (action.kind === 'buyGrain') return buyGrain(state, id, action.quantity);
  if (action.kind === 'setPayMix') return setPayMix(state, id, action.battalionId, action.mix);
  if (action.kind === 'setPayRate') return setPayRate(state, id, action.rate);
  if (action.kind === 'addCompany') return addCompany(state, id, action.battalionId, action.type);
  if (action.kind === 'newBattalion') return newBattalion(state, id, action.station, action.type);
  if (action.kind === 'refillCompany') return refillCompany(state, id, action.battalionId, action.companyId);
  if (action.kind === 'refillBattalion') return refillBattalion(state, id, action.battalionId);
  if (action.kind === 'refillAll') return refillAll(state, id);
  if (action.kind === 'moveSeat') return moveSeat(state, id, action.town);
  if (action.kind === 'moveBattalion') return moveBattalion(state, id, action.battalionId, action.town);
  if (action.kind === 'investTown') return investTown(state, id, action.town);
  if (action.kind === 'setDefenseSelection') {
    return setDefenseSelection(state, id, action.campKey, action.battalionIds);
  }
  if (action.kind === 'endCourt') return endCourt(state, id);
  if (action.kind === 'plan') return submitPlan(state, id, action.plan);
  if (action.kind === 'deploy') {
    return deployChoice(state, id, {
      choice: action.choice,
      target: action.target,
      campKey: action.campKey,
      battalionIds: action.battalionIds,
    });
  }
  return { ok: false, error: '未知的行动。' };
}

function shouldBatchCourtAction(action) {
  if (!ONLINE || onlineIsHost() || state?.phase !== 'court') return false;
  const player = state.players?.find((item) => item.id === viewId());
  return Boolean(player?.isHuman && !player.courtEnded);
}

function sendAction(action) {
  if (ONLINE) {
    if (batchInFlight || busy) return;
    if (!ws || ws.readyState !== 1) {
      flash('连接已断开。');
      return;
    }
    if (shouldBatchCourtAction(action)) {
      if (action.kind === 'endCourt') {
        if (busy) return;
        const actions = [...pendingCourtActions, action];
        const batchId = `batch-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        batchInFlight = batchId;
        busy = true;
        ws.send(JSON.stringify({
          type: 'action',
          action: { kind: 'batch', batchId, actions },
        }));
        return;
      }
      const result = localDispatch(action);
      if (result && result.ok === false) {
        flash(result.error);
        return;
      }
      pendingCourtActions.push(action);
      error = null;
      render();
      return;
    }
    if (busy) return;
    busy = true;
    ws.send(JSON.stringify({ type: 'action', action }));
    return;
  }
  const result = localDispatch(action);
  if (result && result.ok === false) {
    flash(result.error);
    return;
  }
  error = null;
  if (['please', 'endCourt'].includes(action.kind)) selectNextLocal();
  render();
}

// ------------------------------------------------------------------ 事件
function selectedValue(selector) {
  return app.querySelector(selector)?.value;
}

function actionFromDataset(el) {
  const dataset = el.dataset || {};
  return {
    kind: dataset.act,
    battalionId: dataset.battalion,
    companyId: dataset.company,
    type: dataset.type,
    station: dataset.station,
    town: dataset.town,
    target: dataset.target,
    choice: dataset.choice,
    campKey: dataset.camp,
    qty: dataset.qty,
  };
}

function onPlanToggle(el) {
  const battle = el.dataset.battle;
  const boxes = [...app.querySelectorAll(`.plan-check[data-battle="${battle}"]`)];
  const allChecked = boxes.length > 0 && boxes.every((box) => box.checked);
  boxes.forEach((box) => {
    box.checked = !allChecked;
  });
  updateSelectionTotals();
}

function updateSelectionTotals() {
  if (!state) return;
  if (state.phase === 'plan' && state.plan?.currentId) {
    const player = byId(state, state.plan.currentId);
    if (!player) return;
    const status = getMilitaryStatus(state, player);
    for (const battle of state.plan.battles || []) {
      const target = app.querySelector(`[data-plan-total="${battle.id}"]`);
      if (!target) continue;
      const ids = [...app.querySelectorAll(`.plan-check[data-battle="${battle.id}"]:checked`)].map((input) => input.value);
      target.textContent = fmt(Math.round(selectedCombatPower(player, ids, status)));
    }
    return;
  }
  if (state.phase === 'deploy' && state.deploy?.currentId) {
    const player = byId(state, state.deploy.currentId);
    const target = app.querySelector('#deploy-total');
    if (!player || !target) return;
    const status = getMilitaryStatus(state, player);
    const ids = [...app.querySelectorAll('.deploy-check:checked')].map((input) => input.value);
    target.textContent = fmt(Math.round(selectedCombatPower(player, ids, status)));
    return;
  }
  if (state.phase === 'court') {
    const player = byId(state, viewId());
    if (!player) return;
    const status = getMilitaryStatus(state, player);
    for (const key of ['xi', 'chuang']) {
      const target = app.querySelector(`[data-defense-total="${key}"]`);
      if (!target) continue;
      const ids = [...app.querySelectorAll(`.defense-check[data-camp="${key}"]:checked`)].map((input) => input.value);
      target.textContent = fmt(Math.round(selectedCombatPower(player, ids, status)));
    }
  }
}

function submitDeploy(el) {
  const dataset = el.dataset || {};
  const choice = dataset.choice;
  const checks = [...app.querySelectorAll('.deploy-check:checked')].map((input) => input.value);
  if (choice !== 'skip' && checks.length === 0) {
    flash('普通经略或助剿至少要选一个营。');
    return;
  }
  sendAction({
    kind: 'deploy',
    choice,
    target: dataset.target,
    campKey: dataset.camp,
    battalionIds: checks,
  });
}

function submitPlanForm() {
  const plan = {};
  for (const battle of state.plan?.battles || []) {
    plan[battle.id] = [...app.querySelectorAll(`.plan-check[data-battle="${battle.id}"]:checked`)].map(
      (input) => input.value,
    );
  }
  sendAction({ kind: 'plan', plan });
}

function startLocal() {
  normalizeLocalHeroes();
  saveLocalSetup();
  const roles = ROLE_SETS[localSetup.playerCount];
  const heroes = {};
  for (const role of roles) heroes[role] = localSetup.heroes[role];
  state = createGame({
    playerCount: localSetup.playerCount,
    heroes,
    humanRoles: roles,
    difficulty: localSetup.difficulty,
    rng: Math.random,
  });
  meId = null;
  selectedId = state.players.find((player) => player.isHuman)?.id || state.players[0]?.id;
  error = null;
  render();
}

function startSolo() {
  saveStorage(SAVE_SOLO, soloSetup);
  state = createGame({
    playerCount: 3,
    heroes: { [soloSetup.role]: soloSetup.hero },
    humanRoles: [soloSetup.role],
    difficulty: soloSetup.difficulty,
    rng: Math.random,
  });
  meId = state.players.find((player) => player.roleKey === soloSetup.role)?.id || null;
  selectedId = meId;
  error = null;
  render();
}

function resetLocal() {
  state = null;
  meId = null;
  selectedId = null;
  error = null;
  render();
}

function clickHandler(event) {
  const el = event.target.closest('[data-act]');
  if (!el) return;
  const action = actionFromDataset(el);
  if (ONLINE && busy && !['online-reconnect', 'restart'].includes(action.kind)) return;
  switch (action.kind) {
    case 'start-local':
      startLocal();
      return;
    case 'start-solo':
      startSolo();
      return;
    case 'online-join': {
      onlineSetup.name = document.getElementById('online-name')?.value?.trim() || '';
      onlineSetup.hero = document.getElementById('online-hero')?.value || 'yuan';
      saveString(SAVE_NAME, onlineSetup.name);
      saveString(SAVE_HERO, onlineSetup.hero);
      sendJoin();
      return;
    }
    case 'online-reconnect':
      connect(true);
      return;
    case 'online-start':
      if (ws && ws.readyState === 1) ws.send(JSON.stringify({ type: 'start' }));
      return;
    case 'select-player':
      selectedId = action.player || el.dataset.player;
      error = null;
      render();
      return;
    case 'please': {
      const value = Number(document.getElementById('please-amount')?.value || 0);
      sendAction({ kind: 'please', amount: Math.max(0, Math.floor(value)) });
      return;
    }
    case 'please-all':
      if (viewPlayer()) sendAction({ kind: 'please', amount: viewPlayer().power });
      return;
    case 'buy-grain': {
      const quantity = Number(action.qty || document.getElementById('grain-qty')?.value || 0);
      sendAction({ kind: 'buyGrain', quantity: Math.max(0, Math.floor(quantity)) });
      return;
    }
    case 'invest':
      sendAction({ kind: 'investTown', town: action.town });
      return;
    case 'set-pay-mix': {
      const select = app.querySelector(`select[data-paymix="${action.battalionId}"]`);
      sendAction({ kind: 'setPayMix', battalionId: action.battalionId, mix: Number(select?.value ?? 0.5) });
      return;
    }
    case 'set-pay-rate':
      sendAction({ kind: 'setPayRate', rate: Number(document.getElementById('pay-rate')?.value ?? 1) });
      return;
    case 'add-company':
      sendAction({ kind: 'addCompany', battalionId: action.battalionId, type: action.type });
      return;
    case 'refill':
      sendAction({ kind: 'refillCompany', battalionId: action.battalionId, companyId: action.companyId });
      return;
    case 'refill-battalion':
      sendAction({ kind: 'refillBattalion', battalionId: action.battalionId });
      return;
    case 'refill-all':
      sendAction({ kind: 'refillAll' });
      return;
    case 'move-seat':
      sendAction({ kind: 'moveSeat', town: document.getElementById('seat-select')?.value });
      return;
    case 'move-battalion': {
      const select = app.querySelector(`select[data-move-station="${action.battalionId}"]`);
      sendAction({ kind: 'moveBattalion', battalionId: action.battalionId, town: select?.value });
      return;
    }
    case 'new-battalion':
      sendAction({
        kind: 'newBattalion',
        station: document.getElementById('new-battalion-station')?.value,
        type: document.getElementById('new-battalion-type')?.value,
      });
      return;
    case 'defense-save': {
      const camp = el.dataset.camp;
      const ids = [...app.querySelectorAll(`.defense-check[data-camp="${camp}"]:checked`)].map(
        (input) => input.value,
      );
      sendAction({ kind: 'setDefenseSelection', campKey: camp, battalionIds: ids });
      return;
    }
    case 'end-court':
      sendAction({ kind: 'endCourt' });
      return;
    case 'plan-all':
      onPlanToggle(el);
      return;
    case 'plan-empty':
      app.querySelectorAll('.plan-check').forEach((input) => {
        input.checked = false;
      });
      updateSelectionTotals();
      return;
    case 'plan-submit':
      submitPlanForm();
      return;
    case 'deploy':
      submitDeploy(el);
      return;
    case 'next-year':
      sendAction({ kind: 'nextYear' });
      return;
    case 'restart':
      if (ONLINE) {
        if (ws && ws.readyState === 1) ws.send(JSON.stringify({ type: 'restart' }));
      } else {
        resetLocal();
      }
      return;
    default:
      return;
  }
}

function changeHandler(event) {
  const el = event.target;
  if (el.matches('.plan-check, .deploy-check, .defense-check')) {
    updateSelectionTotals();
    return;
  }
  if (el.matches('[data-setup="playerCount"]')) {
    localSetup.playerCount = Number(el.value);
    normalizeLocalHeroes();
    saveLocalSetup();
    render();
    return;
  }
  if (el.matches('[data-setup="hero"]')) {
    const role = el.dataset.role;
    localSetup.heroes[role] = el.value;
    normalizeLocalHeroes();
    saveLocalSetup();
    render();
    return;
  }
  if (el.matches('[data-setup="difficulty"]')) {
    localSetup.difficulty = el.value;
    saveLocalSetup();
    render();
    return;
  }
  if (el.matches('[data-setup="solo-role"]')) {
    soloSetup.role = el.value;
    saveStorage(SAVE_SOLO, soloSetup);
    render();
    return;
  }
  if (el.matches('[data-setup="solo-hero"]')) {
    soloSetup.hero = el.value;
    saveStorage(SAVE_SOLO, soloSetup);
    render();
    return;
  }
  if (el.matches('[data-setup="solo-difficulty"]')) {
    soloSetup.difficulty = el.value;
    saveStorage(SAVE_SOLO, soloSetup);
    render();
    return;
  }
  if (el.matches('#online-hero')) {
    onlineSetup.hero = el.value;
    saveString(SAVE_HERO, el.value);
    return;
  }
  if (el.matches('#online-name')) {
    onlineSetup.name = el.value;
    return;
  }
  if (el.matches('#lobby-hero')) {
    if (ws && ws.readyState === 1) ws.send(JSON.stringify({ type: 'hero', hero: el.value }));
    return;
  }
  if (el.matches('#lobby-difficulty')) {
    if (ws && ws.readyState === 1) {
      ws.send(JSON.stringify({ type: 'difficulty', difficulty: el.value }));
    }
    return;
  }
}

app.addEventListener('click', clickHandler);
app.addEventListener('change', changeHandler);
app.addEventListener('input', (event) => {
  if (event.target.id === 'online-name') onlineSetup.name = event.target.value;
});

if (ONLINE) {
  connect(false);
} else {
  normalizeLocalHeroes();
  render();
}
