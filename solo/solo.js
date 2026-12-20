// 《战九边》单机模式：你 + 两位边镇机器人 + 剿寇机器人。
// 以 3 人局为基础，另外两位边镇由本文件的 AI 驱动，五省总理沿用引擎里的机器人。
import {
  createGame,
  buySupply,
  recruitSoldier,
  trainRetainer,
  endPickTurn,
  deployChoice,
  nextYear,
  computeStats,
  getPower,
  getMilitaryStatus,
  byId,
  ROLE_DEFS,
  ROLE_SETS,
  ROLE_CAMPAIGN_TARGETS,
  isCampaignUnlocked,
  UNIT_DEFS,
  BATTALION_SIZE,
  FACTION_DEFS,
  ZONE_NAMES,
} from '../engine.js';
import { chooseCourtAction, chooseDeployAction } from './ai.js';

const app = document.getElementById('app');
const FACTION_KEYS = ['neiting', 'donglin', 'guchen'];
const SOLO_ROLES = ROLE_SETS[3];
const PHASE_NAMES = {
  court: '朝堂 · 军需与建军',
  deploy: '军事部署',
  settlement: '岁末结算',
};
const AI_DELAY = (() => {
  const raw = window.__SOLO_AI_DELAY__;
  if (raw === undefined || raw === null) return 340;
  const value = Number(raw);
  return Number.isFinite(value) ? Math.max(0, value) : 340;
})();

let state = null;
let error = null;
let errorTimer = null;
let humanId = null;
let aiTimer = null;
let config = { role: 'jiliao', faction: 'neiting' };

try {
  const saved = JSON.parse(localStorage.getItem('jiubian-solo-config') || 'null');
  if (saved && SOLO_ROLES.includes(saved.role) && FACTION_KEYS.includes(saved.faction)) {
    config = saved;
  }
} catch {
  /* ignore */
}

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function flash(message) {
  error = message;
  if (errorTimer) clearTimeout(errorTimer);
  errorTimer = setTimeout(() => {
    error = null;
    render();
  }, 3200);
  render();
}

function renderError() {
  if (!error) return '';
  return `<div class="toast">${esc(error)}</div>`;
}

function saveConfig() {
  try {
    localStorage.setItem('jiubian-solo-config', JSON.stringify(config));
  } catch {
    /* ignore */
  }
}

function factionName(player) {
  if (!player.faction) return '无';
  return FACTION_DEFS[player.faction].name;
}

function factionsByRole(humanRole, humanFaction) {
  const remaining = FACTION_KEYS.filter((key) => key !== humanFaction);
  let next = 0;
  const map = {};
  for (const role of SOLO_ROLES) {
    if (role === humanRole) map[role] = humanFaction;
    else map[role] = remaining[next++];
  }
  return map;
}

function aiRolesFor(humanRole) {
  return SOLO_ROLES.filter((role) => role !== humanRole);
}

function renderSoloSetup() {
  const roleOptions = SOLO_ROLES.map(
    (role) =>
      `<option value="${role}"${role === config.role ? ' selected' : ''}>${ROLE_DEFS[role].name}</option>`,
  ).join('');
  const factionOptions = FACTION_KEYS.map(
    (key) =>
      `<option value="${key}"${key === config.faction ? ' selected' : ''}>${FACTION_DEFS[key].name}</option>`,
  ).join('');
  const map = factionsByRole(config.role, config.faction);
  const aiLineup = aiRolesFor(config.role)
    .map((role) => `${ROLE_DEFS[role].name}（${FACTION_DEFS[map[role]].name}）`)
    .join('、');
  const human = ROLE_DEFS[config.role];

  return `
    <main class="setup">
      <section class="setup-box">
        <div class="eyebrow">单机练习 · 你 + 两位边镇机器人 + 剿寇机器人</div>
        <h1>战九边</h1>
        <p class="lead">你控制一位边镇总督，另外两位边镇总督和五省总理由机器人代管。以三人局为基础，独自守到崇祯十七年。</p>
        <div class="setup-controls">
          <label class="setup-row">
            <span>你的辖区</span>
            <select data-solo="role">${roleOptions}</select>
          </label>
          <label class="setup-row">
            <span>你的党派</span>
            <select data-solo="faction">${factionOptions}</select>
          </label>
        </div>
        <div class="solo-lineup">
          <p><b>你</b>：${esc(human.name)}（${esc(FACTION_DEFS[config.faction].name)}）</p>
          <p><b>机器人</b>：${esc(aiLineup)}、五省总理（机器人）</p>
          <p class="muted">你的辖区：${esc(human.towns.join('、') || '无')}。另外两位机器人使用剩下的两个党派。</p>
        </div>
        <details class="quick-rules">
          <summary>四步上手</summary>
          <ol>
            <li>看朝报：知道方向，但落点与敌势要到年末才揭晓。</li>
            <li>朝堂：按圣眷顺序拿军需，最多拿当前池子的一半。</li>
            <li>军事部署：有入寇就守城/野战；无边警就对外经略或增援。</li>
            <li>岁末：结算入寇、流寇、军饷军粮；国运归零立即结束。</li>
          </ol>
        </details>
        <button class="btn primary wide" data-act="start">开始对局</button>
        <p class="hint">第一次玩？<a href="../docs/tutorial.md" target="_blank" rel="noreferrer">看看新手玩法教程</a>。数值均为 demo 暂定。</p>
        ${renderError()}
      </section>
    </main>`;
}

