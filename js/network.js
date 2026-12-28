// Hybrid Dual-Transport Engine: PeerJS 1.5.5 (STUN + OpenRelay TURN) + Simultaneous MQTT/Nostr WSS Relay Bus
// Ensures rock-solid connectivity across iPad Safari, iPhone, Android 5G/CGNAT, and PC.
(() => {
const FPP = (window.FPP = window.FPP || {});

const PEER_PREFIX = 'fpp-v1-room-';

const CANDIDATE_ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
  { urls: 'stun:openrelay.metered.ca:80' },
  { urls: 'turn:openrelay.metered.ca:80', username: 'openrelayproject', credential: 'openrelayproject' },
  { urls: 'turn:openrelay.metered.ca:80?transport=tcp', username: 'openrelayproject', credential: 'openrelayproject' },
  { urls: 'turn:openrelay.metered.ca:443', username: 'openrelayproject', credential: 'openrelayproject' },
  { urls: 'turn:openrelay.metered.ca:443?transport=tcp', username: 'openrelayproject', credential: 'openrelayproject' },
  { urls: 'turns:openrelay.metered.ca:443?transport=tcp', username: 'openrelayproject', credential: 'openrelayproject' },
  { urls: 'turns:openrelay.metered.ca:443', username: 'openrelayproject', credential: 'openrelayproject' }
];

const WSS_MQTT_URLS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://test.mosquitto.org:8081'
];

const WSS_NOSTR_URLS = [
  'wss://nos.lol',
  'wss://relay.primal.net'
];

let cachedIceServers = null;
function getValidatedIceServers() {
  if (cachedIceServers) return cachedIceServers;
  const RTC = window.RTCPeerConnection || window.webkitRTCPeerConnection;
  if (!RTC) {
    cachedIceServers = CANDIDATE_ICE_SERVERS;
    return cachedIceServers;
  }
  const valid = [];
  for (const srv of CANDIDATE_ICE_SERVERS) {
    try {
      const pc = new RTC({ iceServers: [srv] });
      pc.close();
      valid.push(srv);
    } catch {
      // Skip ICE URL syntax unsupported by this browser
    }
  }
  cachedIceServers = valid.length
    ? valid
    : [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' }
      ];
  return cachedIceServers;
}

function buildPeerOpts(forceRelay = false) {
  const all = getValidatedIceServers();
  const relayOnly = all.filter((s) => typeof s.urls === 'string' && /^turns?:/i.test(s.urls));
  const useRelay = Boolean(forceRelay && relayOnly.length);
  const cfg = { iceServers: useRelay ? relayOnly : all };
  if (useRelay) cfg.iceTransportPolicy = 'relay';
  return {
    debug: 0,
    secure: true,
    pingInterval: 5000,
    config: cfg
  };
}

function roomPeerId(code) {
  return `${PEER_PREFIX}${String(code || '').trim().toUpperCase()}`;
}

// ============================================================
// LIGHTWEIGHT NATIVE MQTT 3.1.1 OVER WSS + NOSTR EPHEMERAL BUS
// ============================================================

function mqttEncLen(n) {
  const out = [];
  do {
    let b = n % 128;
    n = Math.floor(n / 128);
    if (n > 0) b |= 128;
    out.push(b);
  } while (n > 0);
  return new Uint8Array(out);
}

function mqttDecLen(buf, offset) {
  let mul = 1;
  let val = 0;
  let idx = offset;
  let b = 0;
  do {
    if (idx >= buf.length) return null;
    b = buf[idx++];
    val += (b & 127) * mul;
    mul *= 128;
    if (mul > 128 * 128 * 128 * 128) return { error: true };
  } while ((b & 128) !== 0);
  return { val, next: idx };
}

function mqttStr(s) {
  const utf8 = new TextEncoder().encode(String(s || ''));
  const out = new Uint8Array(2 + utf8.length);
  out[0] = (utf8.length >> 8) & 255;
  out[1] = utf8.length & 255;
  out.set(utf8, 2);
  return out;
}

