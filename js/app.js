(() => {
const FPP = (window.FPP = window.FPP || {});
const {
  PAINT_COLORS,
  BRUSH_SIZES,
  FingerPaintCanvas,
  WordDeck,
  sound,
  generateRoomCode,
  generateId,
  sanitizeName,
  getInviteUrl,
  renderQRCode,
  setWakeLockActive,
  HostNetwork,
  ClientNetwork,
  HostEngine,
  TWIST_LIST,
  ALL_TWIST_IDS,
  MILD_TWIST_IDS,
  WILD_TWIST_IDS,
  sanitizeEnabledTwists,
  pickTwistForTurn,
  TwistFxOverlay
} = FPP;

// Register PWA Service Worker (skip on local file:// to prevent browser error)
if ('serviceWorker' in navigator && window.location.protocol !== 'file:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

// Keep app locked cleanly to visualViewport height (handles iOS Safari keyboard & toolbars)
function syncViewportHeight() {
  const h = window.visualViewport ? window.visualViewport.height : window.innerHeight;
  document.documentElement.style.setProperty('--app-height', `${Math.round(h)}px`);
  requestAnimationFrame(fitCanvasToStage);
}
syncViewportHeight();
if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', syncViewportHeight);
  window.visualViewport.addEventListener('scroll', syncViewportHeight);
}
window.addEventListener('resize', syncViewportHeight);

// Unlock Web Audio on first user interaction
document.addEventListener('pointerdown', () => sound.unlock(), { once: true });

// DOM Helpers
const $ = (id) => document.getElementById(id);

const views = {
  home: $('view-home'),
  lobby: $('view-lobby'),
  game: $('view-game'),
  gallery: $('view-gallery')
};

function showView(name) {
  Object.entries(views).forEach(([k, el]) => {
    el.classList.toggle('active', k === name);
  });
  setWakeLockActive(name === 'game' || name === 'lobby');
  if (name === 'game') {
    requestAnimationFrame(fitCanvasToStage);
  }
}

function showToast(text, duration = 2400) {
  const container = $('toast-container');
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = text;
  container.appendChild(el);
  setTimeout(() => {
    el.remove();
  }, duration);
}

// App State
const myPlayerId = (() => {
  try {
    const existing = sessionStorage.getItem('fpp_player_id');
    if (existing) return existing;
    const created = generateId('p');
    sessionStorage.setItem('fpp_player_id', created);
    return created;
  } catch {
    return generateId('p');
  }
})();

let activeMode = null; // 'multiplayer' | 'passplay'
let myRole = 'player'; // 'player' | 'spectator'
let isHost = false;
let hostNet = null;
let hostEngine = null;
let clientTransport = null;
let roomState = null;
let mySecretWord = null;
let mySecretPoints = 0;
let wordHiddenByArtist = false;
let lastPhase = null;
let lastTimerWhole = null;
let lastTurnKey = null;
let lastClueCount = 0;
let lastSessionId = null;
let lastStateSeq = 0;
let joinPreferredTeam = '';
let receivedGallery = [];
let pendingWordChoices = null; // { turnNumber, choices }
let lastHostOnlineStatus = { online: false, peerUp: false, relayUp: false };
let lastDrawerQRCode = null;
let lastDrawerPlayersSig = '';

// Selectable Twists State (Multiplayer Host & Pass & Play)
const hostTwistConfig = { frequency: 'half', enabled: [...ALL_TWIST_IDS] };
const ppTwistConfig = { frequency: 'half', enabled: [...ALL_TWIST_IDS] };
let twistsModalTarget = 'host'; // 'host' | 'passplay'

function isSafeImageDataUrl(url) {
  return typeof url === 'string' && /^data:image\/(png|jpeg|webp);base64,[a-z0-9+/=\s]+$/i.test(url);
}

// Artist-only FX Overlay (Beach Balls, Spotlight, Blind Draw, Offset Reticle, Spinning Easel)
const twistFx = new TwistFxOverlay($('fx-overlay'), $('easel-surface'));

// Canvas Setup
const paintCanvas = new FingerPaintCanvas($('paint-canvas'), {
  onEmit: (payload) => {
    if (activeMode === 'multiplayer' && clientTransport) {
      clientTransport.send({
        type: 'CANVAS_OP',
        turnNumber: roomState?.turnNumber || 0,
        turnEpoch: roomState?.turnEpoch || 0,
        payload
      });
    }
  },
  onStrokeStateChange: (stats) => {
    const pill = $('stroke-limit-pill');
    if (stats.maxStrokes !== null && paintCanvas.interactive) {
      pill.textContent = `☝️ ${stats.remainingStrokes} stroke${stats.remainingStrokes === 1 ? '' : 's'} left`;
      pill.classList.remove('hidden');
      if (stats.limitHit) {
        showToast('☝️ 4-Stroke Limit reached! Undo or Clear to redraw.');
      }
    } else {
      pill.classList.add('hidden');
    }
  },
  onToolStateChange: () => {
    syncToolButtonsUI();
  },
  onFxPointer: (rawPt, down) => {
    twistFx.updatePointer(rawPt.x, rawPt.y, down);
  },
  onFxStrokeStart: (rawPt) => {
    twistFx.onStrokeStart(rawPt);
  },
  onFxStrokeEnd: () => {
    twistFx.onStrokeEnd();
  },
  onFxPreviewLine: (line) => {
    twistFx.setPreviewLine(line);
  },
  onFxDelayedGhost: (pt, color, size) => {
    twistFx.addDelayedGhost(pt.x, pt.y, color, size);
  },
  onFxClearGhosts: () => {
    twistFx.clearDelayedGhosts();
  },
  getSurfaceTransform: () => twistFx.getSurfaceTransform()
});

function fitCanvasToStage() {
  const stage = document.querySelector('.canvas-stage');
  const frame = $('easel-frame');
  if (!stage || !frame) return;
  const availW = Math.max(0, stage.clientWidth - 8);
  const availH = Math.max(0, stage.clientHeight - 8);
  if (!availW || !availH) return;

  const targetRatio = 3 / 4;
  let w = availW;
  let h = Math.floor(w / targetRatio);
  if (h > availH) {
    h = availH;
    w = Math.floor(h * targetRatio);
  }
  frame.style.width = `${w}px`;
  frame.style.height = `${h}px`;
}

if (typeof ResizeObserver !== 'undefined') {
  const stageEl = document.querySelector('.canvas-stage');
  if (stageEl) {
    new ResizeObserver(() => fitCanvasToStage()).observe(stageEl);
  }
}

// Build 8 glossy Finger-Paint Pots (vertical rail over bottom-left canvas) + 4 Brush Size Buttons
function initPaintPalette() {
  const potsRow = $('paint-pots-row');
  potsRow.innerHTML = '';
  // Prevent tapping/dragging on the floating vertical color rail from painting on the canvas behind it
  potsRow.addEventListener('pointerdown', (e) => e.stopPropagation());
  PAINT_COLORS.forEach((c, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'paint-pot' + (idx === 0 ? ' active' : '');
    btn.style.backgroundColor = c.hex;
    btn.dataset.color = c.hex;
    btn.setAttribute('aria-label', c.name);
    btn.title = c.name;
    btn.addEventListener('pointerdown', (e) => e.stopPropagation());
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (btn.classList.contains('locked')) {
        showToast('🔒 Locked by 2-Color Mystery twist!');
        return;
      }
      sound.playPop();
      paintCanvas.setColor(c.hex);
      if (paintCanvas.tool === 'eraser') {
        paintCanvas.setTool('brush');
      }
      syncToolButtonsUI();
    });
    potsRow.appendChild(btn);
  });

  const sizesGroup = $('brush-sizes-group');
  sizesGroup.innerHTML = '';
  BRUSH_SIZES.forEach((b, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'size-btn' + (idx === 1 ? ' active' : '');
    btn.dataset.size = String(b.size);
    btn.title = `${b.label} finger`;
    btn.setAttribute('aria-label', `${b.label} size`);
    const dot = document.createElement('span');
    dot.className = 'size-dot';
    const visualPx = Math.round(7 + idx * 5);
    dot.style.width = `${visualPx}px`;
    dot.style.height = `${visualPx}px`;
    btn.appendChild(dot);
    btn.addEventListener('click', () => {
      if (paintCanvas.lockedBrushSize !== null && paintCanvas.lockedBrushSize !== b.size) {
        showToast('🔒 Brush size locked by active twist!');
        return;
      }
      sound.playPop();
      paintCanvas.setBrushSize(b.size);
      if (paintCanvas.tool === 'fill') {
        paintCanvas.setTool('brush');
      }
      syncToolButtonsUI();
    });
    sizesGroup.appendChild(btn);
  });
}

function syncToolButtonsUI() {
  const allowedColors = paintCanvas.allowedColors;
  const disableFill = paintCanvas.disableFill;
  const disableUndoEraser = paintCanvas.disableUndoEraser;
  const lockedSize = paintCanvas.lockedBrushSize;

  document.querySelectorAll('.paint-pot').forEach((btn) => {
    const hex = btn.dataset.color;
    const locked = Array.isArray(allowedColors) && !allowedColors.includes(hex);
    btn.classList.toggle('locked', locked);
    btn.classList.toggle('active', !locked && paintCanvas.tool !== 'eraser' && paintCanvas.color === hex);
  });

  document.querySelectorAll('.size-btn').forEach((btn) => {
    const sz = Number(btn.dataset.size);
    btn.disabled = lockedSize !== null && lockedSize !== sz;
    btn.classList.toggle('active', sz === paintCanvas.brushSize);
  });

  const fillBtn = $('tool-fill');
  fillBtn.disabled = Boolean(disableFill);
  fillBtn.classList.toggle('active', !disableFill && paintCanvas.tool === 'fill');

  const eraserBtn = $('tool-eraser');
  eraserBtn.disabled = Boolean(disableUndoEraser);
  eraserBtn.classList.toggle('active', !disableUndoEraser && paintCanvas.tool === 'eraser');

  $('tool-undo').disabled = Boolean(disableUndoEraser);
  $('tool-clear').disabled = Boolean(disableUndoEraser);
}

initPaintPalette();
syncToolButtonsUI();

// ============================================================
// SELECTABLE TWISTS MODAL (24 Twists + Frequency + Presets)
// ============================================================

