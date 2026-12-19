import './style.css';
import './ui/overlays.css';
import { sfx } from './audio/sfx';
import { refreshBestTags, saveBest } from './bestScores';
import { CATEGORY_MAP, GAME_MAP, type GameMeta } from './games/catalog';
import type { CategoryId, GameController, GameId, GameOverSummary } from './games/types';
import { categoryPath, currentState, parseRoute, playPath, pushRoute, replaceRoute } from './router';
import { GameRuntime } from './runtime';
import { popConfetti } from './ui/confetti';
import { APP_HTML, categoryGamesHtml, howToHtml, tagsHtml } from './ui/markup';
import { describeStartError } from './ui/startError';
import { CameraManager } from './vision/camera';
import { FaceEngine } from './vision/faceEngine';
import { HandEngine, type VisionLoadState } from './vision/handEngine';
import { PoseEngine } from './vision/poseEngine';
import { formatBytes, formatSpeed } from './vision/visionAssets';

const LOBBY_TITLE = '手手玩 · HandPlay 隔空小游戏';

const app = document.getElementById('app')!;
app.innerHTML = APP_HTML;

const $ = (id: string) => document.getElementById(id)!;
const videoEl = $('cam') as HTMLVideoElement;
const canvasEl = $('canvas') as HTMLCanvasElement;

const hudEl = $('hud');
const lobbyEl = $('lobby');
const categoryEl = $('category-view');
const catIcon = $('cat-icon');
const catTitle = $('cat-title');
const catDesc = $('cat-desc');
const catModelPill = $('cat-model-pill');
const catCards = $('cat-cards');
const loaderEl = $('loader');
const loaderTitle = $('loader-title');
const stepCamRow = $('step-cam-row');
const stepModelRow = $('step-model-row');
const stepCam = $('step-cam');
const stepModelLabel = $('step-model-label');
const stepModel = $('step-model');
const loaderFill = $('loader-fill');
const loaderPct = $('loader-pct');
const loaderDetail = $('loader-detail');
const readyEl = $('ready');
const readyCard = $('ready-card');
const helpModalEl = $('help-modal');
const helpCardEl = $('help-card');
const tipBannerEl = $('tip-banner');
const errorEl = $('cam-error');
const errTitle = $('err-title');
const errMsg = $('err-msg');
const errRetry = $('err-retry') as HTMLButtonElement;
const resultEl = $('result');
const resultCard = $('result-card');
const confettiEl = $('confetti');
const resHeadline = $('res-headline');
const resTitle = $('res-title');
const resScore = $('res-score');
const resRecord = $('res-record');
const resSnapshotWrap = $('res-snapshot-wrap');
const resSnapshot = $('res-snapshot') as HTMLImageElement;
const resDownload = $('res-download') as HTMLAnchorElement;
const resStats = $('res-stats');

const camera = new CameraManager();
const handEngine = new HandEngine();
const faceEngine = new FaceEngine();
const poseEngine = new PoseEngine();
const runtime = new GameRuntime({
  canvas: canvasEl,
  video: videoEl,
  hand: handEngine,
  face: faceEngine,
  pose: poseEngine,
  hudScore: $('hud-score'),
  hudTimer: $('hud-timer'),
  fpsTag: $('fps-tag'),
  prompt: $('sensor-prompt'),
  countdown: $('countdown'),
  countdownNum: $('countdown-num'),
});

type Screen = 'lobby' | 'category' | 'ready' | 'loading' | 'playing' | 'result' | 'error';
let screen: Screen = 'lobby';
let currentCategory: CategoryId | null = null;
let currentId: GameId | null = null;
/** Bumped on every navigation so stale async starts/resumes bail out */
let navToken = 0;
let recordTimer = 0;
let tipTimer = 0;
let helpOpen = false;
let retryAction: (() => void) | null = null;