function mqttPacket(headerByte, chunks) {
  let bodyLen = 0;
  for (const c of chunks) bodyLen += c.length;
  const rem = mqttEncLen(bodyLen);
  const pkt = new Uint8Array(1 + rem.length + bodyLen);
  pkt[0] = headerByte;
  pkt.set(rem, 1);
  let pos = 1 + rem.length;
  for (const c of chunks) {
    pkt.set(c, pos);
    pos += c.length;
  }
  return pkt;
}

function mqttDecodePublish(pkt) {
  if (!pkt || pkt.length < 4 || (pkt[0] >> 4) !== 3) return null;
  const dl = mqttDecLen(pkt, 1);
  if (!dl || dl.error) return null;
  const pktEnd = dl.next + dl.val;
  if (pkt.length < pktEnd) return null;
  let pos = dl.next;
  if (pos + 2 > pktEnd) return null;
  const tLen = (pkt[pos] << 8) | pkt[pos + 1];
  pos += 2;
  if (pos + tLen > pktEnd) return null;
  const topic = new TextDecoder().decode(pkt.subarray(pos, pos + tLen));
  pos += tLen;
  const qos = (pkt[0] >> 1) & 3;
  if (qos > 0) {
    if (pos + 2 > pktEnd) return null;
    pos += 2;
  }
  const payload = new TextDecoder().decode(pkt.subarray(pos, pktEnd));
  return { topic, payload, pktEnd };
}

function addBounded(set, key, max = 1000) {
  if (set.size >= max) {
    const keep = Array.from(set).slice(-Math.floor(max / 2));
    set.clear();
    for (const k of keep) set.add(k);
  }
  set.add(key);
}

