// 单机模式的边镇 AI 决策。
// 只使用公开信息：不使用今年入寇的落点与敌势。
import {
  BATTALION_SIZE,
  UNIT_DEFS,
  byId,
  getBattleCost,
  getMilitaryStatus,
  ROLE_CAMPAIGN_TARGETS,
  isCampaignUnlocked,
} from '../engine.js';

function affordableForce(player, maxRetainers = player.retainers, maxSoldiers = player.soldiers) {
  let retainers = Math.min(player.retainers, maxRetainers);
  let soldiers = Math.min(player.soldiers, maxSoldiers);
  const fits = () => {
    const cost = getBattleCost(retainers, soldiers);
    return cost.silver <= player.silver && cost.grain <= player.grain;
  };
  while (retainers + soldiers > 0 && !fits()) {
    if (soldiers > 0) soldiers -= 1;
    else retainers -= 1;
  }
  return { retainers, soldiers };
}

/**
 * 朝堂顺序：
 * 先完成本回合的招募与训练，再优先把军饷/军粮补到 100%，
 * 之后继续把剩余势力额度用于采购（留作战费与库存）。
 */
export function chooseCourtAction(state, player) {
  if (!state.draft || state.draft.currentId !== player.id) return null;
  const budget = state.draft.limit - state.draft.spent;
  if (!player.recruitedThisYear && budget >= UNIT_DEFS.soldiers.recruitCost) {
    return { kind: 'recruit' };
  }
  if (!player.trainedThisYear && budget >= UNIT_DEFS.retainers.recruitCost) {
    return { kind: 'train' };
  }

  const status = getMilitaryStatus(state, player);
  if (budget < 1) return null;

  const silverLeft =
    status.silverPurchaseLimit - (state.draft.supplyBought?.silver || 0);
  const grainLeft =
    status.grainPurchaseLimit - (state.draft.supplyBought?.grain || 0);
  if (silverLeft <= 0 && grainLeft <= 0) return null;

  let supplyType;
  if (silverLeft <= 0) supplyType = 'grain';
  else if (grainLeft <= 0) supplyType = 'silver';
  else if (status.silverRate < status.grainRate) supplyType = 'silver';
  else if (status.grainRate < status.silverRate) supplyType = 'grain';
  else supplyType = silverLeft >= grainLeft ? 'silver' : 'grain';
  return { kind: 'supply', supplyType };
}

function pickCampaignTarget(state, player) {
  return (ROLE_CAMPAIGN_TARGETS[player.roleKey] || [])
    .filter(
      (key) =>
        !state.campaigns[key]?.recovered && isCampaignUnlocked(state, key),
    )
    .sort((a, b) => state.campaigns[a].enemyPower - state.campaigns[b].enemyPower)[0];
}

function pickAssistCamp(state, player) {
  if (!['west', 'sanbian'].includes(player.roleKey)) return null;
  return ['xi', 'chuang']
    .filter((key) => {
      const camp = state.camps[key];
      return camp && !camp.pacified && camp.strength > 0;
    })
    .sort((a, b) => state.camps[a].strength - state.camps[b].strength)[0];
}

/**
 * 军事部署：
 * - 被入寇时，尽量调拨可负担的兵力，军需健康才野战。
 * - 非防守方优先在必要时增援，其次执行本角色的经略/助剿。
 */
export function chooseDeployAction(state, player) {
  const status = getMilitaryStatus(state, player);
  const inc = state.incursion;
  const defender = inc ? byId(state, inc.defenderId) : null;

  if (inc && defender && defender.id === player.id) {
    const force = affordableForce(player);
    const strong =
      force.retainers + force.soldiers >= 7 * BATTALION_SIZE &&
      status.silverRate >= 1 &&
      status.grainRate >= 0.9;
    return { choice: strong ? 'field' : 'hold', ...force };
  }

  const weakDefender =
    inc &&
    defender &&
    defender.retainers + defender.soldiers <= 3 * BATTALION_SIZE;
  if (weakDefender) {
    const aid = affordableForce(player, BATTALION_SIZE, BATTALION_SIZE);
    if (aid.retainers + aid.soldiers > 0) {
      return { choice: 'reinforce', targetId: defender.id, ...aid };
    }
  }

  const campaignTarget = pickCampaignTarget(state, player);
  if (campaignTarget) {
    const force = affordableForce(player);
    if (force.retainers + force.soldiers > 0) {
      return { choice: 'campaign', target: campaignTarget, ...force };
    }
  }

  const campKey = pickAssistCamp(state, player);
  if (campKey) {
    const force = affordableForce(player);
    if (force.retainers + force.soldiers > 0) {
      return { choice: 'assist', campKey, ...force };
    }
  }

  if (inc && defender) {
    const aid = affordableForce(player, BATTALION_SIZE, BATTALION_SIZE);
    if (aid.retainers + aid.soldiers > 0) {
      return { choice: 'reinforce', targetId: defender.id, ...aid };
    }
  }
  return { choice: 'skip' };
}