function resourceStat(label, type, available, need, balance, unit) {
  const percent = need > 0 ? Math.round((available / need) * 100) : 100;
  return `<div class="resource-stat ${type}" title="${label}：余额 ${balance.toLocaleString('zh-CN')} ${unit}；可用 ${Math.round(available).toLocaleString('zh-CN')} / 需求 ${Math.round(need).toLocaleString('zh-CN')} ${unit}（含朝堂本回合六成）">
    <span>${label}</span><b>${percent}%</b>
  </div>`;
}

function playerCard(player) {
  const stats = getMilitaryStatus(state, player);
  const isCurrent =
    (state.phase === 'court' && state.draft && state.draft.currentId === player.id) ||
    (state.phase === 'deploy' && state.deployCurrent === player.id);
  const isDefender = state.incursion && state.incursion.defenderId === player.id;
  const isMe = humanId === player.id;
  const isAi = !player.isBot && player.isAi;
  const classes = [
    'player-card',
    player.isBot ? 'is-bot' : '',
    isAi ? 'is-ai' : '',
    isCurrent ? 'is-current' : '',
    isDefender ? 'is-defender' : '',
    isMe ? 'is-me' : '',
  ]
    .filter(Boolean)
    .join(' ');

  let favorLabel = '—';
  if (!player.isBot) {
    const cap = FACTION_DEFS[player.faction].favorCap;
    favorLabel = cap ? `${player.favor}/${cap}` : `${player.favor}`;
  }
  let powerLabel = '自动';
  if (!player.isBot) {
    if (player.faction === 'guchen') powerLabel = `${player.power}（个人）`;
    else powerLabel = `${getPower(state, player)}（${factionName(player)}共享）`;
  }

  const tags = [
    isMe ? '<span class="tag me-tag">你</span>' : '',
    player.isBot || isAi ? '<span class="tag">机器人</span>' : '',
    isCurrent ? '<span class="tag current-tag">行动中</span>' : '',
    isDefender ? '<span class="tag danger">迎战</span>' : '',
    player.stance === 'hold' ? '<span class="tag">守城</span>' : '',
    player.stance === 'field' ? '<span class="tag danger">野战</span>' : '',
  ]
    .filter(Boolean)
    .join('');

  return `
    <article class="${classes}">
      <div class="player-head">
        <span class="player-name">${esc(player.name)}</span>
        <span class="player-faction">${esc(factionName(player))}</span>
      </div>
      <div class="player-tags">${tags}</div>
      <div class="player-stats">
        <span>圣眷 <b>${favorLabel}</b></span>
        <span>势力 <b>${esc(powerLabel)}</b></span>
      </div>
      <div class="player-resources">
        <span>家丁 <b>${player.retainers.toLocaleString('zh-CN')}</b> 人</span>
        <span>士兵 <b>${player.soldiers.toLocaleString('zh-CN')}</b> 人</span>
        ${player.trainingRetainers > 0 ? `<span>训练中 <b>${player.trainingRetainers.toLocaleString('zh-CN')}</b> 人</span>` : ''}
      </div>
      <div class="resource-stats">
        ${resourceStat('军饷', 'silver', stats.silverAvailable, stats.needSilver, player.silver, '两')}
        ${resourceStat('军粮', 'grain', stats.grainAvailable, stats.needGrain, player.grain, '石')}
      </div>
      <div class="player-rates">
        <span>战力系数 ${stats.coeff.toFixed(2)}</span>
      </div>
    </article>`;
}