function createWssRoomBus(roomCode, role, selfId, onEnvelope, onStatusChange) {
  const cleanRoom = String(roomCode || '').trim().toUpperCase();
  const topic = `fpp2026/v1/${cleanRoom}`;
  const tag = `fpp2026_${cleanRoom}`;
  const expectedDir = role === 'host' ? 'c2h' : 'h2c';
  const sendDir = role === 'host' ? 'h2c' : 'c2h';
  let destroyed = false;
  let seq = 0;

  const seenMids = new Set();
  const outQueue = [];
  const mqttConns = new Map();
  const nostrConns = new Map();

  let nostrSk = null;
  try {
    if (window.NostrTools && typeof window.NostrTools.generateSecretKey === 'function') {
      nostrSk = window.NostrTools.generateSecretKey();
    }
  } catch {
    nostrSk = null;
  }

  function getOpenCount() {
    let n = 0;
    for (const st of mqttConns.values()) if (st.ready && st.ws && st.ws.readyState === 1) n++;
    for (const st of nostrConns.values()) if (st.ready && st.ws && st.ws.readyState === 1) n++;
    return n;
  }

  function notifyStatus() {
    if (typeof onStatusChange === 'function') {
      try {
        onStatusChange(getOpenCount() > 0, getOpenCount());
      } catch {
        // ignore
      }
    }
  }

  function handleRawJson(jsonStr) {
    if (destroyed || !jsonStr) return;
    let env = null;
    try {
      env = JSON.parse(jsonStr);
    } catch {
      return;
    }
    if (!env || env.v !== 1 || env.room !== cleanRoom || env.dir !== expectedDir) return;
    if (!env.mid || env.from === selfId) return;
    if (env.exclude && env.exclude === selfId) return;
    if (env.to && env.to !== '*' && env.to !== selfId) return;
    if (seenMids.has(env.mid)) return;
    addBounded(seenMids, env.mid, 800);
    try {
      onEnvelope(env);
    } catch {
      // ignore
    }
  }

  function publishJson(jsonStr) {
    const pkt = mqttPacket(0x30, [mqttStr(topic), new TextEncoder().encode(jsonStr)]);
    for (const st of mqttConns.values()) {
      if (st.ready && st.ws && st.ws.readyState === 1) {
        try {
          st.ws.send(pkt);
        } catch {
          // ignore
        }
      }
    }

    // Nostr relays typically enforce ~64KB event limits; skip huge payloads on Nostr while MQTT handles them
    if (jsonStr.length < 48000 && nostrSk && window.NostrTools && typeof window.NostrTools.finalizeEvent === 'function') {
      let evMsg = '';
      try {
        const signed = window.NostrTools.finalizeEvent(
          {
            kind: 24726,
            created_at: Math.floor(Date.now() / 1000),
            tags: [['t', tag]],
            content: jsonStr
          },
          nostrSk
        );
        evMsg = JSON.stringify(['EVENT', signed]);
      } catch {
        evMsg = '';
      }
      if (evMsg) {
        for (const st of nostrConns.values()) {
          if (st.ready && st.ws && st.ws.readyState === 1) {
            try {
              st.ws.send(evMsg);
            } catch {
              // ignore
            }
          }
        }
      }
    }
  }

  function flushQueue() {
    if (destroyed || !outQueue.length || getOpenCount() === 0) return;
    while (outQueue.length) {
      publishJson(outQueue.shift());
    }
  }

  function connectMqttUrl(url) {
    if (destroyed) return;
    const prev = mqttConns.get(url);
    if (prev && prev.ws && (prev.ws.readyState === 0 || prev.ws.readyState === 1)) return;
    const st = {
      url,
      ws: null,
      ready: false,
      subId: 1,
      pingTimer: 0,
      retryTimer: 0,
      attempts: prev ? prev.attempts : 0,
      rx: new Uint8Array(0)
    };
    mqttConns.set(url, st);

    try {
      const ws = new WebSocket(url, 'mqtt');
      ws.binaryType = 'arraybuffer';
      st.ws = ws;

      ws.onopen = () => {
        if (destroyed || st.ws !== ws) return;
        const cid = (
          'f' +
          role[0] +
          selfId.replace(/[^a-zA-Z0-9]/g, '').slice(-8) +
          Math.random().toString(36).slice(2, 6)
        ).slice(0, 22);
        const vh = new Uint8Array([0x00, 0x04, 77, 81, 84, 84, 0x04, 0x02, 0x00, 30]);
        try {
          ws.send(mqttPacket(0x10, [vh, mqttStr(cid)]));
        } catch {
          // ignore
        }
      };

      ws.onmessage = (ev) => {
        if (destroyed || st.ws !== ws || !(ev.data instanceof ArrayBuffer)) return;
        const chunk = new Uint8Array(ev.data);
        const merged = new Uint8Array(st.rx.length + chunk.length);
        merged.set(st.rx, 0);
        merged.set(chunk, st.rx.length);
        st.rx = merged;

        while (st.rx.length >= 2) {
          const dl = mqttDecLen(st.rx, 1);
          if (!dl) break;
          if (dl.error) {
            st.rx = new Uint8Array(0);
            break;
          }
          const end = dl.next + dl.val;
          if (st.rx.length < end) break;
          const pkt = st.rx.subarray(0, end);
          st.rx = st.rx.subarray(end);
          const pType = pkt[0] >> 4;
          if (pType === 2) {
            if (pkt.length >= 4 && pkt[3] === 0) {
              const pid = ((st.subId++) & 0xffff) || 1;
              try {
                ws.send(
                  mqttPacket(0x82, [
                    new Uint8Array([(pid >> 8) & 255, pid & 255]),
                    mqttStr(topic),
                    new Uint8Array([0x00])
                  ])
                );
              } catch {
                // ignore
              }
              st.ready = true;
              st.attempts = 0;
              clearInterval(st.pingTimer);
              st.pingTimer = setInterval(() => {
                if (!destroyed && st.ws === ws && ws.readyState === 1) {
                  try {
                    ws.send(new Uint8Array([0xc0, 0x00]));
                  } catch {
                    // ignore
                  }
                }
              }, 25000);
              flushQueue();
              notifyStatus();
            }
          } else if (pType === 3) {
            const dec = mqttDecodePublish(pkt);
            if (dec && dec.payload) handleRawJson(dec.payload);
          }
        }
      };

      const onCloseOrErr = () => {
        if (st.ws !== ws) return;
        const wasReady = st.ready;
        st.ready = false;
        clearInterval(st.pingTimer);
        st.pingTimer = 0;
        if (wasReady) notifyStatus();
        if (!destroyed && !st.retryTimer) {
          st.attempts++;
          const delay = Math.min(5000, 1100 + st.attempts * 700);
          st.retryTimer = setTimeout(() => {
            st.retryTimer = 0;
            connectMqttUrl(url);
          }, delay);
        }
      };
      ws.onclose = onCloseOrErr;
      ws.onerror = onCloseOrErr;
    } catch {
      // ignore
    }
  }

  function connectNostrUrl(url) {
    if (destroyed || !nostrSk || !window.NostrTools) return;
    const prev = nostrConns.get(url);
    if (prev && prev.ws && (prev.ws.readyState === 0 || prev.ws.readyState === 1)) return;
    const st = {
      url,
      ws: null,
      ready: false,
      retryTimer: 0,
      attempts: prev ? prev.attempts : 0,
      subId: `fpp_${cleanRoom}_${Math.random().toString(36).slice(2, 6)}`
    };
    nostrConns.set(url, st);

    try {
      const ws = new WebSocket(url);
      st.ws = ws;
      ws.onopen = () => {
        if (destroyed || st.ws !== ws) return;
        try {
          ws.send(
            JSON.stringify([
              'REQ',
              st.subId,
              { kinds: [24726], '#t': [tag], since: Math.floor(Date.now() / 1000) - 60 }
            ])
          );
        } catch {
          // ignore
        }
        st.ready = true;
        st.attempts = 0;
        flushQueue();
        notifyStatus();
      };
      ws.onmessage = (ev) => {
        if (destroyed || st.ws !== ws || typeof ev.data !== 'string') return;
        let msg = null;
        try {
          msg = JSON.parse(ev.data);
        } catch {
          return;
        }
        if (Array.isArray(msg) && msg[0] === 'EVENT' && msg[2] && msg[2].kind === 24726 && msg[2].content) {
          handleRawJson(msg[2].content);
        }
      };
      const onCloseOrErr = () => {
        if (st.ws !== ws) return;
        const wasReady = st.ready;
        st.ready = false;
        if (wasReady) notifyStatus();
        if (!destroyed && !st.retryTimer) {
          st.attempts++;
          const delay = Math.min(5000, 1400 + st.attempts * 700);
          st.retryTimer = setTimeout(() => {
            st.retryTimer = 0;
            connectNostrUrl(url);
          }, delay);
        }
      };
      ws.onclose = onCloseOrErr;
      ws.onerror = onCloseOrErr;
    } catch {
      // ignore
    }
  }

  function ensureConnected() {
    if (destroyed) return;
    for (const url of WSS_MQTT_URLS) connectMqttUrl(url);
    for (const url of WSS_NOSTR_URLS) connectNostrUrl(url);
  }

  function send(targetId, payload, excludeId = null) {
    if (destroyed) return;
    const mid = (payload && payload._mid) || `${selfId}_${++seq}_${Math.random().toString(36).slice(2, 6)}`;
    const jsonStr = JSON.stringify({
      v: 1,
      room: cleanRoom,
      dir: sendDir,
      from: selfId,
      to: targetId || '*',
      exclude: excludeId || null,
      mid,
      ts: Date.now(),
      payload
    });
    if (getOpenCount() === 0) {
      if (outQueue.length >= 24) outQueue.shift();
      outQueue.push(jsonStr);
      ensureConnected();
      return;
    }
    publishJson(jsonStr);
  }

  function destroy() {
    destroyed = true;
    outQueue.length = 0;
    for (const st of mqttConns.values()) {
      clearInterval(st.pingTimer);
      clearTimeout(st.retryTimer);
      try {
        if (st.ws) st.ws.close();
      } catch {
        // ignore
      }
    }
    for (const st of nostrConns.values()) {
      clearTimeout(st.retryTimer);
      try {
        if (st.ws) st.ws.close();
      } catch {
        // ignore
      }
    }
    mqttConns.clear();
    nostrConns.clear();
  }

  ensureConnected();
  return {
    isOpen: () => getOpenCount() > 0,
    getOpenCount,
    ensureConnected,
    send,
    destroy
  };
}

