// 单机界面测试：你控制一个边镇，其余边镇与五省总理由引擎内置机器人行动。
// 运行：node solo/ui-test.mjs
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><div id="app"></div>', {
  url: 'http://localhost/solo/',
  pretendToBeVisual: true,
});
dom.window.__SOLO__ = true;
globalThis.document = dom.window.document;
globalThis.window = dom.window;
globalThis.HTMLSelectElement = dom.window.HTMLSelectElement;
globalThis.Element = dom.window.Element;
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.Event = dom.window.Event;
globalThis.Node = dom.window.Node;

await import('../ui.js');
const app = document.getElementById('app');
const tick = () => new Promise((resolve) => setTimeout(resolve, 4));

if (!app.querySelector('[data-act="start-solo"]')) throw new Error('没有找到单机开始按钮。');
app.querySelector('[data-act="start-solo"]').click();
await tick();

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
console.log(
  `单机界面自动游玩完成：${app.querySelector('.ending-title')?.textContent || '（没有结局标题）'}（${guard} 步）。`,
);
dom.window.close();
