// 联机界面测试：隔离 WebSocket 服务器 + jsdom 玩家甲 + Node 玩家乙。
// 运行：node online-ui-test.mjs
import { spawn } from 'node:child_process';
import { JSDOM } from 'jsdom';
import WebSocket from 'ws';

const port = 5197;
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

const server = await startServer();
const serverUrl = `http://127.0.0.1:${port}/`;
const dom = new JSDOM('<!doctype html><div id="app"></div>', {
  url: serverUrl,
  pretendToBeVisual: true,
});
dom.window.__ONLINE__ = true;
globalThis.document = dom.window.document;
globalThis.window = dom.window;
globalThis.location = dom.window.location;
globalThis.localStorage = dom.window.localStorage;
globalThis.WebSocket = WebSocket;
globalThis.HTMLSelectElement = dom.window.HTMLSelectElement;
globalThis.Element = dom.window.Element;
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.Event = dom.window.Event;
globalThis.Node = dom.window.Node;

class Bot {
  constructor() {
    this.ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    this.state = null;
    this.youId = null;
    this.errors = [];
    this.flags = {};
    this.ws.on('open', () => this.ws.send(JSON.stringify({ type: 'join', name: '乙', hero: 'luxiangsheng' })));
    this.ws.on('message', (raw) => {
      const message = JSON.parse(raw.toString());
      if (message.type === 'state') {
        this.state = message.state;
        this.youId = message.youId;
        this.maybeAct();
      } else if (message.type === 'error') {
        this.errors.push(message.message);
      }
    });
  }
  act(action) {
    this.ws.send(JSON.stringify({ type: 'action', action }));
  }
  humanPlayer() {
    return this.state?.players?.find((player) => player.id === this.youId);
  }
  once(key, callback) {
    if (this.flags[key]) return;
    this.flags[key] = true;
    callback();
  }
  maybeAct() {
    const s = this.state;
    const player = this.humanPlayer();
    if (!s || s.gameOver || !player?.isHuman) return;
    if (s.phase === 'please' && !player.pleaseSubmitted) {
      this.once(`please:${s.year}`, () => this.act({ kind: 'please', amount: 0 }));
      return;
    }
    if (s.phase === 'court' && !player.courtEnded) {
      this.once(`court:${s.year}`, () => this.act({ kind: 'endCourt' }));
      return;
    }
    if (s.phase === 'deploy' && s.deploy?.currentId === this.youId) {
      this.once(`deploy:${s.year}:${this.youId}`, () => this.act({ kind: 'deploy', choice: 'skip' }));
    }
  }
}

let bot = null;
try {
  await import('./ui.js');
  const app = document.getElementById('app');
  const tick = () => sleep(8);
  const wait = (condition, label, timeout = 10000) =>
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
      }, 40);
    });

  await wait(() => app.querySelector('[data-act="online-join"]:not([disabled])'), '联机入座页');
  const name = app.querySelector('#online-name');
  name.value = '甲';
  name.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  app.querySelector('#online-hero').value = 'yuan';
  app.querySelector('#online-hero').dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  app.querySelector('[data-act="online-join"]').click();
  await wait(() => app.querySelector('[data-act="online-start"]'), '候场');
  bot = new Bot();
  await wait(() => app.querySelectorAll('.lobby-player').length === 2, '第二人入座');
  app.querySelector('[data-act="online-start"]').click();
  await wait(() => app.querySelector('.statbar'), '开局界面');

  let guard = 0;
  while (guard < 30 && !app.querySelector('.brand-sub')?.textContent.includes('崇祯二年')) {
    guard += 1;
    if (app.querySelector('.toast')) throw new Error(`界面错误：${app.querySelector('.toast').textContent}`);
    if (app.querySelector('[data-act="please-all"]')) {
      app.querySelector('[data-act="please-all"]').click();
      await tick();
      continue;
    }
    if (app.querySelector('[data-act="end-court"]')) {
      app.querySelector('[data-act="end-court"]').click();
      await tick();
      continue;
    }
    if (app.querySelector('[data-choice="skip"]')) {
      app.querySelector('[data-choice="skip"]').click();
      await tick();
      continue;
    }
    if (app.querySelector('[data-act="next-year"]')) {
      app.querySelector('[data-act="next-year"]').click();
      await tick();
      continue;
    }
    await sleep(120);
  }
  if (guard >= 30) throw new Error('联机界面没有走到第二年。');
  if (bot.errors.length > 0) throw new Error(`机器人收到错误：${bot.errors.join('；')}`);
  if (app.querySelector('.toast')) throw new Error(`界面错误：${app.querySelector('.toast').textContent}`);
  console.log(`联机界面测试通过：${app.querySelector('.brand-sub').textContent.trim()}。`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  if (bot) bot.ws.close();
  server.kill();
  await sleep(100);
  dom.window.close();
}