function formatTwistButtonSummary(cfg) {
  const count = cfg.enabled.length;
  const total = ALL_TWIST_IDS.length;
  if (cfg.frequency === 'off' || count === 0) return 'Off';
  const freqLabel = cfg.frequency === 'every' ? 'Every' : cfg.frequency === 'final' ? 'Final' : '50%';
  return `${count}/${total} · ${freqLabel}`;
}

function updateTwistPickerLabels() {
  $('lbl-twists-count').textContent = formatTwistButtonSummary(hostTwistConfig);
  $('lbl-pp-twists-count').textContent = formatTwistButtonSummary(ppTwistConfig);
}

function getActiveTwistModalConfig() {
  return twistsModalTarget === 'passplay' ? ppTwistConfig : hostTwistConfig;
}

function commitTwistModalConfig() {
  updateTwistPickerLabels();
  if (twistsModalTarget === 'host' && isHost) {
    emitSettingsUpdate();
  }
}

function renderTwistsModal() {
  const cfg = getActiveTwistModalConfig();
  const selectedSet = new Set(cfg.enabled);
  const isPassPlayModal = twistsModalTarget === 'passplay';
  const isSoloLobby = !isPassPlayModal && Boolean(roomState && roomState.settings?.gameMode === 'solo');
  const isSoloOrPP = isPassPlayModal || isSoloLobby;

  $('twists-selected-badge').textContent =
    cfg.frequency === 'off'
      ? `Twists OFF (${cfg.enabled.length} / ${ALL_TWIST_IDS.length} checked)`
      : `${cfg.enabled.length} / ${ALL_TWIST_IDS.length} selected`;

  document.querySelectorAll('[data-twist-freq]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.twistFreq === cfg.frequency);
  });

  const grid = $('twists-option-grid');
  grid.innerHTML = '';

  for (const twist of TWIST_LIST) {
    const isChecked = selectedSet.has(twist.id);
    const label = document.createElement('label');
    const unavailableTeams = Boolean(twist.teamsOnly && isSoloOrPP);
    const unavailablePP = Boolean(twist.multiplayerOnly && isPassPlayModal);
    const unavailable = unavailableTeams || unavailablePP;
    label.className = 'twist-option-card' + (isChecked ? ' selected' : '') + (unavailable ? ' dimmed' : '');

    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = isChecked;
    cb.dataset.twistId = twist.id;
    cb.addEventListener('change', () => {
      const activeCfg = getActiveTwistModalConfig();
      const set = new Set(activeCfg.enabled);
      if (cb.checked) set.add(twist.id);
      else set.delete(twist.id);
      activeCfg.enabled = ALL_TWIST_IDS.filter((id) => set.has(id));
      label.classList.toggle('selected', cb.checked);
      if (cb.checked && activeCfg.frequency === 'off') {
        activeCfg.frequency = 'half';
        document.querySelectorAll('[data-twist-freq]').forEach((b) => {
          b.classList.toggle('active', b.dataset.twistFreq === activeCfg.frequency);
        });
      }
      $('twists-selected-badge').textContent =
        activeCfg.frequency === 'off'
          ? `Twists OFF (${activeCfg.enabled.length} / ${ALL_TWIST_IDS.length} checked)`
          : `${activeCfg.enabled.length} / ${ALL_TWIST_IDS.length} selected`;
      commitTwistModalConfig();
    });

    const body = document.createElement('div');
    body.className = 'twist-option-body';
    const top = document.createElement('div');
    top.className = 'twist-option-top';
    const name = document.createElement('span');
    name.className = 'twist-option-name';
    name.textContent = `${twist.emoji} ${twist.label}`;
    const pts = document.createElement('span');
    pts.className = 'twist-option-pts';
    pts.textContent = twist.multiplier ? `${twist.multiplier}×` : `+${twist.bonusPoints}`;
    top.appendChild(name);
    top.appendChild(pts);

    const desc = document.createElement('small');
    desc.className = 'twist-option-desc';
    desc.textContent = unavailableTeams
      ? `${twist.description} (2 Teams online only)`
      : unavailablePP
      ? `${twist.description} (Multiplayer only)`
      : twist.description;

    body.appendChild(top);
    body.appendChild(desc);
    label.appendChild(cb);
    label.appendChild(body);
    grid.appendChild(label);
  }
}

function openTwistsModal(target) {
  twistsModalTarget = target;
  renderTwistsModal();
  $('twists-modal-backdrop').classList.remove('hidden');
}

$('btn-open-twists').addEventListener('click', () => openTwistsModal('host'));
$('btn-pp-open-twists').addEventListener('click', () => openTwistsModal('passplay'));
$('btn-close-twists').addEventListener('click', () => $('twists-modal-backdrop').classList.add('hidden'));
$('twists-modal-backdrop').addEventListener('click', (e) => {
  if (e.target === $('twists-modal-backdrop')) {
    $('twists-modal-backdrop').classList.add('hidden');
  }
});

document.querySelectorAll('[data-twist-freq]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const cfg = getActiveTwistModalConfig();
    cfg.frequency = btn.dataset.twistFreq || 'half';
    renderTwistsModal();
    commitTwistModalConfig();
  });
});

$('btn-twists-all').addEventListener('click', () => {
  const cfg = getActiveTwistModalConfig();
  cfg.enabled = [...ALL_TWIST_IDS];
  if (cfg.frequency === 'off') cfg.frequency = 'half';
  renderTwistsModal();
  commitTwistModalConfig();
});

$('btn-twists-none').addEventListener('click', () => {
  const cfg = getActiveTwistModalConfig();
  cfg.enabled = [];
  renderTwistsModal();
  commitTwistModalConfig();
});

$('btn-twists-mild').addEventListener('click', () => {
  const cfg = getActiveTwistModalConfig();
  cfg.enabled = [...MILD_TWIST_IDS];
  if (cfg.frequency === 'off') cfg.frequency = 'half';
  renderTwistsModal();
  commitTwistModalConfig();
});

$('btn-twists-wild').addEventListener('click', () => {
  const cfg = getActiveTwistModalConfig();
  cfg.enabled = [...WILD_TWIST_IDS];
  if (cfg.frequency === 'off') cfg.frequency = 'half';
  renderTwistsModal();
  commitTwistModalConfig();
});

updateTwistPickerLabels();

// Populate Total Drawings selectors (5, 7, 10, 20, 30, 40 total drawings)
function initDrawingCountSelects() {
  const presets = [5, 7, 10, 20, 30, 40];
  const fillSelect = (id, defaultVal) => {
    const sel = $(id);
    if (!sel) return;
    sel.innerHTML = '';
    for (const n of presets) {
      const opt = document.createElement('option');
      opt.value = String(n);
      opt.textContent = `${n} Drawings`;
      if (n === defaultVal) opt.selected = true;
      sel.appendChild(opt);
    }
  };
  fillSelect('set-rounds', 10);
  fillSelect('pp-rounds', 10);
}
initDrawingCountSelects();

$('tool-fill').addEventListener('click', () => {
  if (paintCanvas.disableFill) {
    showToast('🔒 Fill bucket locked by active twist!');
    return;
  }
  sound.playPop();
  paintCanvas.setTool(paintCanvas.tool === 'fill' ? 'brush' : 'fill');
  syncToolButtonsUI();
});

$('tool-eraser').addEventListener('click', () => {
  if (paintCanvas.disableUndoEraser) {
    showToast('🚫 Eraser locked by No Undo / No Eraser twist!');
    return;
  }
  sound.playPop();
  paintCanvas.setTool(paintCanvas.tool === 'eraser' ? 'brush' : 'eraser');
  syncToolButtonsUI();
});

$('tool-undo').addEventListener('click', () => {
  if (paintCanvas.disableUndoEraser) {
    showToast('🚫 Undo locked by No Undo / No Eraser twist!');
    return;
  }
  if (paintCanvas.undoLocal()) {
    sound.playPop();
  }
});

$('tool-clear').addEventListener('click', () => {
  if (paintCanvas.disableUndoEraser) {
    showToast('🚫 Clear locked by No Undo / No Eraser twist!');
    return;
  }
  if (paintCanvas.clearLocal()) {
    sound.playPop();
  }
});

// Sound Mute Buttons
function updateMuteUI() {
  const icon = sound.muted ? '🔇' : '🔊';
  $('btn-sound-toggle').textContent = icon;
  $('btn-spec-sound').textContent = icon;
}
updateMuteUI();

$('btn-sound-toggle').addEventListener('click', () => {
  sound.toggleMute();
  updateMuteUI();
});
$('btn-spec-sound').addEventListener('click', () => {
  sound.toggleMute();
  updateMuteUI();
});

// Persist nickname convenience
try {
  const savedName = localStorage.getItem('fpp_nickname');
  if (savedName) {
    $('input-player-name').value = savedName;
    $('input-join-name').value = savedName;
  }
} catch {
  // ignore
}

function saveNickname(name) {
  try {
    localStorage.setItem('fpp_nickname', name);
  } catch {
    // ignore
  }
}

// Home Screen Subpanel Navigation
function showHomeSubpanel(panel) {
  $('home-menu-card').classList.toggle('hidden', panel !== 'menu');
  $('home-join-panel').classList.toggle('hidden', panel !== 'join');
  $('home-passplay-panel').classList.toggle('hidden', panel !== 'passplay');
}

$('btn-open-join').addEventListener('click', () => {
  $('join-panel-title').textContent = 'Join Room';
  $('join-name-group').classList.remove('hidden');
  $('input-join-name').value = $('input-player-name').value;
  $('join-status-msg').classList.add('hidden');
  showHomeSubpanel('join');
});

$('btn-open-spectator').addEventListener('click', () => {
  $('join-panel-title').textContent = 'iPad / TV Spectator';
  $('join-name-group').classList.add('hidden');
  $('join-status-msg').classList.add('hidden');
  showHomeSubpanel('join');
});

$('btn-open-passplay').addEventListener('click', () => {
  showHomeSubpanel('passplay');
});

$('btn-join-back').addEventListener('click', () => showHomeSubpanel('menu'));
$('btn-pp-back').addEventListener('click', () => showHomeSubpanel('menu'));

document.querySelectorAll('[data-join-team]').forEach((btn) => {
  btn.addEventListener('click', () => {
    joinPreferredTeam = btn.dataset.joinTeam || '';
    document.querySelectorAll('[data-join-team]').forEach((b) => b.classList.toggle('active', b === btn));
  });
});

