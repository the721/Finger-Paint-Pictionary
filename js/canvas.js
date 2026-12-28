// Deterministic 900x1200 Finger-Paint Canvas Engine
// Strictly 6 Paint Colors + Warm Art Paper Eraser + Non-Recursive Scanline Flood Fill
(() => {
const FPP = (window.FPP = window.FPP || {});

const CANVAS_WIDTH = 900;
const CANVAS_HEIGHT = 1200;
const PAPER_COLOR = '#FFFDF7';

const PAINT_COLORS = [
  { id: 'black', name: 'Charcoal Black', hex: '#1E2229' },
  { id: 'red', name: 'Cherry Red', hex: '#E63946' },
  { id: 'yellow', name: 'Sunshine Yellow', hex: '#FFB703' },
  { id: 'green', name: 'Grass Green', hex: '#2A9D50' },
  { id: 'blue', name: 'Sky Blue', hex: '#1D84E5' },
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

    this.interactive = false;
    this.tool = 'brush'; // 'brush' | 'fill' | 'eraser'
    this.color = PAINT_COLORS[0].hex;
    this.brushSize = BRUSH_SIZES[1].size;

    // Chaos twist constraints
    this.disappearingInk = false;
    this.maxStrokes = null;
    this.allowedColors = null;

    this.actions = [];
    this.activeStroke = null;
    this.pendingPointBuffer = [];
    this.activePointerId = null;
    this._flushTimer = null;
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

  setInteractive(enabled) {
    this.interactive = Boolean(enabled);
    if (!this.interactive && this.activeStroke) {
      this._finishLocalStroke();
    }
  }

  setTool(tool) {
    this.tool = tool;
  }

  setColor(hex) {
    this.color = hex;
    if (this.tool === 'eraser') {
      this.tool = 'brush';
    }
  }

  setBrushSize(size) {
    this.brushSize = size;
  }

  setTwistRules({ disappearingInk = false, maxStrokes = null, allowedColors = null } = {}) {
    this.disappearingInk = Boolean(disappearingInk);
    this.maxStrokes = maxStrokes;
    this.allowedColors = allowedColors;

    if (this.allowedColors && !this.allowedColors.includes(this.color)) {
      this.color = this.allowedColors[0];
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
      if (this.actions[i].type === 'stroke' || this.actions[i].type === 'fill') {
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
    return {
      x: clampX(((e.clientX - rect.left) / rect.width) * CANVAS_WIDTH),
      y: clampY(((e.clientY - rect.top) / rect.height) * CANVAS_HEIGHT)
    };
  }

  _canDrawMore() {
    if (this.maxStrokes === null) return true;
    return this.getStrokeCountSinceClear() < this.maxStrokes;
  }

  _handlePointerDown(e) {
    if (!this.interactive) return;
    if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
    if (this.activePointerId !== null) return;
    e.preventDefault();

    const pt = this._clientToCanvas(e);
    if (!this._canDrawMore()) {
      this.onStrokeStateChange({ ...this.getStrokeStats(), limitHit: true });
      return;
    }

    if (this.tool === 'fill') {
      if (this.maxStrokes !== null) return; // Fill disabled in 4-stroke limit twist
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
      return;
    }

    this.activePointerId = e.pointerId;
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    const activeColor =
      this.tool === 'eraser'
        ? PAPER_COLOR
        : this.allowedColors && !this.allowedColors.includes(this.color)
        ? this.allowedColors[0]
        : this.color;

    const stroke = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      type: 'stroke',
      tool: this.tool,
      color: activeColor,
      size: this.brushSize,
      points: [pt],
      createdAt: Date.now()
    };

    this.activeStroke = stroke;
    this.actions.push(stroke);
    this.pendingPointBuffer = [];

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
    this.onStrokeStateChange(this.getStrokeStats());
  }

  _handlePointerMove(e) {
    if (!this.interactive || !this.activeStroke) return;
    if (e.pointerId !== this.activePointerId) return;
    e.preventDefault();

    const pt = this._clientToCanvas(e);
    const pts = this.activeStroke.points;
    const prev = pts[pts.length - 1];
    const dx = pt.x - prev.x;
    const dy = pt.y - prev.y;
    if (dx * dx + dy * dy < 9) return; // Skip sub-3px jitter

    pts.push(pt);
    this.pendingPointBuffer.push(pt);

    if (this.disappearingInk) {
      this.redraw();
    } else {
      // Incremental segment draw for 60fps smoothness
      this._drawTailSegment(this.activeStroke);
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
    if (!this.activeStroke || this.pendingPointBuffer.length === 0) return;
    const batch = this.pendingPointBuffer;
    this.pendingPointBuffer = [];
    this.onEmit({
      op: 'stroke_points',
      id: this.activeStroke.id,
      points: batch
    });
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
    this._flushStrokePoints();
    const finished = this.activeStroke;
    this.activeStroke = null;
    this.activePointerId = null;

    if (finished) {
      if (!this.disappearingInk) {
        // Redraw cleanly with glossy finger-paint highlight
        this.redraw();
      }
      this.onEmit({ op: 'stroke_end', id: finished.id });
    }
    this.onStrokeStateChange(this.getStrokeStats());
  }

  undoLocal() {
    if (!this.interactive || this.actions.length === 0) return false;
    if (this.activeStroke) this._finishLocalStroke();
    this.actions.pop();
    this.redraw();
    this.onEmit({ op: 'undo' });
    this.onStrokeStateChange(this.getStrokeStats());
    return true;
  }

  clearLocal() {
    if (!this.interactive) return false;
    if (this.activeStroke) this._finishLocalStroke();
    // Skip redundant clear if canvas is already freshly cleared
    if (this.actions.length === 0 || this.actions[this.actions.length - 1].type === 'clear') {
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
    this.activeStroke = null;
    this.activePointerId = null;
    this.pendingPointBuffer = [];
    this.actions = [];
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