function renderTop() {
  const me = byId(state, humanId);
  const aiCurrent = Boolean(currentActor()?.isAi);
  return `
    <header class="topbar">
      <div class="brand">战九边<span class="brand-sub">solo</span></div>
      <div class="top-meta">
        <span class="chip">崇祯${esc(state.yearName)}（${state.year}）</span>
        <span class="chip">${esc(PHASE_NAMES[state.phase] || state.phase)}</span>
        ${me ? `<span class="chip me-chip">你：${esc(me.name)}</span>` : ''}
        ${aiCurrent ? '<span class="chip ai-chip">机器人行动中</span>' : ''}
        <button class="btn ghost small" data-act="restart">返回选角</button>
      </div>
    </header>`;
}

function renderStats(stats) {
  return `
    <section class="statbar">
      <div class="stat stat-main">
        <span class="stat-label">国运</span>
        <span class="stat-value">${stats.guoyun}</span>
      </div>
      <div class="stat">
        <span class="stat-label">经济</span>
        <span class="stat-value">${stats.economy}</span>
      </div>
      <div class="stat">
        <span class="stat-label">军事</span>
        <span class="stat-value">${stats.military}</span>
      </div>
      <div class="stat">
        <span class="stat-label">民力</span>
        <span class="stat-value">${stats.minli}</span>
      </div>
    </section>`;
}

function renderReport() {
  const inc = state.incursion;
  let line = '本年无边警。';
  if (inc) {
    const defender = byId(state, inc.defenderId);
    line = `入寇方向：${ZONE_NAMES[inc.zone]} · 防御方：${
      defender ? defender.name : '—'
    }。落点与敌势：年末揭晓。`;
  }
  return `
    <section class="report">
      <h2>朝报</h2>
      <p class="report-text">${esc(state.event.report)}</p>
      <p class="muted">${esc(line)}</p>
    </section>`;
}

function renderMap() {
  const regions = state.regions
    .map(
      (region) =>
        `<span class="chip region${region.value <= 0 ? ' empty' : ''}">${esc(region.name)} <b>${region.value}</b></span>`,
    )
    .join('');
  const towns = Object.entries(state.townDefense)
    .map(([name, value]) => `<span class="chip town">${esc(name)} <b>${value}</b></span>`)
    .join('');
  const camps = ['xi', 'chuang']
    .map((key) => {
      const camp = state.camps[key];
      const region = camp.region || '—';
      return `<span class="chip camp${camp.pacified ? ' pacified' : ''}">${esc(camp.name)} <b>${camp.strength}</b>${
        camp.pacified ? '（已平息）' : ''
      } · 所在 ${esc(region)}</span>`;
    })
    .join('');
  const campaigns = Object.entries(state.campaigns || {})
    .map(([key, campaign]) => {
      const unlocked = isCampaignUnlocked(state, key);
      if (!unlocked) {
        return `<span class="chip campaign">${esc(campaign.name)} <b>未解锁</b> · 先收复辽东</span>`;
      }
      const recoveredText = key === 'houjin' ? '已灭亡' : '已收复';
      const pendingText = key === 'houjin' ? '未灭亡' : '未收复';
      return `<span class="chip campaign${campaign.recovered ? ' recovered' : ''}">${esc(
        campaign.name,
      )} <b>${campaign.recovered ? recoveredText : pendingText}</b>${
        campaign.recovered ? '' : ` · 敌约 ${Math.round(campaign.enemyPower)}`
      }</span>`;
    })
    .join('');
  return `
    <section class="map">
      <h2>内地八区（经济）</h2>
      <div class="chips">${regions}</div>
      <h2>九边城防</h2>
      <div class="chips">${towns}</div>
      <h2>流寇</h2>
      <div class="chips">${camps}</div>
      <h2>经略 / 灭金目标</h2>
      <div class="chips">${campaigns}</div>
    </section>`;
}