// Handle ?room=XXXX deep link from QR code
(() => {
  const params = new URLSearchParams(window.location.search);
  const room = params.get('room');
  if (room) {
    $('input-room-code').value = room.toUpperCase().slice(0, 4);
    $('join-panel-title').textContent = `Join Room ${room.toUpperCase().slice(0, 4)}`;
    $('join-name-group').classList.remove('hidden');
    showHomeSubpanel('join');
  }
})();

// ============================================================
// MULTIPLAYER HOST & CLIENT FLOW
// ============================================================

function teardownMultiplayer() {
  if (hostEngine) {
    hostEngine.destroy();
    hostEngine = null;
  }
  if (hostNet) {
    hostNet.destroy();
    hostNet = null;
  }
  if (clientTransport) {
    clientTransport.close();
    clientTransport = null;
  }
  roomState = null;
  isHost = false;
  myRole = 'player';
  mySecretWord = null;
  mySecretPoints = 0;
  wordHiddenByArtist = false;
  pendingWordChoices = null;
  lastPhase = null;
  lastTimerWhole = null;
  lastTurnKey = null;
  lastClueCount = 0;
  lastSessionId = null;
  lastStateSeq = 0;
  lastDrawerQRCode = null;
  lastDrawerPlayersSig = '';
  receivedGallery = [];
  lastHostOnlineStatus = { online: false, peerUp: false, relayUp: false };
  paintCanvas.setInteractive(false);
  paintCanvas.setTwistRules({});
  paintCanvas.resetBlank();
  twistFx.configure(null, false);
  twistFx.resetTurn();
  document.body.dataset.mode = 'player';
  $('host-drawer-backdrop').classList.add('hidden');
  $('twists-modal-backdrop').classList.add('hidden');
}

function updateHostConnPills(status) {
  lastHostOnlineStatus = status;
  const label = status.online
    ? '🟢 Live Online'
    : navigator.onLine === false
    ? '📡 Offline'
    : '⏳ Connecting...';
  ['host-conn-pill', 'drawer-conn-pill'].forEach((id) => {
    const el = $(id);
    if (!el) return;
    el.textContent = label;
    el.classList.toggle('online', Boolean(status.online));
  });
}

$('host-conn-pill').addEventListener('click', () => {
  if (hostNet) {
    hostNet.reconnectNow();
    showToast('🔄 Refreshing room connection...');
  }
});

$('drawer-conn-pill').addEventListener('click', () => {
  if (hostNet) {
    hostNet.reconnectNow();
    showToast('🔄 Refreshing room connection...');
  }
});

$('btn-open-host').addEventListener('click', () => {
  sound.unlock();
  const hostName = sanitizeName($('input-player-name').value, 'Host');
  saveNickname(hostName);

  teardownMultiplayer();
  activeMode = 'multiplayer';
  isHost = true;
  myRole = 'player';

  const roomCode = generateRoomCode(4);
  hostNet = new HostNetwork(roomCode, {
    onClientMessage: (connId, msg) => hostEngine?.handleMessage(connId, msg),
    onClientDisconnect: (connId) => hostEngine?.handleDisconnect(connId),
    onPeerOpen: () => showToast(`Room ${roomCode} is live!`),
    onStatusChange: (st) => updateHostConnPills(st),
    onPeerError: (err) => {
      showToast(err.message || 'Peer network warning');
    }
  });

  hostEngine = new HostEngine(hostNet, myPlayerId, hostName);
  const localClient = hostNet.createLocalClient();
  attachClientTransport(localClient);
  hostNet.start();

  // Render initial state immediately while transports open
  handleRoomState(hostEngine.buildPublicState());
  showView('lobby');
});

function startRemoteClient(role) {
  sound.unlock();
  const code = $('input-room-code').value.trim().toUpperCase();
  if (code.length < 4) {
    showToast('Enter the 4-letter Room Code!');
    return;
  }
  const name = role === 'spectator'
    ? 'iPad Display'
    : sanitizeName($('input-join-name').value || $('input-player-name').value, 'Player');
  if (role === 'player') saveNickname(name);

  teardownMultiplayer();
  activeMode = 'multiplayer';
  isHost = false;
  myRole = role;
  document.body.dataset.mode = role === 'spectator' ? 'spectator' : 'player';

  const statusEl = $('join-status-msg');
  statusEl.textContent = `Connecting to Room ${code}...`;
  statusEl.classList.remove('hidden');

  const helloPayload = {
    type: 'HELLO',
    playerId: myPlayerId,
    name,
    role,
    preferredTeam: joinPreferredTeam
  };

  const client = new ClientNetwork(code, myPlayerId, {
    onStatus: (text) => {
      if (!roomState) {
        statusEl.textContent = text;
        statusEl.classList.remove('hidden');
      }
    },
    onOpen: () => {
      if (!roomState) {
        statusEl.textContent = `Connected — joining Room ${code}...`;
      }
    },
    onClose: () => {
      if (activeMode === 'multiplayer' && roomState) {
        showToast('Connection paused — reconnecting...');
      }
    },
    onError: (err) => {
      statusEl.textContent = err.message || 'Could not reach room.';
      statusEl.classList.remove('hidden');
    }
  });

  attachClientTransport(client);
  client.connect(helloPayload);
}

$('btn-confirm-join-player').addEventListener('click', () => startRemoteClient('player'));
$('btn-confirm-join-spectator').addEventListener('click', () => startRemoteClient('spectator'));

function attachClientTransport(transport) {
  clientTransport = transport;
  transport.on('message', (msg) => {
    if (!msg || !msg.type) return;
    switch (msg.type) {
      case 'ROOM_STATE':
        if (clientTransport && typeof clientTransport.markJoined === 'function') {
          clientTransport.markJoined();
        }
        // Drop stale out-of-order ROOM_STATE arriving late from a lagging relay
        if (msg.sessionId && lastSessionId && msg.sessionId === lastSessionId) {
          if (typeof msg.stateSeq === 'number' && msg.stateSeq <= lastStateSeq) {
            break;
          }
        } else if (msg.sessionId && msg.sessionId !== lastSessionId) {
          lastSessionId = msg.sessionId;
          lastStateSeq = 0;
        }
        if (typeof msg.stateSeq === 'number') {
          lastStateSeq = msg.stateSeq;
        }
        $('join-status-msg').classList.add('hidden');
        handleRoomState(msg);
        break;
      case 'GALLERY_ITEM':
        if (typeof msg.index === 'number' && msg.item) {
          receivedGallery[msg.index] = msg.item;
          if (roomState && roomState.phase === 'GAME_OVER') {
            if (!patchGalleryCard(msg.index, msg.item)) {
              renderGalleryView(
                roomState.scores,
                roomState.players,
                mergeGalleryState(roomState.gallery),
                undefined,
                roomState.settings?.gameMode || 'teams'
              );
            }
          }
        }
        break;
      case 'CANVAS_OP':
        // Ignore stale canvas ops from an earlier turn/rematch epoch
        if (
          typeof msg.turnEpoch === 'number' &&
          roomState &&
          typeof roomState.turnEpoch === 'number' &&
          msg.turnEpoch < roomState.turnEpoch
        ) {
          break;
        }
        paintCanvas.applyRemoteOp(msg.payload);
        if (msg.payload?.op === 'fill') {
          sound.playBucketSplash();
        }
        break;
      case 'WORD_CHOICES':
        if (
          typeof msg.turnEpoch === 'number' &&
          roomState &&
          typeof roomState.turnEpoch === 'number' &&
          msg.turnEpoch < roomState.turnEpoch
        ) {
          break;
        }
        pendingWordChoices = {
          turnNumber: msg.turnNumber || roomState?.turnNumber || null,
          choices: Array.isArray(msg.choices) ? msg.choices : []
        };
        renderWordChoicesOverlay(pendingWordChoices.choices, !(roomState && roomState.paused));
        break;
      case 'YOUR_SECRET_WORD':
        if (
          typeof msg.turnEpoch === 'number' &&
          roomState &&
          typeof roomState.turnEpoch === 'number' &&
          msg.turnEpoch < roomState.turnEpoch
        ) {
          break;
        }
        mySecretWord = msg.word;
        mySecretPoints = msg.points;
        wordHiddenByArtist = false;
        updatePhoneStatusStrip();
        break;
      case 'GUESS_FEEDBACK':
        if (msg.status === 'close') {
          sound.playCloseGuess();
          showToast(`🔥 "${msg.guess}" is SO close!`);
        }
        break;
      case 'KICKED':
        showToast('You were removed from the room.');
        teardownMultiplayer();
        showView('home');
        showHomeSubpanel('menu');
        break;
    }
  });
}

// Lobby Controls
$('btn-lobby-leave').addEventListener('click', () => {
  teardownMultiplayer();
  showView('home');
  showHomeSubpanel('menu');
});

$('btn-spec-leave').addEventListener('click', () => {
  teardownMultiplayer();
  showView('home');
  showHomeSubpanel('menu');
});

$('btn-join-red').addEventListener('click', () => {
  clientTransport?.send({ type: 'SWITCH_TEAM', team: 'red' });
});

$('btn-join-blue').addEventListener('click', () => {
  clientTransport?.send({ type: 'SWITCH_TEAM', team: 'blue' });
});

$('btn-auto-balance').addEventListener('click', () => {
  clientTransport?.send({ type: 'AUTO_BALANCE' });
});

function emitSettingsUpdate() {
  if (!isHost || !clientTransport) return;
  clientTransport.send({
    type: 'UPDATE_SETTINGS',
    settings: {
      gameMode: $('set-game-mode').value,
      guessMode: $('set-guess-mode').value,
      turnSeconds: Number($('set-turn-seconds').value),
      pickSeconds: Number($('set-pick-seconds').value),
      rounds: Number($('set-rounds').value),
      stealEnabled: $('set-steal').checked,
      twistFrequency: hostTwistConfig.frequency,
      enabledTwists: [...hostTwistConfig.enabled],
      chaosEnabled: hostTwistConfig.frequency !== 'off' && hostTwistConfig.enabled.length > 0,
      letterHints: $('set-hints').checked,
      extraClues: $('set-extra-clues').value === 'on',
      kidsOnly: $('set-kids').checked
    }
  });
}

['set-game-mode', 'set-guess-mode', 'set-turn-seconds', 'set-pick-seconds', 'set-rounds', 'set-extra-clues', 'set-steal', 'set-hints', 'set-kids'].forEach((id) => {
  $(id).addEventListener('change', emitSettingsUpdate);
});

$('btn-start-game').addEventListener('click', () => {
  sound.unlock();
  clientTransport?.send({ type: 'START_GAME' });
});

