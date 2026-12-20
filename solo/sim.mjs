// 单机引擎模拟：一个真人辖区 + 另外两位边镇机器人 + 五省总理机器人。
// 运行：node solo/sim.mjs [局数]
import {
  createGame,
  submitPlease,
  endCourt,
  submitPlan,
  deployChoice,
  nextYear,
  byId,
  ROLE_SETS,
} from '../engine.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function usableIds(player) {
  return player.battalions
    .filter((battalion) => battalion.companies.some((company) => company.current > 0))
    .map((battalion) => battalion.id);
}

function autoPlan(state, player) {
  const plan = {};
  for (const battle of state.plan.battles) {
    const mandatory = battle.mandatoryIds.includes(player.id);
    plan[battle.id] = mandatory ? usableIds(player) : [];
  }
  return plan;
}

const fallback = (fn, ...args) => {
  try {
    return fn(...args);
  } catch {
    return { ok: false };
  }
};

function play(role, difficulty, rng) {
  const state = createGame({
    playerCount: 3,
    heroes: { [role]: 'sunchengzong' },
    humanRoles: [role],
    difficulty,
    rng,
  });
  let guard = 0;
  while (!state.gameOver && guard < 5000) {
    guard += 1;
    const human = state.players.find((player) => player.roleKey === role && player.isHuman);
    if (state.phase === 'please') {
      if (human && !human.pleaseSubmitted) fallback(submitPlease, state, human.id, 0);
      continue;
    }
    if (state.phase === 'court') {
      if (human && !human.courtEnded) fallback(endCourt, state, human.id);
      continue;
    }
    if (state.phase === 'plan') {
      const current = byId(state, state.plan?.currentId);
      if (current && current.isHuman) fallback(submitPlan, state, current.id, autoPlan(state, current));
      if (!state.plan?.currentId) continue;
      continue;
    }
    if (state.phase === 'deploy') {
      const current = byId(state, state.deploy?.currentId);
      if (current && current.isHuman) fallback(deployChoice, state, current.id, { choice: 'skip' });
      continue;
    }
    if (state.phase === 'settlement') {
      if (state.gameOver) break;
      fallback(nextYear, state);
      continue;
    }
    if (!state.gameOver) {
      throw new Error(`未知阶段：${state.phase}`);
    }
  }
  if (!state.gameOver) throw new Error(`模拟未结束（${role}/${difficulty}，${state.phase}）`);
  return { ending: state.endingTitle, year: state.year, log: state.log.length };
}

const rounds = Math.max(1, Number(process.argv[2] || 6));
const roles = ROLE_SETS[3];
const difficulties = ['easy', 'normal', 'hard'];
let failed = 0;
for (let i = 0; i < rounds; i += 1) {
  const role = roles[i % roles.length];
  const difficulty = difficulties[i % difficulties.length];
  try {
    const result = play(role, difficulty, mulberry32(8800 + i * 733));
    console.log(
      `第 ${i + 1} 局：${role} / ${difficulty} → ${result.year} 年「${result.ending}」。`,
    );
  } catch (error) {
    failed += 1;
    console.error(`第 ${i + 1} 局失败：${error.message}`);
  }
}
if (failed > 0) process.exit(1);
console.log(`全部 ${rounds} 局单机模拟通过。`);
