// 自动模拟：让机器人跑完整局，检查引擎能否从崇祯元年走到结局。
// 运行：node sim.mjs [局数]
import { createGame } from './engine.js';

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

function checkState(state) {
  const issues = [];
  const heroes = new Set();
  for (const player of state.players) {
    if (heroes.has(player.hero)) issues.push(`主角重复：${player.hero}`);
    heroes.add(player.hero);
    for (const field of ['favor', 'power', 'silver', 'grain']) {
      if (!Number.isFinite(player[field]) || player[field] < 0) {
        issues.push(`${player.name}.${field} 非法：${player[field]}`);
      }
    }
    const battalionNames = new Set();
    for (const battalion of player.battalions) {
      if (!battalion.name) issues.push(`${player.name} 有营缺名`);
      if (/第[0-9一二三四五六七八九十]+营/.test(battalion.name || '')) {
        issues.push(`${player.name}/${battalion.name} 仍在用序列营名`);
      }
      if (battalionNames.has(battalion.name)) {
        issues.push(`${player.name} 营名重复：${battalion.name}`);
      }
      battalionNames.add(battalion.name);
      for (const company of battalion.companies) {
        if (company.current < 0 || company.current > (company.authorized || 500)) {
          issues.push(`${player.name}/${battalion.name} 兵员越界：${company.current}`);
        }
      }
    }
  }
  for (const key of ['xi', 'chuang']) {
    const camp = state.camps[key];
    if (camp.power < 0 || camp.strength < 0) issues.push(`${camp.name} 非法`);
  }
  if (state.houjin.power < 0 || state.houjin.strength < 0) issues.push('后金非法');
  if (!state.gameOver) issues.push('模拟结束时尚未进入结局');
  return issues;
}

const rounds = Math.max(1, Number(process.argv[2] || 12));
let failed = 0;
for (let i = 0; i < rounds; i += 1) {
  const playerCount = [2, 3, 4][i % 3];
  const state = createGame({
    playerCount,
    humanRoles: [],
    rng: mulberry32(20261220 + i * 977),
  });
  const issues = checkState(state);
  if (issues.length > 0) {
    failed += 1;
    console.error(`第 ${i + 1} 局失败：${issues.join('；')}`);
  } else {
    console.log(
      `第 ${i + 1} 局（${playerCount} 人+机器人）：${state.year} 年，结局「${state.endingTitle}」，国运 ${state.finalScore}，日志 ${state.log.length} 条。`,
    );
  }
}
if (failed > 0) {
  console.error(`共 ${failed} 局存在问题。`);
  process.exit(1);
}
console.log(`全部 ${rounds} 局模拟通过。`);
