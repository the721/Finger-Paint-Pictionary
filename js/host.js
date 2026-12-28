// Authoritative Host Game Engine for Multi-Phone + iPad Spectator Mode
// Host player connects via LocalLoopbackClient using the exact same filtered state as guests.
(() => {
const FPP = (window.FPP = window.FPP || {});
const { WordDeck, PAINT_COLORS, FingerPaintCanvas, evaluateGuess, buildWordHint, sanitizeName } = FPP;

const TEAM_INFO = {
  red: { id: 'red', name: 'Crimson Brushes', emoji: '🔴' },
  blue: { id: 'blue', name: 'Cobalt Splash', emoji: '🔵' }
};

const CHAOS_TWISTS = {
  two_color: {
    id: 'two_color',
    label: '2-Color Mystery',
    badge: '🎨 2-Color Mystery (+50)',
    description: 'Only Charcoal Black + 1 mystery color unlocked!',
    bonusPoints: 50
  },
  disappearing_ink: {
    id: 'disappearing_ink',
    label: 'Disappearing Ink',
    badge: '🌫️ Disappearing Ink (+50)',
    description: 'Paint fades away after ~5 seconds!',
    bonusPoints: 50
  },
  stroke_limit: {
    id: 'stroke_limit',
    label: '4-Stroke Limit',
    badge: '☝️ 4-Stroke Limit (+75)',
    description: 'Artist only gets 4 finger strokes (no fill bucket)!',
    bonusPoints: 75
  },
  all_play: {
    id: 'all_play',
    label: 'All-Play Finale',
    badge: '⚡ All-Play Blitz (2× Pts)',
    description: 'BOTH teams race to guess at the same time for double points!',
    bonusPoints: 0,
    multiplier: 2
  }
};

class HostEngine {
  constructor(network, hostPlayerId, hostName) {
    this.net = network;
    this.hostPlayerId = hostPlayerId;
    this.deck = new WordDeck();
    this.sessionSeenWords = new Set();

    // Offscreen authoritative canvas for Museum Gallery snapshots & late-joiner sync
    const offscreenEl = document.createElement('canvas');
    this.mirrorCanvas = new FingerPaintCanvas(offscreenEl);

    this.settings = {
      guessMode: 'typed', // 'typed' | 'verbal'
      turnSeconds: 60,
      rounds: 5,
      stealEnabled: true,
      chaosEnabled: true,
      letterHints: true,
      kidsOnly: false
    };

    this.phase = 'LOBBY'; // LOBBY | PICK_WORD | PAINTING | STEAL | TURN_REVEAL | GAME_OVER
    this.paused = false;

    this.players = new Map(); // playerId -> { id, name, team: 'red'|'blue', isHost, connected, connId, drawCount, pointsEarned, fastGuessCount }
    this.spectators = new Map(); // playerId -> { id, name, connId }
    this.connToClient = new Map(); // connId -> { id, role: 'player'|'spectator' }

    // Seed Host as an active player on Team Red
    this.players.set(hostPlayerId, {
      id: hostPlayerId,
      name: sanitizeName(hostName, 'Host'),
      team: 'red',
      isHost: true,
      connected: true,
      connId: 'local_host_client',
      lastSeen: Date.now(),
      drawCount: 0,
      pointsEarned: 0
    });
    this.connToClient.set('local_host_client', { id: hostPlayerId, role: 'player' });

    this.scores = { red: 0, blue: 0 };
    this.teamCursors = { red: 0, blue: 0 };
    this.round = 1;
    this.turnInRound = 0; // 0 = first team of round, 1 = second team of round
    this.roundTwist = null; // shared twist object for fairness across both turns of a round
    this.turnQueue = [];

    this.currentTurn = null;
    this.guessFeed = [];
    this.gallery = [];
    this._tickInterval = null;
    this._phaseEndTimeout = null;
    this._lastTickWholeSecond = null;
    this._presenceInterval = setInterval(() => this._sweepPresence(), 10000);
  }

  _touchClient(connId) {
    const info = this.connToClient.get(connId);
    if (!info) return;
    const now = Date.now();
    if (info.role === 'spectator') {
      const sp = this.spectators.get(info.id);
      if (sp) sp.lastSeen = now;
    } else {
      const p = this.players.get(info.id);
      if (p) {
        p.lastSeen = now;
        if (!p.connected) {
          p.connected = true;
          this.broadcastState();
        }
      }
    }
  }

  _sweepPresence() {
    const now = Date.now();
    let changed = false;
    for (const p of this.players.values()) {
      if (p.isHost || !p.connected) continue;
      const rtcUp = this.net.hasOpenRtc && p.connId ? this.net.hasOpenRtc(p.connId) : false;
      if (!rtcUp && now - (p.lastSeen || 0) > 30000) {
        p.connected = false;
        changed = true;
      }
    }
    for (const [sid, sp] of this.spectators.entries()) {
      const rtcUp = this.net.hasOpenRtc && sp.connId ? this.net.hasOpenRtc(sp.connId) : false;
      if (!rtcUp && now - (sp.lastSeen || 0) > 35000) {
        this.spectators.delete(sid);
        changed = true;
      }
    }
    if (changed) this.broadcastState();
  }

  handleMessage(connId, msg) {
    if (!msg || !msg.type) return;
    this._touchClient(connId);

    switch (msg.type) {
      case 'PING':
        break;
      case 'HELLO':
        this._handleHello(connId, msg);
        break;
      case 'SWITCH_TEAM':
        this._handleSwitchTeam(connId, msg.team);
        break;
      case 'UPDATE_SETTINGS':
        if (this._isHostConn(connId) && this.phase === 'LOBBY') {
          this.settings = { ...this.settings, ...msg.settings };
          this.broadcastState();
        }
        break;
      case 'AUTO_BALANCE':
        if (this._isHostConn(connId) && this.phase === 'LOBBY') {
          this._autoBalanceTeams();
          this.broadcastState();
        }
        break;
      case 'START_GAME':
        if (this._isHostConn(connId) && this.phase === 'LOBBY') {
          this.startGame();
        }
        break;
      case 'PICK_WORD':
        this._handlePickWord(connId, msg.index);
        break;
      case 'CANVAS_OP':
        this._handleCanvasOp(connId, msg.payload);
        break;
      case 'SUBMIT_GUESS':
        this._handleSubmitGuess(connId, msg.text);
        break;
      case 'VERBAL_OUTCOME':
        this._handleVerbalOutcome(connId, msg.outcome);
        break;
      case 'PLAY_AGAIN':
        if (this._isHostConn(connId) && this.phase === 'GAME_OVER') {
          this._resetToLobby();
        }
        break;
      // Host Quick Drawer actions
      case 'HOST_TOGGLE_PAUSE':
        if (this._isHostConn(connId)) this._togglePause();
        break;
      case 'HOST_SKIP_TURN':
        if (this._isHostConn(connId)) this._skipTurn();
        break;
      case 'HOST_ADJUST_SCORE':
        if (this._isHostConn(connId)) {
          const team = msg.team === 'blue' ? 'blue' : 'red';
          this.scores[team] = Math.max(0, this.scores[team] + (Number(msg.delta) || 0));
          this.broadcastState();
        }
        break;
      case 'HOST_SWAP_PLAYER_TEAM':
        if (this._isHostConn(connId)) {
          const p = this.players.get(msg.playerId);
          if (p) {
            p.team = p.team === 'red' ? 'blue' : 'red';
            this.broadcastState();
          }
        }
        break;
      case 'HOST_KICK_PLAYER':
        if (this._isHostConn(connId) && msg.playerId !== this.hostPlayerId) {
          this._kickPlayer(msg.playerId);
        }
        break;
      case 'HOST_END_GAME':
        if (this._isHostConn(connId)) {
          this._endGame();
        }
        break;
    }
  }

  handleDisconnect(connId) {
    const info = this.connToClient.get(connId);
    if (!info) return;
    const now = Date.now();
    if (info.role === 'spectator') {
      const sp = this.spectators.get(info.id);
      if (sp && now - (sp.lastSeen || 0) < 25000) return; // Still active via WSS Relay
      this.spectators.delete(info.id);
    } else {
      const p = this.players.get(info.id);
      if (p && now - (p.lastSeen || 0) < 25000) return; // Still active via WSS Relay
      if (p) {
        p.connected = false;
      }
    }
    this.broadcastState();
  }

  _isHostConn(connId) {
    const info = this.connToClient.get(connId);
    return info && info.id === this.hostPlayerId;
  }

  _handleHello(connId, msg) {
    const id = String(msg.playerId || `guest_${Date.now()}`);
    const role = msg.role === 'spectator' ? 'spectator' : 'player';
    const name = sanitizeName(msg.name, role === 'spectator' ? 'iPad Display' : 'Player');

    this.connToClient.set(connId, { id, role });

    if (role === 'spectator') {
      this.spectators.set(id, { id, name, connId, lastSeen: Date.now() });
      this.broadcastState();
      this._syncCanvasToConn(connId);
      if (this.phase === 'GAME_OVER') this._sendGalleryItemsToConn(connId);
      return;
    }

    const existing = this.players.get(id);
    if (existing) {
      existing.name = name;
      existing.connected = true;
      existing.connId = connId;
      existing.lastSeen = Date.now();
    } else {
      const redCount = this._teamMembers('red').length;
      const blueCount = this._teamMembers('blue').length;
      const preferred = msg.preferredTeam === 'red' || msg.preferredTeam === 'blue' ? msg.preferredTeam : null;
      const autoTeam = preferred || (redCount <= blueCount ? 'red' : 'blue');

      this.players.set(id, {
        id,
        name,
        team: autoTeam,
        isHost: id === this.hostPlayerId,
        connected: true,
        connId,
        lastSeen: Date.now(),
        drawCount: 0,
        pointsEarned: 0
      });
    }

    this.broadcastState();

    if (this.phase === 'GAME_OVER') {
      this._sendGalleryItemsToConn(connId);
    }

    // Catch up reconnect / mid-round join
    if (this.currentTurn) {
      this._syncCanvasToConn(connId);
      if (this.currentTurn.artistId === id) {
        if (this.phase === 'PICK_WORD') {
          this.net.sendTo(connId, { type: 'WORD_CHOICES', choices: this.currentTurn.choices });
        } else if (this.phase === 'PAINTING' || this.phase === 'STEAL') {
          this.net.sendTo(connId, { type: 'YOUR_SECRET_WORD', word: this.currentTurn.selected.word, points: this.currentTurn.selected.points });
        }
      }
    }
  }

  _syncCanvasToConn(connId) {
    this.net.sendTo(connId, {
      type: 'CANVAS_OP',
      payload: {
        op: 'sync',
        actions: this.mirrorCanvas.actions
      }
    });
  }

  _handleSwitchTeam(connId, targetTeam) {
    if (this.phase !== 'LOBBY') return;
    if (targetTeam !== 'red' && targetTeam !== 'blue') return;
    const info = this.connToClient.get(connId);
    if (!info || info.role !== 'player') return;
    const p = this.players.get(info.id);
    if (!p) return;
    p.team = targetTeam;
    this.broadcastState();
  }

  _autoBalanceTeams() {
    const all = [...this.players.values()];
    all.forEach((p, idx) => {
      p.team = idx % 2 === 0 ? 'red' : 'blue';
    });
  }

  _kickPlayer(playerId) {
    const p = this.players.get(playerId);
    if (!p) return;
    if (p.connId) {
      this.net.sendTo(p.connId, { type: 'KICKED' });
      this.connToClient.delete(p.connId);
    }
    this.players.delete(playerId);
    if (this.currentTurn && this.currentTurn.artistId === playerId && (this.phase === 'PICK_WORD' || this.phase === 'PAINTING')) {
      this._skipTurn();
    } else {
      this.broadcastState();
    }
  }

  _teamMembers(team) {
    return [...this.players.values()].filter((p) => p.team === team);
  }

  startGame() {
    this.scores = { red: 0, blue: 0 };
    this.teamCursors = { red: 0, blue: 0 };
    this.round = 1;
    this.turnInRound = 0;
    this.gallery = [];
    this.guessFeed = [];
    this.paused = false;
    for (const p of this.players.values()) {
      p.drawCount = 0;
      p.pointsEarned = 0;
    }
    this._startNextTurn();
  }

  _resetToLobby() {
    this._clearTimers();
    this.phase = 'LOBBY';
    this.currentTurn = null;
    this.guessFeed = [];
    this.mirrorCanvas.resetBlank();
    this.mirrorCanvas.setTwistRules({});
    this.net.broadcast({ type: 'CANVAS_OP', payload: { op: 'reset' } });
    this.broadcastState();
  }

  _pickRoundTwist() {
    if (!this.settings.chaosEnabled) return null;
    if (this.round === this.settings.rounds) {
      // Exciting All-Play Finale twist on the final round if both teams have players!
      if (this._teamMembers('red').length > 0 && this._teamMembers('blue').length > 0) {
        return { ...CHAOS_TWISTS.all_play };
      }
    }
    if (this.round < 2) return null;
    // Roughly 55% chance from Round 2 onward, identical for both teams in that round
    if (Math.random() > 0.55) return null;

    const pool = ['two_color', 'disappearing_ink', 'stroke_limit'];
    const pickKey = pool[Math.floor(Math.random() * pool.length)];
    const base = { ...CHAOS_TWISTS[pickKey] };
    if (pickKey === 'two_color') {
      const nonBlack = PAINT_COLORS.filter((c) => c.id !== 'black');
      const partner = nonBlack[Math.floor(Math.random() * nonBlack.length)];
      base.allowedColors = [PAINT_COLORS[0].hex, partner.hex];
      base.partnerName = partner.name;
    }
    return base;
  }

  _getActiveTeamsForMatch() {
    const hasRed = this._teamMembers('red').length > 0;
    const hasBlue = this._teamMembers('blue').length > 0;
    if (hasRed && hasBlue) return ['red', 'blue'];
    if (hasRed) return ['red'];
    if (hasBlue) return ['blue'];
    return ['red'];
  }

  _pickArtistForTeam(team) {
    const members = this._teamMembers(team).filter((p) => p.connected);
    const list = members.length > 0 ? members : this._teamMembers(team);
    if (list.length === 0) return null;
    const idx = this.teamCursors[team] % list.length;
    this.teamCursors[team] = (idx + 1) % list.length;
    return list[idx];
  }

  _startNextTurn() {
    this._clearTimers();
    const activeTeams = this._getActiveTeamsForMatch();

    if (this.turnInRound >= activeTeams.length) {
      this.round++;
      this.turnInRound = 0;
    }

    if (this.round > this.settings.rounds) {
      this._endGame();
      return;
    }

    if (this.turnInRound === 0) {
      this.roundTwist = this._pickRoundTwist();
    }

    const team = activeTeams[this.turnInRound];
    const artist = this._pickArtistForTeam(team);
    if (!artist) {
      this._endGame();
      return;
    }

    const choices = this.deck.drawChoices({
      kidsOnly: this.settings.kidsOnly,
      excludeSession: this.sessionSeenWords
    });

    const twist = this.roundTwist ? { ...this.roundTwist } : null;

    this.currentTurn = {
      team,
      artistId: artist.id,
      artistName: artist.name,
      choices,
      selected: null,
      twist,
      revealIndices: [],
      startedAt: null,
      secondsLeft: 8,
      totalSeconds: 8,
      stealTeam: team === 'red' ? 'blue' : 'red',
      winnerTeam: null,
      winnerName: null,
      pointsAwarded: 0,
      reason: ''
    };

    this.guessFeed = [];
    this.phase = 'PICK_WORD';
    this.paused = false;

    this.mirrorCanvas.resetBlank();
    this.mirrorCanvas.setTwistRules({
      disappearingInk: twist?.id === 'disappearing_ink',
      maxStrokes: twist?.id === 'stroke_limit' ? 4 : null,
      allowedColors: twist?.allowedColors || null
    });
    this.net.broadcast({ type: 'CANVAS_OP', payload: { op: 'reset' } });

    this.broadcastState();

    // Send secret choices ONLY to the Artist's connection
    if (artist.connId) {
      this.net.sendTo(artist.connId, { type: 'WORD_CHOICES', choices });
    }

    this._startCountdown(() => {
      // Auto-pick Medium (index 1) if artist didn't choose in 8s
      if (this.phase === 'PICK_WORD') {
        this._beginPaintingWithChoice(1);
      }
    });
  }

  _handlePickWord(connId, index) {
    if (this.phase !== 'PICK_WORD' || !this.currentTurn) return;
    const info = this.connToClient.get(connId);
    if (!info || info.id !== this.currentTurn.artistId) return;
    this._beginPaintingWithChoice(index);
  }

  _beginPaintingWithChoice(index) {
    if (!this.currentTurn) return;
    this._clearTimers();
    const safeIdx = Math.max(0, Math.min(this.currentTurn.choices.length - 1, Number(index) || 0));
    const chosen = this.currentTurn.choices[safeIdx];
    this.currentTurn.selected = chosen;
    this.deck.markUsed(chosen.word);

    this.phase = 'PAINTING';
    this.currentTurn.startedAt = Date.now();
    this.currentTurn.totalSeconds = this.settings.turnSeconds;
    this.currentTurn.secondsLeft = this.settings.turnSeconds;
    this.currentTurn.revealIndices = [];

    const artist = this.players.get(this.currentTurn.artistId);
    if (artist) {
      artist.drawCount++;
      if (artist.connId) {
        this.net.sendTo(artist.connId, {
          type: 'YOUR_SECRET_WORD',
          word: chosen.word,
          points: chosen.points
        });
      }
    }

    this.broadcastState();
    this._startCountdown(() => this._onPaintingTimerExpired());
  }

  _startCountdown(onExpire) {
    this._clearTimers();
    this._lastTickWholeSecond = Math.ceil(this.currentTurn.secondsLeft);

    this._tickInterval = setInterval(() => {
      if (this.paused || !this.currentTurn) return;
      this.currentTurn.secondsLeft = Math.max(0, this.currentTurn.secondsLeft - 0.25);

      // Progressive letter hints during PAINTING
      if (this.phase === 'PAINTING' && this.settings.letterHints && this.currentTurn.selected) {
        this._maybeRevealLetterHint();
      }

      const whole = Math.ceil(this.currentTurn.secondsLeft);
      if (whole !== this._lastTickWholeSecond) {
        this._lastTickWholeSecond = whole;
        this.broadcastState();
      }

      if (this.currentTurn.secondsLeft <= 0) {
        this._clearTimers();
        onExpire();
      }
    }, 250);
  }

  _maybeRevealLetterHint() {
    const word = this.currentTurn.selected.word;
    const letterPositions = [];
    for (let i = 0; i < word.length; i++) {
      if (/[a-zA-Z0-9]/.test(word[i])) letterPositions.push(i);
    }
    if (letterPositions.length < 4) return;

    const elapsedRatio = 1 - this.currentTurn.secondsLeft / this.currentTurn.totalSeconds;
    const maxReveals = Math.min(2, Math.floor(letterPositions.length / 3));
    let desiredCount = 0;
    if (elapsedRatio >= 0.72 && maxReveals >= 2) desiredCount = 2;
    else if (elapsedRatio >= 0.48 && maxReveals >= 1) desiredCount = 1;

    while (this.currentTurn.revealIndices.length < desiredCount) {
      const remaining = letterPositions.filter((idx) => !this.currentTurn.revealIndices.includes(idx));
      if (remaining.length === 0) break;
      const pick = remaining[Math.floor(Math.random() * remaining.length)];
      this.currentTurn.revealIndices.push(pick);
    }
  }

  _handleCanvasOp(connId, payload) {
    if (!this.currentTurn || (this.phase !== 'PAINTING' && this.phase !== 'STEAL')) return;
    const info = this.connToClient.get(connId);
    if (!info || info.id !== this.currentTurn.artistId) return;
    if (this.phase !== 'PAINTING') return; // Freeze canvas during Steal phase

    this.mirrorCanvas.applyRemoteOp(payload);
    this.net.broadcast({ type: 'CANVAS_OP', payload }, connId);
  }

  _handleSubmitGuess(connId, rawText) {
    if (!this.currentTurn || !this.currentTurn.selected) return;
    if (this.phase !== 'PAINTING' && this.phase !== 'STEAL') return;

    const info = this.connToClient.get(connId);
    if (!info || info.role !== 'player') return;
    const player = this.players.get(info.id);
    if (!player || player.id === this.currentTurn.artistId) return;

    const isAllPlay = this.currentTurn.twist?.id === 'all_play';
    if (this.phase === 'PAINTING' && !isAllPlay && player.team !== this.currentTurn.team) {
      return; // Opposing team waits for Steal unless All-Play
    }
    if (this.phase === 'STEAL' && player.team !== this.currentTurn.stealTeam) {
      return;
    }

    const clean = String(rawText || '').trim().slice(0, 48);
    if (!clean) return;

    const result = evaluateGuess(clean, this.currentTurn.selected.word);
    if (result === 'exact') {
      const basePts = this.currentTurn.selected.points;
      const twist = this.currentTurn.twist;
      let totalPts = basePts;
      if (this.phase === 'STEAL') {
        totalPts = Math.round(basePts * 0.5);
      } else {
        const speedBonus = Math.round((this.currentTurn.secondsLeft / Math.max(1, this.currentTurn.totalSeconds)) * 100);
        totalPts = basePts + speedBonus + (twist?.bonusPoints || 0);
        if (twist?.multiplier) totalPts *= twist.multiplier;
      }

      this._pushGuessFeed({
        playerId: player.id,
        name: player.name,
        team: player.team,
        text: '🎉 GOT IT!',
        status: 'exact'
      });

      this._finishTurnWin({
        winnerTeam: player.team,
        winnerName: player.name,
        points: totalPts,
        wasSteal: this.phase === 'STEAL'
      });
      return;
    }

    if (result === 'close') {
      this._pushGuessFeed({
        playerId: player.id,
        name: player.name,
        team: player.team,
        text: clean,
        status: 'close'
      });
      this.net.sendTo(connId, { type: 'GUESS_FEEDBACK', status: 'close', guess: clean });
      this.broadcastState();
      return;
    }

    this._pushGuessFeed({
      playerId: player.id,
      name: player.name,
      team: player.team,
      text: clean,
      status: 'miss'
    });
    this.broadcastState();
  }

  _handleVerbalOutcome(connId, outcome) {
    if (!this.currentTurn || !this.currentTurn.selected) return;
    const info = this.connToClient.get(connId);
    if (!info) return;
    const isArtistOrHost = info.id === this.currentTurn.artistId || info.id === this.hostPlayerId;
    if (!isArtistOrHost) return;

    if (outcome === 'got_it' && (this.phase === 'PAINTING' || this.phase === 'STEAL')) {
      const basePts = this.currentTurn.selected.points;
      const twist = this.currentTurn.twist;
      const winningTeam = this.phase === 'STEAL' ? this.currentTurn.stealTeam : this.currentTurn.team;
      let pts = basePts;
      if (this.phase === 'STEAL') {
        pts = Math.round(basePts * 0.5);
      } else {
        const speedBonus = Math.round((this.currentTurn.secondsLeft / Math.max(1, this.currentTurn.totalSeconds)) * 100);
        pts = basePts + speedBonus + (twist?.bonusPoints || 0);
        if (twist?.multiplier) pts *= twist.multiplier;
      }
      this._finishTurnWin({
        winnerTeam: winningTeam,
        winnerName: TEAM_INFO[winningTeam].name,
        points: pts,
        wasSteal: this.phase === 'STEAL'
      });
    } else if (outcome === 'pass' && this.phase === 'PAINTING') {
      this._onPaintingTimerExpired();
    } else if (outcome === 'pass' && this.phase === 'STEAL') {
      this._finishTurnMissed();
    }
  }

  _pushGuessFeed(entry) {
    this.guessFeed.push({ ...entry, ts: Date.now() });
    if (this.guessFeed.length > 24) {
      this.guessFeed.shift();
    }
  }

  _onPaintingTimerExpired() {
    if (!this.currentTurn) return;
    const isAllPlay = this.currentTurn.twist?.id === 'all_play';
    const stealMembers = this._teamMembers(this.currentTurn.stealTeam);

    if (this.settings.stealEnabled && !isAllPlay && stealMembers.length > 0) {
      this.phase = 'STEAL';
      this.currentTurn.totalSeconds = 15;
      this.currentTurn.secondsLeft = 15;
      this.broadcastState();
      this._startCountdown(() => this._finishTurnMissed());
    } else {
      this._finishTurnMissed();
    }
  }

  _finishTurnWin({ winnerTeam, winnerName, points, wasSteal }) {
    this._clearTimers();
    this.scores[winnerTeam] += points;
    const artist = this.players.get(this.currentTurn.artistId);
    if (artist) {
      artist.pointsEarned += points;
    }

    this.currentTurn.winnerTeam = winnerTeam;
    this.currentTurn.winnerName = winnerName;
    this.currentTurn.pointsAwarded = points;
    this.currentTurn.reason = wasSteal ? 'STEAL!' : 'GUESSED!';

    this._saveToGallery(winnerTeam, points, wasSteal ? '⚡ Stolen!' : `✅ ${winnerName}`);
    this._enterRevealPhase();
  }

  _finishTurnMissed() {
    this._clearTimers();
    this.currentTurn.winnerTeam = null;
    this.currentTurn.winnerName = null;
    this.currentTurn.pointsAwarded = 0;
    this.currentTurn.reason = 'TIME UP';

    this._saveToGallery(null, 0, '⏰ Unsolved');
    this._enterRevealPhase();
  }

  _saveToGallery(winnerTeam, points, badgeText) {
    const word = this.currentTurn.selected?.word || 'Mystery';
    const image = this.mirrorCanvas.exportThumbnail(360);
    this.gallery.push({
      round: this.round,
      team: this.currentTurn.team,
      artistName: this.currentTurn.artistName,
      word,
      category: this.currentTurn.selected?.category || '',
      winnerTeam,
      points,
      badgeText,
      image
    });
  }

  _enterRevealPhase() {
    this.phase = 'TURN_REVEAL';
    this.currentTurn.secondsLeft = 5;
    this.currentTurn.totalSeconds = 5;
    this.broadcastState();

    this._phaseEndTimeout = setTimeout(() => {
      this.turnInRound++;
      this._startNextTurn();
    }, 4800);
  }

  _togglePause() {
    if (this.phase !== 'PAINTING' && this.phase !== 'STEAL' && this.phase !== 'PICK_WORD') return;
    this.paused = !this.paused;
    this.broadcastState();
  }

  _skipTurn() {
    if (!this.currentTurn) return;
    this._clearTimers();
    if (this.currentTurn.selected) {
      this._finishTurnMissed();
    } else {
      this.turnInRound++;
      this._startNextTurn();
    }
  }

  _endGame() {
    this._clearTimers();
    this.phase = 'GAME_OVER';
    this.currentTurn = null;
    this.paused = false;
    this.broadcastState();
    this._broadcastGalleryItems();
  }

  _broadcastGalleryItems() {
    this.gallery.forEach((item, index) => {
      this.net.broadcast({ type: 'GALLERY_ITEM', index, item });
    });
  }

  _sendGalleryItemsToConn(connId) {
    this.gallery.forEach((item, index) => {
      this.net.sendTo(connId, { type: 'GALLERY_ITEM', index, item });
    });
  }

  _clearTimers() {
    if (this._tickInterval) {
      clearInterval(this._tickInterval);
      this._tickInterval = null;
    }
    if (this._phaseEndTimeout) {
      clearTimeout(this._phaseEndTimeout);
      this._phaseEndTimeout = null;
    }
  }

  buildPublicState() {
    const turn = this.currentTurn;
    let publicTurn = null;

    if (turn) {
      const revealWordNow = this.phase === 'TURN_REVEAL';
      const selected = turn.selected;
      publicTurn = {
        team: turn.team,
        artistId: turn.artistId,
        artistName: turn.artistName,
        stealTeam: turn.stealTeam,
        twist: turn.twist,
        secondsLeft: Math.ceil(turn.secondsLeft),
        totalSeconds: turn.totalSeconds,
        category: selected ? selected.category : null,
        points: selected ? selected.points : null,
        wordPattern: selected
          ? revealWordNow
            ? selected.word
            : buildWordHint(selected.word, turn.revealIndices)
          : '',
        wordLength: selected ? selected.word.replace(/\s+/g, '').length : 0,
        revealedWord: revealWordNow && selected ? selected.word : null,
        winnerTeam: turn.winnerTeam,
        winnerName: turn.winnerName,
        pointsAwarded: turn.pointsAwarded,
        reason: turn.reason
      };
    }

    return {
      type: 'ROOM_STATE',
      roomCode: this.net.roomCode,
      phase: this.phase,
      paused: this.paused,
      round: this.round,
      totalRounds: this.settings.rounds,
      settings: { ...this.settings },
      scores: { ...this.scores },
      players: [...this.players.values()].map((p) => ({
        id: p.id,
        name: p.name,
        team: p.team,
        isHost: p.isHost,
        connected: p.connected,
        drawCount: p.drawCount,
        pointsEarned: p.pointsEarned
      })),
      spectatorCount: this.spectators.size,
      turn: publicTurn,
      guessFeed: this.guessFeed.slice(-14),
      galleryCount: this.phase === 'GAME_OVER' ? this.gallery.length : 0,
      gallery: this.phase === 'GAME_OVER'
        ? this.gallery.map((g) => ({ ...g, image: '' }))
        : []
    };
  }

  broadcastState() {
    this.net.broadcast(this.buildPublicState());
  }

  destroy() {
    this._clearTimers();
    if (this._presenceInterval) {
      clearInterval(this._presenceInterval);
      this._presenceInterval = null;
    }
  }
}

Object.assign(FPP, {
  TEAM_INFO,
  CHAOS_TWISTS,
  HostEngine
});
})();