function copyRoomInvite(code) {
  const url = getInviteUrl(code);
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(url).then(
      () => showToast('📋 Invite link copied!'),
      () => showToast(`Room Code: ${code}`)
    );
  } else {
    showToast(`Room Code: ${code}`);
  }
}

$('btn-copy-link').addEventListener('click', () => {
  if (roomState) copyRoomInvite(roomState.roomCode);
});
$('btn-drawer-copy').addEventListener('click', () => {
  if (roomState) copyRoomInvite(roomState.roomCode);
});

if (navigator.share) {
  $('btn-share-link').classList.remove('hidden');
  $('btn-share-link').addEventListener('click', () => {
    if (!roomState) return;
    navigator.share({
      title: 'Join Finger Paint Pictionary!',
      text: `Join Room ${roomState.roomCode}`,
      url: getInviteUrl(roomState.roomCode)
    }).catch(() => {});
  });
}

// Host Quick Drawer Modal (Minimal in-game host controls)
$('btn-host-drawer').addEventListener('click', () => {
  if (!isHost || !roomState) return;
  renderHostDrawer();
  $('host-drawer-backdrop').classList.remove('hidden');
});

$('btn-close-drawer').addEventListener('click', () => {
  $('host-drawer-backdrop').classList.add('hidden');
});

$('host-drawer-backdrop').addEventListener('click', (e) => {
  if (e.target === $('host-drawer-backdrop')) {
    $('host-drawer-backdrop').classList.add('hidden');
  }
});

$('btn-host-pause').addEventListener('click', () => {
  clientTransport?.send({ type: 'HOST_TOGGLE_PAUSE' });
});

$('btn-host-skip').addEventListener('click', () => {
  clientTransport?.send({ type: 'HOST_SKIP_TURN' });
  $('host-drawer-backdrop').classList.add('hidden');
});

document.querySelectorAll('[data-adj-team]').forEach((btn) => {
  btn.addEventListener('click', () => {
    clientTransport?.send({
      type: 'HOST_ADJUST_SCORE',
      team: btn.dataset.adjTeam,
      delta: Number(btn.dataset.adjDelta)
    });
  });
});

$('btn-host-end-game').addEventListener('click', () => {
  $('host-drawer-backdrop').classList.add('hidden');
  clientTransport?.send({ type: 'HOST_END_GAME' });
});

// Guesser Input Form
$('guess-form').addEventListener('submit', (e) => {
  e.preventDefault();
  if (activeMode !== 'multiplayer' || !clientTransport) return;
  const input = $('input-guess');
  const text = input.value.trim();
  if (!text) return;
  clientTransport.send({ type: 'SUBMIT_GUESS', text });
  input.value = '';
});

// Verbal Mode Artist Controls (also shared with Pass & Play)
$('btn-verbal-got-it').addEventListener('click', () => {
  if (activeMode === 'passplay') {
    passPlay.markGotIt();
  } else {
    clientTransport?.send({ type: 'VERBAL_OUTCOME', outcome: 'got_it' });
  }
});

$('btn-verbal-pass').addEventListener('click', () => {
  if (activeMode === 'passplay') {
    passPlay.markPass();
  } else {
    clientTransport?.send({ type: 'VERBAL_OUTCOME', outcome: 'pass' });
  }
});

$('btn-toggle-word-hide').addEventListener('click', () => {
  wordHiddenByArtist = !wordHiddenByArtist;
  updatePhoneStatusStrip();
});

$('btn-play-again').addEventListener('click', () => {
  if (activeMode === 'passplay') {
    passPlay.restart();
  } else if (isHost) {
    clientTransport?.send({ type: 'PLAY_AGAIN' });
  }
});

$('btn-gallery-home').addEventListener('click', () => {
  if (activeMode === 'passplay') {
    passPlay.stop();
  } else {
    teardownMultiplayer();
  }
  showView('home');
  showHomeSubpanel('menu');
});

// ============================================================
// ROOM STATE RENDERING (Lobby, Active Phone, iPad Spectator, Gallery)
// ============================================================

function handleRoomState(state) {
  roomState = state;
  const phase = state.phase;

  // Toggle host-only & player-only UI visibility
  document.querySelectorAll('.host-only-el').forEach((el) => {
    el.classList.toggle('hidden', !isHost);
  });
  document.querySelectorAll('.player-only-el').forEach((el) => {
    el.classList.toggle('hidden', myRole !== 'player');
  });

  // Minimal Host Crown button during active game (never shown to guests or spectators)
  $('btn-host-drawer').classList.toggle('hidden', !(isHost && myRole === 'player'));

  // Reset per-turn local state when a new turn starts
  const turnKey = state.turn ? `${state.turnNumber || state.round}_${state.turn.artistId}_${state.turn.team}` : null;
  if (turnKey !== lastTurnKey) {
    lastTurnKey = turnKey;
    lastClueCount = 0;
    mySecretWord = null;
    mySecretPoints = 0;
    wordHiddenByArtist = false;
    twistFx.resetTurn();
    if (state.phase === 'PICK_WORD') {
      paintCanvas.resetBlank();
    }
    // Preserve pendingWordChoices if WORD_CHOICES arrived slightly ahead of this turn's ROOM_STATE
    if (
      pendingWordChoices &&
      state.phase === 'PICK_WORD' &&
      (!pendingWordChoices.turnNumber || pendingWordChoices.turnNumber === state.turnNumber)
    ) {
      // keep it ready for renderActiveGame
    } else {
      pendingWordChoices = null;
      $('overlay-word-pick').classList.add('hidden');
    }
  }
  if (phase !== 'PICK_WORD') {
    pendingWordChoices = null;
  }
  if (phase !== 'GAME_OVER') {
    receivedGallery = [];
  }

  // Audio Cues on Phase Transitions
  if (phase !== lastPhase) {
    if (phase === 'STEAL') {
      sound.playStealAlert();
    } else if (phase === 'TURN_REVEAL' && state.turn) {
      if (state.turn.winnerTeam) sound.playCorrectFanfare();
      else sound.playBuzzer();
    } else if (phase === 'GAME_OVER') {
      sound.playGameWin();
    }
    lastPhase = phase;
  }

  // Timer tick sound in final 10 seconds
  if (state.turn && (phase === 'PAINTING' || phase === 'STEAL') && !state.paused) {
    const sec = state.turn.secondsLeft;
    if (sec !== lastTimerWhole && sec <= 10 && sec >= 1) {
      sound.playTick(sec <= 3);
    }
    lastTimerWhole = sec;
  }

  if (phase === 'LOBBY') {
    paintCanvas.setInteractive(false);
    paintCanvas.setTwistRules({});
    twistFx.configure(null, false);
    renderPhoneClueBar([]);
    showView('lobby');
    renderLobby(state);
    return;
  }

  if (phase === 'GAME_OVER') {
    paintCanvas.setInteractive(false);
    paintCanvas.setTwistRules({});
    twistFx.configure(null, false);
    renderPhoneClueBar([]);
    showView('gallery');
    renderGalleryView(
      state.scores,
      state.players,
      mergeGalleryState(state.gallery),
      undefined,
      state.settings?.gameMode || 'teams'
    );
    return;
  }

  showView('game');
  renderActiveGame(state);
}

let renderedLobbyQRCode = null;
function renderLobby(state) {
  const s = state.settings;
  const isSolo = s.gameMode === 'solo';

  $('lobby-room-code').textContent = state.roomCode;
  $('lobby-spectator-pill').textContent = `📺 ${state.spectatorCount} Display${state.spectatorCount === 1 ? '' : 's'}`;

  if (renderedLobbyQRCode !== state.roomCode) {
    renderedLobbyQRCode = state.roomCode;
    renderQRCode($('lobby-qr'), getInviteUrl(state.roomCode));
  }

  $('lobby-roster-heading').textContent = isSolo ? `Players (${state.players.length})` : 'Teams';
  $('lobby-teams-columns').classList.toggle('hidden', isSolo);
  $('lobby-solo-list').classList.toggle('hidden', !isSolo);
  $('btn-auto-balance').classList.toggle('hidden', !isHost || isSolo);
  $('wrap-set-steal').classList.toggle('hidden', isSolo);

  if (isSolo) {
    const soloList = $('lobby-solo-list');
    soloList.innerHTML = '';
    for (const p of state.players) {
      const li = document.createElement('li');
      li.className = 'player-chip' + (p.connected ? '' : ' offline');
      const nameSpan = document.createElement('span');
      nameSpan.textContent = `🎨 ${p.name}${p.isHost ? ' 👑' : ''}${p.id === myPlayerId ? ' (You)' : ''}`;
      li.appendChild(nameSpan);
      soloList.appendChild(li);
    }
  } else {
    const redList = $('lobby-list-red');
    const blueList = $('lobby-list-blue');
    redList.innerHTML = '';
    blueList.innerHTML = '';

    for (const p of state.players) {
      const li = document.createElement('li');
      li.className = 'player-chip' + (p.connected ? '' : ' offline');
      const nameSpan = document.createElement('span');
      nameSpan.textContent = `${p.name}${p.isHost ? ' 👑' : ''}${p.id === myPlayerId ? ' (You)' : ''}`;
      li.appendChild(nameSpan);
      (p.team === 'red' ? redList : blueList).appendChild(li);
    }
  }

  // Sync Host settings form or guest summary pills
  if (isHost) {
    $('set-game-mode').value = s.gameMode || 'teams';
    $('set-guess-mode').value = s.guessMode;
    $('set-turn-seconds').value = String(s.turnSeconds);
    $('set-pick-seconds').value = String(s.pickSeconds ?? 10);
    $('set-rounds').value = String(s.rounds);
    $('set-steal').checked = s.stealEnabled;
    // Mutate in place so open modal checkbox handlers never close over a stale object
    hostTwistConfig.frequency = s.twistFrequency || (s.chaosEnabled ? 'half' : 'off');
    hostTwistConfig.enabled = sanitizeEnabledTwists(s.enabledTwists);
    updateTwistPickerLabels();
    $('set-hints').checked = Boolean(s.letterHints);
    $('set-extra-clues').value = s.extraClues ? 'on' : 'off';
    $('set-kids').checked = s.kidsOnly;
    $('guest-settings-summary').classList.add('hidden');
  } else {
    const summary = $('guest-settings-summary');
    summary.classList.remove('hidden');
    summary.innerHTML = '';
    const pickLabel = Number(s.pickSeconds) > 0 ? `🎯 Pick ${s.pickSeconds}s` : '🎯 Pick ∞';
    const twistCount = Array.isArray(s.enabledTwists) ? s.enabledTwists.length : ALL_TWIST_IDS.length;
    const twistFreq = s.twistFrequency || (s.chaosEnabled ? 'half' : 'off');
    const twistLabel =
      twistFreq === 'off' || twistCount === 0
        ? '🎲 Classic (No Twists)'
        : `🎲 Twists ${twistCount}/${ALL_TWIST_IDS.length} (${twistFreq === 'every' ? 'Every' : twistFreq === 'final' ? 'Final' : '50%'})`;
    const pills = [
      isSolo ? '🎨 Solo (Drawer Scores)' : '👥 2 Teams',
      s.guessMode === 'typed' ? '⌨️ Type on Phones' : '🗣️ Shout Out Loud',
      `⏱️ ${s.turnSeconds}s`,
      pickLabel,
      `🖼️ ${s.rounds} Drawing${s.rounds === 1 ? '' : 's'}`,
      !isSolo ? (s.stealEnabled ? '⚡ 15s Steal ON' : '⚡ No Steal') : null,
      twistLabel,
      s.letterHints ? '🔤 Letter Hints' : null,
      s.extraClues ? '💡 Word Clues (50/70/90%)' : null,
      s.kidsOnly ? '🧸 Kids Words' : '🎨 All Words'
    ].filter(Boolean);
    for (const label of pills) {
      const span = document.createElement('span');
      span.className = 'badge-pill';
      span.textContent = label;
      summary.appendChild(span);
    }
  }

  $('guest-wait-banner').classList.toggle('hidden', isHost);
}

