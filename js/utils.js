// Shared utilities: room codes, fuzzy guess matching, masked hints, QR generation, WakeLock
(() => {
const FPP = (window.FPP = window.FPP || {});

const PUBLIC_GAME_URL = 'https://the721.github.io/Finger-Paint-Pictionary/';
const ROOM_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // Omits I and O to avoid visual ambiguity

function generateRoomCode(length = 4) {
  let out = '';
  for (let i = 0; i < length; i++) {
    out += ROOM_CHARS[Math.floor(Math.random() * ROOM_CHARS.length)];
  }
  return out;
}

function generateId(prefix = 'p') {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

function sanitizeName(raw, fallback = 'Artist') {
  const cleaned = String(raw || '')
    .replace(/[\r\n\t]+/g, ' ')
    .trim()
    .slice(0, 18);
  return cleaned || fallback;
}

function normalizeText(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[-'’.,!?/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(a|an|the)\s+/, '');
}

function levenshtein(a, b) {
  if (a === b) return 0;
  const la = a.length;
  const lb = b.length;
  if (la === 0) return lb;
  if (lb === 0) return la;

  let prev = new Array(lb + 1);
  let curr = new Array(lb + 1);
  for (let j = 0; j <= lb; j++) prev[j] = j;

  for (let i = 1; i <= la; i++) {
    curr[0] = i;
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= lb; j++) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(
        prev[j] + 1,
        curr[j - 1] + 1,
        prev[j - 1] + cost
      );
    }
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }
  return prev[lb];
}

function stripPlural(s) {
  if (s.length >= 5 && s.endsWith('es')) return s.slice(0, -2);
  if (s.length >= 4 && s.endsWith('s') && !s.endsWith('ss')) return s.slice(0, -1);
  return s;
}

/**
 * Evaluates a player's guess against a target prompt.
 * Returns 'exact' | 'close' | 'miss'
 */
function evaluateGuess(rawGuess, targetWord) {
  const guess = normalizeText(rawGuess);
  const target = normalizeText(targetWord);
  if (!guess || !target) return 'miss';

  const guessCompact = guess.replace(/\s+/g, '');
  const targetCompact = target.replace(/\s+/g, '');

  if (guess === target || guessCompact === targetCompact) {
    return 'exact';
  }

  // Allow simple singular/plural forgiveness on words >= 4 chars
  if (stripPlural(guessCompact) === stripPlural(targetCompact) && targetCompact.length >= 4) {
    return 'exact';
  }

  // Fuzzy close match
  const dist = levenshtein(guessCompact, targetCompact);
  const maxCloseDist = targetCompact.length >= 8 ? 2 : targetCompact.length >= 4 ? 1 : 0;
  if (maxCloseDist > 0 && dist <= maxCloseDist) {
    return 'close';
  }

  // Multi-word compound partial hit (guessed a substantial word of a multi-word answer)
  const targetWords = target.split(' ').filter((w) => w.length >= 4);
  const guessWords = guess.split(' ');
  if (targetWords.length >= 2) {
    for (const tw of targetWords) {
      if (guessWords.includes(tw) || guessWords.some((gw) => gw.length >= 4 && levenshtein(gw, tw) <= 1)) {
        return 'close';
      }
    }
  }

  return 'miss';
}

/**
 * Builds masked hint string (e.g. "_ _ T _ _ _ _") revealing indices deterministically.
 */
function buildWordHint(word, revealIndices = []) {
  if (!word) return '';
  const revealSet = new Set(revealIndices);
  let out = '';
  for (let i = 0; i < word.length; i++) {
    const ch = word[i];
    if (ch === ' ') {
      out += '   ';
    } else if (!/[a-zA-Z0-9]/.test(ch)) {
      out += ch + ' ';
    } else if (revealSet.has(i)) {
      out += ch.toUpperCase() + ' ';
    } else {
      out += '_ ';
    }
  }
  return out.trim();
}

function getInviteUrl(roomCode) {
  const isLocal =
    window.location.protocol === 'file:' ||
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1';
  const base = isLocal ? PUBLIC_GAME_URL : window.location.href;
  const url = new URL(base);
  url.search = `?room=${encodeURIComponent(roomCode)}`;
  url.hash = '';
  return url.toString();
}

function renderQRCode(containerEl, url) {
  if (!containerEl) return;
  containerEl.innerHTML = '';
  try {
    if (typeof window.qrcode === 'function') {
      const qr = window.qrcode(0, 'M');
      qr.addData(url);
      qr.make();
      const svgMarkup = qr.createSvgTag({ cellSize: 5, margin: 2, scalable: true });
      containerEl.innerHTML = svgMarkup;
      const svg = containerEl.querySelector('svg');
      if (svg) {
        svg.style.width = '100%';
        svg.style.height = '100%';
        svg.style.display = 'block';
      }
      return;
    }
  } catch {
    // Fallback below
  }
  const fallback = document.createElement('div');
  fallback.className = 'qr-fallback';
  fallback.textContent = url;
  containerEl.appendChild(fallback);
}

// Screen Wake Lock manager
let wakeLockSentinel = null;
let wakeLockDesired = false;

async function setWakeLockActive(active) {
  wakeLockDesired = Boolean(active);
  if (!('wakeLock' in navigator)) return;
  if (wakeLockDesired) {
    if (wakeLockSentinel) return;
    try {
      wakeLockSentinel = await navigator.wakeLock.request('screen');
      wakeLockSentinel.addEventListener('release', () => {
        wakeLockSentinel = null;
      });
    } catch {
      // Ignored if browser denies or battery saver active
    }
  } else if (wakeLockSentinel) {
    try {
      await wakeLockSentinel.release();
    } catch {
      // ignore
    }
    wakeLockSentinel = null;
  }
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && wakeLockDesired) {
    setWakeLockActive(true);
  }
});

Object.assign(FPP, {
  PUBLIC_GAME_URL,
  generateRoomCode,
  generateId,
  sanitizeName,
  normalizeText,
  levenshtein,
  evaluateGuess,
  buildWordHint,
  getInviteUrl,
  renderQRCode,
  setWakeLockActive
});
})();
