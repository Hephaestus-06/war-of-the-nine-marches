// 《战九边》服务器：静态页面 + 一个联机 WebSocket 房间。
// 源码运行：node server.mjs
// 独立 exe 会设置 globalThis.__JIUBIAN_*，并内嵌全部浏览器资源。
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { networkInterfaces } from 'node:os';
import { spawn } from 'node:child_process';
import { WebSocketServer } from 'ws';
import * as engine from './engine.js';

function readArg(name) {
  const index = process.argv.indexOf(`--${name}`);
  if (index >= 0 && process.argv[index + 1]) return process.argv[index + 1];
  const inline = process.argv.find((item) => item.startsWith(`--${name}=`));
  return inline ? inline.slice(name.length + 3) : undefined;
}

const MODE_DEFS = {
  online: {
    title: '战九边联机 demo',
    port: 1644,
    path: '/',
    host: '0.0.0.0',
    lan: true,
  },
  solo: {
    title: '战九边单机 demo',
    port: 5176,
    path: '/solo/',
    host: '127.0.0.1',
    lan: false,
  },
  local: {
    title: '战九边本地热座 demo',
    port: 5177,
    path: '/local',
    host: '127.0.0.1',
    lan: false,
  },
};

const embeddedAssets = globalThis.__JIUBIAN_ASSETS__ || null;
const root =
  globalThis.__JIUBIAN_ROOT__ ||
  dirname(resolve(process.argv[1] || 'server.mjs'));
const rawMode =
  globalThis.__JIUBIAN_MODE__ ||
  readArg('mode') ||
  process.env.JIUBIAN_MODE ||
  'online';
const mode = MODE_DEFS[rawMode] ? rawMode : 'online';
const modeDef = MODE_DEFS[mode];
const requestedPort = Number(readArg('port') ?? process.env.PORT ?? modeDef.port);
const port =
  Number.isFinite(requestedPort) && requestedPort > 0
    ? requestedPort
    : modeDef.port;
const shouldOpenBrowser =
  Boolean(globalThis.__JIUBIAN_OPEN__ || process.argv.includes('--open')) &&
  !process.argv.includes('--no-open');
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

let nextClientId = 1;
let hostId = null;
let started = false;
let game = null;
let roomDifficulty = 'normal';
/** @type {Array<{id:string,name:string,hero:string,ws:import('ws').WebSocket|null,playerId:string|null,connected:boolean}>} */
const players = [];
/** @type {Map<import('ws').WebSocket, any>} */
const sessions = new Map();

function send(ws, message) {
  if (!ws || ws.readyState !== 1) return;
  ws.send(JSON.stringify(message));
}

function fail(ws, message) {
  send(ws, { type: 'error', message });
}

function cleanName(raw) {
  const name = String(raw ?? '')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, 12);
  return name || '无名';
}

function unusedHero() {
  const used = new Set(players.map((player) => player.hero).filter(Boolean));
  return engine.HERO_KEYS.find((key) => !used.has(key)) || engine.HERO_KEYS[0];
}

function validHero(raw) {
  return typeof raw === 'string' && engine.HERO_KEYS.includes(raw) ? raw : '';
}

function playerSummary(player) {
  return {
    id: player.id,
    name: player.name,
    hero: player.hero,
    connected: player.connected,
  };
}

function broadcastLobby() {
  const list = players.map(playerSummary);
  for (const player of players) {
    if (!player.connected || !player.ws) continue;
    send(player.ws, {
      type: 'lobby',
      youId: player.id,
      hostId,
      difficulty: roomDifficulty,
      players: list,
    });
  }
}

function sanitizeState(state) {
  return JSON.parse(
    JSON.stringify(state, (key, value) => {
      if (key === 'rng') return undefined;
      if (key === 'event' && value) {
        return { year: value.year, name: value.name, report: value.report, campGain: value.campGain };
      }
      if (key === 'incursion' && value) {
        return {
          zone: value.zone,
          targetTown: value.targetTown,
          defenderId: value.defenderId,
          strength: value.strength,
          damageRegion: value.damageRegion,
          source: value.source,
          sourceName: value.sourceName,
          resolved: value.resolved,
        };
      }
      return value;
    }),
  );
}

function sendStateTo(playerIds, extra = {}) {
  if (!game) return;
  const ids = new Set((playerIds || []).filter(Boolean));
  if (ids.size === 0) return;
  const view = sanitizeState(game);
  for (const player of players) {
    if (!ids.has(player.id)) continue;
    if (!player.connected || !player.ws || !player.playerId) continue;
    send(player.ws, {
      ...extra,
      type: 'state',
      state: view,
      youId: player.playerId,
      hostId,
    });
  }
}

