// 24 Paint Twists Catalog + 60fps Artist FX Overlay Engine (Beach Balls, Spotlight, Blind Draw, Reticles, Spinning Easel)
(() => {
const FPP = (window.FPP = window.FPP || {});
const { CANVAS_WIDTH, CANVAS_HEIGHT, PAPER_COLOR, PAINT_COLORS } = FPP;

const TWIST_LIST = [
  // --- Original 4 Twists ---
  {
    id: 'two_color',
    emoji: '🎨',
    label: '2-Color Mystery',
    badge: '🎨 2-Color Mystery (+50)',
    description: 'Only Charcoal Black + 1 mystery paint color unlocked!',
    bonusPoints: 50,
    tier: 'mild'
  },
  {
    id: 'disappearing_ink',
    emoji: '🌫️',
    label: 'Disappearing Ink',
    badge: '🌫️ Disappearing Ink (+50)',
    description: 'Paint fades away after ~5 seconds — draw fast!',
    bonusPoints: 50,
    tier: 'mild'
  },
  {
    id: 'stroke_limit',
    emoji: '☝️',
    label: '4-Stroke Limit',
    badge: '☝️ 4-Stroke Limit (+75)',
    description: 'Artist only gets 4 finger strokes (no fill bucket)!',
    bonusPoints: 75,
    tier: 'mild'
  },
  {
    id: 'all_play',
    emoji: '⚡',
    label: 'All-Play Blitz',
    badge: '⚡ All-Play Blitz (2× Pts)',
    description: 'BOTH teams race to guess at the same time for double points!',
    bonusPoints: 0,
    multiplier: 2,
    teamsOnly: true,
    tier: 'mild'
  },

  // --- 3 Custom Requested Twists ---
  {
    id: 'beach_balls',
    emoji: '🏖️',
    label: 'Beach Ball Avalanche',
    badge: '🏖️ Beach Ball Avalanche (+75)',
    description: 'Every new line drops a rolling beach ball! Shove them aside with your finger.',
    bonusPoints: 75,
    tier: 'wild'
  },
  {
    id: 'random_color',
    emoji: '🌈',
    label: 'Random Color Lines',
    badge: '🌈 Random Color Lines (+50)',
    description: 'Every new line switches to a different random paint color!',
    bonusPoints: 50,
    tier: 'mild'
  },
  {
    id: 'finger_offset',
    emoji: '🎯',
    label: 'Finger Offset',
    badge: '🎯 Finger Offset (+75)',
    description: 'Paint lands ~1.5cm up or ~1cm sideways from where your finger touches!',
    bonusPoints: 75,
    tier: 'wild'
  },

  // --- 17 Additional Mechanically Enforced Twists ---
  {
    id: 'mirror_x',
    emoji: '🪞',
    label: 'Mirror World',
    badge: '🪞 Mirror World (+75)',
    description: 'Left and right are flipped across the easel!',
    bonusPoints: 75,
    tier: 'wild'
  },
  {
    id: 'upside_down',
    emoji: '🙃',
    label: 'Upside-Down Easel',
    badge: '🙃 Upside-Down Easel (+75)',
    description: 'Everything you draw lands rotated 180° upside down!',
    bonusPoints: 75,
    tier: 'wild'
  },
  {
    id: 'kaleidoscope',
    emoji: '🦋',
    label: 'Kaleidoscope Twin',
    badge: '🦋 Kaleidoscope Twin (+50)',
    description: 'Every stroke paints a live mirror twin on the opposite side!',
    bonusPoints: 50,
    tier: 'mild'
  },
  {
    id: 'earthquake',
    emoji: '🫨',
    label: 'Earthquake Hand',
    badge: '🫨 Earthquake Hand (+75)',
    description: 'Seismic tremors jiggle your lines while you paint!',
    bonusPoints: 75,
    tier: 'wild'
  },
  {
    id: 'drunk_swirl',
    emoji: '🌀',
    label: 'Drunk Swirl',
    badge: '🌀 Drunk Swirl (+75)',
    description: 'Your paint tip spirals in dizzy loops around your finger!',
    bonusPoints: 75,
    tier: 'wild'
  },
  {
    id: 'jumbo_only',
    emoji: '📏',
    label: 'Jumbo Finger Only',
    badge: '📏 Jumbo Finger Only (+50)',
    description: 'Locked to the fattest Jumbo brush (no fill bucket)!',
    bonusPoints: 50,
    tier: 'mild'
  },
  {
    id: 'pinky_only',
    emoji: '🪡',
    label: 'Pinky Needle Only',
    badge: '🪡 Pinky Needle Only (+50)',
    description: 'Locked to the tiniest Pinky brush (no fill bucket)!',
    bonusPoints: 50,
    tier: 'mild'
  },
  {
    id: 'no_undo_eraser',
    emoji: '🚫',
    label: 'No Undo / No Eraser',
    badge: '🚫 No Undo / No Eraser (+50)',
    description: 'Undo, Eraser, and Clear are locked — live with every smudge!',
    bonusPoints: 50,
    tier: 'mild'
  },
  {
    id: 'invisible_ink',
    emoji: '👻',
    label: 'Invisible Ink',
    badge: '👻 Invisible Ink (+100)',
    description: 'Artist draws blind on hidden paper while guessers see everything!',
    bonusPoints: 100,
    multiplayerOnly: true,
    tier: 'wild'
  },
  {
    id: 'flashlight',
    emoji: '💡',
    label: 'Flashlight Mode',
    badge: '💡 Flashlight Mode (+75)',
    description: 'Lights out for the Artist — only a tiny spotlight follows your finger!',
    bonusPoints: 75,
    tier: 'wild'
  },
  {
    id: 'delayed_ink',
    emoji: '⏳',
    label: 'Delayed Ink',
    badge: '⏳ Delayed Ink (+75)',
    description: 'Paint appears 1.1 seconds after your finger moves!',
    bonusPoints: 75,
    tier: 'wild'
  },
  {
    id: 'straight_lines',
    emoji: '⚡',
    label: 'Straight Lines Only',
    badge: '⚡ Straight Lines Only (+75)',
    description: 'Zero curves! Drag and lift to snap crisp straight lines only.',
    bonusPoints: 75,
    tier: 'mild'
  },
  {
    id: 'dot_painting',
    emoji: '⚫',
    label: 'Dot Painting',
    badge: '⚫ Dot Painting (+75)',
    description: 'No continuous strokes — paint purely with polka dots!',
    bonusPoints: 75,
    tier: 'mild'
  },
  {
    id: 'wind_drift',
    emoji: '💨',
    label: 'Wind Drift',
    badge: '💨 Wind Drift (+75)',
    description: 'A gust blows your paint sideways the longer you hold each line!',
    bonusPoints: 75,
    tier: 'wild'
  },
  {
    id: 'random_size',
    emoji: '🎲',
    label: 'Random Brush Size',
    badge: '🎲 Random Brush Size (+50)',
    description: 'Every new line randomly picks Pinky, Index, Thumb, or Jumbo!',
    bonusPoints: 50,
    tier: 'mild'
  },
  {
    id: 'spinning_easel',
    emoji: '🌪️',
    label: 'Spinning Easel',
    badge: '🌪️ Spinning Easel (+100)',
    description: 'The Artist’s canvas continuously rotates while drawing!',
    bonusPoints: 100,
    tier: 'wild'
  },
  {
    id: 'hot_potato',
    emoji: '🧨',
    label: 'Hot Potato Brush',
    badge: '🧨 Hot Potato Brush (+75)',
    description: 'Each line snaps off after 0.6 seconds — frantic short dashes only!',
    bonusPoints: 75,
    tier: 'wild'
  }
];

const TWIST_CATALOG = {};
for (const t of TWIST_LIST) {
  TWIST_CATALOG[t.id] = t;
}

const ALL_TWIST_IDS = TWIST_LIST.map((t) => t.id);
const MILD_TWIST_IDS = TWIST_LIST.filter((t) => t.tier === 'mild').map((t) => t.id);
const WILD_TWIST_IDS = TWIST_LIST.filter((t) => t.tier === 'wild').map((t) => t.id);

const OFFSET_VECTORS = [
  { dx: 0, dy: -165, hint: '↑ 1.5cm UP' },
  { dx: -115, dy: 0, hint: '← 1cm LEFT' },
  { dx: 115, dy: 0, hint: '→ 1cm RIGHT' }
];

function sanitizeEnabledTwists(list) {
  if (!Array.isArray(list)) return [...ALL_TWIST_IDS];
  const valid = list.filter((id) => Boolean(TWIST_CATALOG[id]));
  return [...new Set(valid)];
}

/**
 * Instantiates a turn-ready twist object with turn-specific parameters (e.g. offset vector, wind direction, allowed colors).
 */
function instantiateTwist(twistId) {
  const def = TWIST_CATALOG[twistId];
  if (!def) return null;
  const twist = { ...def };

  if (twistId === 'two_color') {
    const nonBlack = PAINT_COLORS.filter((c) => c.id !== 'black');
    const partner = nonBlack[Math.floor(Math.random() * nonBlack.length)];
    twist.allowedColors = [PAINT_COLORS[0].hex, partner.hex];
    twist.partnerName = partner.name;
    twist.description = `Only Charcoal Black + ${partner.name} unlocked!`;
  } else if (twistId === 'finger_offset') {
    const vec = OFFSET_VECTORS[Math.floor(Math.random() * OFFSET_VECTORS.length)];
    twist.offsetVec = { dx: vec.dx, dy: vec.dy, hint: vec.hint };
    twist.badge = `🎯 Offset ${vec.hint} (+75)`;
    twist.description = `Paint lands ${vec.hint} from your finger!`;
  } else if (twistId === 'wind_drift') {
    const dir = Math.random() < 0.5 ? -1 : 1;
    twist.windDir = dir;
    twist.badge = dir > 0 ? '💨 Wind Drift → (+75)' : '💨 Wind Drift ← (+75)';
    twist.description = `Gust pushes your lines ${dir > 0 ? 'RIGHT →' : '← LEFT'} as you hold!`;
  } else if (twistId === 'spinning_easel') {
    twist.spinDir = Math.random() < 0.5 ? 1 : -1;
  }

  return twist;
}

/**
 * Selects a twist for the current turn/pair based on frequency, enabled twists, and game mode.
 */
function pickTwistForTurn({
  frequency = 'half',
  enabledTwists = ALL_TWIST_IDS,
  isSolo = false,
  isPassPlay = false,
  hasTwoTeams = true,
  turnNumber = 1,
  totalDrawings = 10,
  isFinalBlock = false
} = {}) {
  if (frequency === 'off') return null;
  const cleanEnabled = sanitizeEnabledTwists(enabledTwists).filter((id) => {
    const def = TWIST_CATALOG[id];
    if (!def) return false;
    if (def.teamsOnly && (isSolo || isPassPlay || !hasTwoTeams)) return false;
    if (def.multiplayerOnly && isPassPlay) return false;
    return true;
  });
  if (cleanEnabled.length === 0) return null;

  if (frequency === 'final') {
    if (!isFinalBlock) return null;
  } else if (frequency === 'half') {
    // Give turn 1 a clean warm-up in 50% mode unless it's a 1-drawing game
    if (turnNumber <= 1 && totalDrawings > 1 && !isFinalBlock) return null;
    if (!isFinalBlock && Math.random() > 0.55) return null;
  }
  // frequency === 'every' always picks a twist

  // Favor All-Play Blitz on the final pair when enabled in 2-team mode and not 'every' single turn
  if (isFinalBlock && !isSolo && hasTwoTeams && cleanEnabled.includes('all_play') && frequency !== 'every') {
    return instantiateTwist('all_play');
  }

  const nonFinalePool =
    !isFinalBlock && cleanEnabled.length > 1
      ? cleanEnabled.filter((id) => id !== 'all_play')
      : cleanEnabled;
  const pool = nonFinalePool.length > 0 ? nonFinalePool : cleanEnabled;
  const pickedId = pool[Math.floor(Math.random() * pool.length)];
  return instantiateTwist(pickedId);
}

// ============================================================
// ARTIST-ONLY 60FPS FX OVERLAY ENGINE
// ============================================================

const MAX_BEACH_BALLS = 22;
const BEACH_SLICE_COLORS = [
  '#E63946',
  '#FFFFFF',
  '#1D84E5',
  '#FFFFFF',
  '#FFB703',
  '#FFFFFF'
];

class TwistFxOverlay {
  constructor(canvasEl, surfaceEl) {
    this.canvas = canvasEl;
    this.ctx = canvasEl.getContext('2d');
    this.surfaceEl = surfaceEl;
    this.canvas.width = CANVAS_WIDTH;
    this.canvas.height = CANVAS_HEIGHT;

    this.twist = null;
    this.artistActive = false;
    this._raf = null;
    this._lastTs = 0;

    // Pointer tracking in logical 900x1200 coordinates
    this.pointer = { x: CANVAS_WIDTH / 2, y: CANVAS_HEIGHT / 2, vx: 0, vy: 0, down: false, ts: 0 };

    // Beach Ball Avalanche state
    this.balls = [];

    // Straight line preview
    this.previewLine = null; // { x1, y1, x2, y2, color, size }

    // Delayed ink ghost markers
    this.ghostMarks = []; // { x, y, color, size, expiresAt }

    // Hot potato active stroke start timestamp
    this.hotPotatoStart = 0;

    // Spinning easel state
    this.spinAngleRad = 0;
    this.spinScale = 1;

    // Wind visual streaks
    this.windStreaks = Array.from({ length: 14 }, () => ({
      x: Math.random() * CANVAS_WIDTH,
      y: Math.random() * CANVAS_HEIGHT,
      len: 70 + Math.random() * 110,
      speed: 420 + Math.random() * 340
    }));

    // Finger offset hint fade timer
    this.hintUntil = 0;
  }

  configure(twist, artistActive, { keepCurtain = false } = {}) {
    const prevId = this.twist?.id || null;
    const wasActive = this.artistActive;
    const nextId = twist?.id || null;
    const nextActive = Boolean(artistActive && twist);
    const holdStaticCurtain = Boolean(
      !nextActive && keepCurtain && (nextId === 'invisible_ink' || nextId === 'flashlight')
    );

    if (prevId !== nextId) {
      this.balls = [];
      this.previewLine = null;
      this.ghostMarks = [];
      this.hotPotatoStart = 0;
      this.spinAngleRad = 0;
      this.pointer = { x: CANVAS_WIDTH / 2, y: CANVAS_HEIGHT / 2, vx: 0, vy: 0, down: false, ts: 0 };
    }

    if (nextActive && nextId === 'finger_offset' && (!wasActive || prevId !== nextId)) {
      this.hintUntil = Date.now() + 3200;
    } else if (!nextActive || nextId !== 'finger_offset') {
      this.hintUntil = 0;
    }

    this.twist = twist || null;
    this.artistActive = nextActive;

    if (!this.artistActive || nextId !== 'spinning_easel') {
      this.spinAngleRad = 0;
      this.spinScale = 1;
      if (this.surfaceEl) {
        this.surfaceEl.style.transform = '';
      }
    } else {
      const parent = this.surfaceEl?.parentElement;
      const w = parent ? parent.clientWidth : 300;
      const h = parent ? parent.clientHeight : 400;
      const diag = Math.hypot(w, h) || 500;
      const safeFit = Math.min(w / diag, h / diag);
      this.spinScale = Math.max(0.52, Math.min(0.78, safeFit));
    }

    if (this.artistActive && this._needsOverlayLoop(nextId)) {
      // Only draw an immediate frame when starting (prevents 1-frame flash AND prevents extra physics step on 1s ROOM_STATE ticks)
      if (!this._raf) {
        this._stepAndRender(0.016, performance.now());
      }
      this._startLoop();
    } else if (holdStaticCurtain) {
      // Keep blind/flashlight curtain painted statically while Host pauses (prevents peek-cheating)
      this._stopLoop();
      this._renderStaticCurtain(nextId);
    } else {
      this._stopLoop();
      this.clear();
    }
  }

  _renderStaticCurtain(twistId) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    if (twistId === 'invisible_ink') {
      ctx.save();
      ctx.fillStyle = PAPER_COLOR;
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
      ctx.restore();
    } else if (twistId === 'flashlight') {
      ctx.save();
      ctx.fillStyle = 'rgba(20, 24, 32, 0.96)';
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
      ctx.restore();
    }
  }

  clearDelayedGhosts() {
    this.ghostMarks = [];
    if (this.twist?.id === 'delayed_ink') {
      this.clear();
    }
  }

  resetTurn() {
    this.twist = null;
    this.artistActive = false;
    this.balls = [];
    this.previewLine = null;
    this.ghostMarks = [];
    this.hotPotatoStart = 0;
    this.hintUntil = 0;
    this.spinAngleRad = 0;
    this.spinScale = 1;
    this.pointer = { x: CANVAS_WIDTH / 2, y: CANVAS_HEIGHT / 2, vx: 0, vy: 0, down: false, ts: 0 };
    if (this.surfaceEl) {
      this.surfaceEl.style.transform = '';
    }
    this._stopLoop();
    this.clear();
  }

  _needsOverlayLoop(twistId) {
    return (
      twistId === 'beach_balls' ||
      twistId === 'finger_offset' ||
      twistId === 'invisible_ink' ||
      twistId === 'flashlight' ||
      twistId === 'straight_lines' ||
      twistId === 'delayed_ink' ||
      twistId === 'wind_drift' ||
      twistId === 'spinning_easel' ||
      twistId === 'hot_potato'
    );
  }

  getSurfaceTransform() {
    if (this.artistActive && this.twist?.id === 'spinning_easel') {
      return { angleRad: this.spinAngleRad, scale: this.spinScale };
    }
    return { angleRad: 0, scale: 1 };
  }

  updatePointer(x, y, down) {
    const now = performance.now();
    const dt = Math.max(0.008, (now - (this.pointer.ts || now)) / 1000);
    if (down && this.pointer.down) {
      this.pointer.vx = Math.max(-2400, Math.min(2400, (x - this.pointer.x) / dt));
      this.pointer.vy = Math.max(-2400, Math.min(2400, (y - this.pointer.y) / dt));
    } else {
      this.pointer.vx = 0;
      this.pointer.vy = 0;
    }
    this.pointer.x = x;
    this.pointer.y = y;
    this.pointer.down = Boolean(down);
    this.pointer.ts = now;

    if (!down) {
      this.hotPotatoStart = 0;
    }

    // Immediate earthquake subtle visual shake while actively drawing
    if (this.artistActive && this.twist?.id === 'earthquake' && this.surfaceEl) {
      if (down) {
        const sx = (Math.random() - 0.5) * 6;
        const sy = (Math.random() - 0.5) * 6;
        this.surfaceEl.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px)`;
      } else {
        this.surfaceEl.style.transform = '';
      }
    }
  }

  onStrokeStart(rawPt) {
    if (!this.artistActive || !this.twist) return;
    if (this.twist.id === 'beach_balls') {
      this.spawnBeachBall();
    } else if (this.twist.id === 'hot_potato') {
      this.hotPotatoStart = performance.now();
    }
    if (rawPt) {
      this.updatePointer(rawPt.x, rawPt.y, true);
    }
  }

  onStrokeEnd() {
    this.previewLine = null;
    this.hotPotatoStart = 0;
    this.pointer.down = false;
    if (this.twist?.id === 'earthquake' && this.surfaceEl) {
      this.surfaceEl.style.transform = '';
    }
  }

  setPreviewLine(line) {
    this.previewLine = line;
  }

  addDelayedGhost(x, y, color, size, delayMs = 1100) {
    if (!this.artistActive) return;
    this.ghostMarks.push({ x, y, color, size, expiresAt: performance.now() + delayMs });
    if (this.ghostMarks.length > 260) {
      this.ghostMarks.splice(0, this.ghostMarks.length - 260);
    }
  }

  spawnBeachBall() {
    if (this.balls.length >= MAX_BEACH_BALLS) return;
    const r = 74 + Math.random() * 26; // Big chunky beach balls that genuinely block your view
    const x = r + 30 + Math.random() * (CANVAS_WIDTH - (r + 30) * 2);
    this.balls.push({
      x,
      y: -r * 0.6,
      vx: (Math.random() - 0.5) * 260,
      vy: 60 + Math.random() * 140,
      r,
      angle: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 4,
      colorShift: Math.floor(Math.random() * 6)
    });
  }

  clear() {
    this.ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  }

  _startLoop() {
    if (this._raf) return;
    this._lastTs = performance.now();
    const tick = (ts) => {
      if (!this.artistActive || !this.twist) {
        this._raf = null;
        this.clear();
        return;
      }
      const dt = Math.min(0.04, Math.max(0.004, (ts - this._lastTs) / 1000));
      this._lastTs = ts;
      this._stepAndRender(dt, ts);
      this._raf = requestAnimationFrame(tick);
    };
    this._raf = requestAnimationFrame(tick);
  }

  _stopLoop() {
    if (this._raf) {
      cancelAnimationFrame(this._raf);
      this._raf = null;
    }
  }

  _stepAndRender(dt, now) {
    const id = this.twist.id;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    if (id === 'beach_balls') {
      this._stepBeachBalls(dt);
      this._renderBeachBalls(ctx);
      return;
    }

    if (id === 'invisible_ink') {
      ctx.save();
      ctx.fillStyle = PAPER_COLOR;
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
      ctx.fillStyle = 'rgba(30, 34, 41, 0.14)';
      ctx.font = '700 44px Fredoka, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('👻 INVISIBLE INK', CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 - 20);
      ctx.font = '700 26px Nunito, sans-serif';
      ctx.fillText('Guessers CAN see your drawing!', CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 + 28);
      if (this.pointer.down) {
        ctx.strokeStyle = 'rgba(230, 57, 70, 0.55)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(this.pointer.x, this.pointer.y, 20, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    if (id === 'flashlight') {
      ctx.save();
      ctx.fillStyle = 'rgba(20, 24, 32, 0.95)';
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
      ctx.globalCompositeOperation = 'destination-out';
      const gx = this.pointer.x;
      const gy = this.pointer.y;
      const rad = 165;
      const grad = ctx.createRadialGradient(gx, gy, rad * 0.45, gx, gy, rad);
      grad.addColorStop(0, 'rgba(0,0,0,1)');
      grad.addColorStop(0.75, 'rgba(0,0,0,0.92)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(gx, gy, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    if (id === 'finger_offset') {
      const vec = this.twist.offsetVec || { dx: 0, dy: -165, hint: '↑ 1.5cm UP' };
      ctx.save();
      if (this.pointer.down) {
        const tx = Math.max(0, Math.min(CANVAS_WIDTH - 1, this.pointer.x + vec.dx));
        const ty = Math.max(0, Math.min(CANVAS_HEIGHT - 1, this.pointer.y + vec.dy));
        ctx.strokeStyle = 'rgba(30, 34, 41, 0.42)';
        ctx.lineWidth = 4;
        ctx.setLineDash([10, 8]);
        ctx.beginPath();
        ctx.moveTo(this.pointer.x, this.pointer.y);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.strokeStyle = 'rgba(230, 57, 70, 0.72)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(tx, ty, 16, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (Date.now() < this.hintUntil) {
        ctx.fillStyle = 'rgba(30, 34, 41, 0.78)';
        if (typeof ctx.roundRect === 'function') {
          ctx.beginPath();
          ctx.roundRect(CANVAS_WIDTH / 2 - 210, 26, 420, 58, 29);
          ctx.fill();
        } else {
          ctx.fillRect(CANVAS_WIDTH / 2 - 210, 26, 420, 58);
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '700 28px Fredoka, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`🎯 Paint Offset: ${vec.hint}`, CANVAS_WIDTH / 2, 65);
      }
      ctx.restore();
      return;
    }

    if (id === 'straight_lines' && this.previewLine) {
      const l = this.previewLine;
      ctx.save();
      ctx.strokeStyle = l.color;
      ctx.lineWidth = l.size;
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.65;
      ctx.setLineDash([18, 14]);
      ctx.beginPath();
      ctx.moveTo(l.x1, l.y1);
      ctx.lineTo(l.x2, l.y2);
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (id === 'delayed_ink') {
      this.ghostMarks = this.ghostMarks.filter((m) => m.expiresAt > now);
      if (this.ghostMarks.length > 0) {
        ctx.save();
        for (const m of this.ghostMarks) {
          ctx.fillStyle = m.color;
          ctx.globalAlpha = 0.22;
          ctx.beginPath();
          ctx.arc(m.x, m.y, Math.max(6, m.size * 0.4), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      return;
    }

    if (id === 'wind_drift') {
      const dir = this.twist.windDir || 1;
      ctx.save();
      ctx.strokeStyle = 'rgba(29, 132, 229, 0.22)';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      for (const s of this.windStreaks) {
        s.x += dir * s.speed * dt;
        if (dir > 0 && s.x - s.len > CANVAS_WIDTH) {
          s.x = -20;
          s.y = Math.random() * CANVAS_HEIGHT;
        } else if (dir < 0 && s.x + s.len < 0) {
          s.x = CANVAS_WIDTH + 20;
          s.y = Math.random() * CANVAS_HEIGHT;
        }
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(s.x - dir * s.len, s.y);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    if (id === 'spinning_easel') {
      const dir = this.twist.spinDir || 1;
      this.spinAngleRad = (this.spinAngleRad + dir * 0.62 * dt) % (Math.PI * 2);
      if (this.surfaceEl) {
        const deg = (this.spinAngleRad * 180) / Math.PI;
        this.surfaceEl.style.transform = `rotate(${deg.toFixed(2)}deg) scale(${this.spinScale})`;
      }
      return;
    }

    if (id === 'hot_potato' && this.hotPotatoStart > 0 && this.pointer.down) {
      const frac = Math.max(0, 1 - (now - this.hotPotatoStart) / 600);
      ctx.save();
      ctx.strokeStyle = frac < 0.35 ? '#E63946' : '#FFB703';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(this.pointer.x, this.pointer.y, 42, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
      ctx.stroke();
      ctx.restore();
    }
  }

  _stepBeachBalls(dt) {
    const balls = this.balls;
    const gravity = 1150;
    const pushRadius = 86;
    const maxSpeed = 1400;

    // Decay pointer swipe velocity when finger stops moving so holding in place doesn't explode velocity
    if (!this.pointer.down || performance.now() - (this.pointer.ts || 0) > 48) {
      this.pointer.vx = 0;
      this.pointer.vy = 0;
    } else {
      this.pointer.vx *= 0.82;
      this.pointer.vy *= 0.82;
    }

    for (const b of balls) {
      b.vy += gravity * dt;
      b.vx *= 0.994;
      b.vy *= 0.994;

      // Finger push interaction: shove beach balls out of your way!
      if (this.pointer.down) {
        const dx = b.x - this.pointer.x;
        const dy = b.y - this.pointer.y;
        const dist = Math.hypot(dx, dy) || 0.001;
        const reach = b.r + pushRadius;
        if (dist < reach) {
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = reach - dist;
          b.x += nx * overlap * 0.4;
          b.y += ny * overlap * 0.4;
          b.vx += (nx * (520 + overlap * 4.5) * 6 + this.pointer.vx * 5.5) * dt;
          b.vy += (ny * (520 + overlap * 4.5) * 6 + this.pointer.vy * 5.5) * dt;
        }
      }

      const spd = Math.hypot(b.vx, b.vy);
      if (spd > maxSpeed) {
        const k = maxSpeed / spd;
        b.vx *= k;
        b.vy *= k;
      }

      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.angle += (b.vx * dt) / Math.max(20, b.r);

      // Wall & floor bounce
      if (b.x - b.r < 0) {
        b.x = b.r;
        b.vx = Math.abs(b.vx) * 0.65;
      } else if (b.x + b.r > CANVAS_WIDTH) {
        b.x = CANVAS_WIDTH - b.r;
        b.vx = -Math.abs(b.vx) * 0.65;
      }

      if (b.y + b.r > CANVAS_HEIGHT) {
        b.y = CANVAS_HEIGHT - b.r;
        b.vy = -Math.abs(b.vy) * 0.56;
        b.vx *= 0.96;
        if (Math.abs(b.vy) < 28) b.vy = 0;
      }
      if (b.y - b.r < 0 && b.vy < 0) {
        b.y = b.r;
        b.vy = Math.abs(b.vy) * 0.5;
      }
    }

    // Ball-to-ball separation & bounce (2 solver iterations for tidy piling)
    for (let iter = 0; iter < 2; iter++) {
      for (let i = 0; i < balls.length; i++) {
        for (let j = i + 1; j < balls.length; j++) {
          const a = balls[i];
          const b = balls[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy) || 0.001;
          const minDist = a.r + b.r;
          if (dist < minDist) {
            const nx = dx / dist;
            const ny = dy / dist;
            const pen = (minDist - dist) * 0.5;
            a.x -= nx * pen;
            a.y -= ny * pen;
            b.x += nx * pen;
            b.y += ny * pen;

            const rvx = b.vx - a.vx;
            const rvy = b.vy - a.vy;
            const vn = rvx * nx + rvy * ny;
            if (vn < 0) {
              const imp = -vn * 0.72;
              a.vx -= nx * imp;
              a.vy -= ny * imp;
              b.vx += nx * imp;
              b.vy += ny * imp;
            }
          }
        }
      }
      // Re-clamp inside canvas bounds after separation so stacked balls never clip out of walls/floor
      for (const b of balls) {
        if (b.x - b.r < 0) b.x = b.r;
        else if (b.x + b.r > CANVAS_WIDTH) b.x = CANVAS_WIDTH - b.r;
        if (b.y + b.r > CANVAS_HEIGHT) b.y = CANVAS_HEIGHT - b.r;
      }
    }
  }

  _renderBeachBalls(ctx) {
    for (const b of this.balls) {
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.angle);

      // Soft drop shadow
      ctx.beginPath();
      ctx.arc(4, 6, b.r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(30, 34, 41, 0.18)';
      ctx.fill();

      // 6 classic beach ball panels
      const sliceAngle = (Math.PI * 2) / 6;
      for (let s = 0; s < 6; s++) {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, b.r, s * sliceAngle, (s + 1) * sliceAngle);
        ctx.closePath();
        ctx.fillStyle = BEACH_SLICE_COLORS[(s + b.colorShift) % 6];
        ctx.fill();
        ctx.strokeStyle = '#1E2229';
        ctx.lineWidth = 3;
        ctx.stroke();
      }

      // Center cap
      ctx.beginPath();
      ctx.arc(0, 0, b.r * 0.24, 0, Math.PI * 2);
      ctx.fillStyle = '#2A9D50';
      ctx.fill();
      ctx.strokeStyle = '#1E2229';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Outer ink rim
      ctx.beginPath();
      ctx.arc(0, 0, b.r, 0, Math.PI * 2);
      ctx.strokeStyle = '#1E2229';
      ctx.lineWidth = 4;
      ctx.stroke();

      // Glossy highlight (counter-rotated slightly looks shiny)
      ctx.beginPath();
      ctx.arc(-b.r * 0.3, -b.r * 0.3, b.r * 0.22, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
      ctx.fill();

      ctx.restore();
    }
  }
}

Object.assign(FPP, {
  TWIST_LIST,
  TWIST_CATALOG,
  CHAOS_TWISTS: TWIST_CATALOG,
  ALL_TWIST_IDS,
  MILD_TWIST_IDS,
  WILD_TWIST_IDS,
  sanitizeEnabledTwists,
  instantiateTwist,
  pickTwistForTurn,
  TwistFxOverlay
});
})();