// ============================================================
// LOCAL LOOPBACK (Host-as-Player Fairness Isolation)
// ============================================================

class LocalLoopbackClient {
  constructor() {
    this.handlers = new Map();
    this._onHostReceive = null;
    this.connected = true;
  }

  _bindHostReceiver(fn) {
    this._onHostReceive = fn;
  }

  _deliverFromHost(msg) {
    const cloned = JSON.parse(JSON.stringify(msg));
    queueMicrotask(() => {
      const list = this.handlers.get('message') || [];
      for (const fn of list) fn(cloned);
    });
  }

  on(event, fn) {
    if (!this.handlers.has(event)) this.handlers.set(event, []);
    this.handlers.get(event).push(fn);
  }

  send(msg) {
    if (!this._onHostReceive) return;
    const cloned = JSON.parse(JSON.stringify(msg));
    queueMicrotask(() => this._onHostReceive(cloned));
  }

  markJoined() {}

  close() {
    this.connected = false;
  }
}

// ============================================================
// HYBRID HOST NETWORK (PeerJS WebRTC + WSS Relay Bus)
// ============================================================

class HostNetwork {
  constructor(roomCode, { onClientMessage, onClientDisconnect, onPeerOpen, onPeerError, onStatusChange } = {}) {
    this.roomCode = roomCode.toUpperCase();
    this.onClientMessage = onClientMessage || (() => {});
    this.onClientDisconnect = onClientDisconnect || (() => {});
    this.onPeerOpen = onPeerOpen || (() => {});
    this.onPeerError = onPeerError || (() => {});
    this.onStatusChange = onStatusChange || (() => {});

    this.peer = null;
    this.relayBus = null;
    this.localHandle = null;
    this.rtcConns = new Map(); // clientId -> DataConnection
    this.seenClientMids = new Set();
    this._seq = 0;
    this._openedOnce = false;
    this.destroyed = false;

    this._onOnline = () => this.reconnectNow();
    this._onVisible = () => {
      if (document.visibilityState === 'visible') this.reconnectNow();
    };
    window.addEventListener('online', this._onOnline);
    document.addEventListener('visibilitychange', this._onVisible);
  }