function renderCourt() {
  const draft = state.draft;
  if (!draft || !draft.currentId) {
    return `<section class="action"><h2>朝堂 · 军需与建军</h2><p>朝堂阶段结束。</p></section>`;
  }
  const player = byId(state, draft.currentId);
  if (draft.currentId !== humanId) {
    const who = player?.isAi ? `机器人 <b>${esc(player.name)}</b>` : '其他玩家';
    return `<section class="action"><h2>朝堂 · 军需与建军</h2><p>${who} 正在行动……</p></section>`;
  }
  const quota = getPower(state, player);
  const remaining = draft.limit - draft.spent;
  const order = draft.order.map((id) => byId(state, id)?.name || '?').join(' → ');
  const status = getMilitaryStatus(state, player);
  const canBuySupply = remaining >= 1;
  const supplyButtons = [
    {
      type: 'silver',
      label: '军饷 +1000 两',
      limit: status.silverPurchaseLimit,
      available: status.silverAvailable,
      need: status.needSilver,
    },
    {
      type: 'grain',
      label: '军粮 +1000 石',
      limit: status.grainPurchaseLimit,
      available: status.grainAvailable,
      need: status.needGrain,
    },
  ]
    .map(({ type, label, limit, available, need }) => {
      const left = Math.max(0, limit - (draft.supplyBought?.[type] || 0));
      const disabled = !canBuySupply || left <= 0;
      return `<button class="btn pool-item" data-act="supply" data-supply="${type}"${
        disabled ? ' disabled' : ''
      } title="本回合还可购买 ${left} 次；最多按需求的 60% 购买，按 1000 单位向上取整；当前可用 ${Math.round(available).toLocaleString('zh-CN')} / 需求 ${Math.round(need).toLocaleString('zh-CN')}">${label} · 1 点（剩 ${left} 次）</button>`;
    })
    .join('');
  return `
    <section class="action">
      <h2>朝堂 · 军需与建军</h2>
      <p>轮到你（<b>${esc(player.name)}</b>）行动。</p>
      <p class="muted">圣眷顺序：${esc(order)}</p>
      <p class="muted">势力额度 <b>${quota}</b> 点；已用 <b>${draft.spent}</b> 点；当前家丁 <b>${player.retainers.toLocaleString('zh-CN')}</b> 人、士兵 <b>${player.soldiers.toLocaleString('zh-CN')}</b> 人；训练中 <b>${player.trainingRetainers.toLocaleString('zh-CN')}</b> 人。</p>
      <p class="muted">军饷 / 军粮（朝廷保底 60%；每回合最多另行购买每项需求的 60%，按 1000 单位向上取整）</p>
      <div class="pool">${supplyButtons}</div>
      <p class="muted">建军（每回合可各做一次；消耗本回合势力额度）</p>
      <div class="pool">
        <button class="btn pool-item" data-act="recruit"${
          player.recruitedThisYear || remaining < UNIT_DEFS.soldiers.recruitCost ? ' disabled' : ''
        }>招募士兵 +1 营（${UNIT_DEFS.soldiers.recruitCost} 势力，立即）</button>
        <button class="btn pool-item" data-act="train"${
          player.trainedThisYear || remaining < UNIT_DEFS.retainers.recruitCost ? ' disabled' : ''
        }>训练家丁 +1 营（${UNIT_DEFS.retainers.recruitCost} 势力，下回合到位）</button>
      </div>
      <button class="btn primary" data-act="end-pick">结束朝堂</button>
    </section>`;
}

function readForce(target) {
  const section = target.closest('.action') || document;
  const retainerInput = section.querySelector('[data-field="retainers"]');
  const soldierInput = section.querySelector('[data-field="soldiers"]');
  const readInput = (input) => {
    if (!input) return 0;
    const value = Number(input.value);
    return Number.isFinite(value) ? value : 0;
  };
  return {
    retainers: readInput(retainerInput),
    soldiers: readInput(soldierInput),
  };
}