// ---- Loader (on-demand camera + model size & speed) ----
function renderLoader(modelName: string, cameraReady: boolean, load: VisionLoadState) {
  const dl = Math.min(1, load.loaded / Math.max(1, load.total));
  const model =
    load.stage === 'ready' ? 1 : load.stage === 'init' ? 0.92 : load.stage === 'download' ? dl * 0.86 : 0;
  const pct = Math.round((model * 0.85 + (cameraReady ? 0.15 : 0)) * 100);
  loaderFill.style.width = `${Math.max(4, pct)}%`;
  loaderPct.textContent = `${pct}%`;

  stepCam.textContent = cameraReady ? '好啦 ✓' : '请点「允许」';
  stepCam.classList.toggle('done', cameraReady);

  const isCached = load.fromCache && load.total > 1;
  stepModel.textContent =
    load.stage === 'ready'
      ? '好啦 ✓'
      : load.stage === 'init'
        ? isCached
          ? '缓存秒开中…'
          : '唤醒中…'
        : load.stage === 'download'
          ? isCached
            ? '读取缓存…'
            : `下载中 ${Math.round(dl * 100)}%`
          : '准备中…';
  stepModel.classList.toggle('done', load.stage === 'ready');

  if (load.total > 1) {
    if (isCached) {
      loaderDetail.textContent = `⚡ 本地缓存秒开（${formatBytes(load.total)}）`;
      loaderDetail.classList.add('cached');
    } else if (load.stage === 'download') {
      const speed = formatSpeed(load.bytesPerSec);
      const sizeText = `${formatBytes(load.loaded)} / ${formatBytes(load.total)}`;
      loaderDetail.textContent = speed ? `${sizeText} · ${speed}` : sizeText;
      loaderDetail.classList.remove('cached');
    } else if (load.stage === 'init' || load.stage === 'ready') {
      loaderDetail.textContent = `模型大小 ${formatBytes(load.total)} · 已缓存到本地`;
      loaderDetail.classList.add('cached');
    } else {
      loaderDetail.textContent = '';
      loaderDetail.classList.remove('cached');
    }
  } else {
    loaderDetail.textContent = '';
    loaderDetail.classList.remove('cached');
  }

  loaderTitle.textContent =
    cameraReady && load.stage === 'ready'
      ? '马上开始！'
      : cameraReady
        ? `${modelName}马上就好…`
        : '准备开玩啦！';
}

function hideTipBanner() {
  window.clearTimeout(tipTimer);
  tipTimer = 0;
  tipBannerEl.classList.add('hidden');
}

function showTipBanner(meta: GameMeta) {
  hideTipBanner();
  tipBannerEl.textContent = `💡 玩法：${meta.tip}（点我看详解）`;
  tipBannerEl.classList.remove('hidden');
  tipTimer = window.setTimeout(hideTipBanner, 5500);
}

function openHelp() {
  if (screen !== 'playing' || !currentId || helpOpen) return;
  const meta = GAME_MAP[currentId];
  helpOpen = true;
  hideTipBanner();
  runtime.pause();
  helpCardEl.className = `ready-card ${meta.theme}`;
  $('help-icon').textContent = meta.icon;
  $('help-title').textContent = meta.title;
  $('help-list').innerHTML = howToHtml(meta);
  helpModalEl.classList.remove('hidden');
  sfx.click();
}

function closeHelp() {
  if (!helpOpen) return;
  helpOpen = false;
  helpModalEl.classList.add('hidden');
  sfx.tap();
  if (screen !== 'playing') return;
  const needCam = currentId ? GAME_MAP[currentId].sensor !== 'none' : true;
  if (!needCam || camera.live) runtime.resumeImmediate();
  else void resumeAfterPause();
}

function hideOverlays() {
  helpOpen = false;
  hideTipBanner();
  for (const el of [lobbyEl, categoryEl, readyEl, helpModalEl, loaderEl, errorEl, resultEl]) {
    el.classList.add('hidden');
  }
}

function showStartError(err: unknown, retry: () => void) {
  console.warn('[HandPlay] start failed:', err);
  screen = 'error';
  hideOverlays();
  hudEl.style.display = 'none';
  const view = describeStartError(err);
  errTitle.textContent = view.title;
  errMsg.textContent = view.message;
  errRetry.style.display = view.retry ? '' : 'none';
  errRetry.textContent = view.retry ?? '';
  retryAction = view.retry ? retry : null;
  errorEl.classList.remove('hidden');
  sfx.miss();
}