let renderedSpecQRCode = null;
function renderActiveGame(state) {
  const turn = state.turn;
  const isSolo = state.settings?.gameMode === 'solo';
  const amArtist = Boolean(turn && myRole === 'player' && turn.artistId === myPlayerId);
  const myPlayer = state.players.find((p) => p.id === myPlayerId);
  const canPaintNow = amArtist && state.phase === 'PAINTING' && !state.paused;

  paintCanvas.setInteractive(canPaintNow);

  // Sync active Paint Twist rules on canvas & Artist-only FX overlay
  const twist = turn?.twist || null;
  paintCanvas.setTwistRules(twist || {});
  const keepCurtain = Boolean(
    amArtist && state.paused && state.phase === 'PAINTING' && (twist?.id === 'invisible_ink' || twist?.id === 'flashlight')
  );
  twistFx.configure(twist, canPaintNow, { keepCurtain });
  syncToolButtonsUI();

  // Top Bar Scores & Timer (2 Teams vs Solo)
  $('top-score-red').classList.toggle('hidden', isSolo);
  $('top-score-blue').classList.toggle('hidden', isSolo);
  $('top-solo-me').classList.toggle('hidden', !isSolo);
  $('top-solo-lead').classList.toggle('hidden', !isSolo);

  if (isSolo) {
    $('val-solo-me').textContent = String(myPlayer ? myPlayer.score || 0 : 0);
    $('top-solo-me').classList.toggle('active-turn', amArtist);
    const ranked = [...state.players].sort((a, b) => (b.score || 0) - (a.score || 0) || a.name.localeCompare(b.name));
    const leader = ranked[0];
    $('val-solo-lead-name').textContent = leader ? `🏆 ${leader.name.slice(0, 8)}` : '🏆 —';
    $('val-solo-lead').textContent = String(leader ? leader.score || 0 : 0);
  } else {
    $('val-score-red').textContent = String(state.scores.red);
    $('val-score-blue').textContent = String(state.scores.blue);
    $('top-score-red').classList.toggle('active-turn', turn?.team === 'red');
    $('top-score-blue').classList.toggle('active-turn', turn?.team === 'blue');
  }

  const turnNum = state.turnNumber || state.round || 1;
  const totalDrawings = state.totalDrawings || state.totalRounds || 10;
  $('val-round-badge').textContent = `${turnNum}/${totalDrawings}`;
  $('val-timer').textContent = turn ? (turn.secondsLeft === null ? '∞' : `${turn.secondsLeft}s`) : '--';
  $('top-timer-pill').classList.toggle(
    'urgent',
    Boolean(turn && turn.secondsLeft !== null && (state.phase === 'PAINTING' || state.phase === 'STEAL') && turn.secondsLeft <= 10)
  );

  updatePhoneStatusStrip();

  // Single-word clues bar (50% / 70% / 90%) — hidden until first clue unlocks
  const clues = Array.isArray(turn?.revealedClues) ? turn.revealedClues : [];
  const showClues = Boolean((state.phase === 'PAINTING' || state.phase === 'STEAL') && clues.length > 0);
  if (showClues && clues.length > lastClueCount) {
    sound.playPop();
  }
  lastClueCount = showClues ? clues.length : 0;
  renderPhoneClueBar(showClues ? clues : []);

  // Overlays
  $('overlay-passplay-gate').classList.add('hidden');
  const pickOverlay = $('overlay-word-pick');
  const statusOverlay = $('overlay-status');

  if (state.paused) {
    pickOverlay.classList.add('hidden');
    statusOverlay.classList.remove('hidden');
    $('overlay-status-badge').textContent = '⏸️ PAUSED';
    $('overlay-status-title').textContent = 'Game Paused by Host';
    $('overlay-status-sub').textContent = 'Waiting for Host to resume timer...';
  } else if (state.phase === 'PICK_WORD' && turn) {
    if (amArtist) {
      statusOverlay.classList.add('hidden');
      const sub = $('pick-timer-sub');
      sub.textContent = '';
      if (turn.secondsLeft === null) {
        sub.textContent = 'Take your time picking a word!';
      } else {
        sub.appendChild(document.createTextNode('Auto-picks Medium in '));
        const strong = document.createElement('strong');
        strong.id = 'pick-countdown';
        strong.textContent = String(Math.max(0, Number(turn.secondsLeft) || 0));
        sub.appendChild(strong);
        sub.appendChild(document.createTextNode('s'));
      }
      if (pendingWordChoices && pendingWordChoices.choices.length > 0) {
        pickOverlay.classList.remove('hidden');
      }
    } else {
      pickOverlay.classList.add('hidden');
      statusOverlay.classList.remove('hidden');
      $('overlay-status-badge').textContent = isSolo
        ? '🎨 Solo Turn'
        : turn.team === 'red'
        ? '🔴 Crimson Turn'
        : '🔵 Cobalt Turn';
      $('overlay-status-title').textContent = `🎨 ${turn.artistName} is picking a word...`;
      $('overlay-status-sub').textContent = twist ? twist.badge : 'Get ready to guess!';
    }
  } else if (state.phase === 'TURN_REVEAL' && turn) {
    pickOverlay.classList.add('hidden');
    statusOverlay.classList.remove('hidden');
    $('overlay-status-badge').textContent = turn.reason || 'TURN OVER';
    $('overlay-status-title').textContent = turn.revealedWord || '—';
    if (turn.winnerTeam) {
      if (isSolo) {
        $('overlay-status-sub').textContent = turn.guessedBy
          ? `🎉 ${turn.guessedBy} guessed it! +${turn.pointsAwarded} pts to ${turn.winnerName}!`
          : `🎉 Guessed! +${turn.pointsAwarded} pts to ${turn.winnerName}!`;
      } else {
        const teamLabel = turn.winnerTeam === 'red' ? '🔴 Crimson' : '🔵 Cobalt';
        $('overlay-status-sub').textContent = `${turn.winnerName} scored +${turn.pointsAwarded} pts for ${teamLabel}!`;
      }
    } else {
      $('overlay-status-sub').textContent = 'Nobody got it in time!';
    }
  } else {
    pickOverlay.classList.add('hidden');
    statusOverlay.classList.add('hidden');
  }

  // Floating vertical 6-color rail overlaps bottom-left canvas ONLY while actively painting
  $('paint-pots-row').classList.toggle('hidden', !canPaintNow);

  // Bottom Controls (Phone Players)
  if (myRole === 'player') {
    const showArtistTray = amArtist && (state.phase === 'PAINTING' || state.phase === 'STEAL');
    $('artist-controls').classList.toggle('hidden', !showArtistTray);
    $('verbal-artist-bar').classList.toggle('hidden', state.settings.guessMode !== 'verbal');

    if (showArtistTray) {
      $('guesser-controls').classList.add('hidden');
      $('verbal-guesser-banner').classList.add('hidden');
      if (isSolo) {
        $('btn-verbal-got-it').textContent = '✅ Someone Got It!';
        $('btn-verbal-pass').textContent = '⏭️ Skip / Out of Time';
      } else {
        $('btn-verbal-got-it').textContent =
          state.phase === 'STEAL' ? '⚡ Steal Got It!' : '✅ Team Got It!';
        $('btn-verbal-pass').textContent =
          state.phase === 'STEAL' ? '❌ No Steal' : '⏭️ Pass / Steal';
      }
    } else if (state.settings.guessMode === 'typed') {
      $('guesser-controls').classList.remove('hidden');
      $('verbal-guesser-banner').classList.add('hidden');
      renderTypedGuesserControls(state, myPlayer);
    } else {
      $('guesser-controls').classList.add('hidden');
      $('verbal-guesser-banner').classList.remove('hidden');
      renderVerbalGuesserBanner(state, myPlayer);
    }
  }

  // iPad / TV Spectator Panel
  if (myRole === 'spectator') {
    renderSpectatorPanel(state);
  }

  // Refresh Host drawer live if open
  if (isHost && !$('host-drawer-backdrop').classList.contains('hidden')) {
    renderHostDrawer();
  }
  requestAnimationFrame(fitCanvasToStage);
}

function renderPhoneClueBar(clues) {
  const bar = $('phone-clue-bar');
  const chips = $('phone-clue-chips');
  if (!clues || clues.length === 0) {
    bar.classList.add('hidden');
    chips.textContent = '';
    return;
  }
  bar.classList.remove('hidden');
  chips.textContent = '';
  const pctLabels = ['50%', '70%', '90%'];
  clues.forEach((word, idx) => {
    const chip = document.createElement('span');
    chip.className = 'clue-chip';
    chip.textContent = `${pctLabels[idx] || ''} ${String(word)}`.trim();
    chips.appendChild(chip);
  });
}