function forceInputs(player) {
  const retainer = UNIT_DEFS.retainers;
  const soldier = UNIT_DEFS.soldiers;
  const status = getMilitaryStatus(state, player);
  return `
    <div class="force-inputs">
      <label>家丁 <input type="number" data-field="retainers" min="0" max="${player.retainers}" value="${player.retainers}" step="1"> 人</label>
      <label>士兵 <input type="number" data-field="soldiers" min="0" max="${player.soldiers}" value="${player.soldiers}" step="1"> 人</label>
    </div>
    <p class="muted">可自由调拨具体人数（1 营 = 1000 人）；不派出的部队留守。战费：家丁 ${retainer.battleSilver} 两/${retainer.battleGrain} 石每千人；士兵 ${soldier.battleSilver} 两/${soldier.battleGrain} 石每千人。当前余额：军饷 ${player.silver.toLocaleString('zh-CN')} 两、军粮 ${player.grain.toLocaleString('zh-CN')} 石。</p>
    <p class="muted">参战家丁少于士兵的 20% 时，战斗力按比例受罚；当前补给系数 ${status.coeff.toFixed(2)}。</p>`;
}

function campaignButtons(current) {
  return (ROLE_CAMPAIGN_TARGETS[current.roleKey] || [])
    .map((key) => {
      const campaign = state.campaigns[key];
      if (!campaign || campaign.recovered || !isCampaignUnlocked(state, key)) return '';
      const verb = key === 'houjin' ? '灭亡' : '经略收复';
      return `<button class="btn" data-act="deploy" data-choice="campaign" data-target="${key}">${verb}${esc(
        campaign.name,
      )}（敌军约 ${Math.round(campaign.enemyPower)}）</button>`;
    })
    .join('');
}

function assistButtons(current) {
  if (!['west', 'sanbian'].includes(current.roleKey)) return '';
  return ['xi', 'chuang']
    .map((key) => {
      const camp = state.camps[key];
      if (camp.pacified || camp.strength <= 0) return '';
      return `<button class="btn" data-act="deploy" data-choice="assist" data-camp="${key}">抽调军队助剿${esc(
        camp.name,
      )}（寇势 ${camp.strength}）</button>`;
    })
    .join('');
}

function renderBorderDeploy(current) {
  const inc = state.incursion;
  const defender = inc ? byId(state, inc.defenderId) : null;
  const otherBorders = state.players.filter(
    (p) => p.isBorder && !p.isBot && p.id !== current.id,
  );
  const hasForce = current.retainers + current.soldiers > 0;

  if (inc) {
    if (defender && current.id === defender.id) {
      return `
        <section class="action">
          <h2>军事部署 · 应对入寇</h2>
          <p><b>${esc(current.name)}</b>：落点未知、敌势未知，请决定如何迎战，并自由调拨参战兵力。</p>
          ${forceInputs(current)}
          <div class="row">
            <button class="btn primary" data-act="deploy" data-choice="hold">守城出击（使用落点城镇的城防加成）</button>
            <button class="btn" data-act="deploy" data-choice="field">野战出击（无城防；胜则战果更大，败则损失更重）</button>
          </div>
        </section>`;
    }
    const reinforce =
      defender && hasForce
        ? `<button class="btn primary" data-act="deploy" data-choice="reinforce" data-target="${defender.id}">增援 ${esc(
            defender.name,
          )}（按以上兵力参战）</button>`
        : '';
    return `
      <section class="action">
        <h2>军事部署 · 入寇与经略</h2>
        <p><b>${esc(current.name)}</b>：本年入寇方向为 ${esc(ZONE_NAMES[inc.zone])}。你可以增援被攻击的防区，或执行本角色的经略。</p>
        ${forceInputs(current)}
        <div class="row">
          ${reinforce}
          ${campaignButtons(current)}
          ${assistButtons(current)}
          <button class="btn" data-act="deploy" data-choice="skip">按兵不动</button>
        </div>
      </section>`;
  }

  const reinforceButtons = otherBorders
    .map(
      (target) =>
        `<button class="btn" data-act="deploy" data-choice="reinforce" data-target="${target.id}">增援 ${esc(
          target.name,
        )}${hasForce ? '（转交以上兵力）' : ''}</button>`,
    )
    .join('');
  return `
    <section class="action">
      <h2>军事部署 · 经略 / 助剿 / 增援</h2>
      <p><b>${esc(current.name)}</b>：本年无边警，可以经略、助剿或增援友军。</p>
      ${forceInputs(current)}
      <div class="row">
        ${campaignButtons(current)}
        ${assistButtons(current)}
        ${reinforceButtons}
        <button class="btn" data-act="deploy" data-choice="skip">按兵不动</button>
      </div>
    </section>`;
}

