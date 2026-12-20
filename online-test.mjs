// 联机协议测试：启动隔离服务器，三个 WebSocket 客户端自动走完一局。
// 运行：node online-test.mjs
import { spawn } from 'node:child_process';
import WebSocket from 'ws';

const port = 5198;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function startServer() {
  const child = spawn(
    process.execPath,
    ['server.mjs', '--mode', 'online', '--port', String(port), '--no-open'],
    { cwd: process.cwd(), stdio: ['ignore', 'pipe', 'pipe'] },
  );
  let output = '';
  const collect = (chunk) => {
    output += chunk.toString();
  };
  child.stdout.on('data', collect);
  child.stderr.on('data', collect);
  return new Promise((resolve, reject) => {
    const deadline = Date.now() + 8000;
    const timer = setInterval(() => {
      if (output.includes('战九边联机 demo')) {
        clearInterval(timer);
        resolve(child);
      } else if (Date.now() > deadline) {
        clearInterval(timer);
        child.kill();
        reject(new Error(`服务器启动超时：\n${output}`));
      }
    }, 100);
  });
}

const names = ['甲', '乙', '丙'];
const heroes = ['yuan', 'luxiangsheng', 'hong'];
let nextYearSentFor = null;

class Client {
  constructor(index) {
    this.index = index;
    this.name = names[index];
    this.hero = heroes[index];
    this.ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    this.state = null;
    this.firstState = null;
    this.lobby = null;
    this.youId = null;
    this.clientId = null;
    this.errors = [];
    this.flags = {};
    this.ws.on('open', () => {
      this.send({ type: 'join', name: this.name, hero: this.hero });
    });
    this.ws.on('message', (raw) => {
      const message = JSON.parse(raw.toString());
      if (message.type === 'lobby') {
        this.lobby = message;
        this.clientId = message.youId;
      } else if (message.type === 'state') {
        if (!this.firstState) this.firstState = message.state;
        this.state = message.state;
        this.youId = message.youId;
        this.maybeAct();
      } else if (message.type === 'error') {
        this.errors.push(message.message);
      }
    });
  }
  send(message) {
    if (this.ws.readyState === 1) this.ws.send(JSON.stringify(message));
  }
  act(action) {
    this.send({ type: 'action', action });
  }
  humanPlayer() {
    return this.state?.players?.find((player) => player.id === this.youId);
  }
  isHuman() {
    return Boolean(this.humanPlayer()?.isHuman);
  }
  once(key, callback) {
    if (this.flags[key]) return;
    this.flags[key] = true;
    callback();
  }
  plan() {
    const plan = {};
    const player = this.humanPlayer();
    const usable = player.battalions
      .filter((battalion) => battalion.companies.some((company) => company.current > 0))
      .map((battalion) => battalion.id);
    for (const battle of this.state.plan.battles) {
      plan[battle.id] = battle.mandatoryIds.includes(player.id) ? usable : [];
    }
    return plan;
  }
  maybeAct() {
    const s = this.state;
    if (!s || s.gameOver) return;
    const player = this.humanPlayer();
    if (!player || !player.isHuman) return;
    if (s.phase === 'please' && !player.pleaseSubmitted) {
      this.once(`please:${s.year}`, () => this.act({ kind: 'please', amount: 0 }));
      return;
    }
    if (s.phase === 'court' && !player.courtEnded) {
      this.once(`court:${s.year}`, () => this.act({ kind: 'endCourt' }));
      return;
    }
    if (s.phase === 'plan' && s.plan?.currentId === this.youId) {
      this.once(`plan:${s.year}:${this.youId}:${s.plan.kind}`, () => this.act({ kind: 'plan', plan: this.plan() }));
      return;
    }
    if (s.phase === 'deploy' && s.deploy?.currentId === this.youId) {
      this.once(`deploy:${s.year}:${this.youId}`, () => this.act({ kind: 'deploy', choice: 'skip' }));
      return;
    }
    if (s.phase === 'settlement') {
      // 每一年只由一位仍在局中的真人按“下一年”；共享年份标记可避免
      // 不同客户端几乎同时收到旧 settlement 状态时重复发送。
      if (nextYearSentFor === s.year) return;
      const driver = clients.find((client) => client.isHuman());
      if (driver === this) {
        nextYearSentFor = s.year;
        this.act({ kind: 'nextYear' });
      }
    }
  }
}

const clients = [];
const server = await startServer();
let failed = false;
try {
  for (let i = 0; i < 3; i += 1) clients.push(new Client(i));
  const wait = (condition, label, timeout = 12000) =>
    new Promise((resolve, reject) => {
      const deadline = Date.now() + timeout;
      const timer = setInterval(() => {
        if (condition()) {
          clearInterval(timer);
          resolve();
        } else if (Date.now() > deadline) {
          clearInterval(timer);
          reject(new Error(`等待超时：${label}`));
        }
      }, 60);
    });

  await wait(() => clients.every((client) => client.lobby?.players?.length === 3), '三人在候场');
  const host = clients.find((client) => client.lobby?.hostId === client.clientId) || clients[0];
  host.send({ type: 'difficulty', difficulty: 'hard' });
  await wait(() => clients.every((client) => client.lobby?.difficulty === 'hard'), '房主设置难度');
  host.send({ type: 'start' });
  await wait(() => clients.every((client) => client.state), '开局');
  if (
    clients.some(
      (client) =>
        client.firstState?.difficulty !== 'hard' ||
        client.firstState?.houjin?.strength !== 75 ||
        client.firstState?.houjin?.power !== 60000,
    )
  ) {
    throw new Error('难度没有通过后金势力值传入对局。');
  }
  await wait(() => clients.every((client) => client.state.gameOver), '对局结束', 20000);

  for (const client of clients) {
    if (client.errors.length > 0) {
      failed = true;
      console.error(`${client.name} 收到错误：${client.errors.join('；')}`);
    }
    if ('rng' in (client.state || {})) {
      failed = true;
      console.error(`${client.name} 的 state 泄露了 rng。`);
    }
  }
  console.log(
    `联机三客户端完成：${clients[0].state.year} 年，结局「${clients[0].state.endingTitle}」，国运 ${clients[0].state.finalScore}。`,
  );
} catch (error) {
  failed = true;
  console.error(error.message);
} finally {
  for (const client of clients) client.ws.close();
  server.kill();
  await sleep(100);
}
if (failed) process.exit(1);