function broadcastState(extra = {}) {
  sendStateTo(players.map((player) => player.id), extra);
}

function chooseNewHost() {
  if (hostId && players.some((p) => p.id === hostId && p.connected)) return;
  hostId = players.find((p) => p.connected)?.id ?? null;
}

function handleJoin(ws, message) {
  if (sessions.has(ws)) {
    fail(ws, '你已经在房间里了。');
    return;
  }
  const name = cleanName(message.name);
  const requestedHero = validHero(message.hero);

  if (started) {
    const existing = players.find((player) => player.name === name && !player.connected);
    if (!existing) {
      const connectedWithName = players.some((player) => player.name === name && player.connected);
      fail(
        ws,
        connectedWithName
          ? '这个名字已经有人在用了，请换一个。'
          : '对局已经开始，无法加入。',
      );
      return;
    }
    existing.ws = ws;
    existing.connected = true;
    sessions.set(ws, existing);
    send(ws, {
      type: 'lobby',
      youId: existing.id,
      hostId,
      difficulty: roomDifficulty,
      players: players.map(playerSummary),
    });
    send(ws, {
      type: 'state',
      state: sanitizeState(game),
      youId: existing.playerId,
      hostId,
    });
    chooseNewHost();
    return;
  }

  if (players.length >= 4) {
    fail(ws, '房间已满（最多 4 人）。');
    return;
  }
  if (players.some((player) => player.name === name)) {
    fail(ws, '这个名字已经有人在用了，请换一个。');
    return;
  }

  let hero = requestedHero;
  if (!hero || players.some((player) => player.hero === hero)) {
    hero = unusedHero();
  }
  const player = {
    id: `c${nextClientId++}`,
    name,
    hero,
    ws,
    playerId: null,
    connected: true,
  };
  players.push(player);
  sessions.set(ws, player);
  if (!hostId) hostId = player.id;
  broadcastLobby();
}

function changeHero(ws, client, rawHero) {
  if (!client) return;
  if (started) {
    fail(ws, '对局开始后不能更换主角。');
    return;
  }
  const hero = validHero(rawHero);
  if (!hero) {
    fail(ws, '未知的主角。');
    return;
  }
  if (players.some((player) => player.id !== client.id && player.hero === hero)) {
    fail(ws, '这位主角已经被其他玩家选择。');
    return;
  }
  client.hero = hero;
  broadcastLobby();
}

function startGame(ws, client) {
  if (!client) return fail(ws, '请先加入房间。');
  if (client.id !== hostId) return fail(ws, '只有房主可以开始对局。');
  if (started) return fail(ws, '对局已经开始。');
  if (players.length < 2) return fail(ws, '至少需要 2 位玩家。');
  if (players.length > 4) return fail(ws, '最多 4 位玩家。');
  if (players.some((player) => !player.connected)) return fail(ws, '有玩家暂时断开，等待重新连接后再开始。');
  const used = new Set();
  for (const player of players) {
    if (!player.hero || used.has(player.hero)) {
      return fail(ws, '有玩家尚未选择主角，或主角重复。');
    }
    used.add(player.hero);
  }

  const roles = engine.ROLE_SETS[players.length];
  const heroes = {};
  players.forEach((player, index) => {
    heroes[roles[index]] = player.hero;
  });
  started = true;
  game = engine.createGame({
    playerCount: players.length,
    heroes,
    humanRoles: roles,
    difficulty: roomDifficulty,
    rng: Math.random,
  });
  players.forEach((player, index) => {
    player.playerId = game.players[index]?.id || null;
  });
  broadcastState();
}