// ---- Result ----
function onFinish(summary: GameOverSummary) {
  screen = 'result';
  helpOpen = false;
  hideTipBanner();
  helpModalEl.classList.add('hidden');
  const isNew = saveBest(summary.gameId, summary.score) && summary.score > 0;
  refreshBestTags();
  resHeadline.textContent = isNew ? '新纪录！你最棒！' : summary.score > 0 ? '玩得真好！' : '再试一次吧！';
  resTitle.textContent = `${summary.gameName} · 本局成绩`;
  resScore.textContent = summary.scoreDisplay ?? `${summary.score}`;
  resScore.classList.toggle('compact', Boolean(summary.scoreDisplay));
  resRecord.style.display = isNew ? 'inline-block' : 'none';
  resultCard.classList.toggle('record', isNew);

  if (summary.snapshotUrl) {
    resSnapshot.src = summary.snapshotUrl;
    resDownload.href = summary.snapshotUrl;
    resDownload.download = summary.snapshotFilename ?? 'handplay-snapshot.jpg';
    resDownload.textContent = summary.snapshotLabel ?? '📸 保存破功照';
    resSnapshotWrap.style.display = 'flex';
  } else {
    resSnapshotWrap.style.display = 'none';
    resSnapshot.removeAttribute('src');
  }

  resStats.innerHTML = summary.stats
    .map((s) => `<div class="stat-item"><small>${s.label}</small><b>${s.value}</b></div>`)
    .join('');
  resultEl.classList.remove('hidden');
  sfx.whoosh();
  if (summary.score > 0) popConfetti(confettiEl, isNew ? 60 : 30);
  if (isNew) {
    window.clearTimeout(recordTimer);
    recordTimer = window.setTimeout(() => sfx.newRecord(), 850);
  }
}

// ---- Game lifecycle ----
function resetVision() {
  handEngine.resetTracking();
  faceEngine.reset();
  poseEngine.reset();
}

function beginRound(game: GameController) {
  screen = 'playing';
  helpOpen = false;
  resetVision();
  if (game.sensor !== 'none') videoEl.classList.remove('hidden');
  else videoEl.classList.add('hidden');
  hudEl.style.display = 'flex';
  runtime.start(game);
  showTipBanner(GAME_MAP[game.id]);
  sfx.go();
}

/** On-demand gate: only requests camera & loads the exact model required by the chosen game. */
async function startGame(id: GameId) {
  const token = ++navToken;
  const meta = GAME_MAP[id];
  currentId = id;
  currentCategory = meta.category;
  sfx.unlock();
  hideOverlays();
  document.title = `${meta.title} · 手手玩`;

  if (meta.sensor === 'none') {
    screen = 'loading';
    try {
      const Ctor = await meta.load();
      if (token !== navToken) return;
      beginRound(new Ctor(onFinish));
    } catch (err) {
      if (token === navToken) showStartError(err, () => void startGame(id));
    }
    return;
  }

  const needFace = meta.sensor === 'face';
  const needPose = meta.sensor === 'pose';
  const engine = needPose ? poseEngine : needFace ? faceEngine : handEngine;
  const modelName = needPose ? '身体识别' : needFace ? '脸部识别' : '小手识别';
  const quick = camera.live && engine.ready;
  let cameraReady = false;
  let unsubscribe = () => {};

  screen = 'loading';
  stepCamRow.style.display = '';
  stepModelRow.style.display = '';
  const showLoader = () => {
    if (token !== navToken || screen !== 'loading') return;
    stepModelLabel.textContent = needPose ? '💪 身体识别' : needFace ? '😜 脸部识别' : '🧠 小手识别';
    renderLoader(modelName, cameraReady, engine.load);
    loaderEl.classList.remove('hidden');
    unsubscribe = engine.onLoadChange((s) => renderLoader(modelName, cameraReady, s));
  };
  const slowTimer = quick ? window.setTimeout(showLoader, 400) : 0;
  if (!quick) {
    showLoader();
    sfx.whoosh();
    sfx.loaderStart();
  }

  let game: GameController;
  try {
    const camTask = camera.ensureReady(videoEl).then(() => {
      cameraReady = true;
      renderLoader(modelName, true, engine.load);
    });
    const [, , Ctor] = await Promise.all([camTask, engine.init(videoEl), meta.load()]);
    if (token !== navToken) return;
    if (!needFace && !needPose) await handEngine.setNumHands(meta.sensor === 'hand2' ? 2 : 1);
    if (token !== navToken) return;
    game = new Ctor(onFinish);
  } catch (err) {
    if (token === navToken) showStartError(err, () => void startGame(id));
    return;
  } finally {
    window.clearTimeout(slowTimer);
    unsubscribe();
  }

  if (!loaderEl.classList.contains('hidden')) {
    sfx.ready();
    loaderEl.classList.add('hidden');
  }
  beginRound(game);
}

