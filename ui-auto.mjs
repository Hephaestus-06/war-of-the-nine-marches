// 用 jsdom 驱动本地热座界面，走完一局并检查新军制/银库/会战界面。
// 运行：node ui-auto.mjs
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><div id="app"></div>', {
  url: 'http://localhost/',
  pretendToBeVisual: true,
});
globalThis.document = dom.window.document;
globalThis.window = dom.window;
globalThis.HTMLSelectElement = dom.window.HTMLSelectElement;
globalThis.Element = dom.window.Element;
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.Event = dom.window.Event;
globalThis.Node = dom.window.Node;

await import('./ui.js');
const app = document.getElementById('app');
const tick = () => new Promise((resolve) => setTimeout(resolve, 4));

app.querySelector('[data-act="start-local"]').click();
await tick();

let exercisedCourt = false;
let guard = 0;
while (guard < 4000) {
  guard += 1;
  if (app.querySelector('.ending-title')) break;
  if (app.querySelector('.toast')) throw new Error(`界面出现错误：${app.querySelector('.toast').textContent}`);

  if (app.querySelector('[data-act="please-all"]')) {
    app.querySelector('[data-act="please-all"]').click();
    await tick();
    continue;
  }
  if (app.querySelector('[data-act="end-court"]')) {
    if (!exercisedCourt && app.querySelector('#grain-qty')) {
      exercisedCourt = true;
      app.querySelector('#grain-qty').value = '1000';
      app.querySelector('[data-act="buy-grain"]').click();
      await tick();
      const invest = app.querySelector('[data-act="invest"]:not([disabled])');
      if (invest) {
        invest.click();
        await tick();
      }
      const add = app.querySelector('[data-act="add-company"]:not([disabled])');
      if (add) {
        add.click();
        await tick();
      }
      const payRate = app.querySelector('#pay-rate');
      if (payRate) {
        payRate.value = '0.5';
        app.querySelector('[data-act="set-pay-rate"]')?.click();
        await tick();
      }
      const mix = app.querySelector('[data-act="set-pay-mix"]');
      if (mix) {
        mix.click();
        await tick();
      }
      const create = app.querySelector('[data-act="new-battalion"]');
      if (create) {
        create.click();
        await tick();
      }
      if (app.querySelector('.toast')) {
        throw new Error(`朝堂操作失败：${app.querySelector('.toast').textContent}`);
      }
      continue;
    }
    app.querySelector('[data-act="end-court"]').click();
    await tick();
    continue;
  }
  if (app.querySelector('[data-act="plan-submit"]')) {
    app.querySelector('[data-act="plan-submit"]').click();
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
  throw new Error(
    `停在未知界面：${app.querySelector('.brand-sub')?.textContent || ''} ${app.querySelector('.action')?.textContent?.slice(0, 120) || ''}`,
  );
}

if (guard >= 4000) throw new Error('自动游玩步数超限。');
const title = app.querySelector('.ending-title')?.textContent || '（没有结局标题）';
const score = app.querySelector('.final-score')?.textContent || '';
if (app.querySelector('.toast')) throw new Error(`界面出现错误：${app.querySelector('.toast').textContent}`);
console.log(`本地热座界面自动游玩完成：${title} ${score}（${guard} 步，${exercisedCourt ? '已操作朝堂' : '未操作朝堂'}）。`);
dom.window.close();