function updatePhoneStatusStrip() {
  if (activeMode === 'passplay') return;
  if (!roomState || !roomState.turn) return;
  const turn = roomState.turn;
  const amArtist = myRole === 'player' && turn.artistId === myPlayerId;

  $('strip-category').textContent = turn.category || 'Picking Word...';

  const twistEl = $('strip-twist');
  if (turn.twist) {
    twistEl.textContent = turn.twist.badge;
    twistEl.classList.remove('hidden');
  } else {
    twistEl.classList.add('hidden');
  }

  const eyeBtn = $('btn-toggle-word-hide');
  const wordEl = $('strip-word-text');

  if (amArtist && mySecretWord) {
    eyeBtn.classList.remove('hidden');
    eyeBtn.textContent = wordHiddenByArtist ? '🙈' : '👁️';
    wordEl.textContent = wordHiddenByArtist ? '••••• (Hidden)' : `🎨 ${mySecretWord.toUpperCase()} (${mySecretPoints})`;
  } else {
    eyeBtn.classList.add('hidden');
    if (roomState.phase === 'STEAL') {
      wordEl.textContent = `⚡ STEAL! ${turn.wordPattern}`;
    } else if (turn.wordPattern) {
      wordEl.textContent = `${turn.wordPattern} (${turn.wordLength})`;
    } else {
      wordEl.textContent = `🎨 ${turn.artistName}`;
    }
  }
}

function renderTypedGuesserControls(state, myPlayer) {
  const feedEl = $('phone-guess-feed');
  feedEl.innerHTML = '';
  for (const g of state.guessFeed.slice(-6)) {
    const chip = document.createElement('span');
    chip.className = `guess-chip ${g.status}`;
    chip.textContent = `${g.name}: ${g.text}`;
    feedEl.appendChild(chip);
  }
  feedEl.scrollLeft = feedEl.scrollWidth;

  const turn = state.turn;
  const isSolo = state.settings?.gameMode === 'solo';
  const isAllPlay = turn?.twist?.id === 'all_play';
  const myTurnToGuess = isSolo
    ? Boolean(turn && myPlayer && state.phase === 'PAINTING' && myPlayer.id !== turn.artistId)
    : Boolean(turn && myPlayer) &&
      ((state.phase === 'PAINTING' && (isAllPlay || myPlayer.team === turn.team)) ||
        (state.phase === 'STEAL' && myPlayer.team === turn.stealTeam));

  const form = $('guess-form');
  const lockBanner = $('guesser-lock-banner');
  form.classList.toggle('hidden', !myTurnToGuess);
  form.classList.toggle('steal-active', state.phase === 'STEAL' && myTurnToGuess);
  lockBanner.classList.toggle('hidden', myTurnToGuess);

  if (!myTurnToGuess) {
    if (state.phase === 'PICK_WORD') {
      lockBanner.textContent = `⏳ ${turn.artistName} is choosing a word...`;
    } else if (state.phase === 'TURN_REVEAL') {
      lockBanner.textContent = '🎨 Getting next turn ready...';
    } else if (state.phase === 'STEAL') {
      lockBanner.textContent = '⚡ Opposing team is attempting a 15s STEAL!';
    } else {
      const teamLabel = turn?.team === 'red' ? 'Crimson Brushes' : 'Cobalt Splash';
      lockBanner.textContent = `👀 Watching ${teamLabel}... Get ready for a 15s Steal!`;
    }
  }
}

function renderVerbalGuesserBanner(state, myPlayer) {
  const turn = state.turn;
  const el = $('verbal-guesser-text');
  const isSolo = state.settings?.gameMode === 'solo';
  const isAllPlay = turn?.twist?.id === 'all_play';
  if (isSolo) {
    el.textContent = `🗣️ Shout your guesses! If anyone gets it, ${turn?.artistName || 'the Artist'} scores!`;
  } else if (state.phase === 'STEAL') {
    if (myPlayer && myPlayer.team === turn.stealTeam) {
      el.textContent = '⚡ STEAL CHANCE! Shout your guess out loud NOW!';
    } else {
      el.textContent = '🤫 Other team is trying to steal!';
    }
  } else if (isAllPlay || (myPlayer && turn && myPlayer.team === turn.team)) {
    el.textContent = '🗣️ Shout your guesses out loud to the Artist!';
  } else {
    el.textContent = '🤫 Shhh! Wait to see if your team gets a 15s Steal!';
  }
}

function renderSpectatorPanel(state) {
  const turn = state.turn;
  const isSolo = state.settings?.gameMode === 'solo';
  const turnNum = state.turnNumber || state.round || 1;
  const totalDrawings = state.totalDrawings || state.totalRounds || 10;

  $('spec-round-label').textContent = `Drawing ${turnNum} of ${totalDrawings}`;
  $('spec-phase-badge').textContent =
    state.phase === 'STEAL' ? '⚡ STEAL!' : state.paused ? 'PAUSED' : state.phase === 'PICK_WORD' ? 'PICKING' : 'LIVE';

  const sec = turn ? turn.secondsLeft : 0;
  const total = turn && turn.totalSeconds ? Math.max(1, turn.totalSeconds) : 1;
  $('spec-timer-big').textContent = sec === null ? '∞' : String(sec);
  $('spec-fuse-fill').style.width = sec === null ? '100%' : `${Math.round((sec / total) * 100)}%`;

  const twistEl = $('spec-twist-banner');
  if (turn?.twist) {
    twistEl.textContent = `${turn.twist.badge} — ${turn.twist.description}`;
    twistEl.classList.remove('hidden');
  } else {
    twistEl.classList.add('hidden');
  }

  $('spec-category').textContent = turn?.category || 'Getting Ready';
  $('spec-artist-label').textContent = turn ? `🎨 Artist: ${turn.artistName}` : '—';
  $('spec-word-tiles').textContent = turn?.wordPattern || '_ _ _ _ _';

  const specCluesEl = $('spec-word-clues');
  const specClues = Array.isArray(turn?.revealedClues) ? turn.revealedClues : [];
  if ((state.phase === 'PAINTING' || state.phase === 'STEAL') && specClues.length > 0) {
    specCluesEl.classList.remove('hidden');
    specCluesEl.textContent = '';
    const pctLabels = ['50%', '70%', '90%'];
    specClues.forEach((word, idx) => {
      const chip = document.createElement('span');
      chip.className = 'spec-clue-chip';
      chip.textContent = `💡 ${pctLabels[idx] || ''} ${String(word)}`.trim();
      specCluesEl.appendChild(chip);
    });
  } else {
    specCluesEl.classList.add('hidden');
    specCluesEl.textContent = '';
  }

  $('spec-scores-grid').classList.toggle('hidden', isSolo);
  $('spec-solo-board').classList.toggle('hidden', !isSolo);

  if (isSolo) {
    const board = $('spec-solo-board');
    board.innerHTML = '';
    const medals = ['🥇', '🥈', '🥉'];
    const ranked = [...state.players].sort((a, b) => (b.score || 0) - (a.score || 0) || a.name.localeCompare(b.name));
    ranked.forEach((p, idx) => {
      const row = document.createElement('div');
      const isActive = Boolean(turn && p.id === turn.artistId);
      row.className = 'spec-solo-row' + (isActive ? ' active-turn' : '');
      const left = document.createElement('span');
      const rankBadge = medals[idx] || `#${idx + 1}`;
      left.textContent = `${rankBadge} ${isActive ? '🎨 ' : ''}${p.name}`;
      const scoreEl = document.createElement('strong');
      scoreEl.textContent = String(p.score || 0);
      row.appendChild(left);
      row.appendChild(scoreEl);
      board.appendChild(row);
    });
  } else {
    $('spec-score-red').textContent = String(state.scores.red);
    $('spec-score-blue').textContent = String(state.scores.blue);
    $('spec-card-red').classList.toggle('active-turn', turn?.team === 'red');
    $('spec-card-blue').classList.toggle('active-turn', turn?.team === 'blue');

    const redNames = state.players
      .filter((p) => p.team === 'red')
      .map((p) => (turn && p.id === turn.artistId ? `🎨 ${p.name}` : p.name))
      .join(' · ');
    const blueNames = state.players
      .filter((p) => p.team === 'blue')
      .map((p) => (turn && p.id === turn.artistId ? `🎨 ${p.name}` : p.name))
      .join(' · ');
    $('spec-roster-red').textContent = redNames || 'No players';
    $('spec-roster-blue').textContent = blueNames || 'No players';
  }

  const feedEl = $('spec-guess-feed');
  feedEl.innerHTML = '';
  for (const g of state.guessFeed.slice(-8).reverse()) {
    const li = document.createElement('li');
    const icon = g.team === 'solo' ? '🎨' : g.team === 'red' ? '🔴' : '🔵';
    li.textContent = `${icon} ${g.name}: ${g.text}${g.status === 'close' ? ' 🔥' : ''}`;
    feedEl.appendChild(li);
  }

  $('spec-room-code').textContent = state.roomCode;
  if (renderedSpecQRCode !== state.roomCode) {
    renderedSpecQRCode = state.roomCode;
    renderQRCode($('spec-qr'), getInviteUrl(state.roomCode));
  }
}

function renderWordChoicesOverlay(choices, showNow = true) {
  const list = $('word-choice-list');
  list.innerHTML = '';
  choices.forEach((c, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'word-choice-btn';

    const left = document.createElement('span');
    const wordStrong = document.createElement('strong');
    wordStrong.textContent = String(c.word || '');
    const catSpan = document.createElement('span');
    catSpan.className = 'cat';
    catSpan.textContent = String(c.category || '');
    left.appendChild(wordStrong);
    left.appendChild(catSpan);

    const ptsSpan = document.createElement('span');
    ptsSpan.className = 'pts';
    ptsSpan.textContent = `${Number(c.points) || 100} pts`;

    btn.appendChild(left);
    btn.appendChild(ptsSpan);

    btn.addEventListener('click', () => {
      sound.playPop();
      pendingWordChoices = null;
      $('overlay-word-pick').classList.add('hidden');
      if (activeMode === 'passplay') {
        passPlay.selectWord(c);
      } else {
        clientTransport?.send({ type: 'PICK_WORD', index: idx });
      }
    });
    list.appendChild(btn);
  });
  if (showNow) {
    $('overlay-word-pick').classList.remove('hidden');
  }
}

