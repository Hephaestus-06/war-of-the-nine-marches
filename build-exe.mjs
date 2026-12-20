/**
 * 把《战九边》的三个版本分别打成独立的 Windows exe（Node SEA）：
 *   node build-exe.mjs
 *   → release/war-of-the-nine-marches-online.exe  联机版
 *   → release/war-of-the-nine-marches-solo.exe    单机版
 *   → release/war-of-the-nine-marches-local.exe   本地热座版
 *
 * 每个 exe 内嵌全部前端资源和服务器代码，不依赖 Node，也不依赖项目目录。
 */
import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { inject } from 'postject';

const projectRoot = path.dirname(fileURLToPath(import.meta.url));
const releaseDir = path.join(projectRoot, 'release');
const SKIP_DIRS = new Set([
  'node_modules',
  '.git',
  'release',
  'backup-v1',
  'docs',
  '.github',
  '.exe-build',
]);

const SENTINEL = 'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2';
const RUNTIME_EXTENSIONS = new Set([
  '.html',
  '.js',
  '.css',
  '.md',
  '.png',
  '.svg',
  '.json',
]);
const REQUIRED_ASSETS = [
  '/index.html',
  '/online.html',
  '/engine.js',
  '/ui.js',
  '/style.css',
  '/solo/index.html',
  '/solo/solo.js',
  '/solo/solo.css',
  '/solo/ai.js',
];

const MODES = [
  { key: 'online', label: '战九边联机版', file: 'war-of-the-nine-marches-online.exe' },
  { key: 'solo', label: '战九边单机版', file: 'war-of-the-nine-marches-solo.exe' },
  { key: 'local', label: '战九边本地热座版', file: 'war-of-the-nine-marches-local.exe' },
];

function collectAssets() {
  const result = {};
  const walk = (current) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        if (SKIP_DIRS.has(entry.name) || entry.name.startsWith('.exe-build')) continue;
        walk(full);
        continue;
      }
      if (entry.name.startsWith('.exe-build')) continue;
      if (!RUNTIME_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) continue;
      const rel = path.relative(projectRoot, full).split(path.sep).join('/');
      result[`/${rel}`] = readFileSync(full).toString('base64');
    }
  };
  walk(projectRoot);
  for (const name of REQUIRED_ASSETS) {
    if (!result[name]) throw new Error(`缺少浏览器资源：${name}`);
  }
  return result;
}

function human(bytes) {
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function entrySource(mode) {
  return `import { EMBEDDED_ASSETS } from './assets.generated.mjs';

globalThis.__JIUBIAN_ASSETS__ = EMBEDDED_ASSETS;
globalThis.__JIUBIAN_ROOT__ = '/';
globalThis.__JIUBIAN_MODE__ = '${mode}';
globalThis.__JIUBIAN_OPEN__ = true;

import('../server.mjs').catch((error) => {
  console.error('[jiubian] 启动失败：', error);
  process.exit(1);
});
`;
}

async function buildMode(mode, assets, workDir) {
  const entryPath = path.join(workDir, `entry-${mode.key}.mjs`);
  const bundlePath = path.join(workDir, `host-${mode.key}.cjs`);
  const seaConfigPath = path.join(workDir, `sea-${mode.key}.json`);
  const blobPath = path.join(workDir, `sea-${mode.key}.blob`);
  const exePath = path.join(releaseDir, mode.file);
  const nextPath = path.join(releaseDir, mode.file.replace(/\.exe$/i, '.next.exe'));
  const oldPath = path.join(releaseDir, mode.file.replace(/\.exe$/i, '.old.exe'));

  writeFileSync(entryPath, entrySource(mode.key), 'utf8');

  await build({
    entryPoints: [entryPath],
    outfile: bundlePath,
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node22',
    // ws 的可选原生加速模块，没装也能跑
    external: ['bufferutil', 'utf-8-validate'],
    legalComments: 'none',
    logLevel: 'warning',
  });

  writeFileSync(
    seaConfigPath,
    JSON.stringify(
      {
        main: bundlePath,
        output: blobPath,
        disableExperimentalSEAWarning: true,
        useSnapshot: false,
        useCodeCache: false,
      },
      null,
      2,
    ),
    'utf8',
  );

  execFileSync(process.execPath, ['--experimental-sea-config', seaConfigPath], {
    stdio: 'inherit',
    cwd: projectRoot,
  });

  rmSync(nextPath, { force: true });
  copyFileSync(process.execPath, nextPath);
  await inject(nextPath, 'NODE_SEA_BLOB', readFileSync(blobPath), {
    sentinelFuse: SENTINEL,
  });

  let swapped = false;
  try {
    if (existsSync(exePath)) {
      rmSync(oldPath, { force: true });
      renameSync(exePath, oldPath);
      swapped = true;
    }
    renameSync(nextPath, exePath);
  } catch (error) {
    if (swapped) {
      try {
        renameSync(oldPath, exePath);
      } catch {
        /* 还原不了就保留 .old，手动处理 */
      }
    }
    throw error;
  }

  try {
    rmSync(oldPath, { force: true });
  } catch {
    /* 旧实例还在运行时删不掉，下次构建再清 */
  }

  console.log(
    `[exe] ${mode.label} → ${path.relative(projectRoot, exePath)} ${human(statSync(exePath).size)}`,
  );
  return exePath;
}

async function main() {
  mkdirSync(releaseDir, { recursive: true });
  const assets = collectAssets();
  const assetNames = Object.keys(assets);
  console.log(`[exe] 内嵌 ${assetNames.length} 个浏览器资源`);

  const workDir = mkdtempSync(path.join(projectRoot, '.exe-build-'));
  try {
    writeFileSync(
      path.join(workDir, 'assets.generated.mjs'),
      `// 由 build-exe.mjs 生成，请勿手改\nexport const EMBEDDED_ASSETS = ${JSON.stringify(assets)};\n`,
      'utf8',
    );
    for (const mode of MODES) {
      await buildMode(mode, assets, workDir);
    }
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }

  console.log('[exe] 完成。双击 exe 即可启动对应版本；关闭控制台或按 Ctrl+C 结束。');
  console.log('[exe] 可选参数：--port 5180、--no-open');
}

main().catch((error) => {
  console.error('[exe] 打包失败：', error);
  process.exit(1);
});