  _nextMid() {
    return `h_${this.roomCode}_${++this._seq}_${Math.random().toString(36).slice(2, 5)}`;
  }

  _notifyStatus() {
    const peerUp = Boolean(this.peer && !this.peer.destroyed && this.peer.open && !this.peer.disconnected);
    const relayUp = Boolean(this.relayBus && this.relayBus.isOpen());
    const online = peerUp || relayUp;
    if (online && !this._openedOnce) {
      this._openedOnce = true;
      this.onPeerOpen(this.roomCode);
    }
    this.onStatusChange({ online, peerUp, relayUp });
  }

  start() {
    // 1. Start simultaneous WSS Relay Bus (works even when WebRTC is blocked on iPad/5G)
    this.relayBus = createWssRoomBus(
      this.roomCode,
      'host',
      `host_${this.roomCode}`,
      (env) => {
        if (this.destroyed || !env || !env.payload) return;
        const msg = env.payload;
        const clientId = String(msg._from || msg.playerId || env.from || '');
        if (!clientId) return;
        const mid = msg._mid || env.mid;
        if (mid) {
          if (this.seenClientMids.has(mid)) return;
          addBounded(this.seenClientMids, mid, 1200);
        }
        this.onClientMessage(clientId, msg);
      },
      () => this._notifyStatus()
    );

    // 2. Start PeerJS WebRTC Host with STUN + TURN
    this._startPeer();
    this._notifyStatus();
  }

  _startPeer() {
    if (this.destroyed || typeof window.Peer !== 'function') return;
    if (this.peer && !this.peer.destroyed) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
    }
    const peer = new window.Peer(roomPeerId(this.roomCode), buildPeerOpts(false));
    this.peer = peer;

    peer.on('open', () => {
      if (this.peer !== peer || this.destroyed) return;
      this._notifyStatus();
    });

    peer.on('connection', (conn) => {
      if (this.peer !== peer || this.destroyed) return;
      this._attachRemoteConn(conn);
    });

    peer.on('error', (err) => {
      if (this.peer !== peer || this.destroyed) return;
      this._notifyStatus();
      // Only surface error if relay bus is ALSO offline
      if (!(this.relayBus && this.relayBus.isOpen())) {
        this.onPeerError(err);
      }
    });