function act(client, action) {
  if (!started || !game) return { ok: false, error: '对局尚未开始。' };
  if (!client.playerId) return { ok: false, error: '你还不是对局中的玩家。' };
  const id = client.playerId;
  const current = engine.byId(game, id);
  if (!current) return { ok: false, error: '找不到你的辖区。' };
  if (current.isBot) {
    return { ok: false, error: '你已被传首九边，由机器人接替，不能再操作。' };
  }

  switch (action.kind) {
    case 'please':
      return engine.submitPlease(game, id, action.amount);
    case 'buyGrain':
      return engine.buyGrain(game, id, action.quantity);
    case 'setPayMix':
      return engine.setPayMix(game, id, action.battalionId, action.mix);
    case 'setPayRate':
      return engine.setPayRate(game, id, action.rate);
    case 'addCompany':
      return engine.addCompany(game, id, action.battalionId, action.type);
    case 'newBattalion':
      return engine.newBattalion(game, id, action.station, action.type);
    case 'refillCompany':
      return engine.refillCompany(game, id, action.battalionId, action.companyId);
    case 'refillBattalion':
      return engine.refillBattalion(game, id, action.battalionId);
    case 'refillAll':
      return engine.refillAll(game, id);
    case 'moveSeat':
      return engine.moveSeat(game, id, action.town);
    case 'moveBattalion':
      return engine.moveBattalion(game, id, action.battalionId, action.town);
    case 'investTown':
      return engine.investTown(game, id, action.town);
    case 'setDefenseSelection':
      return engine.setDefenseSelection(game, id, action.campKey, action.battalionIds);
    case 'endCourt':
      return engine.endCourt(game, id);
    case 'plan':
      return engine.submitPlan(game, id, action.plan || {});
    case 'deploy':
      return engine.deployChoice(game, id, {
        choice: action.choice,
        target: action.target,
        campKey: action.campKey,
        battalionIds: action.battalionIds,
      });
    case 'batch': {
      const actions = Array.isArray(action.actions) ? action.actions : [];
      if (actions.length === 0) return { ok: false, error: '没有可提交的朝堂操作。' };
      for (let index = 0; index < actions.length; index += 1) {
        if (actions[index]?.kind === 'batch') {
          return { ok: false, error: '不能嵌套提交操作批次。' };
        }
        const result = act(client, actions[index] || {});
        if (!result || !result.ok) {
          return {
            ok: false,
            error: `第 ${index + 1} 项朝堂操作失败：${result?.error || '未知错误'}`,
            batch: true,
            partial: index > 0,
          };
        }
      }
      return { ok: true, batch: true, count: actions.length };
    }
    case 'nextYear':
      return engine.nextYear(game);
    default:
      return { ok: false, error: '未知的行动。' };
  }
}

function restartGame(client) {
  if (!client) return;
  if (client.id !== hostId) {
    fail(client.ws, '只有房主可以重新开局。');
    return;
  }
  if (!started || !game || !game.gameOver) {
    fail(client.ws, '当前对局还没有结束。');
    return;
  }
  for (let i = players.length - 1; i >= 0; i -= 1) {
    if (!players[i].connected) players.splice(i, 1);
  }
  for (const player of players) player.playerId = null;
  game = null;
  started = false;
  chooseNewHost();
  broadcastLobby();
}

function handleMessage(ws, message) {
  const client = sessions.get(ws);

  if (message.type === 'join') {
    handleJoin(ws, message);
    return;
  }
  if (!client) {
    fail(ws, '请先加入房间。');
    return;
  }
  if (message.type === 'hero') {
    changeHero(ws, client, message.hero);
    return;
  }
  if (message.type === 'difficulty') {
    if (client.id !== hostId) return fail(ws, '只有房主可以设置难度。');
    if (started) return fail(ws, '对局开始后不能设置难度。');
    if (!engine.DIFFICULTY_KEYS.includes(message.difficulty)) {
      return fail(ws, '未知的难度。');
    }
    roomDifficulty = message.difficulty;
    broadcastLobby();
    return;
  }
  if (message.type === 'start') {
    startGame(ws, client);
    return;
  }
  if (message.type === 'action') {
    const isBatch = message.action?.kind === 'batch';
    const batchId = isBatch ? message.action?.batchId : null;
    const extra = batchId ? { batchId } : {};
    const result = act(client, message.action || {});
    if (!result || !result.ok) {
      fail(ws, result?.error || '行动失败。');
      // 批次中途失败时，前面的操作已经在服务端生效；必须广播最终状态让客户端重置。
      if (isBatch) broadcastState(extra);
      return;
    }
    // 保留原有“每次成功操作都广播”的同步方式；非主机的省流来自客户端合并提交，
    // 而不是减少其他玩家收到的广播。
    broadcastState(extra);
    return;
  }
  if (message.type === 'restart') {
    restartGame(client);
    return;
  }
  fail(ws, '未知的消息。');
}

function handleClose(ws) {
  const client = sessions.get(ws);
  sessions.delete(ws);
  if (!client) return;
  client.connected = false;
  client.ws = null;

  if (!started) {
    const index = players.findIndex((player) => player.id === client.id);
    if (index >= 0) players.splice(index, 1);
    if (hostId === client.id) chooseNewHost();
    broadcastLobby();
    return;
  }

  // 对局中的断线：保留座位，允许用同一个名字重新加入；如果是房主，换一位新房主。
  if (hostId === client.id) {
    hostId = players.find((player) => player.connected)?.id ?? null;
  }
  broadcastState();
}

