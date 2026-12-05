// PeerJS WebRTC Transport + LocalLoopbackConnection (for Host-as-Player fairness isolation)

const PEER_PREFIX = 'fpp-v1-room-';

const PEER_CONFIG = {
  debug: 1,
  config: {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' }
    ]
  }
};

export function roomPeerId(code) {
  return `${PEER_PREFIX}${String(code || '').trim().toUpperCase()}`;
}

/**
 * In-memory loopback channel so the Host's own player UI receives the exact same
 * filtered messages as remote PeerJS clients (never leaking secret words).
 */
export class LocalLoopbackClient {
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

  close() {
    this.connected = false;
  }
}

export class HostNetwork {
  constructor(roomCode, { onClientMessage, onClientDisconnect, onPeerOpen, onPeerError } = {}) {
    this.roomCode = roomCode.toUpperCase();
    this.onClientMessage = onClientMessage || (() => {});
    this.onClientDisconnect = onClientDisconnect || (() => {});
    this.onPeerOpen = onPeerOpen || (() => {});
    this.onPeerError = onPeerError || (() => {});

    this.peer = null;
    this.connections = new Map(); // connId -> DataConnection | { send, isLocal: true }
    this.destroyed = false;
  }

  start() {
    if (typeof window.Peer !== 'function') {
      this.onPeerError(new Error('PeerJS library failed to load. Check internet connection or use Offline Pass & Play.'));
      return;
    }

    this.peer = new window.Peer(roomPeerId(this.roomCode), PEER_CONFIG);

    this.peer.on('open', (id) => {
      this.onPeerOpen(id);
    });

    this.peer.on('connection', (conn) => {
      this._attachRemoteConn(conn);
    });

    this.peer.on('error', (err) => {
      this.onPeerError(err);
    });

    this.peer.on('disconnected', () => {
      if (!this.destroyed && this.peer && !this.peer.destroyed) {
        try {
          this.peer.reconnect();
        } catch {
          // ignore
        }
      }
    });
  }

  createLocalClient() {
    const localConnId = 'local_host_client';
    const client = new LocalLoopbackClient();
    const hostSideHandle = {
      id: localConnId,
      isLocal: true,
      open: true,
      send: (msg) => client._deliverFromHost(msg),
      close: () => {}
    };
    this.connections.set(localConnId, hostSideHandle);

    client._bindHostReceiver((msg) => {
      this.onClientMessage(localConnId, msg);
    });

    return client;
  }

  _attachRemoteConn(conn) {
    const connId = `remote_${conn.peer}_${Math.random().toString(36).slice(2, 6)}`;

    conn.on('open', () => {
      this.connections.set(connId, conn);
    });

    conn.on('data', (data) => {
      if (!this.connections.has(connId)) {
        this.connections.set(connId, conn);
      }
      this.onClientMessage(connId, data);
    });

    conn.on('close', () => {
      this.connections.delete(connId);
      this.onClientDisconnect(connId);
    });

    conn.on('error', () => {
      this.connections.delete(connId);
      this.onClientDisconnect(connId);
    });
  }

  sendTo(connId, msg) {
    const conn = this.connections.get(connId);
    if (!conn) return;
    try {
      if (conn.isLocal || conn.open) {
        conn.send(msg);
      }
    } catch {
      // ignore closed socket error
    }
  }

  broadcast(msg, exceptConnId = null) {
    for (const [connId, conn] of this.connections.entries()) {
      if (connId === exceptConnId) continue;
      try {
        if (conn.isLocal || conn.open) {
          conn.send(msg);
        }
      } catch {
        // ignore
      }
    }
  }

  destroy() {
    this.destroyed = true;
    for (const conn of this.connections.values()) {
      try {
        conn.close();
      } catch {
        // ignore
      }
    }
    this.connections.clear();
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

export class ClientNetwork {
  constructor(roomCode, { onOpen, onMessage, onClose, onError } = {}) {
    this.roomCode = roomCode.toUpperCase();
    this.onOpen = onOpen || (() => {});
    this.onMessage = onMessage || (() => {});
    this.onClose = onClose || (() => {});
    this.onError = onError || (() => {});

    this.peer = null;
    this.conn = null;
    this.handlers = new Map();
    this.destroyed = false;
    this._reconnectTimer = null;
    this._openedOnce = false;
  }

  on(event, fn) {
    if (!this.handlers.has(event)) this.handlers.set(event, []);
    this.handlers.get(event).push(fn);
  }

  _emit(event, payload) {
    const list = this.handlers.get(event) || [];
    for (const fn of list) fn(payload);
  }

  connect() {
    if (typeof window.Peer !== 'function') {
      const err = new Error('PeerJS library failed to load.');
      this.onError(err);
      this._emit('error', err);
      return;
    }

    this.peer = new window.Peer(undefined, PEER_CONFIG);

    this.peer.on('open', () => {
      this._dialHost();
    });

    this.peer.on('error', (err) => {
      this.onError(err);
      this._emit('error', err);
    });
  }

  _dialHost() {
    if (this.destroyed || !this.peer || this.peer.destroyed) return;
    const targetId = roomPeerId(this.roomCode);
    const conn = this.peer.connect(targetId, { reliable: true });
    this.conn = conn;

    const timeout = setTimeout(() => {
      if (!conn.open && !this.destroyed) {
        this.onError(new Error(`Could not find room "${this.roomCode}". Ask the Host to check the code.`));
      }
    }, 9000);

    conn.on('open', () => {
      clearTimeout(timeout);
      this._openedOnce = true;
      this.onOpen();
      this._emit('open');
    });

    conn.on('data', (msg) => {
      this.onMessage(msg);
      this._emit('message', msg);
    });

    conn.on('close', () => {
      clearTimeout(timeout);
      this.onClose();
      this._emit('close');
      if (!this.destroyed && this._openedOnce) {
        this._scheduleReconnect();
      }
    });

    conn.on('error', (err) => {
      clearTimeout(timeout);
      this.onError(err);
      this._emit('error', err);
    });
  }

  _scheduleReconnect() {
    if (this._reconnectTimer || this.destroyed) return;
    this._reconnectTimer = setTimeout(() => {
      this._reconnectTimer = null;
      if (!this.destroyed && this.peer && !this.peer.destroyed) {
        if (this.peer.disconnected) {
          try {
            this.peer.reconnect();
          } catch {
            // ignore
          }
        }
        this._dialHost();
      }
    }, 2000);
  }

  send(msg) {
    if (this.conn && this.conn.open) {
      try {
        this.conn.send(msg);
      } catch {
        // ignore
      }
    }
  }

  close() {
    this.destroyed = true;
    if (this._reconnectTimer) {
      clearTimeout(this._reconnectTimer);
      this._reconnectTimer = null;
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