    peer.on('disconnected', () => {
      if (this.peer !== peer || this.destroyed) return;
      this._notifyStatus();
      if (!peer.destroyed) {
        setTimeout(() => {
          if (!this.destroyed && this.peer === peer && !peer.destroyed && peer.disconnected) {
            try {
              peer.reconnect();
            } catch {
              // ignore
            }
          }
        }, 1500);
      }
    });
  }

  reconnectNow() {
    if (this.destroyed) return;
    if (this.relayBus) this.relayBus.ensureConnected();
    if (typeof window.Peer === 'function') {
      if (!this.peer || this.peer.destroyed) {
        this._startPeer();
      } else if (this.peer.disconnected) {
        try {
          this.peer.reconnect();
        } catch {
          this._startPeer();
        }
      }
    }
    this._notifyStatus();
  }

  createLocalClient() {
    const localConnId = 'local_host_client';
    const client = new LocalLoopbackClient();
    this.localHandle = {
      id: localConnId,
      isLocal: true,
      open: true,
      send: (msg) => client._deliverFromHost(msg),
      close: () => {}
    };
    client._bindHostReceiver((msg) => {
      this.onClientMessage(localConnId, msg);
    });
    return client;
  }

  _attachRemoteConn(conn) {
    let boundClientId = null;

    conn.on('data', (data) => {
      if (this.destroyed || !data) return;
      const clientId = String(data._from || data.playerId || boundClientId || `rtc_${conn.peer}`);
      boundClientId = clientId;
      this.rtcConns.set(clientId, conn);

      if (data._mid) {
        if (this.seenClientMids.has(data._mid)) return;
        addBounded(this.seenClientMids, data._mid, 1200);
      }
      this.onClientMessage(clientId, data);
    });

    const handleDrop = () => {
      if (boundClientId && this.rtcConns.get(boundClientId) === conn) {
        this.rtcConns.delete(boundClientId);
        this.onClientDisconnect(boundClientId);
      }
    };
    conn.on('close', handleDrop);
    conn.on('error', handleDrop);
  }

  hasOpenRtc(clientId) {
    const c = this.rtcConns.get(clientId);
    return Boolean(c && c.open);
  }

  sendTo(connId, msg) {
    if (!connId || !msg) return;
    const stamped = msg._mid ? msg : { ...msg, _mid: this._nextMid() };

    if (connId === 'local_host_client') {
      if (this.localHandle) this.localHandle.send(stamped);
      return;
    }

    const rtc = this.rtcConns.get(connId);
    if (rtc && rtc.open) {
      try {
        rtc.send(stamped);
      } catch {
        // ignore
      }
    }
    if (this.relayBus) {
      this.relayBus.send(connId, stamped);
    }
  }

  broadcast(msg, exceptConnId = null) {
    if (!msg) return;
    const stamped = msg._mid ? msg : { ...msg, _mid: this._nextMid() };

    if (exceptConnId !== 'local_host_client' && this.localHandle) {
      this.localHandle.send(stamped);
    }

    for (const [clientId, rtc] of this.rtcConns.entries()) {
      if (clientId === exceptConnId) continue;
      if (rtc && rtc.open) {
        try {
          rtc.send(stamped);
        } catch {
          // ignore
        }
      }
    }

    if (this.relayBus) {
      this.relayBus.send('*', stamped, exceptConnId && exceptConnId !== 'local_host_client' ? exceptConnId : null);
    }
  }

  destroy() {
    this.destroyed = true;
    window.removeEventListener('online', this._onOnline);
    document.removeEventListener('visibilitychange', this._onVisible);
    if (this.relayBus) {
      this.relayBus.destroy();
      this.relayBus = null;
    }
    for (const conn of this.rtcConns.values()) {
      try {
        conn.close();
      } catch {
        // ignore
      }
    }
    this.rtcConns.clear();
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }
  }
}

// ============================================================
// HYBRID CLIENT NETWORK (PeerJS STUN/TURN + WSS Relay Bus)
// ============================================================

const CRITICAL_CLIENT_MSGS = new Set([
  'HELLO',
  'SWITCH_TEAM',
  'PICK_WORD',
  'SUBMIT_GUESS',
  'VERBAL_OUTCOME',
  'PING'
]);