async function restartGame() {
  const game = runtime.game;
  if (!game) return;
  const token = ++navToken;
  window.clearTimeout(recordTimer);
  sfx.again();
  resultEl.classList.add('hidden');
  screen = 'loading';
  if (game.sensor !== 'none') {
    try {
      await camera.ensureReady(videoEl);
    } catch (err) {
      if (token === navToken) showStartError(err, () => void restartGame());
      return;
    }
  }
  if (token !== navToken) return;
  game.reset();
  beginRound(game);
}

/** Back from a hidden tab: re-run the gate (reopens a stale camera), then 3-2-1. */
async function resumeAfterPause() {
  if (!runtime.paused) return;
  const token = navToken;
  const needCam = runtime.game?.sensor !== 'none';
  if (needCam) {
    try {
      await camera.ensureReady(videoEl);
    } catch (err) {
      if (token === navToken) showStartError(err, retryResume);
      return;
    }
  }
  if (token !== navToken || !runtime.paused) return;
  resetVision();
  runtime.resumeWithCountdown();
}

function retryResume() {
  errorEl.classList.add('hidden');
  hudEl.style.display = 'flex';
  screen = 'playing';
  void resumeAfterPause();
}

function teardown() {
  navToken++;
  window.clearTimeout(recordTimer);
  runtime.stop();
  currentId = null;
  retryAction = null;
  hudEl.style.display = 'none';
  hideOverlays();
  videoEl.classList.add('hidden');
  camera.scheduleStop();
}

function showLobby() {
  teardown();
  screen = 'lobby';
  currentCategory = null;
  document.title = LOBBY_TITLE;
  lobbyEl.classList.remove('hidden');
}

function showCategory(category: CategoryId) {
  teardown();
  const meta = CATEGORY_MAP[category];
  screen = 'category';
  currentCategory = category;
  document.title = `${meta.title} · 手手玩`;
  catIcon.textContent = meta.icon;
  catIcon.className = `game-icon category-hero-icon ${meta.theme}`;
  catTitle.textContent = meta.title;
  catDesc.textContent = meta.desc;
  catModelPill.textContent = meta.modelNote;
  catCards.innerHTML = categoryGamesHtml(category);
  refreshBestTags();
  categoryEl.scrollTop = 0;
  categoryEl.classList.remove('hidden');
}

function fillReadyCard(meta: GameMeta) {
  readyCard.className = `ready-card ${meta.theme}`;
  $('ready-icon').textContent = meta.icon;
  $('ready-title').textContent = meta.title;
  $('ready-desc').textContent = meta.desc;
  $('ready-howto').innerHTML = howToHtml(meta);
  $('ready-tags').innerHTML = tagsHtml(meta);
}

function showReady(id: GameId) {
  teardown();
  const meta = GAME_MAP[id];
  screen = 'ready';
  currentId = id;
  currentCategory = meta.category;
  document.title = `${meta.title} · 手手玩`;
  fillReadyCard(meta);
  readyEl.classList.remove('hidden');
}

