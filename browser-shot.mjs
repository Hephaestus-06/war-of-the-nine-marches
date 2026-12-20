// 用真 Chrome 打开 demo、点开始、截一张对局界面的图。
// 运行：node browser-shot.mjs
import { spawn } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import WebSocket from 'ws';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const url = process.env.JIUBIAN_URL || 'http://127.0.0.1:1644/local';
const debugPort = 9400 + Math.floor(Math.random() * 300);
const profileDir = join(tmpdir(), `jiubian-chrome-${Date.now()}`);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

class Cdp {
  constructor(ws) {
    this.ws = ws;
    this.id = 1;
    this.pending = new Map();
    this.errors = [];
    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString());
      if (msg.method === 'Runtime.exceptionThrown') {
        this.errors.push(msg.params?.exceptionDetails?.text || 'exception');
      }
      if (msg.method === 'Log.entryAdded' && msg.params?.level === 'error') {
        this.errors.push(msg.params?.entry?.text || 'log error');
      }
      if (typeof msg.id === 'number') {
        const p = this.pending.get(msg.id);
        if (!p) return;
        this.pending.delete(msg.id);
        if (msg.error) p.reject(new Error(msg.error.message));
        else p.resolve(msg.result || {});
      }
    });
  }
  send(method, params = {}) {
    const id = this.id++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
      setTimeout(() => {
        if (this.pending.delete(id)) reject(new Error(`CDP timeout ${method}`));
      }, 15000);
    });
  }
  async eval(expression) {
    const r = await this.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    return r.result?.value;
  }
  async waitFor(expression, label) {
    const start = Date.now();
    while (Date.now() - start < 10000) {
      if (await this.eval(`Boolean(${expression})`)) return;
      await sleep(100);
    }
    throw new Error(`等待超时：${label}`);
  }
  async shot(file) {
    const r = await this.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(file, Buffer.from(r.data, 'base64'));
  }
}

async function main() {
  mkdirSync(profileDir, { recursive: true });
  const chrome = spawn(CHROME, [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--hide-scrollbars',
    '--window-size=1500,1000',
    `--remote-debugging-port=${debugPort}`,
    `--user-data-dir=${profileDir}`,
    'about:blank',
  ], { stdio: 'ignore' });

  let target = null;
  for (let i = 0; i < 50 && !target; i += 1) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
      target = list.find((t) => t.type === 'page') || null;
    } catch {}
    if (!target) await sleep(200);
  }
  if (!target) throw new Error('Chrome 没有启动');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.on('open', resolve);
    ws.on('error', reject);
  });
  const cdp = new Cdp(ws);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Log.enable');
  await cdp.send('Page.navigate', { url });
  await cdp.waitFor(`document.querySelector('[data-act="start-local"]')`, '准备页');
  await cdp.shot('docs/demo-setup.png');

  await cdp.eval(`document.querySelector('[data-act="start-local"]').click()`);
  await cdp.waitFor(`document.querySelector('.action')`, '对局页');
  await sleep(300);
  await cdp.shot('docs/demo-game.png');

  const stats = await cdp.eval(`document.querySelector('.statbar')?.innerText || ''`);
  console.log('状态栏：', stats.replace(/\s+/g, ' '));
  if (cdp.errors.length) console.log('控制台错误：', cdp.errors.join(' | '));
  else console.log('控制台无错误');

  ws.close();
  chrome.kill();
  await sleep(300);
  rmSync(profileDir, { recursive: true, force: true });
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