function renderDeploy() {
  const current = byId(state, state.deployCurrent);
  if (!current) {
    return `<section class="action"><h2>军事部署</h2><p>结算中……</p></section>`;
  }
  if (current.id !== humanId) {
    return `<section class="action"><h2>军事部署</h2><p>机器人 <b>${esc(current.name)}</b> 正在部署……</p></section>`;
  }
  if (current.isPremier) return '<section class="action"><h2>军事部署</h2><p>等待五省总理行动。</p></section>';
  return renderBorderDeploy(current);
}

function renderSettlement() {
  const lines = state.lastSettlement
    .map((line) => `<li>${esc(line)}</li>`)
    .join('');
  const stats = computeStats(state);
  if (state.gameOver) {
    const reason =
      state.endReason === 'collapse'
        ? '国运归零，提前崩溃。'
        : state.endReason === 'execution'
          ? '圣眷或势力归零，传首九边。'
          : state.endReason === 'victory'
            ? '后金/清已灭亡，天下太平。'
            : '崇祯十七年结束。';
    const liaodongRecovered = Boolean(state.campaigns?.liaodong?.recovered);
    const houjinDestroyed = Boolean(state.campaigns?.houjin?.recovered);
    return `
      <section class="action end-panel">
        <h2>对局结束</h2>
        <p>${reason}</p>
        <p class="ending-title">结局：<b>${esc(state.endingTitle || '—')}</b></p>
        ${
          houjinDestroyed
            ? '<p class="muted">后金/清已灭亡。</p>'
            : liaodongRecovered
              ? '<p class="muted">辽东已收复，但未能灭亡后金/清；最高结局为大明中兴。</p>'
              : '<p class="muted">辽东未收复，无法达成大明中兴结局；灭亡后金/清尚未解锁。</p>'
        }
        <p class="final-score">最终得分：<b>${state.finalScore}</b></p>
        <p class="muted">国运 ${stats.guoyun}（经济 ${stats.economy}，军事 ${stats.military}，民力 ${stats.minli}）</p>
        <div class="row">
          <button class="btn primary" data-act="again">再来一局</button>
          <button class="btn" data-act="restart">换角色</button>
        </div>
      </section>`;
  }
  return `
    <section class="action">
      <h2>岁末结算</h2>
      <ul class="settlement-list">${lines}</ul>
      <button class="btn primary" data-act="next-year">进入下一年</button>
    </section>`;
}

function renderAction() {
  if (state.phase === 'court') return renderCourt();
  if (state.phase === 'deploy') return renderDeploy();
  if (state.phase === 'settlement') return renderSettlement();
  return '';
}

function renderLog() {
  const entries = state.log.slice(-120);
  return `
    <aside class="panel log-panel">
      <h2>纪事</h2>
      <ul class="log">
        ${entries
          .map(
            (entry) =>
              `<li><span class="log-year">${entry.year}</span> ${esc(entry.text)}</li>`,
          )
          .join('')}
      </ul>
    </aside>`;
}

function renderGame() {
  const stats = computeStats(state);
  return `
    <div class="game">
      ${renderTop()}
      ${renderStats(stats)}
      <div class="layout">
        <aside class="panel players-panel">
          <h2>将领</h2>
          <div class="players">${state.players.map(playerCard).join('')}</div>
        </aside>
        <main class="panel main-panel">
          ${renderReport()}
          ${renderMap()}
          ${renderAction()}
        </main>
        ${renderLog()}
      </div>
      ${renderError()}
    </div>`;
}

function render() {
  if (!state) {
    app.innerHTML = renderSoloSetup();
    return;
  }
  app.innerHTML = renderGame();
  const log = document.querySelector('.log-panel .log');
  if (log) log.scrollTop = log.scrollHeight;
  scheduleAi();
}

// ---------------------------------------------------------------- AI automation

function currentActor() {
  if (!state) return null;
  if (state.phase === 'court' && state.draft) return byId(state, state.draft.currentId);
  if (state.phase === 'deploy') return byId(state, state.deployCurrent);
  return null;
}

function clearAiTimer() {
  if (aiTimer) {
    clearTimeout(aiTimer);
    aiTimer = null;
  }
}

function scheduleAi() {
  if (!state || state.gameOver) return;
  if (aiTimer) return;
  const actor = currentActor();
  if (!actor || !actor.isAi) return;
  aiTimer = setTimeout(() => {
    aiTimer = null;
    runAiTurn();
  }, AI_DELAY);
}