class ClientNetwork {
  constructor(roomCode, clientId, { onOpen, onMessage, onClose, onError, onStatus } = {}) {
    this.roomCode = roomCode.toUpperCase();
    this.clientId = String(clientId || `c_${Math.random().toString(36).slice(2, 8)}`);
    this.onOpen = onOpen || (() => {});
    this.onMessage = onMessage || (() => {});
    this.onClose = onClose || (() => {});
    this.onError = onError || (() => {});
    this.onStatus = onStatus || (() => {});

    this.peer = null;
    this.conn = null;
    this.relayBus = null;
    this.handlers = new Map();
    this.seenHostMids = new Set();
    this._seq = 0;

    this.destroyed = false;
    this._transportOpened = false;
    this._joined = false;
    this._helloPayload = null;
    this._helloRetryTimer = null;
    this._joinTimeout = null;
    this._pingTimer = null;
    this._rtcReconnectTimer = null;
    this._triedTurnOnly = false;

    this._onOnline = () => this._wakeReconnect();
    this._onVisible = () => {
      if (document.visibilityState === 'visible') this._wakeReconnect();
    };
    window.addEventListener('online', this._onOnline);
    document.addEventListener('visibilitychange', this._onVisible);
  }

  on(event, fn) {
    if (!this.handlers.has(event)) this.handlers.set(event, []);
    this.handlers.get(event).push(fn);
  }

  _emit(event, payload) {
    const list = this.handlers.get(event) || [];
    for (const fn of list) fn(payload);
  }

  _nextMid() {
    return `${this.clientId}_${++this._seq}_${Math.random().toString(36).slice(2, 5)}`;
  }

  _deliverHostMsg(msg, fallbackMid) {
    if (this.destroyed || !msg) return;
    const mid = msg._mid || fallbackMid;
    if (mid) {
      if (this.seenHostMids.has(mid)) return;
      addBounded(this.seenHostMids, mid, 1200);
    }
    this.onMessage(msg);
    this._emit('message', msg);
  }

  connect(helloPayload = null) {
    if (helloPayload) {
      this._helloPayload = helloPayload;
    }

    // 1. Always start simultaneous WSS Relay Bus first (immune to iPad/Android NAT/CGNAT)
    this.relayBus = createWssRoomBus(
      this.roomCode,
      'client',
      this.clientId,
      (env) => {
        if (this.destroyed || !env || !env.payload) return;
        this._deliverHostMsg(env.payload, env.mid);
      },
      (isOpen) => {
        if (this.destroyed) return;
        if (isOpen) {
          this._onAnyTransportReady();
          if (!this._joined) {
            this.onStatus(`Relay connected — finding Room ${this.roomCode}...`);
            this._sendHelloNow();
          }
        } else if (this._joined && !(this.conn && this.conn.open)) {
          this.onClose();
          this._emit('close');
        }
      }
    );

    // 2. Also attempt direct WebRTC via PeerJS (low-latency upgrade when network permits)
    this._connectPeer(false);

    // 3. Handshake retry loop until Host replies with ROOM_STATE
    let tries = 0;
    this._helloRetryTimer = setInterval(() => {
      if (this.destroyed || this._joined || tries >= 14) {
        clearInterval(this._helloRetryTimer);
        this._helloRetryTimer = null;
        return;
      }
      tries++;
      this._sendHelloNow();
    }, 900);

    // 4. Overall 13-second timeout if Host never responds over either transport
    this._joinTimeout = setTimeout(() => {
      if (!this.destroyed && !this._joined) {
        this.onError(
          new Error(
            `Could not find Room "${this.roomCode}". Check that Host shows 🟢 Live Online and the exact 4-letter code.`
          )
        );
      }
    }, 13000);

    // 5. Heartbeat every 8 seconds so Host knows Relay-only clients are alive
    this._pingTimer = setInterval(() => {
      if (!this.destroyed && this._joined) {
        this.send({ type: 'PING' });
      }
    }, 8000);
  }

  _onAnyTransportReady() {
    if (!this._transportOpened) {
      this._transportOpened = true;
      this.onOpen();
      this._emit('open');
    }
  }