// ---------------------------------------------------------------- static + ws

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', 'http://localhost');
    let pathname = decodeURIComponent(url.pathname);
    if (pathname === '/') {
      if (mode === 'solo') {
        res.writeHead(302, { location: '/solo/' });
        res.end();
        return;
      }
      if (mode === 'local') {
        res.writeHead(302, { location: '/local' });
        res.end();
        return;
      }
      pathname = '/online.html';
    }
    if (pathname === '/local') pathname = '/index.html';
    if (pathname === '/solo') {
      res.writeHead(301, { location: '/solo/' });
      res.end();
      return;
    }
    if (pathname.endsWith('/')) pathname += 'index.html';

    const embedded = embeddedAssets?.[pathname];
    if (embedded) {
      const body = Buffer.from(embedded, 'base64');
      res.writeHead(200, {
        'content-type': mime[extname(pathname)] || 'application/octet-stream',
        'cache-control': 'no-store',
      });
      res.end(body);
      return;
    }
    if (embeddedAssets) {
      res.writeHead(404);
      res.end('not found');
      return;
    }

    const target = normalize(join(root, pathname));
    if (!target.startsWith(root)) {
      res.writeHead(403);
      res.end('forbidden');
      return;
    }
    const body = await readFile(target);
    res.writeHead(200, {
      'content-type': mime[extname(target)] || 'application/octet-stream',
      'cache-control': 'no-store',
    });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end('not found');
  }
});

const wss = new WebSocketServer({ server, path: '/ws' });
wss.on('connection', (ws) => {
  ws.on('message', (raw) => {
    let message;
    try {
      message = JSON.parse(raw.toString());
    } catch {
      return;
    }
    try {
      handleMessage(ws, message);
    } catch (error) {
      console.error(error);
      fail(ws, '服务器内部错误。');
    }
  });
  ws.on('close', () => handleClose(ws));
});

function listenOnce(listenPort) {
  return new Promise((resolveListen, reject) => {
    const onError = (error) => {
      server.off('listening', onListening);
      reject(error);
    };
    const onListening = () => {
      server.off('error', onError);
      resolveListen(listenPort);
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(listenPort, modeDef.host);
  });
}

async function listenWithFallback(startPort) {
  let candidate = startPort;
  for (let attempt = 0; attempt < 20; attempt += 1) {
    try {
      return await listenOnce(candidate);
    } catch (error) {
      if (error.code !== 'EADDRINUSE') throw error;
      candidate += 1;
    }
  }
  throw new Error(`端口 ${startPort}–${startPort + 19} 都被占用。`);
}

function openInBrowser(url) {
  try {
    let command;
    let args;
    if (process.platform === 'win32') {
      command = 'cmd';
      args = ['/c', 'start', '', url];
    } else if (process.platform === 'darwin') {
      command = 'open';
      args = [url];
    } else {
      command = 'xdg-open';
      args = [url];
    }
    const child = spawn(command, args, {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    });
    child.on('error', () => {
      /* 打不开浏览器时至少保留控制台地址 */
    });
    child.unref();
  } catch {
    /* ignore */
  }
}

async function start() {
  try {
    const actualPort = await listenWithFallback(port);
    const baseUrl = `http://127.0.0.1:${actualPort}${modeDef.path}`;
    console.log(`${modeDef.title}：${baseUrl}`);
    if (modeDef.lan) {
      for (const list of Object.values(networkInterfaces())) {
        for (const net of list || []) {
          if (
            net.family === 'IPv4' &&
            !net.internal &&
            !net.address.startsWith('169.254.')
          ) {
            console.log(`局域网地址：http://${net.address}:${actualPort}/`);
          }
        }
      }
    }
    if (embeddedAssets) {
      console.log('这是独立 exe，不需要 Node，也不需要项目目录。');
      console.log(
        mode === 'online'
          ? '把上面的局域网地址发给朋友；关闭本窗口或按 Ctrl+C 结束。'
          : '关闭本窗口或按 Ctrl+C 结束。',
      );
    }
    if (shouldOpenBrowser) openInBrowser(baseUrl);
  } catch (error) {
    console.error('战九边服务器启动失败：', error);
    process.exit(1);
  }
}

start();