function runAiTurn() {
  if (!state) return;
  const actor = currentActor();
  if (!actor || !actor.isAi) return;

  if (state.phase === 'court') {
    let guard = 0;
    while (guard < 30 && state.phase === 'court') {
      const current = currentActor();
      if (!current || !current.isAi) break;
      const action = chooseCourtAction(state, current);
      let result = null;
      if (action?.kind === 'recruit') result = recruitSoldier(state);
      else if (action?.kind === 'train') result = trainRetainer(state);
      else if (action?.kind === 'supply') result = buySupply(state, action.supplyType);
      else {
        endPickTurn(state);
        break;
      }
      if (!result.ok) {
        endPickTurn(state);
        break;
      }
      guard += 1;
    }
  } else if (state.phase === 'deploy') {
    const action = chooseDeployAction(state, actor);
    let result = deployChoice(state, action);
    if (!result.ok) {
      const fallback =
        state.incursion && state.incursion.defenderId === actor.id
          ? { choice: 'hold' }
          : { choice: 'skip' };
      result = deployChoice(state, fallback);
    }
  }
  render();
}

function guardHumanTurn(act) {
  if (act === 'recruit' || act === 'train' || act === 'supply' || act === 'end-pick') {
    return state.phase === 'court' && state.draft && state.draft.currentId === humanId;
  }
  if (act === 'deploy') {
    return state.phase === 'deploy' && state.deployCurrent === humanId;
  }
  return true;
}

function applyResult(result) {
  if (result && result.ok === false) {
    flash(result.error);
    return;
  }
  error = null;
  render();
}

function boostSoloPremier() {
  const bot = state?.players.find((player) => player.isBot);
  if (bot) bot.retainers += BATTALION_SIZE;
}

function startSoloGame() {
  clearAiTimer();
  const map = factionsByRole(config.role, config.faction);
  const factions = SOLO_ROLES.map((role) => map[role]);
  state = createGame({ playerCount: 3, factions });
  boostSoloPremier();
  const human = state.players.find((player) => player.roleKey === config.role);
  humanId = human.id;
  for (const player of state.players) {
    if (player.isBot) {
      player.isAi = true;
    } else if (player.id === humanId) {
      player.isAi = false;
    } else {
      player.isAi = true;
      player.name = `${player.name}（机器人）`;
    }
  }
  error = null;
  saveConfig();
  render();
}

app.addEventListener('change', (event) => {
  const target = event.target;
  if (!(target instanceof HTMLSelectElement)) return;
  if (target.dataset.solo === 'role' && SOLO_ROLES.includes(target.value)) {
    config.role = target.value;
    saveConfig();
    render();
  } else if (target.dataset.solo === 'faction' && FACTION_KEYS.includes(target.value)) {
    config.faction = target.value;
    saveConfig();
    render();
  }
});

app.addEventListener('click', (event) => {
  const target = event.target instanceof Element ? event.target.closest('[data-act]') : null;
  if (!target) return;
  const act = target.dataset.act;

  if (act === 'start') {
    startSoloGame();
    return;
  }
  if (act === 'again') {
    startSoloGame();
    return;
  }
  if (act === 'restart') {
    clearAiTimer();
    state = null;
    humanId = null;
    error = null;
    render();
    return;
  }
  if (!state) return;
  if (!guardHumanTurn(act)) {
    flash('现在不是你的回合。');
    return;
  }

  if (act === 'recruit') {
    applyResult(recruitSoldier(state));
  } else if (act === 'train') {
    applyResult(trainRetainer(state));
  } else if (act === 'supply') {
    applyResult(buySupply(state, target.dataset.supply));
  } else if (act === 'end-pick') {
    applyResult(endPickTurn(state));
  } else if (act === 'deploy') {
    const force = readForce(target);
    applyResult(
      deployChoice(state, {
        choice: target.dataset.choice,
        target: target.dataset.target,
        targetId: target.dataset.target,
        campKey: target.dataset.camp,
        retainers: force.retainers,
        soldiers: force.soldiers,
      }),
    );
  } else if (act === 'next-year') {
    const result = nextYear(state);
    if (result.ok) boostSoloPremier();
    applyResult(result);
  }
});

render();