  _sendHelloNow() {
    if (this._helloPayload) {
      this.send(this._helloPayload);
    }
  }

  markJoined() {
    if (this._joined) return;
    this._joined = true;
    if (this._helloRetryTimer) {
      clearInterval(this._helloRetryTimer);
      this._helloRetryTimer = null;
    }
    if (this._joinTimeout) {
      clearTimeout(this._joinTimeout);
      this._joinTimeout = null;
    }
  }

  _connectPeer(forceRelay) {
    if (this.destroyed || typeof window.Peer !== 'function') return;
    if (this.peer && !this.peer.destroyed) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
    }

    const peer = new window.Peer(undefined, buildPeerOpts(forceRelay));
    this.peer = peer;

    peer.on('open', () => {
      if (this.peer !== peer || this.destroyed) return;
      this._dialHost(peer);
    });

    peer.on('error', () => {
      if (this.peer !== peer || this.destroyed) return;
      if (!forceRelay && !this._triedTurnOnly && !this._joined) {
        this._triedTurnOnly = true;
        this._connectPeer(true);
      }
    });
  }

  _dialHost(peer) {
    if (this.destroyed || !peer || peer.destroyed) return;
    const conn = peer.connect(roomPeerId(this.roomCode), { serialization: 'json', reliable: true });
    this.conn = conn;

    conn.on('open', () => {
      if (this.conn !== conn || this.destroyed) return;
      this._onAnyTransportReady();
      this._sendHelloNow();
    });

    conn.on('data', (msg) => {
      if (this.conn !== conn || this.destroyed) return;
      this._deliverHostMsg(msg);
    });

    const onDrop = () => {
      if (this.conn !== conn || this.destroyed) return;
      this.conn = null;
      if (!this.relayBus || !this.relayBus.isOpen()) {
        if (this._joined) {
          this.onClose();
          this._emit('close');
        }
      }
      if (!this.destroyed && this._joined && !this._rtcReconnectTimer) {
        this._rtcReconnectTimer = setTimeout(() => {
          this._rtcReconnectTimer = null;
          if (!this.destroyed && this.peer && !this.peer.destroyed) {
            if (this.peer.disconnected) {
              try {
                this.peer.reconnect();
              } catch {
                // ignore
              }
            }
            this._dialHost(this.peer);
          }
        }, 3500);
      }
    };

    conn.on('close', onDrop);
    conn.on('error', onDrop);
  }

  _wakeReconnect() {
    if (this.destroyed) return;
    if (this.relayBus) this.relayBus.ensureConnected();
    if (this._joined && this._helloPayload) {
      setTimeout(() => {
        if (!this.destroyed) this._sendHelloNow();
      }, 400);
    }
  }

  send(msg) {
    if (this.destroyed || !msg) return;
    const stamped = { ...msg, _from: this.clientId, _mid: msg._mid || this._nextMid() };
    const rtcOpen = Boolean(this.conn && this.conn.open);

    if (rtcOpen) {
      try {
        this.conn.send(stamped);
      } catch {
        // ignore
      }
    }

    // Send over WSS Relay whenever WebRTC isn't open OR for critical control messages (deduped on Host)
    if (this.relayBus && (!rtcOpen || CRITICAL_CLIENT_MSGS.has(stamped.type))) {
      this.relayBus.send('*', stamped);
    }
  }

  close() {
    this.destroyed = true;
    window.removeEventListener('online', this._onOnline);
    document.removeEventListener('visibilitychange', this._onVisible);
    if (this._helloRetryTimer) clearInterval(this._helloRetryTimer);
    if (this._joinTimeout) clearTimeout(this._joinTimeout);
    if (this._pingTimer) clearInterval(this._pingTimer);
    if (this._rtcReconnectTimer) clearTimeout(this._rtcReconnectTimer);
    if (this.relayBus) {
      this.relayBus.destroy();
      this.relayBus = null;
    }
    if (this.conn) {
      try {
        this.conn.close();
      } catch {
        // ignore
      }
      this.conn = null;
    }
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }
  }
}

Object.assign(FPP, {
  roomPeerId,
  LocalLoopbackClient,
  HostNetwork,
  ClientNetwork
});
})();