// ---- Routing ----
function applyRoute() {
  const route = parseRoute(location.pathname);
  if (!route) {
    replaceRoute('/');
    showLobby();
    return;
  }
  if (route.name === 'lobby') {
    if (screen !== 'lobby') {
      if (screen !== 'ready') sfx.back();
      showLobby();
    }
    return;
  }
  if (route.name === 'category') {
    if (screen !== 'category' || currentCategory !== route.category) {
      if (screen !== 'lobby' && screen !== 'ready') sfx.back();
      showCategory(route.category);
    }
    return;
  }
  if (currentId === route.id && screen !== 'lobby' && screen !== 'category') return;
  showReady(route.id);
}

function goBackToCategory() {
  const st = currentState();
  if (st.fromCategory) {
    history.back();
    return;
  }
  if (screen !== 'ready') sfx.back();
  const target = currentCategory ?? (currentId ? GAME_MAP[currentId].category : null);
  if (target) {
    replaceRoute(categoryPath(target));
    showCategory(target);
  } else {
    replaceRoute('/');
    showLobby();
  }
}

function goLobby() {
  if (currentState().fromLobby) {
    history.back();
  } else {
    sfx.back();
    replaceRoute('/');
    showLobby();
  }
}

window.addEventListener('popstate', applyRoute);
applyRoute();

// ---- Page lifecycle: pause when hidden, gated 3-2-1 resume when back ----
function onHidden() {
  if (screen === 'playing') runtime.pause();
}

function onVisible() {
  if (screen === 'playing' && runtime.paused && !helpOpen) {
    sfx.unlock();
    void resumeAfterPause();
  }
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') onHidden();
  else onVisible();
});
window.addEventListener('pagehide', onHidden);
window.addEventListener('pageshow', onVisible);

// ---- Bindings ----
document.addEventListener('pointerup', () => sfx.unlock(), { passive: true });

document.querySelectorAll<HTMLButtonElement>('.category-card').forEach((btn) => {
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    if (screen !== 'lobby') return;
    const cat = btn.dataset.category as CategoryId;
    sfx.unlock();
    sfx.tap();
    pushRoute(categoryPath(cat), { fromLobby: true });
    showCategory(cat);
  });
});

catCards.addEventListener('click', (e) => {
  if (screen !== 'category' || !currentCategory) return;
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('.game-card');
  if (!btn) return;
  const id = btn.dataset.game as GameId;
  sfx.unlock();
  sfx.tap();
  pushRoute(playPath(id), { fromCategory: currentCategory });
  void startGame(id);
});

$('cat-back').addEventListener('click', goLobby);

$('ready-start').addEventListener('click', () => {
  if (screen !== 'ready' || !currentId) return;
  sfx.unlock();
  sfx.tap();
  void startGame(currentId);
});
$('ready-home').addEventListener('click', goBackToCategory);
$('err-home').addEventListener('click', goBackToCategory);
errRetry.addEventListener('click', () => {
  sfx.unlock();
  sfx.click();
  retryAction?.();
});
$('btn-home').addEventListener('click', goBackToCategory);
$('res-home').addEventListener('click', goBackToCategory);
$('res-again').addEventListener('click', () => {
  if (screen === 'result') void restartGame();
});

$('btn-help').addEventListener('click', openHelp);
tipBannerEl.addEventListener('click', openHelp);
$('help-close').addEventListener('click', closeHelp);

$('btn-dim').addEventListener('click', () => {
  sfx.click();
  videoEl.classList.toggle('dimmed');
});

const btnMute = $('btn-mute');
btnMute.addEventListener('click', () => {
  if (sfx.muted) {
    sfx.muted = false;
    sfx.toggle(true);
  } else {
    sfx.toggle(false);
    sfx.muted = true;
    if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
  }
  btnMute.textContent = sfx.muted ? '🔇' : '🔊';
});

canvasEl.addEventListener('pointerdown', (e) => {
  const game = runtime.game;
  if (screen !== 'playing' || !runtime.running || !game?.onTap) return;
  const rect = canvasEl.getBoundingClientRect();
  game.onTap(e.clientX - rect.left, e.clientY - rect.top, runtime.vw, runtime.vh);
});

// ---- Main loop ----
function loop(ts: number) {
  requestAnimationFrame(loop);
  if (screen === 'playing') runtime.tick(ts);
}
requestAnimationFrame(loop);