function renderHostDrawer() {
  if (!roomState) return;
  const isSolo = roomState.settings?.gameMode === 'solo';
  $('drawer-room-code').textContent = roomState.roomCode;
  if (lastDrawerQRCode !== roomState.roomCode) {
    lastDrawerQRCode = roomState.roomCode;
    renderQRCode($('drawer-qr'), getInviteUrl(roomState.roomCode));
  }
  $('btn-host-pause').textContent = roomState.paused ? '▶️ Resume Timer' : '⏸️ Pause Timer';

  $('drawer-team-adjust').classList.toggle('hidden', isSolo);
  $('drawer-players-label').textContent = isSolo ? 'Players (Adjust Score / Kick)' : 'Players (Swap Team / Kick)';

  // Avoid rebuilding drawer buttons on every 1s timer tick (prevents dropped taps on mobile)
  const sig = `${isSolo ? 'solo' : 'teams'}|${roomState.players.map((p) => `${p.id}:${p.team}:${p.score || 0}:${p.name}`).join(',')}`;
  if (sig === lastDrawerPlayersSig) return;
  lastDrawerPlayersSig = sig;

  const list = $('drawer-player-list');
  list.innerHTML = '';
  for (const p of roomState.players) {
    const li = document.createElement('li');
    li.className = 'drawer-player-item';
    const label = document.createElement('span');
    label.textContent = isSolo
      ? `🎨 ${p.name}${p.isHost ? ' 👑' : ''} (${p.score || 0})`
      : `${p.team === 'red' ? '🔴' : '🔵'} ${p.name}${p.isHost ? ' 👑' : ''}`;
    li.appendChild(label);

    const actions = document.createElement('div');
    actions.style.display = 'flex';
    actions.style.gap = '6px';

    if (isSolo) {
      const minusBtn = document.createElement('button');
      minusBtn.type = 'button';
      minusBtn.className = 'btn btn-ghost btn-xs';
      minusBtn.textContent = '-50';
      minusBtn.addEventListener('click', () => {
        clientTransport?.send({ type: 'HOST_ADJUST_SCORE', playerId: p.id, delta: -50 });
      });
      const plusBtn = document.createElement('button');
      plusBtn.type = 'button';
      plusBtn.className = 'btn btn-blue btn-xs';
      plusBtn.textContent = '+50';
      plusBtn.addEventListener('click', () => {
        clientTransport?.send({ type: 'HOST_ADJUST_SCORE', playerId: p.id, delta: 50 });
      });
      actions.appendChild(minusBtn);
      actions.appendChild(plusBtn);
    } else {
      const swapBtn = document.createElement('button');
      swapBtn.type = 'button';
      swapBtn.className = 'btn btn-ghost btn-xs';
      swapBtn.textContent = '⇄ Team';
      swapBtn.addEventListener('click', () => {
        clientTransport?.send({ type: 'HOST_SWAP_PLAYER_TEAM', playerId: p.id });
      });
      actions.appendChild(swapBtn);
    }

    if (!p.isHost) {
      const kickBtn = document.createElement('button');
      kickBtn.type = 'button';
      kickBtn.className = 'btn btn-red btn-xs';
      kickBtn.textContent = 'Kick';
      kickBtn.addEventListener('click', () => {
        clientTransport?.send({ type: 'HOST_KICK_PLAYER', playerId: p.id });
      });
      actions.appendChild(kickBtn);
    }
    li.appendChild(actions);
    list.appendChild(li);
  }
}

function mergeGalleryState(metaList) {
  const list = Array.isArray(metaList) ? metaList : [];
  const total = Math.max(list.length, receivedGallery.length);
  const out = [];
  for (let i = 0; i < total; i++) {
    const full = receivedGallery[i];
    const meta = list[i];
    if (full && full.image) {
      out.push(full);
    } else if (meta) {
      out.push(meta);
    }
  }
  return out;
}

function renderGalleryView(scores, players, gallery, teamNames = { red: 'Crimson Brushes', blue: 'Cobalt Splash' }, gameMode = 'teams') {
  const isSolo = gameMode === 'solo';
  $('podium-team-scores').classList.toggle('hidden', isSolo);
  $('podium-solo-list').classList.toggle('hidden', !isSolo);

  if (isSolo) {
    const ranked = [...players].sort((a, b) => (b.score || 0) - (a.score || 0) || a.name.localeCompare(b.name));
    const topScore = ranked[0]?.score || 0;
    const winners = ranked.filter((p) => (p.score || 0) === topScore && topScore > 0);
    if (winners.length === 1) {
      $('podium-title').textContent = `🎨 ${winners[0].name} Wins!`;
      $('podium-trophy').textContent = '🏆';
    } else if (winners.length > 1) {
      $('podium-title').textContent = `🎨 Tie: ${winners.map((w) => w.name).join(' & ')}!`;
      $('podium-trophy').textContent = '🤝';
    } else {
      $('podium-title').textContent = '🎨 Match Complete!';
      $('podium-trophy').textContent = '🎨';
    }

    const soloBox = $('podium-solo-list');
    soloBox.innerHTML = '';
    const medals = ['🥇', '🥈', '🥉'];
    ranked.forEach((p, idx) => {
      const row = document.createElement('div');
      row.className = 'podium-solo-row' + ((p.score || 0) === topScore && topScore > 0 ? ' first' : '');
      const left = document.createElement('span');
      left.textContent = `${medals[idx] || `#${idx + 1}`} ${p.name}`;
      const scoreEl = document.createElement('strong');
      scoreEl.textContent = `${p.score || 0} pts`;
      row.appendChild(left);
      row.appendChild(scoreEl);
      soloBox.appendChild(row);
    });

    $('podium-mvp').textContent = `🖼️ ${gallery.length} Original Masterpieces Created`;
  } else {
    $('final-score-red').textContent = String(scores.red);
    $('final-score-blue').textContent = String(scores.blue);

    if (scores.red > scores.blue) {
      $('podium-title').textContent = `🔴 ${teamNames.red} Win!`;
      $('podium-trophy').textContent = '🏆';
    } else if (scores.blue > scores.red) {
      $('podium-title').textContent = `🔵 ${teamNames.blue} Win!`;
      $('podium-trophy').textContent = '🏆';
    } else {
      $('podium-title').textContent = "🎨 It's a Tie Match!";
      $('podium-trophy').textContent = '🤝';
    }

    const mvp = [...players].sort((a, b) => (b.pointsEarned || 0) - (a.pointsEarned || 0))[0];
    $('podium-mvp').textContent =
      mvp && mvp.pointsEarned > 0
        ? `⭐ Master Artist: ${mvp.name} (${mvp.pointsEarned} pts generated)`
        : `🖼️ ${gallery.length} Original Masterpieces Created`;
  }

  const canPlayAgain = activeMode === 'passplay' || isHost;
  $('btn-play-again').classList.toggle('hidden', !canPlayAgain);

  const grid = $('gallery-grid');
  grid.innerHTML = '';
  if (gallery.length === 0) {
    const empty = document.createElement('p');
    empty.textContent = 'No drawings saved this match yet.';
    grid.appendChild(empty);
    return;
  }

  gallery.forEach((item, idx) => {
    grid.appendChild(buildGalleryCard(item, idx));
  });
}

function buildGalleryCard(item, idx) {
  const card = document.createElement('article');
  card.className = 'gallery-frame';
  card.dataset.galleryIndex = String(idx);

  const safeImg = isSafeImageDataUrl(item.image) ? item.image : '';
  if (safeImg) {
    const img = document.createElement('img');
    img.src = safeImg;
    img.alt = `${item.word} by ${item.artistName}`;
    card.appendChild(img);
  } else {
    const ph = document.createElement('div');
    ph.className = 'gallery-placeholder';
    ph.style.cssText = 'width:100%;aspect-ratio:3/4;border:2px solid var(--ink);border-radius:10px;display:flex;align-items:center;justify-content:center;background:#FFFDF7;font-weight:800;color:var(--ink-muted);';
    ph.textContent = '🎨 Loading artwork...';
    card.appendChild(ph);
  }

  const meta = document.createElement('div');
  meta.className = 'gallery-meta';
  const info = document.createElement('div');
  const title = document.createElement('strong');
  title.textContent = item.word;
  const sub = document.createElement('small');
  sub.textContent = `#${item.turnNumber || item.round} · ${item.artistName} · ${item.badgeText}${item.points ? ` (+${item.points})` : ''}`;
  info.appendChild(title);
  info.appendChild(sub);

  const saveBtn = document.createElement('button');
  saveBtn.type = 'button';
  saveBtn.className = 'btn btn-blue btn-xs';
  saveBtn.textContent = '💾 Save';
  saveBtn.disabled = !safeImg;
  saveBtn.addEventListener('click', () => {
    const current = receivedGallery[idx] || item;
    if (!isSafeImageDataUrl(current.image)) return;
    const ext = current.image.startsWith('data:image/jpeg') ? 'jpg' : 'png';
    const a = document.createElement('a');
    a.href = current.image;
    a.download = `finger-paint-${idx + 1}-${String(current.word || 'art').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.${ext}`;
    a.click();
  });

  meta.appendChild(info);
  meta.appendChild(saveBtn);
  card.appendChild(meta);
  return card;
}

function patchGalleryCard(index, item) {
  const existing = document.querySelector(`#gallery-grid .gallery-frame[data-gallery-index="${index}"]`);
  if (!existing) return false;
  const replacement = buildGalleryCard(item, index);
  existing.replaceWith(replacement);
  return true;
}

// ============================================================
// OFFLINE SINGLE-PHONE PASS & PLAY CONTROLLER
// ============================================================

class PassAndPlayController {
  constructor() {
    this.deck = new WordDeck();
    this.sessionWords = new Set();
    this.timerId = null;
    this.revealTimeout = null;
    this.config = null;
    this.scores = { red: 0, blue: 0 };
    this.turnNumber = 0;
    this.round = 1;
    this.phase = 'IDLE'; // GATE | PAINTING | STEAL | REVEAL
    this.secondsLeft = 60;
    this.selectedWord = null;
    this.twist = null;
    this.gallery = [];
  }

  start(config) {
    this.stop();
    activeMode = 'passplay';
    myRole = 'player';
    isHost = false;
    document.body.dataset.mode = 'player';
    $('btn-host-drawer').classList.add('hidden');
    $('top-score-red').classList.remove('hidden');
    $('top-score-blue').classList.remove('hidden');
    $('top-solo-me').classList.add('hidden');
    $('top-solo-lead').classList.add('hidden');
    renderPhoneClueBar([]);

    this.config = config;
    this.scores = { red: 0, blue: 0 };
    this.turnNumber = 0;
    this.round = 1;
    this.gallery = [];
    this.sessionWords.clear();

    showView('game');
    this._beginTurnGate();
  }

