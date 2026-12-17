(function (global) {
  'use strict';

  const Aquarium = global.Aquarium = global.Aquarium || {};

  const FIREBASE_APP_URL = 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
  const FIREBASE_DB_URL = 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';

  const STORAGE_PREFIX = 'aquarium_state_';
  const CHANNEL_PREFIX = 'aquarium_room_';

  const CURSOR_THROTTLE_MS = 45;       // ~22 Hz
  const SNAPSHOT_THROTTLE_MS = 210;    // ~4.7 Hz
  const STORAGE_SNAPSHOT_MS = 1000;    // Persist fish positions to localStorage ~1 Hz
  const HEARTBEAT_INTERVAL_MS = 4000;
  const STALE_PLAYER_MS = 22000;
  const CHAT_LIMIT = 50;
  const INF_SENTINEL = -1;

  const SCORE_WEIGHTS = {
    feeds: 3,
    collects: 10,
    hearts: 5,
    cleans: 6
  };

  const DEFAULT_COLORS = [
    '#38bdf8', '#f472b6', '#fbbf24', '#34d399',
    '#a78bfa', '#fb7185', '#2dd4bf', '#f97316'
  ];

  const BOT_PROFILES = [
    { id: 'bot_linhchi', name: 'Linh Chi', color: '#f472b6' },
    { id: 'bot_minhquan', name: 'Minh Quân', color: '#34d399' }
  ];

  const BOT_CHAT_LINES = [
    'Đàn cá hôm nay bơi đẹp quá ✨',
    'Hồ san hô phát sáng lung linh ghê 🫧',
    'Cùng chăm đàn cá thật khỏe nhé!',
    'Mình phụ nhặt báu vật vào quỹ chung nha 💰',
    'Thả tim cho các bé cá dễ thương ❤️',
    'Mọi người thử cho cá ăn Tảo Hoàng Gia xem sao!'
  ];

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function safeClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function generateRoomCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
  }

  function generateId(prefix) {
    return prefix + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function stripUndefined(val) {
    if (val === undefined) return null;
    if (val === null || typeof val !== 'object') {
      if (typeof val === 'number' && !Number.isFinite(val)) return INF_SENTINEL;
      return val;
    }
    if (Array.isArray(val)) {
      return val.map(stripUndefined);
    }
    const out = {};
    const keys = Object.keys(val);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (val[k] !== undefined) {
        out[k] = stripUndefined(val[k]);
      }
    }
    return out;
  }

  function toArray(val) {
    if (!val) return [];
    if (Array.isArray(val)) return val.filter(Boolean);
    return Object.keys(val)
      .sort()
      .map((k) => val[k])
      .filter(Boolean);
  }

  class Multiplayer {
    constructor(callbacks = {}) {
      this._cb = {
        onStateChange: typeof callbacks.onStateChange === 'function' ? callbacks.onStateChange : null,
        onRipple: typeof callbacks.onRipple === 'function' ? callbacks.onRipple : null,
        onEmote: typeof callbacks.onEmote === 'function' ? callbacks.onEmote : null,
        onHeart: typeof callbacks.onHeart === 'function' ? callbacks.onHeart : null,
        onCollectFX: typeof callbacks.onCollectFX === 'function' ? callbacks.onCollectFX : null,
        onConnectionChange: typeof callbacks.onConnectionChange === 'function' ? callbacks.onConnectionChange : null
      };

      this._roomId = null;
      this._mode = 'demo';
      this._localPlayerId = null;
      this._localPlayerName = 'Bạn';
      this._localColor = DEFAULT_COLORS[0];
      this._state = null;
      this._joinedAt = 0;
      this._wasHost = false;

      // Demo transport
      this._channel = null;
      this._storageListener = null;
      this._unloadListener = null;
      this._heartbeatTimer = null;
      this._lastStorageSnapshotAt = 0;

      // Firebase transport
      this._fb = null;
      this._fbUnsubscribers = [];
      this._fbOnDisconnect = null;

      // Throttles & deduplication
      this._lastCursorSentAt = 0;
      this._pendingCursorTimer = null;
      this._lastCursorPayload = null;
      this._lastSnapshotSentAt = 0;
      this._claimedDropIds = new Set();
      this._seenChatIds = new Set();
      this._seenEventIds = new Set();

      // Non-host fish interpolation
      this._fishTargets = {};
      this._interpRafId = null;
      this._lastInterpTime = 0;

      // AI Co-op Bots (Demo Mode)
      this._botsEnabled = true;
      this._userBotOverride = null;
      this._botMoveTimer = null;
      this._botActionTimer = null;
      this._botBrains = {};
      this._lastAutoQuietNotice = false;
    }

    isFirebaseConfigured() {
      const cfg = Aquarium.FIREBASE_CONFIG;
      if (!cfg || typeof cfg !== 'object') return false;
      const apiKey = typeof cfg.apiKey === 'string' ? cfg.apiKey.trim() : '';
      const databaseURL = typeof cfg.databaseURL === 'string' ? cfg.databaseURL.trim() : '';
      return apiKey.length > 0 && databaseURL.length > 0;
    }

    getLocalPlayerId() {
      return this._localPlayerId;
    }

    isHost() {
      if (!this._localPlayerId || !this._state || !this._state.players) return false;
      return this._computeHostId(this._state.players) === this._localPlayerId;
    }

    getMode() {
      return this._mode;
    }

    getRoomId() {
      return this._roomId;
    }

    getState() {
      return this._state;
    }

    isBotsEnabled() {
      return this._botsEnabled;
    }

    async joinRoom({ roomId, playerName, isCreate, starterStateFactory }) {
      this.leaveRoom();

      const cleanRoomId = (String(roomId || '').trim().toUpperCase()) || generateRoomCode();
      const cleanName = String(playerName || '').trim().slice(0, 24) || 'Người Chơi';
      const factory = typeof starterStateFactory === 'function'
        ? starterStateFactory
        : (id, mode) => this._defaultStarterState(id, mode);

      this._roomId = cleanRoomId;
      this._localPlayerId = generateId('p');
      this._localPlayerName = cleanName;
      this._joinedAt = Date.now();
      this._claimedDropIds.clear();
      this._seenChatIds.clear();
      this._seenEventIds.clear();
      this._fishTargets = {};
      this._userBotOverride = null;
      this._lastAutoQuietNotice = false;

      let joinedViaFirebase = false;
      if (this.isFirebaseConfigured()) {
        try {
          await this._joinFirebaseRoom(cleanRoomId, cleanName, Boolean(isCreate), factory);
          joinedViaFirebase = true;
        } catch (err) {
          console.warn('[Multiplayer] Firebase connection failed, falling back to Demo Mode:', err);
          this._cleanupFirebase();
          this._emitConnection({
            mode: 'demo',
            connected: true,
            isHost: true,
            fallback: true,
            message: 'Không thể kết nối Firebase, chuyển sang Chế Độ Demo Nội Bộ!',
            reason: err && err.message ? err.message : 'Không thể kết nối Firebase'
          });
        }
      }

      if (!joinedViaFirebase) {
        this._joinDemoRoom(cleanRoomId, cleanName, Boolean(isCreate), factory);
      }

      this._startInterpolationLoop();
      this._wasHost = this.isHost();

      this._emitConnection({
        mode: this._mode,
        connected: true,
        isHost: this._wasHost,
        roomId: this._roomId
      });
      this._emitStateChange();

      return {
        roomId: this._roomId,
        mode: this._mode,
        localPlayerId: this._localPlayerId
      };
    }

    leaveRoom() {
      if (!this._roomId) return;

      const departingId = this._localPlayerId;
      const roomId = this._roomId;

      if (this._pendingCursorTimer) {
        clearTimeout(this._pendingCursorTimer);
        this._pendingCursorTimer = null;
      }

      this._stopBots();
      this._stopInterpolationLoop();

      if (this._heartbeatTimer) {
        clearInterval(this._heartbeatTimer);
        this._heartbeatTimer = null;
      }

      if (this._mode === 'firebase' && this._fb) {
        try {
          const { dbMod, db } = this._fb;
          if (this._fbOnDisconnect) {
            this._fbOnDisconnect.cancel().catch(() => {});
          }
          if (departingId) {
            const pRef = dbMod.ref(db, `rooms/${roomId}/players/${departingId}`);
            dbMod.update(pRef, {
              online: false,
              lastSeen: Date.now(),
              'cursor/active': false
            }).catch(() => {});
          }
        } catch (e) {
          // Ignore errors during disconnect cleanup
        }
        this._cleanupFirebase();
      } else {
        if (this._state && this._state.players && departingId && this._state.players[departingId]) {
          this._state.players[departingId].online = false;
          this._state.players[departingId].lastSeen = Date.now();
          this._state.players[departingId].cursor = { nx: 0.5, ny: 0.5, active: false };
          this._saveToLocalStorage();
        }
        this._broadcastDemo({ type: 'PLAYER_LEAVE', playerId: departingId });
        this._cleanupDemoTransport();
      }

      this._roomId = null;
      this._localPlayerId = null;
      this._state = null;
      this._fishTargets = {};
      this._wasHost = false;
    }

    setBotsEnabled(bool) {
      const enabled = Boolean(bool);
      this._userBotOverride = enabled;
      this._botsEnabled = enabled;

      if (!this._state || this._mode !== 'demo') return;

      this._syncBotPresenceInState();
      this._saveToLocalStorage();
      this._broadcastDemo({
        type: 'BOT_STATE',
        botsEnabled: this._botsEnabled,
        bots: this._extractBotPlayers()
      });

      if (this._botsEnabled && this.isHost()) {
        this._startBots();
      } else {
        this._stopBots();
      }

      this._emitStateChange();
    }

    sendCursor(nx, ny, active, laserActive) {
      if (!this._state || !this._localPlayerId) return;
      const player = this._state.players[this._localPlayerId];
      if (!player) return;

      const cx = clamp(Number(nx) || 0.5, 0, 1);
      const cy = clamp(Number(ny) || 0.5, 0, 1);
      const isActive = Boolean(active);
      const isLaser = Boolean(laserActive);
      const activeChanged = !player.cursor || player.cursor.active !== isActive || Boolean(player.cursor.laserActive) !== isLaser;

      player.cursor = { nx: cx, ny: cy, active: isActive, laserActive: isLaser };
      player.lastSeen = Date.now();

      const now = Date.now();
      const elapsed = now - this._lastCursorSentAt;

      if (activeChanged || elapsed >= CURSOR_THROTTLE_MS) {
        if (this._pendingCursorTimer) {
          clearTimeout(this._pendingCursorTimer);
          this._pendingCursorTimer = null;
        }
        this._flushCursor(cx, cy, isActive, isLaser);
      } else {
        this._lastCursorPayload = { nx: cx, ny: cy, active: isActive, laserActive: isLaser };
        if (!this._pendingCursorTimer) {
          this._pendingCursorTimer = setTimeout(() => {
            this._pendingCursorTimer = null;
            if (this._lastCursorPayload) {
              this._flushCursor(
                this._lastCursorPayload.nx,
                this._lastCursorPayload.ny,
                this._lastCursorPayload.active,
                this._lastCursorPayload.laserActive
              );
            }
          }, CURSOR_THROTTLE_MS - elapsed);
        }
      }
    }

    _flushCursor(nx, ny, active, laserActive) {
      if (!this._roomId || !this._localPlayerId) return;
      this._lastCursorSentAt = Date.now();
      const cursorObj = { nx, ny, active, laserActive: Boolean(laserActive) };

      if (this._mode === 'firebase' && this._fb) {
        const { dbMod, db } = this._fb;
        const cRef = dbMod.ref(db, `rooms/${this._roomId}/players/${this._localPlayerId}/cursor`);
        dbMod.set(cRef, cursorObj).catch(() => {});
      } else {
        this._broadcastDemo({
          type: 'CURSOR',
          playerId: this._localPlayerId,
          cursor: cursorObj,
          lastSeen: this._lastCursorSentAt
        });
      }
    }

    publishFishSnapshot(fishesMap) {
      if (!this._state || !fishesMap || !this.isHost()) return;

      const now = Date.now();
      if (now - this._lastSnapshotSentAt < SNAPSHOT_THROTTLE_MS) return;
      this._lastSnapshotSentAt = now;

      this._state.fishes = fishesMap;

      if (this._mode === 'firebase' && this._fb) {
        const { dbMod, db } = this._fb;
        const fRef = dbMod.ref(db, `rooms/${this._roomId}/fishes`);
        dbMod.set(fRef, stripUndefined(fishesMap)).catch(() => {});
      } else {
        this._broadcastDemo({
          type: 'FISH_SNAPSHOT',
          fishes: safeClone(fishesMap),
          ts: now
        });
        if (now - this._lastStorageSnapshotAt >= STORAGE_SNAPSHOT_MS) {
          this._lastStorageSnapshotAt = now;
          this._saveToLocalStorage();
        }
      }
    }

    addFood(pellet) {
      if (!this._state || !pellet) return;
      const item = {
        id: pellet.id || generateId('food'),
        nx: clamp(Number(pellet.nx) || 0.5, 0.02, 0.98),
        ny: clamp(Number(pellet.ny) || 0.15, 0.02, 0.95),
        foodId: pellet.foodId || 'basic',
        ownerId: pellet.ownerId || this._localPlayerId,
        ownerName: pellet.ownerName || this._localPlayerName,
        createdAt: pellet.createdAt || Date.now(),
        eaten: Boolean(pellet.eaten)
      };

      this._state.foods = this._state.foods || {};
      this._state.foods[item.id] = item;
      this._pruneOldFoods();

      if (this._mode === 'firebase' && this._fb) {
        const { dbMod, db } = this._fb;
        dbMod.set(dbMod.ref(db, `rooms/${this._roomId}/foods/${item.id}`), stripUndefined(item)).catch(() => {});
        if (this._state.foodStock) {
          dbMod.set(dbMod.ref(db, `rooms/${this._roomId}/foodStock`), this._serializeFoodStock(this._state.foodStock)).catch(() => {});
        }
      } else {
        this._saveToLocalStorage();
        this._broadcastDemo({
          type: 'ADD_FOOD',
          pellet: item,
          foodStock: this._serializeFoodStock(this._state.foodStock)
        });
      }

      this._emitStateChange();
    }

    markFoodEaten(foodId) {
      if (!this._state || !this._state.foods || !foodId) return;
      const food = this._state.foods[foodId];
      if (!food || food.eaten) return;

      food.eaten = true;
      food.eatenAt = Date.now();

      if (this._mode === 'firebase' && this._fb) {
        const { dbMod, db } = this._fb;
        dbMod.remove(dbMod.ref(db, `rooms/${this._roomId}/foods/${foodId}`)).catch(() => {});
      } else {
        this._saveToLocalStorage();
        this._broadcastDemo({ type: 'FOOD_EATEN', foodId });
      }
    }

    spawnDrop(drop) {
      if (!this._state || !drop) return;
      const item = {
        id: drop.id || generateId('drop'),
        kind: drop.kind === 'pearl' ? 'pearl' : 'coin',
        value: Number(drop.value) > 0 ? Number(drop.value) : (drop.kind === 'pearl' ? 1 : 10),
        nx: clamp(Number(drop.nx) || 0.5, 0.05, 0.95),
        ny: clamp(Number(drop.ny) || 0.5, 0.12, 0.88),
        createdAt: drop.createdAt || Date.now(),
        collectedBy: drop.collectedBy || null
      };

      this._state.drops = this._state.drops || {};
      this._state.drops[item.id] = item;
      this._pruneOldDrops();

      if (this._mode === 'firebase' && this._fb) {
        const { dbMod, db } = this._fb;
        dbMod.set(dbMod.ref(db, `rooms/${this._roomId}/drops/${item.id}`), stripUndefined(item)).catch(() => {});
      } else {
        this._saveToLocalStorage();
        this._broadcastDemo({ type: 'SPAWN_DROP', drop: item });
      }

      this._emitStateChange();
    }

    claimDrop(dropId, playerId, playerName) {
      if (!this._state || !this._state.drops || !dropId) return false;
      if (this._claimedDropIds.has(dropId)) return false;

      const drop = this._state.drops[dropId];
      if (!drop || drop.collectedBy) return false;

      const pid = playerId || this._localPlayerId;
      const pName = playerName || (this._state.players[pid] ? this._state.players[pid].name : this._localPlayerName);

      // Atomic check in localStorage for Demo Mode so 2 tabs never double-claim simultaneously
      if (this._mode === 'demo') {
        const latest = this._readFromLocalStorage();
        if (latest && latest.drops) {
          const storedDrop = latest.drops[dropId];
          if (!storedDrop || storedDrop.collectedBy) {
            delete this._state.drops[dropId];
            this._claimedDropIds.add(dropId);
            return false;
          }
        }
      }

      this._claimedDropIds.add(dropId);
      drop.collectedBy = pid;

      const kind = drop.kind === 'pearl' ? 'pearl' : 'coin';
      const val = Number(drop.value) || (kind === 'pearl' ? 1 : 10);
      const nx = drop.nx;
      const ny = drop.ny;

      delete this._state.drops[dropId];

      this._state.pool = this._state.pool || { coins: 0, pearls: 0 };
      if (kind === 'pearl') {
        this._state.pool.pearls = (this._state.pool.pearls || 0) + val;
      } else {
        this._state.pool.coins = (this._state.pool.coins || 0) + val;
      }

      const bonusScore = kind === 'pearl' ? 15 : Math.max(0, val - SCORE_WEIGHTS.collects);
      const updatedStats = this._applyStatIncrementLocal(pid, 'collects', 1, bonusScore);

      const fxPayload = {
        dropId,
        kind,
        value: val,
        nx,
        ny,
        playerId: pid,
        playerName: pName
      };

      if (this._mode === 'firebase' && this._fb) {
        this._claimDropFirebase(dropId, pid, pName, kind, val, nx, ny, bonusScore);
      } else {
        this._saveToLocalStorage();
        this._broadcastDemo({
          type: 'CLAIM_DROP',
          dropId,
          playerId: pid,
          playerName: pName,
          kind,
          value: val,
          nx,
          ny,
          pool: safeClone(this._state.pool),
          stats: updatedStats ? safeClone(updatedStats) : null
        });
      }

      if (this._cb.onCollectFX) {
        this._cb.onCollectFX(fxPayload);
      }
      this._emitStateChange();
      return true;
    }

    _claimDropFirebase(dropId, pid, pName, kind, val, nx, ny, bonusScore) {
      const { dbMod, db } = this._fb;
      const dropRef = dbMod.ref(db, `rooms/${this._roomId}/drops/${dropId}`);

      dbMod.runTransaction(dropRef, (current) => {
        if (!current || current.collectedBy) return; // abort
        return null; // remove claimed drop atomically
      }).then((result) => {
        if (!result.committed) return;
        const poolField = kind === 'pearl' ? 'pearls' : 'coins';
        const poolRef = dbMod.ref(db, `rooms/${this._roomId}/pool/${poolField}`);
        dbMod.runTransaction(poolRef, (cur) => (Number(cur) || 0) + val).catch(() => {});

        const statsRef = dbMod.ref(db, `rooms/${this._roomId}/players/${pid}/stats`);
        dbMod.runTransaction(statsRef, (cur) => {
          const s = cur || { feeds: 0, collects: 0, hearts: 0, score: 0 };
          s.collects = (s.collects || 0) + 1;
          s.score = (s.score || 0) + SCORE_WEIGHTS.collects + bonusScore;
          return s;
        }).catch(() => {});

        this._pushFirebaseEvent({
          kind: 'collectFX',
          senderId: this._localPlayerId,
          dropId,
          dropKind: kind,
          value: val,
          nx,
          ny,
          playerId: pid,
          playerName: pName
        });
      }).catch(() => {});
    }

    applyPurchase({ costCoins = 0, costPearls = 0, newFish = null, newCoral = null, foodPack = null, buyerName = '' }) {
      if (!this._state) return false;
      this._state.pool = this._state.pool || { coins: 0, pearls: 0 };

      const cCost = Math.max(0, Number(costCoins) || 0);
      const pCost = Math.max(0, Number(costPearls) || 0);

      if ((this._state.pool.coins || 0) < cCost || (this._state.pool.pearls || 0) < pCost) {
        return false;
      }

      this._state.pool.coins -= cCost;
      this._state.pool.pearls -= pCost;

      const purchasedParts = [];

      if (newFish && newFish.id) {
        this._state.fishes = this._state.fishes || {};
        this._state.fishes[newFish.id] = safeClone(newFish);
        this._fishTargets[newFish.id] = {
          nx: newFish.nx,
          ny: newFish.ny,
          vx: newFish.vx || 0,
          vy: newFish.vy || 0,
          receivedAt: performance.now()
        };
        const sp = Aquarium.SPECIES && Aquarium.SPECIES[newFish.speciesId];
        purchasedParts.push('cá ' + (newFish.name || (sp ? sp.name : 'mới')));
      }

      if (newCoral) {
        const coralId = typeof newCoral === 'string' ? newCoral : newCoral.id;
        this._state.corals = Array.isArray(this._state.corals) ? this._state.corals : [];
        if (coralId && this._state.corals.indexOf(coralId) === -1) {
          this._state.corals.push(coralId);
        }
        const coralDef = Aquarium.CORALS && Aquarium.CORALS[coralId];
        purchasedParts.push('san hô ' + (coralDef ? coralDef.name : coralId));
      }

      if (foodPack) {
        const fId = foodPack.foodId || foodPack.id;
        const amt = foodPack.amount != null ? Number(foodPack.amount) : Number(foodPack.packSize || 0);
        if (fId && Number.isFinite(amt) && amt > 0) {
          this._state.foodStock = this._state.foodStock || { basic: Infinity, bloodworm: 0, royal_algae: 0 };
          const cur = Number.isFinite(this._state.foodStock[fId]) ? this._state.foodStock[fId] : 0;
          this._state.foodStock[fId] = cur + amt;
          const foodDef = Aquarium.FOODS && Aquarium.FOODS[fId];
          purchasedParts.push((foodDef ? foodDef.name : fId) + ' (+' + amt + ')');
        }
      }

      const who = buyerName || this._localPlayerName;
      const summaryText = purchasedParts.length > 0
        ? `${who} đã mua ${purchasedParts.join(', ')} cho hồ chung!`
        : `${who} đã mua vật phẩm mới cho hồ chung!`;

      const sysMsg = this._appendChatLocal(summaryText, true);

      if (this._mode === 'firebase' && this._fb) {
        const { dbMod, db } = this._fb;
        const updates = {};
        updates[`rooms/${this._roomId}/pool`] = stripUndefined(this._state.pool);
        updates[`rooms/${this._roomId}/foodStock`] = this._serializeFoodStock(this._state.foodStock);
        updates[`rooms/${this._roomId}/corals`] = this._state.corals.slice();
        if (newFish && newFish.id) {
          updates[`rooms/${this._roomId}/fishes/${newFish.id}`] = stripUndefined(this._state.fishes[newFish.id]);
        }
        updates[`rooms/${this._roomId}/chat`] = stripUndefined(this._state.chat);
        dbMod.update(dbMod.ref(db), updates).catch(() => {});
      } else {
        this._saveToLocalStorage();
        this._broadcastDemo({
          type: 'APPLY_PURCHASE',
          pool: safeClone(this._state.pool),
          foodStock: this._serializeFoodStock(this._state.foodStock),
          corals: this._state.corals.slice(),
          newFish: newFish ? safeClone(this._state.fishes[newFish.id]) : null,
          chatMsg: sysMsg
        });
      }

      this._emitStateChange();
      return true;
    }

    sendRipple(nx, ny, color) {
      if (!this._state) return;
      const payload = {
        nx: clamp(Number(nx) || 0.5, 0, 1),
        ny: clamp(Number(ny) || 0.5, 0, 1),
        color: color || this._localColor || '#38bdf8',
        playerId: this._localPlayerId,
        playerName: this._localPlayerName
      };

      if (this._cb.onRipple) {
        this._cb.onRipple(payload);
      }

      if (this._mode === 'firebase' && this._fb) {
        this._pushFirebaseEvent(Object.assign({ kind: 'ripple', senderId: this._localPlayerId }, payload));
      } else {
        this._broadcastDemo(Object.assign({ type: 'RIPPLE' }, payload));
      }
    }

    sendEmote(nx, ny, emoji) {
      if (!this._state || !emoji) return;
      const payload = {
        nx: clamp(Number(nx) || 0.5, 0.05, 0.95),
        ny: clamp(Number(ny) || 0.5, 0.08, 0.9),
        emoji: String(emoji),
        playerId: this._localPlayerId,
        playerName: this._localPlayerName
      };

      if (this._cb.onEmote) {
        this._cb.onEmote(payload);
      }

      if (this._mode === 'firebase' && this._fb) {
        this._pushFirebaseEvent(Object.assign({ kind: 'emote', senderId: this._localPlayerId }, payload));
      } else {
        this._broadcastDemo(Object.assign({ type: 'EMOTE' }, payload));
      }
    }

    sendHeart(fishId, nx, ny) {
      if (!this._state || !fishId) return;
      const fish = this._state.fishes && this._state.fishes[fishId];
      const hx = clamp(Number(nx != null ? nx : (fish ? fish.nx : 0.5)), 0, 1);
      const hy = clamp(Number(ny != null ? ny : (fish ? fish.ny : 0.5)), 0, 1);

      if (fish) {
        fish.happiness = Math.min(100, (Number(fish.happiness) || 50) + 12);
        fish.vibrancy = Math.min(1, (Number(fish.vibrancy) || 0.7) + 0.015);
        fish.careStats = fish.careStats || {};
        fish.careStats[this._localPlayerName] = (fish.careStats[this._localPlayerName] || 0) + 1;
      }

      const updatedStats = this._applyStatIncrementLocal(this._localPlayerId, 'hearts', 1, 0);

      const payload = {
        fishId,
        nx: hx,
        ny: hy,
        playerId: this._localPlayerId,
        playerName: this._localPlayerName
      };

      if (this._cb.onHeart) {
        this._cb.onHeart(payload);
      }

      if (this._mode === 'firebase' && this._fb) {
        const { dbMod, db } = this._fb;
        if (fish) {
          dbMod.update(dbMod.ref(db, `rooms/${this._roomId}/fishes/${fishId}`), {
            happiness: fish.happiness,
            vibrancy: fish.vibrancy
          }).catch(() => {});
        }
        if (updatedStats) {
          dbMod.set(dbMod.ref(db, `rooms/${this._roomId}/players/${this._localPlayerId}/stats`), updatedStats).catch(() => {});
        }
        this._pushFirebaseEvent(Object.assign({ kind: 'heart', senderId: this._localPlayerId }, payload));
      } else {
        this._saveToLocalStorage();
        this._broadcastDemo({
          type: 'HEART',
          fishId,
          nx: hx,
          ny: hy,
          playerId: this._localPlayerId,
          playerName: this._localPlayerName,
          happiness: fish ? fish.happiness : null,
          vibrancy: fish ? fish.vibrancy : null,
          stats: updatedStats ? safeClone(updatedStats) : null
        });
      }

      this._emitStateChange();
    }

    sendChat(text, isSystem = false) {
      if (!this._state) return;
      const trimmed = String(text || '').trim().slice(0, 200);
      if (!trimmed) return;

      const msg = this._appendChatLocal(trimmed, Boolean(isSystem));
      if (!msg) return;

      if (this._mode === 'firebase' && this._fb) {
        const { dbMod, db } = this._fb;
        dbMod.set(dbMod.ref(db, `rooms/${this._roomId}/chat`), stripUndefined(this._state.chat)).catch(() => {});
      } else {
        this._saveToLocalStorage();
        this._broadcastDemo({ type: 'CHAT', message: msg });
      }

      this._emitStateChange();
    }

    incrementStat(playerId, field, amount = 1) {
      if (!this._state) return;
      const pid = playerId || this._localPlayerId;
      const amt = Number(amount) || 0;
      if (!pid || amt === 0) return;

      const updatedStats = this._applyStatIncrementLocal(pid, field, amt, 0);
      if (!updatedStats) return;

      if (this._mode === 'firebase' && this._fb) {
        const { dbMod, db } = this._fb;
        const updates = {};
        updates[`rooms/${this._roomId}/players/${pid}/stats`] = updatedStats;
        if (field === 'feeds' && this._state.foodStock) {
          updates[`rooms/${this._roomId}/foodStock`] = this._serializeFoodStock(this._state.foodStock);
        }
        dbMod.update(dbMod.ref(db), updates).catch(() => {});
      } else {
        this._saveToLocalStorage();
        this._broadcastDemo({
          type: 'STAT_UPDATE',
          playerId: pid,
          stats: safeClone(updatedStats),
          foodStock: field === 'feeds' ? this._serializeFoodStock(this._state.foodStock) : null
        });
      }

      this._emitStateChange();
    }

    // ==================== EXTENDED CO-OP, ENVIRONMENT, BREEDING & AI SYNC ====================

    updateEnvironment(patch) {
      if (!this._state || !patch) return;
      this._state.environment = Object.assign(
        { timeMode: 'auto', theme: 'deep_ocean', unlockedThemes: ['deep_ocean'], coralPositions: {} },
        this._state.environment || {},
        patch
      );
      if (patch.coralPositions) {
        this._state.environment.coralPositions = Object.assign(
          {},
          (this._state.environment.coralPositions || {}),
          patch.coralPositions
        );
      }
      this._syncPath('environment', this._state.environment, 'SYNC_ENV');
      this._emitStateChange();
    }

    buyTheme(themeId, costCoins, costPearls, buyerName) {
      if (!this._state || !themeId) return false;
      this._state.pool = this._state.pool || { coins: 0, pearls: 0 };
      const env = this._state.environment || { timeMode: 'auto', theme: 'deep_ocean', unlockedThemes: ['deep_ocean'], coralPositions: {} };
      const unlocked = Array.isArray(env.unlockedThemes) ? env.unlockedThemes.slice() : ['deep_ocean'];
      if (unlocked.includes(themeId)) {
        this.updateEnvironment({ theme: themeId });
        return true;
      }
      const cCost = Math.max(0, Number(costCoins) || 0);
      const pCost = Math.max(0, Number(costPearls) || 0);
      if ((this._state.pool.coins || 0) < cCost || (this._state.pool.pearls || 0) < pCost) return false;

      this._state.pool.coins -= cCost;
      this._state.pool.pearls -= pCost;
      unlocked.push(themeId);
      env.unlockedThemes = unlocked;
      env.theme = themeId;
      this._state.environment = env;

      const themeDef = Aquarium.THEMES && Aquarium.THEMES[themeId];
      const msg = this._appendChatLocal((buyerName || this._localPlayerName) + ' đã mở khóa chủ đề ' + (themeDef ? themeDef.name : themeId) + '!', true);

      if (this._mode === 'firebase' && this._fb) {
        const { dbMod, db } = this._fb;
        const updates = {};
        updates[`rooms/${this._roomId}/pool`] = stripUndefined(this._state.pool);
        updates[`rooms/${this._roomId}/environment`] = stripUndefined(this._state.environment);
        updates[`rooms/${this._roomId}/chat`] = stripUndefined(this._state.chat);
        dbMod.update(dbMod.ref(db), updates).catch(() => {});
      } else {
        this._saveToLocalStorage();
        this._broadcastDemo({ type: 'SYNC_STATE_PATCH', pool: this._state.pool, environment: this._state.environment, chatMsg: msg });
      }
      this._emitStateChange();
      return true;
    }

    setWorldEvent(ev) {
      if (!this._state) return;
      this._state.worldEvent = ev ? safeClone(ev) : null;
      this._syncPath('worldEvent', this._state.worldEvent, 'SYNC_WORLD_EVENT');
      this._emitStateChange();
    }

    hitWorldEntity(entityId) {
      if (!this._state || !this._state.worldEvent || !Array.isArray(this._state.worldEvent.entities)) {
        return { hit: false, defeated: false, eventCompleted: false };
      }
      const ev = this._state.worldEvent;
      const ent = ev.entities.find((e) => e && e.id === entityId && e.hp > 0);
      if (!ent) return { hit: false, defeated: false, eventCompleted: false };

      ent.hp = Math.max(0, ent.hp - 1);
      const defeated = ent.hp === 0;
      if (defeated) {
        ev.progress = (ev.progress || 0) + 1;
      }
      const aliveCount = ev.entities.filter((e) => e && e.hp > 0).length;
      const eventCompleted = aliveCount === 0 && !ev.resolved;
      if (eventCompleted) {
        ev.resolved = true;
      }

      this._syncPath('worldEvent', ev, 'SYNC_WORLD_EVENT');
      this._emitStateChange();
      return { hit: true, defeated, eventCompleted };
    }

    addEgg(egg) {
      if (!this._state || !egg || !egg.id) return;
      this._state.eggs = this._state.eggs || {};
      this._state.eggs[egg.id] = safeClone(egg);
      this._syncPath('eggs', this._state.eggs, 'SYNC_EGGS');
      this._emitStateChange();
    }

    boostEgg(eggId, ms) {
      if (!this._state || !this._state.eggs || !this._state.eggs[eggId]) return false;
      const egg = this._state.eggs[eggId];
      egg.hatchAt = Math.max(Date.now(), (egg.hatchAt || Date.now()) - (ms || 3000));
      this._syncPath('eggs', this._state.eggs, 'SYNC_EGGS');
      this._emitStateChange();
      return true;
    }

    hatchEgg(eggId, newFish) {
      if (!this._state) return;
      if (this._state.eggs) {
        delete this._state.eggs[eggId];
      }
      if (newFish && newFish.id) {
        this._state.fishes = this._state.fishes || {};
        this._state.fishes[newFish.id] = safeClone(newFish);
        this._fishTargets[newFish.id] = {
          nx: newFish.nx,
          ny: newFish.ny,
          vx: newFish.vx || 0,
          vy: newFish.vy || 0,
          receivedAt: performance.now()
        };
      }
      const msg = newFish ? this._appendChatLocal('🥚 Trứng cá lai đã nở ra bé ' + newFish.name + '!', true) : null;
      if (this._mode === 'firebase' && this._fb) {
        const { dbMod, db } = this._fb;
        const updates = {};
        updates[`rooms/${this._roomId}/eggs/${eggId}`] = null;
        if (newFish && newFish.id) updates[`rooms/${this._roomId}/fishes/${newFish.id}`] = stripUndefined(newFish);
        if (msg) updates[`rooms/${this._roomId}/chat`] = stripUndefined(this._state.chat);
        dbMod.update(dbMod.ref(db), updates).catch(() => {});
      } else {
        this._saveToLocalStorage();
        this._broadcastDemo({
          type: 'SYNC_STATE_PATCH',
          eggs: this._state.eggs,
          newFish: newFish ? safeClone(newFish) : null,
          chatMsg: msg
        });
      }
      this._emitStateChange();
    }

    updateFishMeta(fishId, patch) {
      if (!this._state || !this._state.fishes || !this._state.fishes[fishId] || !patch) return;
      const fish = this._state.fishes[fishId];
      if (patch.name != null) fish.name = String(patch.name).trim().slice(0, 28) || fish.name;
      if (patch.accessory != null) fish.accessory = patch.accessory;
      if (patch.backstory != null) fish.backstory = patch.backstory;

      if (this._mode === 'firebase' && this._fb) {
        const { dbMod, db } = this._fb;
        dbMod.update(dbMod.ref(db, `rooms/${this._roomId}/fishes/${fishId}`), stripUndefined(patch)).catch(() => {});
      } else {
        this._saveToLocalStorage();
        this._broadcastDemo({ type: 'FISH_META', fishId, patch });
      }
      this._emitStateChange();
    }

    recordQuestMetric(metric, delta) {
      if (!this._state || !metric) return;
      this._state.quests = this._normalizeQuests(this._state.quests);
      this._state.quests.progress[metric] = (Number(this._state.quests.progress[metric]) || 0) + (Number(delta) || 1);
      this._syncPath('quests', this._state.quests, 'SYNC_QUESTS');
      this._emitStateChange();
    }

    claimQuestReward(questId, rewardCoins, rewardPearls, unlockMythic, claimerName) {
      if (!this._state || !questId) return false;
      this._state.quests = this._normalizeQuests(this._state.quests);
      if (this._state.quests.claimed[questId]) return false;

      this._state.quests.claimed[questId] = true;
      this._state.pool = this._state.pool || { coins: 0, pearls: 0 };
      this._state.pool.coins += Math.max(0, Number(rewardCoins) || 0);
      this._state.pool.pearls += Math.max(0, Number(rewardPearls) || 0);

      this._state.unlockedMythics = Array.isArray(this._state.unlockedMythics) ? this._state.unlockedMythics : [];
      if (unlockMythic && !this._state.unlockedMythics.includes(unlockMythic)) {
        this._state.unlockedMythics.push(unlockMythic);
      }

      const qDef = (Aquarium.QUESTS || []).find((q) => q.id === questId);
      const msg = this._appendChatLocal(
        '🎯 ' + (claimerName || this._localPlayerName) + ' đã nhận thưởng nhiệm vụ "' + (qDef ? qDef.title : questId) + '" (+' + rewardCoins + ' Xu, +' + rewardPearls + ' Ngọc)!',
        true
      );

      if (this._mode === 'firebase' && this._fb) {
        const { dbMod, db } = this._fb;
        const updates = {};
        updates[`rooms/${this._roomId}/quests`] = stripUndefined(this._state.quests);
        updates[`rooms/${this._roomId}/pool`] = stripUndefined(this._state.pool);
        updates[`rooms/${this._roomId}/unlockedMythics`] = this._state.unlockedMythics.slice();
        updates[`rooms/${this._roomId}/chat`] = stripUndefined(this._state.chat);
        dbMod.update(dbMod.ref(db), updates).catch(() => {});
      } else {
        this._saveToLocalStorage();
        this._broadcastDemo({
          type: 'SYNC_STATE_PATCH',
          quests: this._state.quests,
          pool: this._state.pool,
          unlockedMythics: this._state.unlockedMythics,
          chatMsg: msg
        });
      }
      this._emitStateChange();
      return true;
    }

    createCustomFish({ fish, costCoins, costPearls, useFreeCredit, buyerName }) {
      if (!this._state || !fish || !fish.id) return false;
      this._state.pool = this._state.pool || { coins: 0, pearls: 0 };
      const credits = Number(this._state.aiFreeCredits) || 0;

      if (useFreeCredit && credits > 0) {
        this._state.aiFreeCredits = credits - 1;
      } else {
        const cCost = Math.max(0, Number(costCoins) || 0);
        const pCost = Math.max(0, Number(costPearls) || 0);
        if ((this._state.pool.coins || 0) < cCost || (this._state.pool.pearls || 0) < pCost) return false;
        this._state.pool.coins -= cCost;
        this._state.pool.pearls -= pCost;
      }

      this._state.fishes = this._state.fishes || {};
      this._state.fishes[fish.id] = safeClone(fish);
      this._fishTargets[fish.id] = {
        nx: fish.nx,
        ny: fish.ny,
        vx: fish.vx || 0,
        vy: fish.vy || 0,
        receivedAt: performance.now()
      };

      const msg = this._appendChatLocal('✨ ' + (buyerName || this._localPlayerName) + ' vừa tạo loài cá độc bản "' + fish.name + '" vào thủy cung!', true);

      if (this._mode === 'firebase' && this._fb) {
        const { dbMod, db } = this._fb;
        const updates = {};
        updates[`rooms/${this._roomId}/pool`] = stripUndefined(this._state.pool);
        updates[`rooms/${this._roomId}/aiFreeCredits`] = this._state.aiFreeCredits;
        updates[`rooms/${this._roomId}/fishes/${fish.id}`] = stripUndefined(this._state.fishes[fish.id]);
        updates[`rooms/${this._roomId}/chat`] = stripUndefined(this._state.chat);
        dbMod.update(dbMod.ref(db), updates).catch(() => {});
      } else {
        this._saveToLocalStorage();
        this._broadcastDemo({
          type: 'SYNC_STATE_PATCH',
          pool: this._state.pool,
          aiFreeCredits: this._state.aiFreeCredits,
          newFish: safeClone(this._state.fishes[fish.id]),
          chatMsg: msg
        });
      }
      this._emitStateChange();
      return true;
    }

    sendAIMessage(text, speakerName) {
      if (!this._state) return;
      const trimmed = String(text || '').trim().slice(0, 320);
      if (!trimmed) return;
      const msg = this._appendChatLocal(trimmed, false, {
        id: 'gemini_ai',
        name: speakerName || 'Gemini Thủy Cung',
        color: '#a78bfa',
        isBot: true,
        isAI: true
      });
      if (!msg) return;

      if (this._mode === 'firebase' && this._fb) {
        const { dbMod, db } = this._fb;
        dbMod.set(dbMod.ref(db, `rooms/${this._roomId}/chat`), stripUndefined(this._state.chat)).catch(() => {});
      } else {
        this._saveToLocalStorage();
        this._broadcastDemo({ type: 'CHAT', message: msg });
      }
      this._emitStateChange();
    }

    _syncPath(key, val, demoType) {
      if (this._mode === 'firebase' && this._fb) {
        const { dbMod, db } = this._fb;
        dbMod.set(dbMod.ref(db, `rooms/${this._roomId}/${key}`), stripUndefined(val)).catch(() => {});
      } else {
        this._saveToLocalStorage();
        this._broadcastDemo({ type: demoType, data: safeClone(val) });
      }
    }

    addPoolBonus(coins, pearls) {
      if (!this._state) return;
      this._state.pool = this._state.pool || { coins: 0, pearls: 0 };
      this._state.pool.coins += Math.max(0, Number(coins) || 0);
      this._state.pool.pearls += Math.max(0, Number(pearls) || 0);
      if (this._mode === 'firebase' && this._fb) {
        const { dbMod, db } = this._fb;
        dbMod.set(dbMod.ref(db, `rooms/${this._roomId}/pool`), stripUndefined(this._state.pool)).catch(() => {});
      } else {
        this._saveToLocalStorage();
        this._broadcastDemo({ type: 'SYNC_STATE_PATCH', pool: safeClone(this._state.pool) });
      }
      this._emitStateChange();
    }

    updateCare(patch) {
      if (!this._state || !patch) return;
      this._state.care = this._normalizeCare(Object.assign({}, this._state.care || {}, patch));
      this._syncPath('care', this._state.care, 'SYNC_CARE');
      this._emitStateChange();
    }

    cleanAlgaeSpot(spotId, playerId, playerName) {
      if (!this._state || !this._state.care || !Array.isArray(this._state.care.algaeSpots)) return false;
      const idx = this._state.care.algaeSpots.findIndex((s) => s && s.id === spotId);
      if (idx === -1) return false;

      this._state.care.algaeSpots.splice(idx, 1);
      this._state.pool = this._state.pool || { coins: 0, pearls: 0 };
      this._state.pool.coins += 8;

      const pid = playerId || this._localPlayerId;
      const updatedStats = pid ? this._applyStatIncrementLocal(pid, 'cleans', 1, 0) : null;

      if (this._mode === 'firebase' && this._fb) {
        const { dbMod, db } = this._fb;
        const updates = {};
        updates[`rooms/${this._roomId}/care`] = stripUndefined(this._state.care);
        updates[`rooms/${this._roomId}/pool`] = stripUndefined(this._state.pool);
        if (pid && updatedStats) updates[`rooms/${this._roomId}/players/${pid}/stats`] = updatedStats;
        dbMod.update(dbMod.ref(db), updates).catch(() => {});
      } else {
        this._saveToLocalStorage();
        this._broadcastDemo({
          type: 'SYNC_STATE_PATCH',
          care: this._state.care,
          pool: this._state.pool,
          statPlayerId: pid,
          statVal: updatedStats ? safeClone(updatedStats) : null
        });
      }
      this._emitStateChange();
      return true;
    }

    buyRelic(relicId, costCoins, costPearls, buyerName) {
      if (!this._state || !relicId) return false;
      this._state.pool = this._state.pool || { coins: 0, pearls: 0 };
      this._state.care = this._normalizeCare(this._state.care);
      if (this._state.care.relics.indexOf(relicId) !== -1) return false;

      const cCost = Math.max(0, Number(costCoins) || 0);
      const pCost = Math.max(0, Number(costPearls) || 0);
      if ((this._state.pool.coins || 0) < cCost || (this._state.pool.pearls || 0) < pCost) return false;

      this._state.pool.coins -= cCost;
      this._state.pool.pearls -= pCost;
      this._state.care.relics.push(relicId);

      const relDef = Aquarium.RELICS && Aquarium.RELICS[relicId];
      const msg = this._appendChatLocal('⚓ ' + (buyerName || this._localPlayerName) + ' đã đặt ' + (relDef ? relDef.name : relicId) + ' xuống đáy bể!', true);

      if (this._mode === 'firebase' && this._fb) {
        const { dbMod, db } = this._fb;
        const updates = {};
        updates[`rooms/${this._roomId}/pool`] = stripUndefined(this._state.pool);
        updates[`rooms/${this._roomId}/care`] = stripUndefined(this._state.care);
        updates[`rooms/${this._roomId}/chat`] = stripUndefined(this._state.chat);
        dbMod.update(dbMod.ref(db), updates).catch(() => {});
      } else {
        this._saveToLocalStorage();
        this._broadcastDemo({
          type: 'SYNC_STATE_PATCH',
          pool: this._state.pool,
          care: this._state.care,
          chatMsg: msg
        });
      }
      this._emitStateChange();
      return true;
    }

    recordEncyclopedia(fish) {
      if (!this._state || !fish) return;
      this._state.encyclopedia = this._state.encyclopedia || {};
      const key = fish.customSpec
        ? ('custom_' + String(fish.customSpec.name || fish.name || fish.speciesId).toLowerCase().replace(/[^a-z0-9\u00c0-\u1ef9]+/g, '_'))
        : (fish.speciesId || 'betta_halfmoon');
      const existing = this._state.encyclopedia[key];
      const sp = Aquarium.SPECIES && Aquarium.SPECIES[fish.speciesId];
      const entry = {
        key,
        name: fish.customSpec ? fish.customSpec.name : (sp ? sp.name : (fish.name || key)),
        speciesId: fish.speciesId || 'betta_halfmoon',
        customSpec: fish.customSpec ? safeClone(fish.customSpec) : (existing ? existing.customSpec : null),
        count: (existing ? (existing.count || 0) : 0) + 1,
        maxGrowth: Math.max(existing ? (existing.maxGrowth || 0) : 0, Number(fish.growth) || 0.85),
        firstSeenAt: existing ? existing.firstSeenAt : Date.now()
      };
      this._state.encyclopedia[key] = entry;
      this._syncPath('encyclopedia', this._state.encyclopedia, 'SYNC_ENCYCLOPEDIA');
    }

    setPomodoro(pomo) {
      if (!this._state) return;
      this._state.pomodoro = pomo ? safeClone(pomo) : null;
      this._syncPath('pomodoro', this._state.pomodoro, 'SYNC_POMODORO');
      this._emitStateChange();
    }

    // ==================== INTERNAL HELPERS ====================

    _applyStatIncrementLocal(playerId, field, amount, bonusScore) {
      if (!this._state || !this._state.players) return null;
      const player = this._state.players[playerId];
      if (!player) return null;

      player.stats = player.stats || { feeds: 0, collects: 0, hearts: 0, cleans: 0, score: 0 };
      if (field === 'feeds' || field === 'collects' || field === 'hearts' || field === 'cleans') {
        player.stats[field] = (Number(player.stats[field]) || 0) + amount;
      }
      const weight = SCORE_WEIGHTS[field] || 0;
      player.stats.score = (Number(player.stats.score) || 0) + (weight * amount) + (bonusScore || 0);
      return player.stats;
    }

    _appendChatLocal(text, isSystem, customSender) {
      if (!this._state) return null;
      this._state.chat = Array.isArray(this._state.chat) ? this._state.chat : [];

      const sender = customSender || {
        id: isSystem ? 'system' : this._localPlayerId,
        name: isSystem ? 'Hệ thống' : this._localPlayerName,
        color: isSystem ? '#38bdf8' : this._localColor,
        isBot: false
      };

      const msg = {
        id: generateId('msg'),
        senderId: sender.id,
        senderName: sender.name,
        color: sender.color,
        text,
        isSystem: Boolean(isSystem),
        isBot: Boolean(sender.isBot),
        isAI: Boolean(sender.isAI),
        createdAt: Date.now()
      };

      this._seenChatIds.add(msg.id);
      this._state.chat.push(msg);
      if (this._state.chat.length > CHAT_LIMIT) {
        this._state.chat = this._state.chat.slice(-CHAT_LIMIT);
      }
      return msg;
    }

    _computeHostId(players) {
      if (!players) return null;
      const onlineHumans = Object.keys(players)
        .filter((id) => {
          const p = players[id];
          return p && p.online === true && !p.isBot;
        })
        .sort();
      return onlineHumans.length > 0 ? onlineHumans[0] : null;
    }

    _countOnlineHumans() {
      if (!this._state || !this._state.players) return 0;
      let count = 0;
      const keys = Object.keys(this._state.players);
      for (let i = 0; i < keys.length; i++) {
        const p = this._state.players[keys[i]];
        if (p && p.online === true && !p.isBot) count++;
      }
      return count;
    }

    _pickPlayerColor(existingPlayers) {
      const palette = (Aquarium.PLAYER_COLORS && Aquarium.PLAYER_COLORS.length)
        ? Aquarium.PLAYER_COLORS
        : DEFAULT_COLORS;

      const used = new Set();
      if (existingPlayers) {
        Object.keys(existingPlayers).forEach((id) => {
          const p = existingPlayers[id];
          if (p && p.online && p.color) used.add(p.color);
        });
      }

      for (let i = 0; i < palette.length; i++) {
        if (!used.has(palette[i])) return palette[i];
      }
      return palette[Math.floor(Math.random() * palette.length)];
    }

    _createPlayerObject(id, name, color, isBot) {
      return {
        id,
        name,
        color,
        isBot: Boolean(isBot),
        online: true,
        lastSeen: Date.now(),
        cursor: { nx: 0.5, ny: 0.5, active: false, laserActive: false },
        stats: { feeds: 0, collects: 0, hearts: 0, cleans: 0, score: 0 }
      };
    }

    _getAllFoodIds() {
      const foods = Aquarium.FOODS ? Object.keys(Aquarium.FOODS) : [];
      if (foods.length > 0) return foods;
      return ['basic', 'floating_flakes', 'sinking_wafer', 'bloodworm', 'brine_shrimp', 'royal_algae', 'golden_nectar'];
    }

    _serializeFoodStock(stock) {
      const s = stock || {};
      const out = {};
      const ids = this._getAllFoodIds();
      for (let i = 0; i < ids.length; i++) {
        const fid = ids[i];
        if (fid === 'basic') {
          out[fid] = Number.isFinite(s.basic) ? s.basic : INF_SENTINEL;
        } else {
          out[fid] = Number.isFinite(s[fid]) ? s[fid] : 0;
        }
      }
      return out;
    }

    _normalizeFoodStock(rawStock) {
      const s = rawStock || {};
      const out = {};
      const ids = this._getAllFoodIds();
      for (let i = 0; i < ids.length; i++) {
        const fid = ids[i];
        if (fid === 'basic') {
          out.basic = (s.basic === null || s.basic === undefined || s.basic < 0 || !Number.isFinite(Number(s.basic)))
            ? Infinity
            : Number(s.basic);
        } else {
          out[fid] = Math.max(0, Number(s[fid]) || 0);
        }
      }
      return out;
    }

    _normalizeState(raw, roomId, mode) {
      const src = raw || {};
      const chatArr = toArray(src.chat)
        .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
        .slice(-CHAT_LIMIT);

      for (let i = 0; i < chatArr.length; i++) {
        if (chatArr[i] && chatArr[i].id) {
          this._seenChatIds.add(chatArr[i].id);
        }
      }

      const players = src.players && typeof src.players === 'object' ? src.players : {};
      Object.keys(players).forEach((pid) => {
        const p = players[pid];
        if (p) {
          p.stats = p.stats || { feeds: 0, collects: 0, hearts: 0, cleans: 0, score: 0 };
          p.cursor = p.cursor || { nx: 0.5, ny: 0.5, active: false, laserActive: false };
        }
      });

      const drops = src.drops && typeof src.drops === 'object' ? src.drops : {};
      Object.keys(drops).forEach((did) => {
        if (this._claimedDropIds.has(did) || (drops[did] && drops[did].collectedBy)) {
          delete drops[did];
        }
      });

      return {
        roomId: roomId || src.roomId,
        mode: mode || src.mode || 'demo',
        pool: {
          coins: Number(src.pool && src.pool.coins) || 0,
          pearls: Number(src.pool && src.pool.pearls) || 0
        },
        foodStock: this._normalizeFoodStock(src.foodStock),
        corals: toArray(src.corals),
        fishes: src.fishes && typeof src.fishes === 'object' ? src.fishes : {},
        foods: src.foods && typeof src.foods === 'object' ? src.foods : {},
        drops,
        players,
        chat: chatArr,
        environment: this._normalizeEnvironment(src.environment),
        worldEvent: src.worldEvent || null,
        eggs: src.eggs && typeof src.eggs === 'object' ? src.eggs : {},
        quests: this._normalizeQuests(src.quests),
        unlockedMythics: toArray(src.unlockedMythics),
        aiFreeCredits: src.aiFreeCredits != null ? Math.max(0, Number(src.aiFreeCredits) || 0) : 1,
        care: this._normalizeCare(src.care),
        encyclopedia: src.encyclopedia && typeof src.encyclopedia === 'object' ? src.encyclopedia : {},
        pomodoro: src.pomodoro || null
      };
    }

    _normalizeCare(rawCare) {
      const c = rawCare && typeof rawCare === 'object' ? rawCare : {};
      return {
        algaeSpots: toArray(c.algaeSpots),
        aeratorOn: c.aeratorOn !== false,
        bubbleHoopOn: Boolean(c.bubbleHoopOn),
        musicBoxOn: Boolean(c.musicBoxOn),
        relics: toArray(c.relics),
        chestOpenUntil: Number(c.chestOpenUntil) || 0
      };
    }

    _normalizeEnvironment(rawEnv) {
      const e = rawEnv && typeof rawEnv === 'object' ? rawEnv : {};
      const unlocked = toArray(e.unlockedThemes);
      if (unlocked.indexOf('deep_ocean') === -1) unlocked.unshift('deep_ocean');
      return {
        timeMode: e.timeMode || 'auto',
        theme: e.theme || 'deep_ocean',
        unlockedThemes: unlocked,
        coralPositions: e.coralPositions && typeof e.coralPositions === 'object' ? e.coralPositions : {}
      };
    }

    _normalizeQuests(rawQuests) {
      const q = rawQuests && typeof rawQuests === 'object' ? rawQuests : {};
      const p = q.progress && typeof q.progress === 'object' ? q.progress : {};
      return {
        progress: {
          feeds: Number(p.feeds) || 0,
          collects: Number(p.collects) || 0,
          hearts: Number(p.hearts) || 0,
          eventsOrBreeds: Number(p.eventsOrBreeds) || 0
        },
        claimed: q.claimed && typeof q.claimed === 'object' ? q.claimed : {}
      };
    }

    _defaultStarterState(roomId, mode) {
      return {
        roomId,
        mode,
        pool: { coins: 150, pearls: 3 },
        foodStock: { basic: Infinity, bloodworm: 5, royal_algae: 2 },
        corals: ['neon_staghorn'],
        fishes: {},
        foods: {},
        drops: {},
        players: {},
        chat: []
      };
    }

    _pruneOldFoods() {
      if (!this._state || !this._state.foods) return;
      const now = Date.now();
      const keys = Object.keys(this._state.foods);
      for (let i = 0; i < keys.length; i++) {
        const f = this._state.foods[keys[i]];
        if (!f || (f.eaten && now - (f.eatenAt || f.createdAt || 0) > 2500) || (now - (f.createdAt || 0) > 45000)) {
          delete this._state.foods[keys[i]];
        }
      }
    }

    _pruneOldDrops() {
      if (!this._state || !this._state.drops) return;
      const now = Date.now();
      const keys = Object.keys(this._state.drops);
      for (let i = 0; i < keys.length; i++) {
        const d = this._state.drops[keys[i]];
        if (!d || d.collectedBy || (now - (d.createdAt || 0) > 65000)) {
          delete this._state.drops[keys[i]];
        }
      }
    }

    _emitStateChange() {
      if (!this._state) return;
      const nowHost = this.isHost();
      if (nowHost !== this._wasHost) {
        this._wasHost = nowHost;
        if (this.isHost() && this._mode === 'demo' && this._botsEnabled) {
          this._startBots();
        }
        this._emitConnection({
          mode: this._mode,
          connected: true,
          isHost: nowHost,
          roomId: this._roomId
        });
      }
      if (this._cb.onStateChange) {
        this._cb.onStateChange(this._state);
      }
    }

    _emitConnection(info) {
      if (this._cb.onConnectionChange) {
        this._cb.onConnectionChange(info);
      }
    }

    // ==================== DEMO MODE (BroadcastChannel + localStorage) ====================

    _joinDemoRoom(roomId, playerName, isCreate, factory) {
      this._mode = 'demo';

      let loaded = null;
      if (!isCreate) {
        loaded = this._readFromLocalStorage();
      }

      if (loaded) {
        this._state = this._normalizeState(loaded, roomId, 'demo');
      } else {
        const starter = factory(roomId, 'demo');
        this._state = this._normalizeState(starter, roomId, 'demo');
      }

      this._localColor = this._pickPlayerColor(this._state.players);
      this._state.players[this._localPlayerId] = this._createPlayerObject(
        this._localPlayerId,
        playerName,
        this._localColor,
        false
      );

      // Reconcile stale offline humans from previous closed sessions
      this._sweepStalePlayers(false);

      // Auto-manage bots: active when only 1 human tab is present
      const humanCount = this._countOnlineHumans();
      this._botsEnabled = this._userBotOverride !== null ? this._userBotOverride : (humanCount <= 1);
      this._syncBotPresenceInState();

      this._initFishTargetsFromState();
      this._saveToLocalStorage();
      this._setupDemoTransport(roomId);

      this._broadcastDemo({
        type: 'PLAYER_JOIN',
        player: safeClone(this._state.players[this._localPlayerId])
      });

      if (this._botsEnabled && this.isHost()) {
        this._startBots();
      }
    }

    _setupDemoTransport(roomId) {
      this._cleanupDemoTransport();

      if (typeof BroadcastChannel !== 'undefined') {
        this._channel = new BroadcastChannel(CHANNEL_PREFIX + roomId);
        this._channel.onmessage = (ev) => {
          if (ev && ev.data) {
            this._handleDemoMessage(ev.data);
          }
        };
      }

      this._storageListener = (ev) => {
        if (!this._roomId || !this._state) return;
        if (ev.key === STORAGE_PREFIX + this._roomId && ev.newValue) {
          try {
            const parsed = JSON.parse(ev.newValue);
            this._mergeStorageState(parsed);
          } catch (e) {
            // Ignore malformed storage data
          }
        }
      };
      global.addEventListener('storage', this._storageListener);

      this._unloadListener = () => {
        if (!this._roomId || !this._state || !this._localPlayerId) return;
        const p = this._state.players && this._state.players[this._localPlayerId];
        if (p) {
          p.online = false;
          p.lastSeen = Date.now();
          p.cursor = { nx: 0.5, ny: 0.5, active: false };
          this._saveToLocalStorage();
        }
        this._broadcastDemo({ type: 'PLAYER_LEAVE', playerId: this._localPlayerId });
      };
      global.addEventListener('pagehide', this._unloadListener);
      global.addEventListener('beforeunload', this._unloadListener);

      this._heartbeatTimer = setInterval(() => {
        if (!this._state || !this._localPlayerId) return;
        const me = this._state.players[this._localPlayerId];
        if (me) {
          me.online = true;
          me.lastSeen = Date.now();
        }
        this._broadcastDemo({
          type: 'PRESENCE',
          player: me ? safeClone(me) : null
        });
        const changed = this._sweepStalePlayers(true);
        if (this.isHost()) {
          this._pruneOldFoods();
          this._pruneOldDrops();
          this._saveToLocalStorage();
        }
        if (changed) {
          this._evaluateAutoBots();
          this._emitStateChange();
        }
      }, HEARTBEAT_INTERVAL_MS);
    }

    _cleanupDemoTransport() {
      if (this._channel) {
        try {
          this._channel.close();
        } catch (e) {}
        this._channel = null;
      }
      if (this._storageListener) {
        global.removeEventListener('storage', this._storageListener);
        this._storageListener = null;
      }
      if (this._unloadListener) {
        global.removeEventListener('pagehide', this._unloadListener);
        global.removeEventListener('beforeunload', this._unloadListener);
        this._unloadListener = null;
      }
    }

    _broadcastDemo(msg) {
      if (!this._channel || !msg) return;
      try {
        this._channel.postMessage(Object.assign({ senderId: this._localPlayerId }, msg));
      } catch (e) {
        // Ignore closed channel
      }
    }

    _readFromLocalStorage() {
      if (!this._roomId) return null;
      try {
        const raw = global.localStorage.getItem(STORAGE_PREFIX + this._roomId);
        return raw ? JSON.parse(raw) : null;
      } catch (e) {
        return null;
      }
    }

    _saveToLocalStorage() {
      if (!this._roomId || !this._state || this._mode !== 'demo') return;
      try {
        const serialized = {
          roomId: this._state.roomId,
          mode: 'demo',
          pool: this._state.pool,
          foodStock: this._serializeFoodStock(this._state.foodStock),
          corals: this._state.corals || [],
          fishes: this._state.fishes || {},
          foods: this._state.foods || {},
          drops: this._state.drops || {},
          players: this._state.players || {},
          chat: (this._state.chat || []).slice(-CHAT_LIMIT)
        };
        global.localStorage.setItem(STORAGE_PREFIX + this._roomId, JSON.stringify(stripUndefined(serialized)));
      } catch (e) {
        // Ignore quota / privacy mode restrictions
      }
    }

    _handleDemoMessage(msg) {
      if (!this._state || !msg || msg.senderId === this._localPlayerId) return;

      switch (msg.type) {
        case 'CURSOR': {
          const p = this._state.players[msg.playerId];
          if (p) {
            p.cursor = msg.cursor || p.cursor;
            p.online = true;
            p.lastSeen = msg.lastSeen || Date.now();
          }
          break;
        }

        case 'PRESENCE': {
          if (msg.player && msg.player.id) {
            const prev = this._state.players[msg.player.id];
            const wasOnline = prev ? prev.online : false;
            this._state.players[msg.player.id] = msg.player;
            if (!wasOnline) {
              this._evaluateAutoBots();
              this._emitStateChange();
            }
          }
          break;
        }

        case 'PLAYER_JOIN': {
          if (msg.player && msg.player.id) {
            this._state.players[msg.player.id] = msg.player;
            this._evaluateAutoBots();
            if (this.isHost()) {
              this._saveToLocalStorage();
              this._broadcastDemo({
                type: 'STATE_SYNC',
                state: this._exportSerializableState()
              });
            }
            this._emitStateChange();
          }
          break;
        }

        case 'PLAYER_LEAVE': {
          const p = this._state.players[msg.playerId];
          if (p) {
            p.online = false;
            p.lastSeen = Date.now();
            p.cursor = { nx: 0.5, ny: 0.5, active: false };
            this._evaluateAutoBots();
            this._emitStateChange();
          }
          break;
        }

        case 'STATE_SYNC': {
          if (msg.state) {
            this._mergeStorageState(msg.state);
          }
          break;
        }

        case 'FISH_SNAPSHOT': {
          if (!this.isHost() && msg.fishes) {
            this._applyRemoteFishSnapshot(msg.fishes);
          }
          break;
        }

        case 'ADD_FOOD': {
          if (msg.pellet && msg.pellet.id) {
            this._state.foods = this._state.foods || {};
            this._state.foods[msg.pellet.id] = msg.pellet;
            if (msg.foodStock) {
              this._state.foodStock = this._normalizeFoodStock(msg.foodStock);
            }
            this._emitStateChange();
          }
          break;
        }

        case 'FOOD_EATEN': {
          if (msg.foodId && this._state.foods && this._state.foods[msg.foodId]) {
            this._state.foods[msg.foodId].eaten = true;
            this._state.foods[msg.foodId].eatenAt = Date.now();
          }
          break;
        }

        case 'SPAWN_DROP': {
          if (msg.drop && msg.drop.id && !this._claimedDropIds.has(msg.drop.id)) {
            this._state.drops = this._state.drops || {};
            this._state.drops[msg.drop.id] = msg.drop;
            this._emitStateChange();
          }
          break;
        }

        case 'CLAIM_DROP': {
          if (msg.dropId && !this._claimedDropIds.has(msg.dropId)) {
            this._claimedDropIds.add(msg.dropId);
            if (this._state.drops) delete this._state.drops[msg.dropId];
            if (msg.pool) this._state.pool = msg.pool;
            if (msg.playerId && msg.stats && this._state.players[msg.playerId]) {
              this._state.players[msg.playerId].stats = msg.stats;
            }
            if (this._cb.onCollectFX) {
              this._cb.onCollectFX({
                dropId: msg.dropId,
                kind: msg.kind,
                value: msg.value,
                nx: msg.nx,
                ny: msg.ny,
                playerId: msg.playerId,
                playerName: msg.playerName
              });
            }
            this._emitStateChange();
          }
          break;
        }

        case 'APPLY_PURCHASE': {
          if (msg.pool) this._state.pool = msg.pool;
          if (msg.foodStock) this._state.foodStock = this._normalizeFoodStock(msg.foodStock);
          if (Array.isArray(msg.corals)) this._state.corals = msg.corals.slice();
          if (msg.newFish && msg.newFish.id) {
            this._state.fishes[msg.newFish.id] = msg.newFish;
            this._fishTargets[msg.newFish.id] = {
              nx: msg.newFish.nx,
              ny: msg.newFish.ny,
              vx: msg.newFish.vx || 0,
              vy: msg.newFish.vy || 0,
              receivedAt: performance.now()
            };
          }
          if (msg.chatMsg && msg.chatMsg.id && !this._seenChatIds.has(msg.chatMsg.id)) {
            this._seenChatIds.add(msg.chatMsg.id);
            this._state.chat.push(msg.chatMsg);
            if (this._state.chat.length > CHAT_LIMIT) {
              this._state.chat = this._state.chat.slice(-CHAT_LIMIT);
            }
          }
          this._emitStateChange();
          break;
        }

        case 'RIPPLE': {
          if (this._cb.onRipple) {
            this._cb.onRipple({
              nx: msg.nx,
              ny: msg.ny,
              color: msg.color,
              playerId: msg.playerId,
              playerName: msg.playerName
            });
          }
          break;
        }

        case 'EMOTE': {
          if (this._cb.onEmote) {
            this._cb.onEmote({
              nx: msg.nx,
              ny: msg.ny,
              emoji: msg.emoji,
              playerId: msg.playerId,
              playerName: msg.playerName
            });
          }
          break;
        }

        case 'HEART': {
          if (msg.fishId && this._state.fishes && this._state.fishes[msg.fishId]) {
            if (msg.happiness != null) this._state.fishes[msg.fishId].happiness = msg.happiness;
            if (msg.vibrancy != null) this._state.fishes[msg.fishId].vibrancy = msg.vibrancy;
          }
          if (msg.playerId && msg.stats && this._state.players[msg.playerId]) {
            this._state.players[msg.playerId].stats = msg.stats;
          }
          if (this._cb.onHeart) {
            this._cb.onHeart({
              fishId: msg.fishId,
              nx: msg.nx,
              ny: msg.ny,
              playerId: msg.playerId,
              playerName: msg.playerName
            });
          }
          this._emitStateChange();
          break;
        }

        case 'CHAT': {
          if (msg.message && msg.message.id && !this._seenChatIds.has(msg.message.id)) {
            this._seenChatIds.add(msg.message.id);
            this._state.chat.push(msg.message);
            if (this._state.chat.length > CHAT_LIMIT) {
              this._state.chat = this._state.chat.slice(-CHAT_LIMIT);
            }
            this._emitStateChange();
          }
          break;
        }

        case 'STAT_UPDATE': {
          if (msg.playerId && msg.stats && this._state.players[msg.playerId]) {
            this._state.players[msg.playerId].stats = msg.stats;
          }
          if (msg.foodStock) {
            this._state.foodStock = this._normalizeFoodStock(msg.foodStock);
          }
          this._emitStateChange();
          break;
        }

        case 'BOT_STATE': {
          this._botsEnabled = Boolean(msg.botsEnabled);
          if (msg.bots) {
            Object.keys(msg.bots).forEach((bid) => {
              this._state.players[bid] = msg.bots[bid];
            });
          }
          if (this._botsEnabled && this.isHost()) {
            this._startBots();
          } else if (!this._botsEnabled) {
            this._stopBots();
          }
          this._emitStateChange();
          break;
        }

        case 'SYNC_ENV': {
          this._state.environment = this._normalizeEnvironment(msg.data);
          this._emitStateChange();
          break;
        }

        case 'SYNC_WORLD_EVENT': {
          this._state.worldEvent = msg.data || null;
          this._emitStateChange();
          break;
        }

        case 'SYNC_EGGS': {
          this._state.eggs = msg.data && typeof msg.data === 'object' ? msg.data : {};
          this._emitStateChange();
          break;
        }

        case 'SYNC_QUESTS': {
          this._state.quests = this._normalizeQuests(msg.data);
          this._emitStateChange();
          break;
        }

        case 'SYNC_CARE': {
          this._state.care = this._normalizeCare(msg.data);
          this._emitStateChange();
          break;
        }

        case 'SYNC_ENCYCLOPEDIA': {
          this._state.encyclopedia = msg.data && typeof msg.data === 'object' ? msg.data : {};
          this._emitStateChange();
          break;
        }

        case 'SYNC_POMODORO': {
          this._state.pomodoro = msg.data || null;
          this._emitStateChange();
          break;
        }

        case 'FISH_META': {
          if (msg.fishId && this._state.fishes && this._state.fishes[msg.fishId] && msg.patch) {
            Object.assign(this._state.fishes[msg.fishId], msg.patch);
            this._emitStateChange();
          }
          break;
        }

        case 'SYNC_STATE_PATCH': {
          if (msg.pool) this._state.pool = msg.pool;
          if (msg.environment) this._state.environment = this._normalizeEnvironment(msg.environment);
          if (msg.eggs) this._state.eggs = msg.eggs;
          if (msg.quests) this._state.quests = this._normalizeQuests(msg.quests);
          if (msg.care) this._state.care = this._normalizeCare(msg.care);
          if (msg.encyclopedia) this._state.encyclopedia = msg.encyclopedia;
          if (msg.pomodoro !== undefined) this._state.pomodoro = msg.pomodoro;
          if (msg.statPlayerId && msg.statVal && this._state.players && this._state.players[msg.statPlayerId]) {
            this._state.players[msg.statPlayerId].stats = msg.statVal;
          }
          if (msg.unlockedMythics) this._state.unlockedMythics = toArray(msg.unlockedMythics);
          if (msg.aiFreeCredits != null) this._state.aiFreeCredits = Number(msg.aiFreeCredits) || 0;
          if (msg.newFish && msg.newFish.id) {
            this._state.fishes[msg.newFish.id] = msg.newFish;
            this._fishTargets[msg.newFish.id] = {
              nx: msg.newFish.nx,
              ny: msg.newFish.ny,
              vx: msg.newFish.vx || 0,
              vy: msg.newFish.vy || 0,
              receivedAt: performance.now()
            };
          }
          if (msg.chatMsg && msg.chatMsg.id && !this._seenChatIds.has(msg.chatMsg.id)) {
            this._seenChatIds.add(msg.chatMsg.id);
            this._state.chat.push(msg.chatMsg);
          }
          this._emitStateChange();
          break;
        }
      }
    }

    _mergeStorageState(raw) {
      if (!this._state || !raw) return;
      const incoming = this._normalizeState(raw, this._roomId, 'demo');

      // Preserve local player's live cursor & stats if newer
      const myLocal = this._state.players[this._localPlayerId];
      const mergedPlayers = incoming.players || {};
      if (myLocal) {
        mergedPlayers[this._localPlayerId] = myLocal;
      }

      this._state.pool = incoming.pool;
      this._state.foodStock = incoming.foodStock;
      this._state.corals = incoming.corals;
      this._state.foods = incoming.foods;
      this._state.drops = incoming.drops;
      this._state.players = mergedPlayers;
      this._state.environment = incoming.environment;
      this._state.worldEvent = incoming.worldEvent;
      this._state.eggs = incoming.eggs;
      this._state.quests = incoming.quests;
      this._state.unlockedMythics = incoming.unlockedMythics;
      this._state.aiFreeCredits = incoming.aiFreeCredits;
      this._state.care = incoming.care;
      this._state.encyclopedia = incoming.encyclopedia;
      this._state.pomodoro = incoming.pomodoro;

      // Merge chat without duplicates
      const chatMap = new Map();
      (this._state.chat || []).forEach((m) => { if (m && m.id) chatMap.set(m.id, m); });
      (incoming.chat || []).forEach((m) => {
        if (m && m.id) {
          chatMap.set(m.id, m);
          this._seenChatIds.add(m.id);
        }
      });
      this._state.chat = Array.from(chatMap.values())
        .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
        .slice(-CHAT_LIMIT);

      if (!this.isHost()) {
        this._applyRemoteFishSnapshot(incoming.fishes);
      }

      this._evaluateAutoBots();
      this._emitStateChange();
    }

    _exportSerializableState() {
      return {
        roomId: this._state.roomId,
        mode: this._state.mode,
        pool: safeClone(this._state.pool),
        foodStock: this._serializeFoodStock(this._state.foodStock),
        corals: (this._state.corals || []).slice(),
        fishes: safeClone(this._state.fishes || {}),
        foods: safeClone(this._state.foods || {}),
        drops: safeClone(this._state.drops || {}),
        players: safeClone(this._state.players || {}),
        chat: safeClone((this._state.chat || []).slice(-CHAT_LIMIT)),
        environment: safeClone(this._state.environment || {}),
        worldEvent: safeClone(this._state.worldEvent || null),
        eggs: safeClone(this._state.eggs || {}),
        quests: safeClone(this._state.quests || {}),
        unlockedMythics: (this._state.unlockedMythics || []).slice(),
        aiFreeCredits: this._state.aiFreeCredits != null ? this._state.aiFreeCredits : 1,
        care: safeClone(this._state.care || {}),
        encyclopedia: safeClone(this._state.encyclopedia || {}),
        pomodoro: safeClone(this._state.pomodoro || null)
      };
    }

    _sweepStalePlayers(onlyHumans) {
      if (!this._state || !this._state.players) return false;
      const now = Date.now();
      let changed = false;
      const keys = Object.keys(this._state.players);
      for (let i = 0; i < keys.length; i++) {
        const id = keys[i];
        if (id === this._localPlayerId) continue;
        const p = this._state.players[id];
        if (!p || (onlyHumans && p.isBot)) continue;
        if (p.online && p.lastSeen && (now - p.lastSeen > STALE_PLAYER_MS)) {
          p.online = false;
          if (p.cursor) p.cursor.active = false;
          changed = true;
        }
      }
      return changed;
    }

    // ==================== VIRTUAL AI CO-OP BOTS ====================

    _evaluateAutoBots() {
      if (this._mode !== 'demo' || !this._state) return;
      if (this._userBotOverride !== null) {
        this._botsEnabled = this._userBotOverride;
        return;
      }

      const humanCount = this._countOnlineHumans();
      const shouldEnable = humanCount <= 1;

      if (shouldEnable !== this._botsEnabled) {
        this._botsEnabled = shouldEnable;
        this._syncBotPresenceInState();
        if (this._botsEnabled && this.isHost()) {
          this._startBots();
        } else {
          this._stopBots();
          if (!shouldEnable && !this._lastAutoQuietNotice && this.isHost()) {
            this._lastAutoQuietNotice = true;
            this.sendChat('Bạn bè thật đã tham gia phòng — bạn ảo AI tạm nghỉ nhé!', true);
          }
        }
      }
    }

    _syncBotPresenceInState() {
      if (!this._state) return;
      this._state.players = this._state.players || {};

      for (let i = 0; i < BOT_PROFILES.length; i++) {
        const bp = BOT_PROFILES[i];
        const existing = this._state.players[bp.id];
        if (!existing) {
          this._state.players[bp.id] = this._createPlayerObject(bp.id, bp.name, bp.color, true);
        }
        const bot = this._state.players[bp.id];
        bot.isBot = true;
        bot.name = bp.name;
        bot.color = bp.color;
        bot.online = this._botsEnabled;
        bot.lastSeen = Date.now();
        bot.cursor = bot.cursor || { nx: 0.3 + i * 0.4, ny: 0.45, active: false };
        bot.cursor.active = this._botsEnabled;

        if (!this._botBrains[bp.id]) {
          this._botBrains[bp.id] = {
            nx: 0.28 + i * 0.42,
            ny: 0.38 + i * 0.12,
            targetNx: 0.5,
            targetNy: 0.45,
            phase: i * 2.1,
            nextTargetAt: 0,
            lastChatAt: Date.now() - i * 15000,
            lastFeedAt: Date.now() - i * 7000,
            lastHeartAt: Date.now() - i * 9000
          };
        }
      }
    }

    _extractBotPlayers() {
      const out = {};
      if (!this._state || !this._state.players) return out;
      for (let i = 0; i < BOT_PROFILES.length; i++) {
        const id = BOT_PROFILES[i].id;
        if (this._state.players[id]) {
          out[id] = safeClone(this._state.players[id]);
        }
      }
      return out;
    }

    _startBots() {
      if (this._mode !== 'demo' || !this._botsEnabled || !this.isHost()) return;
      this._syncBotPresenceInState();
      if (this._botMoveTimer) return;

      this._botMoveTimer = setInterval(() => {
        if (!this._state || !this._botsEnabled || !this.isHost()) return;
        const now = Date.now();

        for (let i = 0; i < BOT_PROFILES.length; i++) {
          const bp = BOT_PROFILES[i];
          const bot = this._state.players[bp.id];
          const brain = this._botBrains[bp.id];
          if (!bot || !brain || !bot.online) continue;

          // Check for mature unclaimed drop to collect cooperatively
          const drops = this._state.drops ? Object.values(this._state.drops) : [];
          let targetDrop = null;
          for (let j = 0; j < drops.length; j++) {
            const d = drops[j];
            if (d && !d.collectedBy && (now - (d.createdAt || 0) > 2600)) {
              targetDrop = d;
              break;
            }
          }

          if (targetDrop && (i === 0 || drops.length > 1)) {
            brain.targetNx = targetDrop.nx;
            brain.targetNy = targetDrop.ny;
          } else if (now >= brain.nextTargetAt) {
            brain.targetNx = 0.16 + Math.random() * 0.68;
            brain.targetNy = 0.20 + Math.random() * 0.56;
            brain.nextTargetAt = now + 2200 + Math.random() * 2600;
          }

          brain.phase += 0.14;
          const speed = targetDrop ? 0.14 : 0.075;
          brain.nx += (brain.targetNx - brain.nx) * speed + Math.cos(brain.phase) * 0.0025;
          brain.ny += (brain.targetNy - brain.ny) * speed + Math.sin(brain.phase * 1.3) * 0.002;
          brain.nx = clamp(brain.nx, 0.06, 0.94);
          brain.ny = clamp(brain.ny, 0.12, 0.86);

          bot.cursor = { nx: brain.nx, ny: brain.ny, active: true };
          bot.lastSeen = now;

          if (targetDrop && Math.hypot(targetDrop.nx - brain.nx, targetDrop.ny - brain.ny) < 0.045) {
            this.claimDrop(targetDrop.id, bot.id, bot.name);
          }

          this._broadcastDemo({
            type: 'CURSOR',
            playerId: bot.id,
            cursor: bot.cursor,
            lastSeen: now
          });
        }
      }, 90);

      this._botActionTimer = setInterval(() => {
        if (!this._state || !this._botsEnabled || !this.isHost()) return;
        const now = Date.now();
        const bp = BOT_PROFILES[Math.floor(Math.random() * BOT_PROFILES.length)];
        const bot = this._state.players[bp.id];
        const brain = this._botBrains[bp.id];
        if (!bot || !brain || !bot.online) return;

        // 1. Occasionally drop basic food if tank has few pellets
        const uneatenCount = Object.values(this._state.foods || {}).filter((f) => f && !f.eaten).length;
        if (uneatenCount < 3 && now - brain.lastFeedAt > 12000 && Math.random() < 0.55) {
          brain.lastFeedAt = now;
          const fx = clamp(brain.nx, 0.15, 0.85);
          const fy = clamp(0.14 + Math.random() * 0.12, 0.10, 0.30);
          brain.targetNx = fx;
          brain.targetNy = fy;
          this.addFood({
            id: generateId('food'),
            nx: fx,
            ny: fy,
            foodId: 'basic',
            ownerId: bot.id,
            ownerName: bot.name,
            createdAt: now,
            eaten: false
          });
          this.incrementStat(bot.id, 'feeds', 1);
          return;
        }

        // 2. Occasionally pet a fish with a heart or send an emote
        const fishList = Object.values(this._state.fishes || {});
        if (fishList.length > 0 && now - brain.lastHeartAt > 14000 && Math.random() < 0.45) {
          brain.lastHeartAt = now;
          const fish = fishList[Math.floor(Math.random() * fishList.length)];
          fish.happiness = Math.min(100, (fish.happiness || 60) + 8);
          const stats = this._applyStatIncrementLocal(bot.id, 'hearts', 1, 0);
          if (this._cb.onHeart) {
            this._cb.onHeart({
              fishId: fish.id,
              nx: fish.nx,
              ny: fish.ny,
              playerId: bot.id,
              playerName: bot.name
            });
          }
          this._broadcastDemo({
            type: 'HEART',
            fishId: fish.id,
            nx: fish.nx,
            ny: fish.ny,
            playerId: bot.id,
            playerName: bot.name,
            happiness: fish.happiness,
            vibrancy: fish.vibrancy,
            stats
          });
          this._emitStateChange();
          return;
        }

        // 3. Occasional emote
        if (Math.random() < 0.25) {
          const emotes = (Aquarium.EMOTES && Aquarium.EMOTES.length) ? Aquarium.EMOTES : ['❤️', '✨', '🐟', '👏', '🫧'];
          const emoji = emotes[Math.floor(Math.random() * emotes.length)];
          if (this._cb.onEmote) {
            this._cb.onEmote({
              nx: brain.nx,
              ny: brain.ny,
              emoji,
              playerId: bot.id,
              playerName: bot.name
            });
          }
          this._broadcastDemo({
            type: 'EMOTE',
            nx: brain.nx,
            ny: brain.ny,
            emoji,
            playerId: bot.id,
            playerName: bot.name
          });
        }

        // 4. Occasional friendly Vietnamese chat
        if (now - brain.lastChatAt > 36000 && Math.random() < 0.28) {
          brain.lastChatAt = now;
          const text = BOT_CHAT_LINES[Math.floor(Math.random() * BOT_CHAT_LINES.length)];
          const msg = this._appendChatLocal(text, false, {
            id: bot.id,
            name: bot.name,
            color: bot.color,
            isBot: true
          });
          if (msg) {
            this._saveToLocalStorage();
            this._broadcastDemo({ type: 'CHAT', message: msg });
            this._emitStateChange();
          }
        }
      }, 3200);
    }

    _stopBots() {
      if (this._botMoveTimer) {
        clearInterval(this._botMoveTimer);
        this._botMoveTimer = null;
      }
      if (this._botActionTimer) {
        clearInterval(this._botActionTimer);
        this._botActionTimer = null;
      }
    }

    // ==================== NON-HOST SMOOTH INTERPOLATION ====================

    _initFishTargetsFromState() {
      this._fishTargets = {};
      if (!this._state || !this._state.fishes) return;
      const now = performance.now();
      const ids = Object.keys(this._state.fishes);
      for (let i = 0; i < ids.length; i++) {
        const f = this._state.fishes[ids[i]];
        if (f) {
          this._fishTargets[ids[i]] = {
            nx: f.nx,
            ny: f.ny,
            vx: f.vx || 0,
            vy: f.vy || 0,
            receivedAt: now
          };
        }
      }
    }

    _applyRemoteFishSnapshot(remoteFishes) {
      if (!this._state || !remoteFishes) return;
      this._state.fishes = this._state.fishes || {};
      const now = performance.now();
      const remoteIds = Object.keys(remoteFishes);
      const remoteSet = new Set(remoteIds);

      for (let i = 0; i < remoteIds.length; i++) {
        const id = remoteIds[i];
        const rf = remoteFishes[id];
        if (!rf) continue;

        const existing = this._state.fishes[id];
        if (!existing) {
          this._state.fishes[id] = safeClone(rf);
        } else {
          existing.speciesId = rf.speciesId;
          existing.name = rf.name;
          existing.targetNx = rf.targetNx;
          existing.targetNy = rf.targetNy;
          existing.growth = rf.growth;
          existing.vibrancy = rf.vibrancy;
          existing.hunger = rf.hunger;
          existing.happiness = rf.happiness;
          existing.lastDropAt = rf.lastDropAt;
          existing.ownerName = rf.ownerName;
          existing.seed = rf.seed;
        }

        this._fishTargets[id] = {
          nx: Number(rf.nx) || 0.5,
          ny: Number(rf.ny) || 0.5,
          vx: Number(rf.vx) || 0,
          vy: Number(rf.vy) || 0,
          receivedAt: now
        };
      }

      const localIds = Object.keys(this._state.fishes);
      for (let i = 0; i < localIds.length; i++) {
        if (!remoteSet.has(localIds[i])) {
          delete this._state.fishes[localIds[i]];
          delete this._fishTargets[localIds[i]];
        }
      }
    }

    _startInterpolationLoop() {
      this._stopInterpolationLoop();
      this._lastInterpTime = performance.now();

      const step = (now) => {
        this._interpRafId = global.requestAnimationFrame(step);
        const dt = Math.min(0.05, Math.max(0.001, (now - this._lastInterpTime) / 1000));
        this._lastInterpTime = now;

        if (!this._state || !this._state.fishes || this.isHost()) return;

        const posBlend = 1 - Math.exp(-10 * dt);
        const velBlend = 1 - Math.exp(-12 * dt);
        const ids = Object.keys(this._state.fishes);

        for (let i = 0; i < ids.length; i++) {
          const id = ids[i];
          const fish = this._state.fishes[id];
          const tgt = this._fishTargets[id];
          if (!fish || !tgt) continue;

          const elapsed = Math.min(0.22, Math.max(0, (now - tgt.receivedAt) / 1000));
          const goalNx = clamp(tgt.nx + tgt.vx * elapsed, 0.04, 0.96);
          const goalNy = clamp(tgt.ny + tgt.vy * elapsed, 0.10, 0.88);
          const dist = Math.hypot(goalNx - fish.nx, goalNy - fish.ny);

          if (dist > 0.35) {
            fish.nx = goalNx;
            fish.ny = goalNy;
            fish.vx = tgt.vx;
            fish.vy = tgt.vy;
          } else {
            fish.nx += (goalNx - fish.nx) * posBlend;
            fish.ny += (goalNy - fish.ny) * posBlend;
            fish.vx += (tgt.vx - (fish.vx || 0)) * velBlend;
            fish.vy += (tgt.vy - (fish.vy || 0)) * velBlend;
          }
        }
      };

      this._interpRafId = global.requestAnimationFrame(step);
    }

    _stopInterpolationLoop() {
      if (this._interpRafId !== null) {
        global.cancelAnimationFrame(this._interpRafId);
        this._interpRafId = null;
      }
    }

    // ==================== FIREBASE REALTIME DATABASE (v10 Modular) ====================

    async _joinFirebaseRoom(roomId, playerName, isCreate, factory) {
      const timeoutPromise = new Promise((_, reject) => {
        setTimeout(() => reject(new Error('Firebase connection timeout')), 6500);
      });

      const connectWork = (async () => {
        const [appMod, dbMod] = await Promise.all([
          import(/* @vite-ignore */ FIREBASE_APP_URL),
          import(/* @vite-ignore */ FIREBASE_DB_URL)
        ]);

        const cfg = Aquarium.FIREBASE_CONFIG;
        const existingApps = appMod.getApps();
        const app = existingApps.length > 0 ? existingApps[0] : appMod.initializeApp(cfg);
        const db = dbMod.getDatabase(app);

        this._fb = { appMod, dbMod, app, db };

        const roomRef = dbMod.ref(db, `rooms/${roomId}`);
        const snap = await dbMod.get(roomRef);

        if (!snap.exists() || (isCreate && !snap.val())) {
          const starter = factory(roomId, 'firebase');
          this._state = this._normalizeState(starter, roomId, 'firebase');
          this._localColor = this._pickPlayerColor(this._state.players);
          this._state.players[this._localPlayerId] = this._createPlayerObject(
            this._localPlayerId,
            playerName,
            this._localColor,
            false
          );
          const payload = this._exportSerializableState();
          payload.mode = 'firebase';
          await dbMod.set(roomRef, stripUndefined(payload));
        } else {
          this._state = this._normalizeState(snap.val(), roomId, 'firebase');
          this._localColor = this._pickPlayerColor(this._state.players);
          this._state.players[this._localPlayerId] = this._createPlayerObject(
            this._localPlayerId,
            playerName,
            this._localColor,
            false
          );
          const pRef = dbMod.ref(db, `rooms/${roomId}/players/${this._localPlayerId}`);
          await dbMod.set(pRef, stripUndefined(this._state.players[this._localPlayerId]));
        }

        const localPlayerRef = dbMod.ref(db, `rooms/${roomId}/players/${this._localPlayerId}`);
        this._fbOnDisconnect = dbMod.onDisconnect(localPlayerRef);
        await this._fbOnDisconnect.update({
          online: false,
          lastSeen: dbMod.serverTimestamp(),
          'cursor/active': false
        });

        this._mode = 'firebase';
        this._botsEnabled = false;
        this._initFishTargetsFromState();
        this._subscribeFirebaseListeners(roomId);
      })();

      await Promise.race([connectWork, timeoutPromise]);
    }

    _subscribeFirebaseListeners(roomId) {
      const { dbMod, db } = this._fb;
      const unsubs = [];

      unsubs.push(dbMod.onValue(dbMod.ref(db, `rooms/${roomId}/pool`), (snap) => {
        if (!this._state || !snap.exists()) return;
        const v = snap.val() || {};
        this._state.pool = { coins: Number(v.coins) || 0, pearls: Number(v.pearls) || 0 };
        this._emitStateChange();
      }));

      unsubs.push(dbMod.onValue(dbMod.ref(db, `rooms/${roomId}/foodStock`), (snap) => {
        if (!this._state || !snap.exists()) return;
        this._state.foodStock = this._normalizeFoodStock(snap.val());
        this._emitStateChange();
      }));

      unsubs.push(dbMod.onValue(dbMod.ref(db, `rooms/${roomId}/corals`), (snap) => {
        if (!this._state) return;
        this._state.corals = toArray(snap.val());
        this._emitStateChange();
      }));

      unsubs.push(dbMod.onValue(dbMod.ref(db, `rooms/${roomId}/fishes`), (snap) => {
        if (!this._state || !snap.exists()) return;
        if (!this.isHost()) {
          this._applyRemoteFishSnapshot(snap.val() || {});
        }
      }));

      unsubs.push(dbMod.onValue(dbMod.ref(db, `rooms/${roomId}/foods`), (snap) => {
        if (!this._state) return;
        this._state.foods = snap.val() || {};
        this._emitStateChange();
      }));

      unsubs.push(dbMod.onValue(dbMod.ref(db, `rooms/${roomId}/drops`), (snap) => {
        if (!this._state) return;
        const incoming = snap.val() || {};
        Object.keys(incoming).forEach((did) => {
          if (this._claimedDropIds.has(did) || (incoming[did] && incoming[did].collectedBy)) {
            delete incoming[did];
          }
        });
        this._state.drops = incoming;
        this._emitStateChange();
      }));

      unsubs.push(dbMod.onValue(dbMod.ref(db, `rooms/${roomId}/players`), (snap) => {
        if (!this._state) return;
        const incoming = snap.val() || {};
        const myLocal = this._state.players[this._localPlayerId];
        if (myLocal && incoming[this._localPlayerId]) {
          // Keep smooth local cursor position while accepting server stats
          incoming[this._localPlayerId].cursor = myLocal.cursor;
        }
        this._state.players = incoming;
        this._emitStateChange();
      }));

      unsubs.push(dbMod.onValue(dbMod.ref(db, `rooms/${roomId}/chat`), (snap) => {
        if (!this._state) return;
        this._state.chat = toArray(snap.val())
          .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
          .slice(-CHAT_LIMIT);
        this._emitStateChange();
      }));

      unsubs.push(dbMod.onValue(dbMod.ref(db, `rooms/${roomId}/environment`), (snap) => {
        if (!this._state || !snap.exists()) return;
        this._state.environment = this._normalizeEnvironment(snap.val());
        this._emitStateChange();
      }));

      unsubs.push(dbMod.onValue(dbMod.ref(db, `rooms/${roomId}/worldEvent`), (snap) => {
        if (!this._state) return;
        this._state.worldEvent = snap.exists() ? snap.val() : null;
        this._emitStateChange();
      }));

      unsubs.push(dbMod.onValue(dbMod.ref(db, `rooms/${roomId}/eggs`), (snap) => {
        if (!this._state) return;
        this._state.eggs = snap.exists() ? (snap.val() || {}) : {};
        this._emitStateChange();
      }));

      unsubs.push(dbMod.onValue(dbMod.ref(db, `rooms/${roomId}/quests`), (snap) => {
        if (!this._state || !snap.exists()) return;
        this._state.quests = this._normalizeQuests(snap.val());
        this._emitStateChange();
      }));

      unsubs.push(dbMod.onValue(dbMod.ref(db, `rooms/${roomId}/unlockedMythics`), (snap) => {
        if (!this._state) return;
        this._state.unlockedMythics = toArray(snap.val());
        this._emitStateChange();
      }));

      unsubs.push(dbMod.onValue(dbMod.ref(db, `rooms/${roomId}/aiFreeCredits`), (snap) => {
        if (!this._state || !snap.exists()) return;
        this._state.aiFreeCredits = Math.max(0, Number(snap.val()) || 0);
        this._emitStateChange();
      }));

      unsubs.push(dbMod.onValue(dbMod.ref(db, `rooms/${roomId}/care`), (snap) => {
        if (!this._state || !snap.exists()) return;
        this._state.care = this._normalizeCare(snap.val());
        this._emitStateChange();
      }));

      unsubs.push(dbMod.onValue(dbMod.ref(db, `rooms/${roomId}/encyclopedia`), (snap) => {
        if (!this._state) return;
        this._state.encyclopedia = snap.exists() ? (snap.val() || {}) : {};
        this._emitStateChange();
      }));

      unsubs.push(dbMod.onValue(dbMod.ref(db, `rooms/${roomId}/pomodoro`), (snap) => {
        if (!this._state) return;
        this._state.pomodoro = snap.exists() ? snap.val() : null;
        this._emitStateChange();
      }));

      const eventsQuery = dbMod.query(
        dbMod.ref(db, `rooms/${roomId}/events`),
        dbMod.limitToLast(25)
      );
      unsubs.push(dbMod.onChildAdded(eventsQuery, (snap) => {
        const ev = snap.val();
        const key = snap.key;
        if (!ev || !key || this._seenEventIds.has(key)) return;
        this._seenEventIds.add(key);

        if ((ev.ts && ev.ts < this._joinedAt - 2000) || ev.senderId === this._localPlayerId) {
          return;
        }

        if (ev.kind === 'ripple' && this._cb.onRipple) {
          this._cb.onRipple(ev);
        } else if (ev.kind === 'emote' && this._cb.onEmote) {
          this._cb.onEmote(ev);
        } else if (ev.kind === 'heart' && this._cb.onHeart) {
          this._cb.onHeart(ev);
        } else if (ev.kind === 'collectFX' && this._cb.onCollectFX) {
          this._cb.onCollectFX({
            dropId: ev.dropId,
            kind: ev.dropKind || 'coin',
            value: ev.value || 10,
            nx: ev.nx,
            ny: ev.ny,
            playerId: ev.playerId,
            playerName: ev.playerName
          });
        }
      }));

      this._fbUnsubscribers = unsubs;

      this._heartbeatTimer = setInterval(() => {
        if (!this._fb || !this._roomId || !this._localPlayerId) return;
        const { dbMod: dm, db: database } = this._fb;
        dm.update(dm.ref(database, `rooms/${this._roomId}/players/${this._localPlayerId}`), {
          online: true,
          lastSeen: Date.now()
        }).catch(() => {});

        if (this.isHost()) {
          this._sweepFirebaseStaleAndEvents();
        }
      }, 9000);
    }

    _pushFirebaseEvent(payload) {
      if (!this._fb || !this._roomId) return;
      const { dbMod, db } = this._fb;
      const evRef = dbMod.push(dbMod.ref(db, `rooms/${this._roomId}/events`));
      dbMod.set(evRef, stripUndefined(Object.assign({ ts: Date.now() }, payload))).catch(() => {});
    }

    _sweepFirebaseStaleAndEvents() {
      if (!this._fb || !this._state) return;
      const { dbMod, db } = this._fb;
      const now = Date.now();
      const players = this._state.players || {};
      Object.keys(players).forEach((pid) => {
        if (pid === this._localPlayerId) return;
        const p = players[pid];
        if (p && p.online && p.lastSeen && (now - p.lastSeen > STALE_PLAYER_MS + 10000)) {
          dbMod.update(dbMod.ref(db, `rooms/${this._roomId}/players/${pid}`), {
            online: false,
            'cursor/active': false
          }).catch(() => {});
        }
      });

      // Prune old ephemeral events
      const evRef = dbMod.ref(db, `rooms/${this._roomId}/events`);
      dbMod.get(evRef).then((snap) => {
        if (!snap.exists()) return;
        const val = snap.val() || {};
        Object.keys(val).forEach((k) => {
          if (val[k] && val[k].ts && (now - val[k].ts > 20000)) {
            dbMod.remove(dbMod.ref(db, `rooms/${this._roomId}/events/${k}`)).catch(() => {});
          }
        });
      }).catch(() => {});
    }

    _cleanupFirebase() {
      for (let i = 0; i < this._fbUnsubscribers.length; i++) {
        try {
          if (typeof this._fbUnsubscribers[i] === 'function') {
            this._fbUnsubscribers[i]();
          }
        } catch (e) {}
      }
      this._fbUnsubscribers = [];
      this._fbOnDisconnect = null;
      this._fb = null;
    }
  }

  Aquarium.Multiplayer = Multiplayer;
})(window);

export {};
