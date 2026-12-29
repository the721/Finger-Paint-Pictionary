// Deterministic 900x1200 Finger-Paint Canvas Engine
// 8 Paint Colors + Warm Art Paper Eraser + Non-Recursive Scanline Flood Fill
(() => {
const FPP = (window.FPP = window.FPP || {});

const CANVAS_WIDTH = 900;
const CANVAS_HEIGHT = 1200;
const PAPER_COLOR = '#FFFDF7';

const PAINT_COLORS = [
  { id: 'black', name: 'Charcoal Black', hex: '#1E2229' },
  { id: 'red', name: 'Cherry Red', hex: '#E63946' },
  { id: 'orange', name: 'Tangerine Orange', hex: '#FB8500' },
  { id: 'yellow', name: 'Sunshine Yellow', hex: '#FFB703' },
  { id: 'green', name: 'Grass Green', hex: '#2A9D50' },
  { id: 'blue', name: 'Sky Blue', hex: '#1D84E5' },
  { id: 'purple', name: 'Grape Purple', hex: '#8338EC' },
  { id: 'brown', name: 'Cocoa Brown', hex: '#9C5221' }
];

const BRUSH_SIZES = [
  { id: 'pinky', label: 'Pinky', size: 10 },
  { id: 'index', label: 'Index', size: 22 },
  { id: 'thumb', label: 'Thumb', size: 38 },
  { id: 'jumbo', label: 'Jumbo', size: 60 }
];

function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function clampX(val) {
  return Math.max(0, Math.min(CANVAS_WIDTH - 1, Math.round(val)));
}

function clampY(val) {
  return Math.max(0, Math.min(CANVAS_HEIGHT - 1, Math.round(val)));
}

/**
 * Fast non-recursive scanline flood fill on a 900x1200 canvas context.
 */
function floodFill(ctx, startX, startY, hexColor) {
  const sx = clampX(startX);
  const sy = clampY(startY);
  const [fillR, fillG, fillB] = hexToRgb(hexColor);

  const img = ctx.getImageData(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  const data = img.data;
  const startIdx = (sy * CANVAS_WIDTH + sx) * 4;
  const seedR = data[startIdx];
  const seedG = data[startIdx + 1];
  const seedB = data[startIdx + 2];

  // Guard against filling the same color (prevents wasted work / loops)
  if (Math.abs(seedR - fillR) + Math.abs(seedG - fillG) + Math.abs(seedB - fillB) < 15) {
    return false;
  }

  const tolerance = 90;
  const visited = new Uint8Array(CANVAS_WIDTH * CANVAS_HEIGHT);
  // Pre-allocated typed stack for (x, y) pairs
  const stack = new Int32Array(CANVAS_WIDTH * CANVAS_HEIGHT * 2);
  let sp = 0;
  stack[sp++] = sx;
  stack[sp++] = sy;

  const matchesSeed = (pixelIndex) => {
    if (visited[pixelIndex]) return false;
    const di = pixelIndex * 4;
    const diff =
      Math.abs(data[di] - seedR) +
      Math.abs(data[di + 1] - seedG) +
      Math.abs(data[di + 2] - seedB);
    return diff <= tolerance;
  };

  const paintPixel = (pixelIndex) => {
    visited[pixelIndex] = 1;
    const di = pixelIndex * 4;
    data[di] = fillR;
    data[di + 1] = fillG;
    data[di + 2] = fillB;
    data[di + 3] = 255;
  };

  while (sp > 0) {
    const y = stack[--sp];
    const x = stack[--sp];
    let lx = x;
    let rowOffset = y * CANVAS_WIDTH;

    if (!matchesSeed(rowOffset + lx)) continue;

    while (lx > 0 && matchesSeed(rowOffset + lx - 1)) {
      lx--;
    }

    let spanAbove = false;
    let spanBelow = false;

    for (let cx = lx; cx < CANVAS_WIDTH; cx++) {
      const idx = rowOffset + cx;
      if (!matchesSeed(idx)) break;
      paintPixel(idx);

      if (y > 0) {
        const upIdx = (y - 1) * CANVAS_WIDTH + cx;
        const upMatch = matchesSeed(upIdx);
        if (!spanAbove && upMatch) {
          stack[sp++] = cx;
          stack[sp++] = y - 1;
          spanAbove = true;
        } else if (spanAbove && !upMatch) {
          spanAbove = false;
        }
      }

      if (y < CANVAS_HEIGHT - 1) {
        const downIdx = (y + 1) * CANVAS_WIDTH + cx;
        const downMatch = matchesSeed(downIdx);
        if (!spanBelow && downMatch) {
          stack[sp++] = cx;
          stack[sp++] = y + 1;
          spanBelow = true;
        } else if (spanBelow && !downMatch) {
          spanBelow = false;
        }
      }
    }
  }

  ctx.putImageData(img, 0, 0);
  return true;
}

function drawStrokeAction(ctx, action, alpha = 1) {
  const pts = action.points;
  if (!pts || pts.length === 0) return;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const color = action.tool === 'eraser' ? PAPER_COLOR : action.color;
  const size = action.size || 22;

  if (pts.length === 1) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(pts[0].x, pts[0].y, size / 2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.strokeStyle = color;
    ctx.lineWidth = size;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length - 1; i++) {
      const midX = (pts[i].x + pts[i + 1].x) / 2;
      const midY = (pts[i].y + pts[i + 1].y) / 2;
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last.x, last.y);
    ctx.stroke();

    // Glossy wet-paint highlight for finger-paint tactile look
    if (action.tool !== 'eraser' && size >= 16) {
      const offset = -size * 0.13;
      ctx.globalAlpha = alpha * 0.14;
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = Math.max(3, size * 0.3);
      ctx.beginPath();
      ctx.moveTo(pts[0].x + offset, pts[0].y + offset);
      for (let i = 1; i < pts.length - 1; i++) {
        const midX = (pts[i].x + pts[i + 1].x) / 2 + offset;
        const midY = (pts[i].y + pts[i + 1].y) / 2 + offset;
        ctx.quadraticCurveTo(pts[i].x + offset, pts[i].y + offset, midX, midY);
      }
      ctx.lineTo(last.x + offset, last.y + offset);
      ctx.stroke();
    }
  }

  ctx.restore();
}

class FingerPaintCanvas {
  constructor(canvasEl, options = {}) {
    this.canvas = canvasEl;
    this.ctx = canvasEl.getContext('2d', { willReadFrequently: true });
    this.canvas.width = CANVAS_WIDTH;
    this.canvas.height = CANVAS_HEIGHT;

    this.onEmit = options.onEmit || (() => {});
    this.onStrokeStateChange = options.onStrokeStateChange || (() => {});
    this.onToolStateChange = options.onToolStateChange || (() => {});
    this.onFxPointer = options.onFxPointer || (() => {});
    this.onFxStrokeStart = options.onFxStrokeStart || (() => {});
    this.onFxStrokeEnd = options.onFxStrokeEnd || (() => {});
    this.onFxPreviewLine = options.onFxPreviewLine || (() => {});
    this.onFxDelayedGhost = options.onFxDelayedGhost || (() => {});
    this.onFxClearGhosts = options.onFxClearGhosts || (() => {});
    this.getSurfaceTransform = options.getSurfaceTransform || (() => ({ angleRad: 0, scale: 1 }));

    this.interactive = false;
    this.tool = 'brush'; // 'brush' | 'fill' | 'eraser'
    this.color = PAINT_COLORS[0].hex;
    this.brushSize = BRUSH_SIZES[1].size;

    // Paint twist constraints
    this.twist = null;
    this.disappearingInk = false;
    this.maxStrokes = null;
    this.allowedColors = null;
    this.disableUndoEraser = false;
    this.disableFill = false;
    this.lockedBrushSize = null;

    this.actions = [];
    this.activeStroke = null;
    this.activeTwinStroke = null;
    this.pendingPointBuffer = [];
    this.pendingTwinBuffer = [];
    this.activePointerId = null;
    this._flushTimer = null;
    this._hotPotatoTimer = null;
    this._delayTimers = new Set();
    this._fadeRaf = null;

    this._bindEvents();
    this.resetBlank();
  }

  _bindEvents() {
    this.canvas.addEventListener('pointerdown', (e) => this._handlePointerDown(e));
    this.canvas.addEventListener('pointermove', (e) => this._handlePointerMove(e));
    window.addEventListener('pointerup', (e) => this._handlePointerUp(e));
    window.addEventListener('pointercancel', (e) => this._handlePointerUp(e));
  }

  _clearTwistTimers() {
    if (this._hotPotatoTimer) {
      clearTimeout(this._hotPotatoTimer);
      this._hotPotatoTimer = null;
    }
    if (this._delayTimers.size > 0) {
      for (const t of this._delayTimers) clearTimeout(t);
      this._delayTimers.clear();
    }
  }

  _scheduleDelayed(fn, delayMs) {
    const id = setTimeout(() => {
      this._delayTimers.delete(id);
      fn();
    }, delayMs);
    this._delayTimers.add(id);
  }

  setInteractive(enabled) {
    this.interactive = Boolean(enabled);
    if (!this.interactive) {
      if (this.activeStroke) {
        this._finishLocalStroke();
      }
      this._clearTwistTimers();
      this.onFxPreviewLine(null);
      this.onFxStrokeEnd();
    }
  }

  setTool(tool) {
    if (tool === 'eraser' && this.disableUndoEraser) return;
    if (tool === 'fill' && this.disableFill) return;
    this.tool = tool;
  }

  setColor(hex) {
    this.color = hex;
    if (this.tool === 'eraser') {
      this.tool = 'brush';
    }
  }

  setBrushSize(size) {
    if (this.lockedBrushSize !== null) {
      this.brushSize = this.lockedBrushSize;
      return;
    }
    this.brushSize = size;
  }

  setTwistRules(rules = {}) {
    const twist = rules && rules.id ? rules : rules && rules.twist ? rules.twist : null;
    const prevId = this.twist?.id || null;
    const nextId = twist?.id || null;

    if (prevId !== nextId) {
      this._clearTwistTimers();
      this.onFxPreviewLine(null);
    }

    this.twist = twist;
    this.disappearingInk = Boolean(twist ? twist.id === 'disappearing_ink' : rules?.disappearingInk);
    this.maxStrokes = twist ? (twist.id === 'stroke_limit' ? 4 : null) : (rules?.maxStrokes ?? null);
    this.allowedColors = twist ? (twist.allowedColors || null) : (rules?.allowedColors || null);
    this.disableUndoEraser = Boolean(twist && twist.id === 'no_undo_eraser');
    this.lockedBrushSize =
      twist?.id === 'jumbo_only' ? 60 : twist?.id === 'pinky_only' ? 10 : null;
    this.disableFill = Boolean(
      this.maxStrokes !== null ||
      twist?.id === 'jumbo_only' ||
      twist?.id === 'pinky_only' ||
      twist?.id === 'straight_lines' ||
      twist?.id === 'dot_painting' ||
      twist?.id === 'delayed_ink'
    );

    if (this.allowedColors && !this.allowedColors.includes(this.color)) {
      this.color = this.allowedColors[0];
    }
    if (this.lockedBrushSize !== null) {
      this.brushSize = this.lockedBrushSize;
    }
    if (this.disableUndoEraser && this.tool === 'eraser') {
      this.tool = 'brush';
    }
    if (this.disableFill && this.tool === 'fill') {
      this.tool = 'brush';
    }

    if (this.disappearingInk) {
      this._startFadeLoop();
    } else {
      this._stopFadeLoop();
    }
    this.onStrokeStateChange(this.getStrokeStats());
  }

  getStrokeCountSinceClear() {
    let startIdx = 0;
    for (let i = this.actions.length - 1; i >= 0; i--) {
      if (this.actions[i].type === 'clear') {
        startIdx = i + 1;
        break;
      }
    }
    let count = 0;
    for (let i = startIdx; i < this.actions.length; i++) {
      if ((this.actions[i].type === 'stroke' && !this.actions[i].twinOf) || this.actions[i].type === 'fill') {
        count++;
      }
    }
    return count;
  }

  getStrokeStats() {
    const used = this.getStrokeCountSinceClear();
    return {
      actionCount: this.actions.length,
      usedStrokes: used,
      maxStrokes: this.maxStrokes,
      remainingStrokes: this.maxStrokes === null ? null : Math.max(0, this.maxStrokes - used)
    };
  }

  _clientToCanvas(e) {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return { x: 0, y: 0 };

    const tf = this.getSurfaceTransform();
    const angleRad = tf?.angleRad || 0;
    const scale = tf?.scale || 1;

    if (angleRad === 0 && scale === 1) {
      return {
        x: clampX(((e.clientX - rect.left) / rect.width) * CANVAS_WIDTH),
        y: clampY(((e.clientY - rect.top) / rect.height) * CANVAS_HEIGHT)
      };
    }

    // Exact inverse 2D rotation + scale around the canvas center for Spinning Easel
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const vx = e.clientX - cx;
    const vy = e.clientY - cy;
    const cos = Math.cos(angleRad);
    const sin = Math.sin(angleRad);
    const ux = vx * cos + vy * sin;
    const uy = -vx * sin + vy * cos;
    const baseW = (this.canvas.offsetWidth || rect.width) * scale;
    const baseH = (this.canvas.offsetHeight || rect.height) * scale;

    return {
      x: clampX((ux / Math.max(1, baseW) + 0.5) * CANVAS_WIDTH),
      y: clampY((uy / Math.max(1, baseH) + 0.5) * CANVAS_HEIGHT)
    };
  }

  _transformPoint(rawPt, meta = null) {
    let x = rawPt.x;
    let y = rawPt.y;
    const id = this.twist?.id;
    if (!id) return { x: clampX(x), y: clampY(y) };

    if (id === 'finger_offset') {
      const vec = this.twist.offsetVec || { dx: 0, dy: -165 };
      x += vec.dx;
      y += vec.dy;
    } else if (id === 'mirror_x') {
      x = CANVAS_WIDTH - 1 - x;
    } else if (id === 'upside_down') {
      x = CANVAS_WIDTH - 1 - x;
      y = CANVAS_HEIGHT - 1 - y;
    } else if (id === 'earthquake') {
      x += (Math.random() - 0.5) * 32;
      y += (Math.random() - 0.5) * 32;
    } else if (id === 'drunk_swirl') {
      const step = meta ? meta.stepCount : 0;
      const ang = step * 0.55;
      x += Math.cos(ang) * 36;
      y += Math.sin(ang) * 36;
    } else if (id === 'wind_drift') {
      const elapsedSec = meta ? (performance.now() - meta.startTs) / 1000 : 0;
      const dir = this.twist.windDir || 1;
      x += dir * elapsedSec * 155;
    }

    return { x: clampX(x), y: clampY(y) };
  }

  _canDrawMore() {
    if (this.maxStrokes === null) return true;
    return this.getStrokeCountSinceClear() < this.maxStrokes;
  }

  _applyStartOfStrokeRandomizers() {
    const id = this.twist?.id;
    let changed = false;
    if (id === 'random_color' && this.tool !== 'eraser') {
      const others = PAINT_COLORS.filter((c) => c.hex !== this.color);
      const pick = others[Math.floor(Math.random() * others.length)] || PAINT_COLORS[0];
      this.color = pick.hex;
      changed = true;
    }
    if (id === 'random_size') {
      const others = BRUSH_SIZES.filter((b) => b.size !== this.brushSize);
      const pick = others[Math.floor(Math.random() * others.length)] || BRUSH_SIZES[1];
      this.brushSize = pick.size;
      changed = true;
    }
    if (changed) {
      this.onToolStateChange();
    }
  }

  _stampSingleDot(pt, tool, color, size) {
    const dotStroke = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      type: 'stroke',
      tool,
      color,
      size,
      points: [pt],
      createdAt: Date.now()
    };
    this.actions.push(dotStroke);
    if (this.disappearingInk) {
      this.redraw();
    } else {
      drawStrokeAction(this.ctx, dotStroke, 1);
    }
    this.onEmit({
      op: 'stroke_start',
      stroke: {
        id: dotStroke.id,
        tool: dotStroke.tool,
        color: dotStroke.color,
        size: dotStroke.size,
        points: [pt],
        createdAt: dotStroke.createdAt
      }
    });
  }

  _handlePointerDown(e) {
    if (!this.interactive) return;
    if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
    if (this.activePointerId !== null) return;
    e.preventDefault();

    const rawPt = this._clientToCanvas(e);
    this.onFxPointer(rawPt, true);

    if (!this._canDrawMore()) {
      this.onStrokeStateChange({ ...this.getStrokeStats(), limitHit: true });
      return;
    }

    this._applyStartOfStrokeRandomizers();

    const meta = { startTs: performance.now(), stepCount: 0 };
    const pt = this._transformPoint(rawPt, meta);

    if (this.tool === 'fill') {
      if (this.disableFill) return;
      this.onFxStrokeStart(rawPt);
      const fillColor =
        this.allowedColors && !this.allowedColors.includes(this.color)
          ? this.allowedColors[0]
          : this.color;
      const action = {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        type: 'fill',
        x: pt.x,
        y: pt.y,
        color: fillColor,
        createdAt: Date.now()
      };
      const changed = floodFill(this.ctx, pt.x, pt.y, fillColor);
      if (changed) {
        this.actions.push(action);
        this.onEmit({ op: 'fill', action });
        this.onStrokeStateChange(this.getStrokeStats());
      }
      this.onFxStrokeEnd();
      return;
    }

    this.activePointerId = e.pointerId;
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    this.onFxStrokeStart(rawPt);

    const activeColor =
      this.tool === 'eraser'
        ? PAPER_COLOR
        : this.allowedColors && !this.allowedColors.includes(this.color)
        ? this.allowedColors[0]
        : this.color;
    const activeSize = this.lockedBrushSize !== null ? this.lockedBrushSize : this.brushSize;
    const twistId = this.twist?.id || null;

    // Straight Lines Only mode: preview rubber-band on fx-overlay, commit 2-point line on pointerup
    if (twistId === 'straight_lines') {
      this.activeStroke = {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        mode: 'straight',
        tool: this.tool,
        color: activeColor,
        size: activeSize,
        startPt: pt,
        endPt: pt,
        meta
      };
      this.onFxPreviewLine({ x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y, color: activeColor, size: activeSize });
      return;
    }

    // Dot Painting mode: stamp discrete polka dots along finger path
    if (twistId === 'dot_painting') {
      this.activeStroke = {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        mode: 'dots',
        tool: this.tool,
        color: activeColor,
        size: activeSize,
        lastDotPt: pt,
        meta
      };
      this._stampSingleDot(pt, this.tool, activeColor, activeSize);
      this.onStrokeStateChange(this.getStrokeStats());
      return;
    }

    // Delayed Ink mode: ghost feedback now, real paint + network emit 1.1s later
    if (twistId === 'delayed_ink') {
      const strokeId = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const toolCopy = this.tool;
      this.activeStroke = {
        id: strokeId,
        mode: 'delayed',
        tool: toolCopy,
        color: activeColor,
        size: activeSize,
        lastPt: pt,
        meta
      };
      this.pendingPointBuffer = [];
      this.onFxDelayedGhost(pt, activeColor, activeSize);

      this._scheduleDelayed(() => {
        const delayedStroke = {
          id: strokeId,
          type: 'stroke',
          tool: toolCopy,
          color: activeColor,
          size: activeSize,
          points: [pt],
          createdAt: Date.now()
        };
        this.actions.push(delayedStroke);
        drawStrokeAction(this.ctx, delayedStroke, 1);
        this.onEmit({
          op: 'stroke_start',
          stroke: {
            id: delayedStroke.id,
            tool: delayedStroke.tool,
            color: delayedStroke.color,
            size: delayedStroke.size,
            points: [pt],
            createdAt: delayedStroke.createdAt
          }
        });
        this.onStrokeStateChange(this.getStrokeStats());
      }, 1100);
      return;
    }

    const stroke = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      type: 'stroke',
      tool: this.tool,
      color: activeColor,
      size: activeSize,
      points: [pt],
      createdAt: Date.now(),
      _meta: meta
    };

    this.activeStroke = stroke;
    this.actions.push(stroke);
    this.pendingPointBuffer = [];
    this.activeTwinStroke = null;
    this.pendingTwinBuffer = [];

    if (this.disappearingInk) {
      this.redraw();
    } else {
      drawStrokeAction(this.ctx, stroke, 1);
    }

    this.onEmit({
      op: 'stroke_start',
      stroke: {
        id: stroke.id,
        tool: stroke.tool,
        color: stroke.color,
        size: stroke.size,
        points: [pt],
        createdAt: stroke.createdAt
      }
    });

    // Kaleidoscope Twin: paint + emit simultaneous mirrored stroke
    if (twistId === 'kaleidoscope') {
      const twinPt = { x: clampX(CANVAS_WIDTH - 1 - pt.x), y: pt.y };
      const twin = {
        id: `${stroke.id}_k`,
        twinOf: stroke.id,
        type: 'stroke',
        tool: stroke.tool,
        color: stroke.color,
        size: stroke.size,
        points: [twinPt],
        createdAt: stroke.createdAt
      };
      this.activeTwinStroke = twin;
      this.actions.push(twin);
      drawStrokeAction(this.ctx, twin, 1);
      this.onEmit({
        op: 'stroke_start',
        stroke: {
          id: twin.id,
          twinOf: stroke.id,
          tool: twin.tool,
          color: twin.color,
          size: twin.size,
          points: [twinPt],
          createdAt: twin.createdAt
        }
      });
    }

    // Hot Potato Brush: auto-cut active stroke after 600ms
    if (twistId === 'hot_potato') {
      if (this._hotPotatoTimer) clearTimeout(this._hotPotatoTimer);
      this._hotPotatoTimer = setTimeout(() => {
        this._hotPotatoTimer = null;
        if (this.activeStroke === stroke) {
          this._finishLocalStroke();
        }
      }, 600);
    }

    this.onStrokeStateChange(this.getStrokeStats());
  }

  _handlePointerMove(e) {
    if (!this.interactive) return;
    const rawPt = this._clientToCanvas(e);
    if (this.activeStroke && e.pointerId === this.activePointerId) {
      this.onFxPointer(rawPt, true);
    } else if (!this.activeStroke) {
      // Allow hover tracking on desktop/stylus for Flashlight preview without drawing
      this.onFxPointer(rawPt, false);
      return;
    }
    if (!this.activeStroke || e.pointerId !== this.activePointerId) return;
    e.preventDefault();

    const meta = this.activeStroke._meta || this.activeStroke.meta || { startTs: performance.now(), stepCount: 0 };
    meta.stepCount++;
    const pt = this._transformPoint(rawPt, meta);

    if (this.activeStroke.mode === 'straight') {
      this.activeStroke.endPt = pt;
      this.onFxPreviewLine({
        x1: this.activeStroke.startPt.x,
        y1: this.activeStroke.startPt.y,
        x2: pt.x,
        y2: pt.y,
        color: this.activeStroke.color,
        size: this.activeStroke.size
      });
      return;
    }

    if (this.activeStroke.mode === 'dots') {
      const prev = this.activeStroke.lastDotPt;
      const minGap = Math.max(38, this.activeStroke.size * 1.4);
      if (Math.hypot(pt.x - prev.x, pt.y - prev.y) >= minGap) {
        this.activeStroke.lastDotPt = pt;
        this._stampSingleDot(pt, this.activeStroke.tool, this.activeStroke.color, this.activeStroke.size);
      }
      return;
    }

    if (this.activeStroke.mode === 'delayed') {
      const prev = this.activeStroke.lastPt;
      if ((pt.x - prev.x) * (pt.x - prev.x) + (pt.y - prev.y) * (pt.y - prev.y) < 9) return;
      this.activeStroke.lastPt = pt;
      this.pendingPointBuffer.push(pt);
      this.onFxDelayedGhost(pt, this.activeStroke.color, this.activeStroke.size);
      if (!this._flushTimer) {
        this._flushTimer = setTimeout(() => this._flushStrokePoints(), 40);
      }
      return;
    }

    const pts = this.activeStroke.points;
    const prev = pts[pts.length - 1];
    const dx = pt.x - prev.x;
    const dy = pt.y - prev.y;
    if (dx * dx + dy * dy < 9) return; // Skip sub-3px jitter

    pts.push(pt);
    this.pendingPointBuffer.push(pt);

    if (this.activeTwinStroke) {
      const twinPt = { x: clampX(CANVAS_WIDTH - 1 - pt.x), y: pt.y };
      this.activeTwinStroke.points.push(twinPt);
      this.pendingTwinBuffer.push(twinPt);
    }

    if (this.disappearingInk) {
      this.redraw();
    } else {
      // Incremental segment draw for 60fps smoothness
      this._drawTailSegment(this.activeStroke);
      if (this.activeTwinStroke) {
        this._drawTailSegment(this.activeTwinStroke);
      }
    }

    if (!this._flushTimer) {
      this._flushTimer = setTimeout(() => this._flushStrokePoints(), 28);
    }
  }

  _drawTailSegment(stroke) {
    const pts = stroke.points;
    const len = pts.length;
    if (len < 2) return;

    this.ctx.save();
    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';
    this.ctx.strokeStyle = stroke.tool === 'eraser' ? PAPER_COLOR : stroke.color;
    this.ctx.lineWidth = stroke.size;
    this.ctx.beginPath();

    if (len === 2) {
      this.ctx.moveTo(pts[0].x, pts[0].y);
      this.ctx.lineTo(pts[1].x, pts[1].y);
    } else {
      const p0 = pts[len - 3];
      const p1 = pts[len - 2];
      const p2 = pts[len - 1];
      const m1x = (p0.x + p1.x) / 2;
      const m1y = (p0.y + p1.y) / 2;
      const m2x = (p1.x + p2.x) / 2;
      const m2y = (p1.y + p2.y) / 2;
      this.ctx.moveTo(m1x, m1y);
      this.ctx.quadraticCurveTo(p1.x, p1.y, m2x, m2y);
    }
    this.ctx.stroke();
    this.ctx.restore();
  }

  _flushStrokePoints() {
    this._flushTimer = null;
    if (!this.activeStroke) return;

    if (this.activeStroke.mode === 'delayed') {
      if (this.pendingPointBuffer.length === 0) return;
      const strokeId = this.activeStroke.id;
      const batch = this.pendingPointBuffer;
      this.pendingPointBuffer = [];
      this._scheduleDelayed(() => {
        const target = this._findStroke(strokeId);
        if (!target) return;
        for (const pt of batch) {
          target.points.push(pt);
          this._drawTailSegment(target);
        }
        this.onEmit({ op: 'stroke_points', id: strokeId, points: batch });
      }, 1100);
      return;
    }

    if (this.pendingPointBuffer.length > 0) {
      const batch = this.pendingPointBuffer;
      this.pendingPointBuffer = [];
      this.onEmit({
        op: 'stroke_points',
        id: this.activeStroke.id,
        points: batch
      });
    }

    if (this.activeTwinStroke && this.pendingTwinBuffer.length > 0) {
      const twinBatch = this.pendingTwinBuffer;
      this.pendingTwinBuffer = [];
      this.onEmit({
        op: 'stroke_points',
        id: this.activeTwinStroke.id,
        points: twinBatch
      });
    }
  }

  _handlePointerUp(e) {
    if (!this.activeStroke) return;
    if (e.pointerId !== undefined && this.activePointerId !== null && e.pointerId !== this.activePointerId) {
      return;
    }
    this._finishLocalStroke();
  }

  _finishLocalStroke() {
    if (this._flushTimer) {
      clearTimeout(this._flushTimer);
      this._flushTimer = null;
    }
    if (this._hotPotatoTimer) {
      clearTimeout(this._hotPotatoTimer);
      this._hotPotatoTimer = null;
    }
    this._flushStrokePoints();
    const finished = this.activeStroke;
    const finishedTwin = this.activeTwinStroke;
    this.activeStroke = null;
    this.activeTwinStroke = null;
    this.activePointerId = null;
    this.onFxStrokeEnd();

    if (finished) {
      if (finished.mode === 'straight') {
        this.onFxPreviewLine(null);
        const same =
          finished.startPt.x === finished.endPt.x && finished.startPt.y === finished.endPt.y;
        const pts = same ? [finished.startPt] : [finished.startPt, finished.endPt];
        const committed = {
          id: finished.id,
          type: 'stroke',
          tool: finished.tool,
          color: finished.color,
          size: finished.size,
          points: pts,
          createdAt: Date.now()
        };
        this.actions.push(committed);
        drawStrokeAction(this.ctx, committed, 1);
        this.onEmit({
          op: 'stroke_start',
          stroke: {
            id: committed.id,
            tool: committed.tool,
            color: committed.color,
            size: committed.size,
            points: pts,
            createdAt: committed.createdAt
          }
        });
        this.onEmit({ op: 'stroke_end', id: committed.id });
      } else if (finished.mode === 'dots') {
        // Dots were already emitted individually on down/move
      } else if (finished.mode === 'delayed') {
        const strokeId = finished.id;
        this._scheduleDelayed(() => {
          this.redraw();
          this.onEmit({ op: 'stroke_end', id: strokeId });
        }, 1100);
      } else {
        if (!this.disappearingInk) {
          // Redraw cleanly with glossy finger-paint highlight
          this.redraw();
        }
        this.onEmit({ op: 'stroke_end', id: finished.id });
        if (finishedTwin) {
          this.onEmit({ op: 'stroke_end', id: finishedTwin.id });
        }
      }
    }
    this.onStrokeStateChange(this.getStrokeStats());
  }

  undoLocal() {
    if (!this.interactive || this.disableUndoEraser) return false;
    if (this.activeStroke) this._finishLocalStroke();
    // If Delayed Ink has in-flight strokes queued, cancel them cleanly instead of popping older work
    if (this._delayTimers.size > 0) {
      this._clearTwistTimers();
      this.onFxClearGhosts();
      return true;
    }
    if (this.actions.length === 0) return false;
    const popped = this.actions.pop();
    this.onEmit({ op: 'undo' });
    if (popped && popped.twinOf && this.actions.length > 0 && this.actions[this.actions.length - 1].id === popped.twinOf) {
      this.actions.pop();
      this.onEmit({ op: 'undo' });
    }
    this.redraw();
    this.onStrokeStateChange(this.getStrokeStats());
    return true;
  }

  clearLocal() {
    if (!this.interactive || this.disableUndoEraser) return false;
    if (this.activeStroke) this._finishLocalStroke();
    const hadDelayed = this._delayTimers.size > 0;
    this._clearTwistTimers();
    this.onFxClearGhosts();
    // Skip redundant clear if canvas is already freshly cleared and nothing was pending
    if (!hadDelayed && (this.actions.length === 0 || this.actions[this.actions.length - 1].type === 'clear')) {
      return false;
    }
    const action = {
      id: `${Date.now()}_clr`,
      type: 'clear',
      createdAt: Date.now()
    };
    this.actions.push(action);
    this._fillPaper();
    this.onEmit({ op: 'clear', action });
    this.onStrokeStateChange(this.getStrokeStats());
    return true;
  }

  resetBlank() {
    if (this._flushTimer) {
      clearTimeout(this._flushTimer);
      this._flushTimer = null;
    }
    this._clearTwistTimers();
    this.activeStroke = null;
    this.activeTwinStroke = null;
    this.activePointerId = null;
    this.pendingPointBuffer = [];
    this.pendingTwinBuffer = [];
    this.actions = [];
    this.onFxPreviewLine(null);
    this.onFxStrokeEnd();
    this._fillPaper();
    this.onStrokeStateChange(this.getStrokeStats());
  }

  _fillPaper() {
    this.ctx.save();
    this.ctx.fillStyle = PAPER_COLOR;
    this.ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    this.ctx.restore();
  }

  redraw() {
    this._fillPaper();
    let startIdx = 0;
    for (let i = this.actions.length - 1; i >= 0; i--) {
      if (this.actions[i].type === 'clear') {
        startIdx = i + 1;
        break;
      }
    }

    const now = Date.now();
    for (let i = startIdx; i < this.actions.length; i++) {
      const action = this.actions[i];
      let alpha = 1;
      if (this.disappearingInk && action.createdAt) {
        const age = now - action.createdAt;
        if (age > 6500) {
          continue;
        } else if (age > 4500) {
          alpha = Math.max(0, 1 - (age - 4500) / 2000);
        }
      }
      if (action.type === 'fill') {
        floodFill(this.ctx, action.x, action.y, action.color);
      } else if (action.type === 'stroke') {
        drawStrokeAction(this.ctx, action, alpha);
      }
    }
  }

  applyRemoteOp(msg) {
    if (!msg || !msg.op) return;
    switch (msg.op) {
      case 'reset':
        this.resetBlank();
        break;
      case 'sync':
        this.actions = Array.isArray(msg.actions) ? JSON.parse(JSON.stringify(msg.actions)) : [];
        this.redraw();
        this.onStrokeStateChange(this.getStrokeStats());
        break;
      case 'stroke_start': {
        const s = { ...msg.stroke, type: 'stroke', createdAt: msg.stroke.createdAt || Date.now() };
        this.actions.push(s);
        if (this.disappearingInk) {
          this.redraw();
        } else {
          drawStrokeAction(this.ctx, s, 1);
        }
        break;
      }
      case 'stroke_points': {
        const target = this._findStroke(msg.id);
        if (!target) break;
        for (const pt of msg.points) {
          target.points.push(pt);
          if (!this.disappearingInk) {
            this._drawTailSegment(target);
          }
        }
        if (this.disappearingInk) this.redraw();
        break;
      }
      case 'stroke_end':
        if (!this.disappearingInk) this.redraw();
        break;
      case 'fill':
        if (msg.action) {
          this.actions.push({ ...msg.action, createdAt: msg.action.createdAt || Date.now() });
          floodFill(this.ctx, msg.action.x, msg.action.y, msg.action.color);
        }
        break;
      case 'undo':
        if (this.actions.length > 0) {
          this.actions.pop();
          this.redraw();
        }
        break;
      case 'clear':
        this.actions.push(msg.action || { id: `${Date.now()}_clr`, type: 'clear', createdAt: Date.now() });
        this._fillPaper();
        break;
    }
  }

  _findStroke(id) {
    for (let i = this.actions.length - 1; i >= 0; i--) {
      if (this.actions[i].id === id) return this.actions[i];
    }
    return null;
  }

  _startFadeLoop() {
    if (this._fadeRaf) return;
    let lastDraw = 0;
    const tick = (ts) => {
      if (!this.disappearingInk) {
        this._fadeRaf = null;
        return;
      }
      if (ts - lastDraw > 120) {
        lastDraw = ts;
        const now = Date.now();
        const hasFading = this.actions.some(
          (a) => a.type === 'stroke' && a.createdAt && now - a.createdAt > 4400 && now - a.createdAt < 6800
        );
        if (hasFading) {
          this.redraw();
        }
      }
      this._fadeRaf = requestAnimationFrame(tick);
    };
    this._fadeRaf = requestAnimationFrame(tick);
  }

  _stopFadeLoop() {
    if (this._fadeRaf) {
      cancelAnimationFrame(this._fadeRaf);
      this._fadeRaf = null;
    }
  }

  /**
   * Captures a compact 3:4 JPEG data URL (default 360x480) for fast gallery sync over WebRTC & relays.
   */
  exportThumbnail(maxWidth = 360) {
    // Render cleanly without disappearing-ink fade so gallery preserves the artwork
    const w = maxWidth;
    const h = Math.round(maxWidth * (CANVAS_HEIGHT / CANVAS_WIDTH));
    const temp = document.createElement('canvas');
    temp.width = w;
    temp.height = h;
    const tctx = temp.getContext('2d');

    if (this.disappearingInk) {
      const prevDisappearing = this.disappearingInk;
      this.disappearingInk = false;
      this.redraw();
      tctx.drawImage(this.canvas, 0, 0, w, h);
      this.disappearingInk = prevDisappearing;
      this.redraw();
    } else {
      tctx.drawImage(this.canvas, 0, 0, w, h);
    }

    return temp.toDataURL('image/jpeg', 0.82);
  }
}

Object.assign(FPP, {
  CANVAS_WIDTH,
  CANVAS_HEIGHT,
  PAPER_COLOR,
  PAINT_COLORS,
  BRUSH_SIZES,
  floodFill,
  drawStrokeAction,
  FingerPaintCanvas
});
})();