  restart() {
    if (this.config) this.start(this.config);
  }

  stop() {
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
    if (this.revealTimeout) {
      clearTimeout(this.revealTimeout);
      this.revealTimeout = null;
    }
    paintCanvas.setInteractive(false);
    paintCanvas.setTwistRules({});
    twistFx.configure(null, false);
    twistFx.resetTurn();
  }

  _currentTeam() {
    return (this.turnNumber - 1) % 2 === 0 ? 'red' : 'blue';
  }

  _pickTwist() {
    const totalPairs = Math.ceil(this.config.rounds / 2);
    const isFinalBlock = this.round === totalPairs && this.config.rounds >= 2;
    return pickTwistForTurn({
      frequency: this.config.twistFrequency || 'half',
      enabledTwists: this.config.enabledTwists,
      isSolo: true,
      isPassPlay: true,
      hasTwoTeams: false,
      turnNumber: this.turnNumber,
      totalDrawings: this.config.rounds,
      isFinalBlock
    });
  }

  _beginTurnGate() {
    this.stop();
    this.turnNumber++;
    if (this.turnNumber > this.config.rounds) {
      this._finishMatch();
      return;
    }

    this.round = Math.floor((this.turnNumber - 1) / 2) + 1;
    if ((this.turnNumber - 1) % 2 === 0) {
      this.twist = this._pickTwist();
    }

    this.phase = 'GATE';
    this.selectedWord = null;
    this.secondsLeft = this.config.turnSeconds;

    paintCanvas.resetBlank();
    paintCanvas.setInteractive(false);
    paintCanvas.setTwistRules(this.twist || {});
    twistFx.configure(this.twist, false);
    syncToolButtonsUI();

    this._renderHUD();

    const team = this._currentTeam();
    const teamName = this.config.names[team];
    $('pp-gate-team-badge').textContent = `${team === 'red' ? '🔴' : '🔵'} ${teamName}`;
    $('pp-gate-title').textContent = `Hand Phone to ${teamName}'s Artist!`;
    $('overlay-passplay-gate').classList.remove('hidden');
    $('overlay-word-pick').classList.add('hidden');
    $('overlay-status').classList.add('hidden');

    $('artist-controls').classList.add('hidden');
    $('paint-pots-row').classList.add('hidden');
    $('guesser-controls').classList.add('hidden');
    $('verbal-guesser-banner').classList.add('hidden');
  }

  revealChoices() {
    sound.playPop();
    $('overlay-passplay-gate').classList.add('hidden');
    const choices = this.deck.drawChoices({
      kidsOnly: this.config.kidsOnly,
      excludeSession: this.sessionWords
    });
    $('pick-timer-sub').textContent = 'Take your time picking a word!';
    renderWordChoicesOverlay(choices);
  }

  selectWord(choice) {
    this.selectedWord = choice;
    this.deck.markUsed(choice.word);
    this.phase = 'PAINTING';
    this.secondsLeft = this.config.turnSeconds;
    wordHiddenByArtist = false;

    paintCanvas.setInteractive(true);
    paintCanvas.setTwistRules(this.twist || {});
    twistFx.configure(this.twist, true);
    syncToolButtonsUI();
    $('overlay-word-pick').classList.add('hidden');
    $('artist-controls').classList.remove('hidden');
    $('paint-pots-row').classList.remove('hidden');
    $('verbal-artist-bar').classList.remove('hidden');
    $('btn-verbal-got-it').textContent = '✅ Team Got It!';
    $('btn-verbal-pass').textContent = '⏭️ Pass / Steal';
    this._renderHUD();

    this.timerId = setInterval(() => {
      this.secondsLeft = Math.max(0, this.secondsLeft - 1);
      if (this.secondsLeft <= 10 && this.secondsLeft >= 1) {
        sound.playTick(this.secondsLeft <= 3);
      }
      this._renderHUD();
      if (this.secondsLeft <= 0) {
        clearInterval(this.timerId);
        this.timerId = null;
        this._onTimeUp();
      }
    }, 1000);
  }

  _onTimeUp() {
    paintCanvas.setInteractive(false);
    twistFx.configure(null, false);
    $('paint-pots-row').classList.add('hidden');
    if (this.phase === 'PAINTING' && this.config.stealEnabled) {
      this.phase = 'STEAL';
      this.secondsLeft = 15;
      sound.playStealAlert();
      $('btn-verbal-got-it').textContent = '⚡ Steal Got It!';
      $('btn-verbal-pass').textContent = '❌ Nobody Got It';
      this._renderHUD();

      this.timerId = setInterval(() => {
        this.secondsLeft = Math.max(0, this.secondsLeft - 1);
        if (this.secondsLeft <= 10 && this.secondsLeft >= 1) {
          sound.playTick(this.secondsLeft <= 3);
        }
        this._renderHUD();
        if (this.secondsLeft <= 0) {
          clearInterval(this.timerId);
          this.timerId = null;
          this._finishTurn(null, 0, '⏰ Unsolved');
        }
      }, 1000);
    } else {
      this._finishTurn(null, 0, '⏰ Unsolved');
    }
  }

  markGotIt() {
    if (this.phase !== 'PAINTING' && this.phase !== 'STEAL') return;
    const base = this.selectedWord.points;
    const activeTeam = this._currentTeam();
    const otherTeam = activeTeam === 'red' ? 'blue' : 'red';
    const winnerTeam = this.phase === 'STEAL' ? otherTeam : activeTeam;
    const pts =
      this.phase === 'STEAL'
        ? Math.round(base * 0.5)
        : base +
          Math.round((this.secondsLeft / Math.max(1, this.config.turnSeconds)) * 100) +
          (this.twist?.bonusPoints || 0);

    this._finishTurn(winnerTeam, pts, this.phase === 'STEAL' ? '⚡ Stolen!' : '✅ Guessed!');
  }

  markPass() {
    if (this.phase === 'PAINTING') {
      if (this.timerId) {
        clearInterval(this.timerId);
        this.timerId = null;
      }
      this._onTimeUp();
    } else if (this.phase === 'STEAL') {
      this._finishTurn(null, 0, '⏰ Unsolved');
    }
  }

  _finishTurn(winnerTeam, pts, badgeText) {
    this.stop();
    this.phase = 'REVEAL';
    if (winnerTeam) {
      this.scores[winnerTeam] += pts;
      sound.playCorrectFanfare();
    } else {
      sound.playBuzzer();
    }

    const activeTeam = this._currentTeam();
    const artistTeamName = this.config.names[activeTeam];
    this.gallery.push({
      turnNumber: this.turnNumber,
      round: this.round,
      team: activeTeam,
      artistName: artistTeamName,
      word: this.selectedWord.word,
      category: this.selectedWord.category,
      winnerTeam,
      points: pts,
      badgeText,
      image: paintCanvas.exportThumbnail(360)
    });

    this._renderHUD();
    $('paint-pots-row').classList.add('hidden');
    $('artist-controls').classList.add('hidden');
    $('overlay-status').classList.remove('hidden');
    $('overlay-status-badge').textContent = badgeText;
    $('overlay-status-title').textContent = this.selectedWord.word;
    $('overlay-status-sub').textContent = winnerTeam
      ? `+${pts} pts to ${this.config.names[winnerTeam]}!`
      : 'No points awarded this turn.';

    this.revealTimeout = setTimeout(() => {
      this._beginTurnGate();
    }, 3200);
  }

  _finishMatch() {
    this.stop();
    sound.playGameWin();
    showView('gallery');
    renderGalleryView(this.scores, [], this.gallery, this.config.names, 'teams');
  }

  _renderHUD() {
    $('val-score-red').textContent = String(this.scores.red);
    $('val-score-blue').textContent = String(this.scores.blue);
    const activeTeam = this._currentTeam();
    $('top-score-red').classList.toggle('active-turn', activeTeam === 'red');
    $('top-score-blue').classList.toggle('active-turn', activeTeam === 'blue');
    $('val-round-badge').textContent = `${this.turnNumber}/${this.config.rounds}`;
    $('val-timer').textContent = `${this.secondsLeft}s`;
    $('top-timer-pill').classList.toggle('urgent', this.secondsLeft <= 10 && (this.phase === 'PAINTING' || this.phase === 'STEAL'));

    $('strip-category').textContent = this.selectedWord?.category || this.config.names[activeTeam];
    const twistEl = $('strip-twist');
    if (this.twist) {
      twistEl.textContent = this.twist.badge;
      twistEl.classList.remove('hidden');
    } else {
      twistEl.classList.add('hidden');
    }

    const eyeBtn = $('btn-toggle-word-hide');
    const wordEl = $('strip-word-text');
    if (this.selectedWord && (this.phase === 'PAINTING' || this.phase === 'STEAL')) {
      eyeBtn.classList.remove('hidden');
      eyeBtn.textContent = wordHiddenByArtist ? '🙈' : '👁️';
      wordEl.textContent = wordHiddenByArtist
        ? '••••• (Hidden)'
        : this.phase === 'STEAL'
        ? `⚡ STEAL! (${this.selectedWord.word})`
        : `🎨 ${this.selectedWord.word.toUpperCase()} (${this.selectedWord.points})`;
    } else {
      eyeBtn.classList.add('hidden');
      wordEl.textContent = `${this.config.names[activeTeam]}'s Turn`;
    }
  }
}

const passPlay = new PassAndPlayController();

$('btn-start-passplay').addEventListener('click', () => {
  sound.unlock();
  passPlay.start({
    names: {
      red: sanitizeName($('pp-team-red').value, 'Crimson Brushes'),
      blue: sanitizeName($('pp-team-blue').value, 'Cobalt Splash')
    },
    turnSeconds: Number($('pp-turn-sec').value),
    rounds: Number($('pp-rounds').value),
    stealEnabled: $('pp-steal').checked,
    twistFrequency: ppTwistConfig.frequency,
    enabledTwists: [...ppTwistConfig.enabled],
    kidsOnly: $('pp-kids').checked
  });
});

$('btn-pp-reveal-choices').addEventListener('click', () => {
  passPlay.revealChoices();
});

// Keep Pass & Play hide/peek toggle responsive
$('btn-toggle-word-hide').addEventListener('click', () => {
  if (activeMode === 'passplay') {
    passPlay._renderHUD();
  }
});
})();
