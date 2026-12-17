(function (global) {
  'use strict';

  const Aquarium = global.Aquarium = global.Aquarium || {};

  const STARTER_FISH_NAMES = [
    'Hồng Ngọc', 'Kim Bảo', 'Bạch Liên', 'Thanh Lam', 'Minh Châu',
    'Ngân Hà', 'Hoàng Kim', 'Bích Thủy', 'Cát Tường', 'Lưu Ly',
    'Thiên Thanh', 'Phượng Hoàng', 'Sao Mai', 'Mây Trắng', 'San Hô',
    'Tuyết Mai', 'Ánh Dương', 'Sóng Biếc', 'Trân Châu', 'Uyên Ương'
  ];

  function clamp(val, min, max) {
    return val < min ? min : (val > max ? max : val);
  }

  function makeId(prefix) {
    return prefix + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function generateRoomCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
  }

  function createFishRecord(speciesId, name, ownerName, opts) {
    const spec = (Aquarium.SPECIES && Aquarium.SPECIES[speciesId]) || Object.values(Aquarium.SPECIES)[0];
    const options = opts || {};
    const nx = options.nx !== undefined ? options.nx : (0.16 + Math.random() * 0.68);
    const ny = options.ny !== undefined ? options.ny : (0.22 + Math.random() * 0.52);
    const angle = Math.random() * Math.PI * 2;
    const speed = (spec && spec.speed) || 0.08;
    const targetNx = clamp(nx + Math.cos(angle) * 0.25, 0.08, 0.92);
    const targetNy = clamp(ny + Math.sin(angle) * 0.16, 0.16, 0.80);

    return {
      id: options.id || makeId('fish'),
      speciesId: spec ? spec.id : speciesId,
      name: name || (spec ? spec.name : 'Cá Cảnh'),
      nx: nx,
      ny: ny,
      vx: Math.cos(angle) * speed * 0.5,
      vy: Math.sin(angle) * speed * 0.3,
      targetNx: targetNx,
      targetNy: targetNy,
      growth: options.growth !== undefined ? options.growth : (0.82 + Math.random() * 0.16),
      vibrancy: options.vibrancy !== undefined ? options.vibrancy : (0.72 + Math.random() * 0.16),
      hunger: options.hunger !== undefined ? options.hunger : 80,
      happiness: options.happiness !== undefined ? options.happiness : 88,
      lastDropAt: Date.now() - Math.floor(Math.random() * 6000),
      ownerName: ownerName || 'Thủy Cung',
      seed: Math.random() * 1000
    };
  }

  function starterStateFactory(roomId, mode) {
    const starterSpecs = [
      { speciesId: 'betta_halfmoon', name: 'Hồng Ngọc', nx: 0.28, ny: 0.36, growth: 0.92, vibrancy: 0.82 },
      { speciesId: 'ranchu_goldfish', name: 'Kim Bảo', nx: 0.52, ny: 0.54, growth: 0.88, vibrancy: 0.74 },
      { speciesId: 'koi_kohaku', name: 'Bạch Liên', nx: 0.72, ny: 0.42, growth: 0.98, vibrancy: 0.78 }
    ];

    const fishes = {};
    for (let i = 0; i < starterSpecs.length; i++) {
      const s = starterSpecs[i];
      const fish = createFishRecord(s.speciesId, s.name, 'Khởi Tạo', {
        id: 'fish_starter_' + (i + 1),
        nx: s.nx,
        ny: s.ny,
        growth: s.growth,
        vibrancy: s.vibrancy,
        hunger: 75,
        happiness: 85
      });
      fishes[fish.id] = fish;
    }

    return {
      roomId: roomId,
      mode: mode || 'demo',
      pool: { coins: 150, pearls: 3 },
      foodStock: { basic: Infinity, bloodworm: 5, royal_algae: 2 },
      corals: ['neon_staghorn'],
      fishes: fishes,
      foods: {},
      drops: {},
      players: {},
      chat: []
    };
  }

  function computeCoralBonuses(coralsList) {
    const bonuses = {
      coinValue: 0,
      coinRate: 0,
      growthBoost: 0,
      pearlChance: 0,
      hasMoonAnemone: false
    };
    const CORALS = Aquarium.CORALS || {};
    if (!Array.isArray(coralsList)) return bonuses;

    for (let i = 0; i < coralsList.length; i++) {
      const coralId = coralsList[i];
      const c = CORALS[coralId];
      if (!c) continue;
      if (coralId === 'moon_anemone') bonuses.hasMoonAnemone = true;
      if (c.bonusType === 'coinValue') bonuses.coinValue += c.bonusValue || 0;
      else if (c.bonusType === 'coinRate') bonuses.coinRate += c.bonusValue || 0;
      else if (c.bonusType === 'growthBoost') bonuses.growthBoost += c.bonusValue || 0;
      else if (c.bonusType === 'pearlChance') bonuses.pearlChance += c.bonusValue || 0;
    }
    return bonuses;
  }

  class Game {
    constructor() {
      this.canvas = document.getElementById('aquarium-canvas');
      this.art = new Aquarium.ArtEngine(this.canvas);
      this.audio = typeof Aquarium.Audio === 'function' ? new Aquarium.Audio() : Aquarium.Audio;
      this.ui = Aquarium.UI;

      this.selectedFoodId = 'basic';
      this.clickMode = 'feed';
      this.joined = false;
      this._joining = false;
      this.localCursor = { nx: 0.5, ny: 0.5, active: false };

      this._lastFrameTime = 0;
      this._rafId = 0;
      this._destroyed = false;
      this._lastSnapshotAt = 0;
      this._lastHudAt = 0;
      this._lastChatSig = '';
      this._lastShopSig = '';
      this._lastPlayersSig = '';
      this._previewState = starterStateFactory('PREVIEW', 'demo');

      this.mp = new Aquarium.Multiplayer({
        onStateChange: (state) => this._handleStateChange(state),
        onRipple: (evt) => this._handleRemoteRipple(evt),
        onEmote: (evt) => this._handleRemoteEmote(evt),
        onHeart: (evt) => this._handleRemoteHeart(evt),
        onCollectFX: (evt) => this._handleCollectFX(evt),
        onConnectionChange: (info) => this._handleConnectionChange(info)
      });

      this._initUI();
      this._bindCanvasEvents();
      this._bindGlobalEvents();
      this._handleInitialQuery();
      this._startLoop();
    }

    _initUI() {
      if (!this.ui || typeof this.ui.init !== 'function') return;
      this.ui.init({
        onCreateRoom: (name) => this.createRoom(name),
        onJoinRoom: (roomId, name) => this.joinRoom(roomId, name),
        onSelectFood: (foodId) => this.selectFood(foodId),
        onSelectClickMode: (mode) => this.selectClickMode(mode),
        onSendEmote: (emoji) => this.sendEmote(emoji),
        onSendChat: (text) => this.sendChat(text),
        onBuyFish: (speciesId) => this.buyFish(speciesId),
        onBuyCoral: (coralId) => this.buyCoral(coralId),
        onBuyFood: (foodId) => this.buyFood(foodId),
        onToggleBots: (enabled) => this.toggleBots(enabled),
        onLeaveRoom: () => this.leaveRoom()
      });
    }

    _bindGlobalEvents() {
      this._onUnlockAudio = () => {
        if (this.audio && typeof this.audio.unlock === 'function') {
          this.audio.unlock();
        }
      };
      this._onResize = () => {
        if (this.art && typeof this.art.resize === 'function') {
          this.art.resize();
        }
      };
      window.addEventListener('pointerdown', this._onUnlockAudio, { passive: true });
      window.addEventListener('keydown', this._onUnlockAudio, { passive: true });
      window.addEventListener('resize', this._onResize);
    }

    _bindCanvasEvents() {
      if (!this.canvas) return;

      this._onPointerMove = (e) => {
        const norm = this.art.screenToNorm(e.clientX, e.clientY);
        this.localCursor.nx = norm.nx;
        this.localCursor.ny = norm.ny;
        this.localCursor.active = true;

        if (this.joined) {
          this.mp.sendCursor(norm.nx, norm.ny, true);
        }

        const state = this._getActiveState();
        const fishId = this.art.hitTestFish(norm.nx, norm.ny);
        if (fishId && state && state.fishes && state.fishes[fishId]) {
          if (this.ui && typeof this.ui.showFishTooltip === 'function') {
            this.ui.showFishTooltip(state.fishes[fishId], e.clientX, e.clientY);
          }
          this.canvas.style.cursor = 'pointer';
        } else {
          if (this.ui && typeof this.ui.hideFishTooltip === 'function') {
            this.ui.hideFishTooltip();
          }
          const dropId = this.art.hitTestDrop(norm.nx, norm.ny);
          if (dropId) {
            this.canvas.style.cursor = 'pointer';
          } else {
            this.canvas.style.cursor = this.clickMode === 'feed' ? 'crosshair' : 'default';
          }
        }
      };

      this._onPointerLeave = () => {
        this.localCursor.active = false;
        if (this.joined) {
          this.mp.sendCursor(this.localCursor.nx, this.localCursor.ny, false);
        }
        if (this.ui && typeof this.ui.hideFishTooltip === 'function') {
          this.ui.hideFishTooltip();
        }
      };

      this._onCanvasClick = (e) => {
        if (!this.joined) return;
        if (this.audio && typeof this.audio.unlock === 'function') {
          this.audio.unlock();
        }

        const norm = this.art.screenToNorm(e.clientX, e.clientY);
        this.localCursor.nx = norm.nx;
        this.localCursor.ny = norm.ny;
        this._handleCanvasClick(norm.nx, norm.ny);
      };

      this.canvas.addEventListener('pointermove', this._onPointerMove);
      this.canvas.addEventListener('pointerleave', this._onPointerLeave);
      this.canvas.addEventListener('click', this._onCanvasClick);
    }

    _handleInitialQuery() {
      let prefillRoomId = '';
      try {
        const params = new URLSearchParams(global.location.search || '');
        prefillRoomId = (params.get('room') || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
      } catch (err) {
        prefillRoomId = '';
      }
      if (this.ui && typeof this.ui.showLobby === 'function') {
        this.ui.showLobby(prefillRoomId);
      }
    }

    _syncUrlRoom(roomId) {
      try {
        const url = new URL(global.location.href);
        if (roomId) {
          url.searchParams.set('room', roomId);
        } else {
          url.searchParams.delete('room');
        }
        global.history.replaceState(null, '', url.toString());
      } catch (err) {
        // Ignore in restricted iframe origins
      }
    }

    _getActiveState() {
      if (this.joined) {
        return this.mp.getState() || this._previewState;
      }
      return this._previewState;
    }

    _getLocalPlayerName() {
      const state = this.mp.getState();
      const localId = this.mp.getLocalPlayerId();
      if (state && state.players && state.players[localId] && state.players[localId].name) {
        return state.players[localId].name;
      }
      return 'Bạn';
    }

    _getLocalPlayerColor() {
      const state = this.mp.getState();
      const localId = this.mp.getLocalPlayerId();
      if (state && state.players && state.players[localId] && state.players[localId].color) {
        return state.players[localId].color;
      }
      return '#38bdf8';
    }

    _getFoodCount(state, foodId) {
      const FOODS = Aquarium.FOODS || {};
      const def = FOODS[foodId];
      if (!def) return 0;
      if (foodId === 'basic' || def.packSize === Infinity) return Infinity;
      const stock = (state && state.foodStock) || {};
      const raw = stock[foodId];
      return typeof raw === 'number' && isFinite(raw) ? Math.max(0, raw) : 0;
    }

    async createRoom(name) {
      const cleanName = (name || '').trim() || 'Người Chơi';
      const roomId = generateRoomCode();
      return this._enterRoom(roomId, cleanName, true);
    }

    async joinRoom(roomId, name) {
      const cleanRoom = (roomId || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
      if (cleanRoom.length < 4) {
        if (this.ui && typeof this.ui.showToast === 'function') {
          this.ui.showToast('Vui lòng nhập mã phòng hợp lệ (4-6 ký tự)!', 'warn');
        }
        return;
      }
      const cleanName = (name || '').trim() || 'Người Chơi';
      return this._enterRoom(cleanRoom, cleanName, false);
    }

    async _enterRoom(roomId, playerName, isCreate) {
      if (this._joining) return;
      this._joining = true;
      try {
        if (this.audio) {
          if (typeof this.audio.unlock === 'function') this.audio.unlock();
          if (typeof this.audio.startAmbient === 'function') this.audio.startAmbient();
        }

        const res = await this.mp.joinRoom({
          roomId: roomId,
          playerName: playerName,
          isCreate: isCreate,
          starterStateFactory: starterStateFactory
        });

        this.joined = true;
        this.selectedFoodId = 'basic';
        this.clickMode = 'feed';
        this._lastChatSig = '';
        this._lastShopSig = '';
        this._lastPlayersSig = '';

        this._syncUrlRoom(res.roomId);
        if (this.ui && typeof this.ui.hideLobby === 'function') {
          this.ui.hideLobby();
        }

        const state = this.mp.getState();
        this._handleStateChange(state, true);

        if (this.ui && typeof this.ui.showToast === 'function') {
          const modeLabel = res.mode === 'firebase' ? 'Trực tuyến (Firebase)' : 'Demo Co-op (2-Tab Sync)';
          this.ui.showToast('Đã vào phòng ' + res.roomId + ' · ' + modeLabel, 'success');
        }
        return res;
      } catch (err) {
        if (this.ui && typeof this.ui.showToast === 'function') {
          this.ui.showToast('Không thể vào phòng: ' + (err && err.message ? err.message : 'Lỗi kết nối'), 'warn');
        }
      } finally {
        this._joining = false;
      }
    }

    leaveRoom() {
      this.joined = false;
      this.mp.leaveRoom();
      if (this.audio && typeof this.audio.stopAmbient === 'function') {
        this.audio.stopAmbient();
      }
      if (this.ui && typeof this.ui.hideFishTooltip === 'function') {
        this.ui.hideFishTooltip();
      }
      this._syncUrlRoom('');
      if (this.ui && typeof this.ui.showLobby === 'function') {
        this.ui.showLobby('');
      }
    }

    selectFood(foodId) {
      const FOODS = Aquarium.FOODS || {};
      if (!FOODS[foodId]) return;
      const state = this._getActiveState();
      const count = this._getFoodCount(state, foodId);
      if (count <= 0) {
        if (this.ui && typeof this.ui.showToast === 'function') {
          this.ui.showToast('Đã hết ' + FOODS[foodId].name + '! Hãy mua thêm trong Cửa Hàng.', 'warn');
        }
        return;
      }
      this.selectedFoodId = foodId;
      this.clickMode = 'feed';
      this._refreshHud(true);
    }

    selectClickMode(mode) {
      if (mode !== 'feed' && mode !== 'ripple' && mode !== 'heart') return;
      this.clickMode = mode;
      if (this.canvas) {
        this.canvas.style.cursor = mode === 'feed' ? 'crosshair' : 'default';
      }
      this._refreshHud(true);
    }

    sendEmote(emoji) {
      if (!this.joined) return;
      const nx = this.localCursor.active ? this.localCursor.nx : (0.36 + Math.random() * 0.28);
      const ny = this.localCursor.active ? this.localCursor.ny : (0.34 + Math.random() * 0.24);
      this.mp.sendEmote(nx, ny, emoji);
      if (this.audio && typeof this.audio.playEmote === 'function') {
        this.audio.playEmote();
      }
    }

    sendChat(text) {
      if (!this.joined) return;
      const trimmed = (text || '').trim();
      if (!trimmed) return;
      this.mp.sendChat(trimmed, false);
      if (this.audio && typeof this.audio.playEmote === 'function') {
        this.audio.playEmote();
      }
    }

    buyFish(speciesId) {
      if (!this.joined) return;
      const spec = Aquarium.SPECIES && Aquarium.SPECIES[speciesId];
      const state = this.mp.getState();
      if (!spec || !state || !state.pool) return;

      if ((state.pool.coins || 0) < spec.priceCoins || (state.pool.pearls || 0) < spec.pricePearls) {
        if (this.ui && typeof this.ui.showToast === 'function') {
          this.ui.showToast('Quỹ chung chưa đủ Xu hoặc Ngọc trai!', 'warn');
        }
        return;
      }

      const existingCount = Object.keys(state.fishes || {}).length;
      const customName = STARTER_FISH_NAMES[existingCount % STARTER_FISH_NAMES.length] || spec.name;
      const newFish = createFishRecord(speciesId, customName, this._getLocalPlayerName(), {
        growth: 0.85,
        vibrancy: 0.80,
        hunger: 85,
        happiness: 95
      });

      const ok = this.mp.applyPurchase({
        costCoins: spec.priceCoins,
        costPearls: spec.pricePearls,
        newFish: newFish,
        buyerName: this._getLocalPlayerName()
      });

      if (ok) {
        if (this.audio && typeof this.audio.playPurchase === 'function') {
          this.audio.playPurchase();
        }
        this.art.spawnSparkle(newFish.nx, newFish.ny, spec.palette.glow || '#38bdf8', 18);
        this.art.spawnFloatingText(newFish.nx, Math.max(0.12, newFish.ny - 0.05), 'Cá mới: ' + spec.name + '!', '#fde047');
        if (this.ui && typeof this.ui.showToast === 'function') {
          this.ui.showToast('Đã rước ' + spec.name + ' về thủy cung!', 'success');
        }
        this._handleStateChange(this.mp.getState(), true);
      } else if (this.ui && typeof this.ui.showToast === 'function') {
        this.ui.showToast('Giao dịch thất bại, vui lòng thử lại!', 'warn');
      }
    }

    buyCoral(coralId) {
      if (!this.joined) return;
      const coral = Aquarium.CORALS && Aquarium.CORALS[coralId];
      const state = this.mp.getState();
      if (!coral || !state || !state.pool) return;

      if (Array.isArray(state.corals) && state.corals.indexOf(coralId) !== -1) {
        if (this.ui && typeof this.ui.showToast === 'function') {
          this.ui.showToast('San hô này đã được trồng trong bể!', 'info');
        }
        return;
      }

      if ((state.pool.coins || 0) < coral.priceCoins || (state.pool.pearls || 0) < coral.pricePearls) {
        if (this.ui && typeof this.ui.showToast === 'function') {
          this.ui.showToast('Quỹ chung chưa đủ Xu hoặc Ngọc trai!', 'warn');
        }
        return;
      }

      const ok = this.mp.applyPurchase({
        costCoins: coral.priceCoins,
        costPearls: coral.pricePearls,
        newCoral: coralId,
        buyerName: this._getLocalPlayerName()
      });

      if (ok) {
        if (this.audio && typeof this.audio.playPurchase === 'function') {
          this.audio.playPurchase();
        }
        this.art.spawnSparkle(coral.anchorX, 0.88, coral.color, 20);
        this.art.spawnFloatingText(coral.anchorX, 0.80, coral.name, coral.color);
        if (this.ui && typeof this.ui.showToast === 'function') {
          this.ui.showToast('Đã mở khóa ' + coral.name + '!', 'success');
        }
        this._handleStateChange(this.mp.getState(), true);
      }
    }

    buyFood(foodId) {
      if (!this.joined) return;
      const food = Aquarium.FOODS && Aquarium.FOODS[foodId];
      const state = this.mp.getState();
      if (!food || !state || !state.pool) return;

      if (foodId === 'basic' || food.packSize === Infinity) {
        if (this.ui && typeof this.ui.showToast === 'function') {
          this.ui.showToast('Cám Cơ Bản luôn miễn phí vô tận!', 'info');
        }
        return;
      }

      if ((state.pool.coins || 0) < food.priceCoins || (state.pool.pearls || 0) < food.pricePearls) {
        if (this.ui && typeof this.ui.showToast === 'function') {
          this.ui.showToast('Quỹ chung chưa đủ Xu hoặc Ngọc trai!', 'warn');
        }
        return;
      }

      const ok = this.mp.applyPurchase({
        costCoins: food.priceCoins,
        costPearls: food.pricePearls,
        foodPack: { foodId: foodId, amount: food.packSize },
        buyerName: this._getLocalPlayerName()
      });

      if (ok) {
        this.selectedFoodId = foodId;
        this.clickMode = 'feed';
        if (this.audio && typeof this.audio.playPurchase === 'function') {
          this.audio.playPurchase();
        }
        if (this.ui && typeof this.ui.showToast === 'function') {
          this.ui.showToast('Đã mua +' + food.packSize + ' ' + food.name + '!', 'success');
        }
        this._handleStateChange(this.mp.getState(), true);
      }
    }

    toggleBots(enabled) {
      if (!this.joined) return;
      this.mp.setBotsEnabled(Boolean(enabled));
      if (this.ui && typeof this.ui.showToast === 'function') {
        this.ui.showToast(enabled ? 'Đã bật bạn ảo AI đồng hành' : 'Đã tắt bạn ảo AI', 'info');
      }
      this._handleStateChange(this.mp.getState(), true);
    }

    _handleCanvasClick(nx, ny) {
      const state = this.mp.getState();
      if (!state) return;

      const localId = this.mp.getLocalPlayerId();
      const localName = this._getLocalPlayerName();

      // 1. Priority: Claim drop
      const dropId = this.art.hitTestDrop(nx, ny);
      if (dropId) {
        const drop = state.drops && state.drops[dropId];
        const claimed = this.mp.claimDrop(dropId, localId, localName);
        if (claimed) {
          if (this.audio) {
            if (drop && drop.kind === 'pearl' && typeof this.audio.playPearl === 'function') {
              this.audio.playPearl();
            } else if (typeof this.audio.playCoin === 'function') {
              this.audio.playCoin();
            }
          }
          this._refreshHud(true);
        }
        return;
      }

      // 2. Heart mode or clicking directly on a fish
      const hitFishId = this.art.hitTestFish(nx, ny);
      if (this.clickMode === 'heart' || hitFishId) {
        let targetFishId = hitFishId;
        if (!targetFishId && this.clickMode === 'heart') {
          targetFishId = this._findNearestFishId(state.fishes, nx, ny, 0.16);
        }
        if (targetFishId) {
          this.mp.sendHeart(targetFishId, nx, ny);
          this.art.triggerFishWiggle(targetFishId);
          if (this.audio && typeof this.audio.playHeart === 'function') {
            this.audio.playHeart();
          }
        } else {
          this.mp.sendEmote(nx, ny, '❤️');
          if (this.audio && typeof this.audio.playHeart === 'function') {
            this.audio.playHeart();
          }
        }
        return;
      }

      // 3. Feed mode
      if (this.clickMode === 'feed') {
        let foodId = this.selectedFoodId;
        let count = this._getFoodCount(state, foodId);
        if (count <= 0) {
          const fallbackName = (Aquarium.FOODS[foodId] && Aquarium.FOODS[foodId].name) || foodId;
          if (this.ui && typeof this.ui.showToast === 'function') {
            this.ui.showToast('Đã hết ' + fallbackName + ', chuyển về Cám Cơ Bản!', 'info');
          }
          foodId = 'basic';
          this.selectedFoodId = 'basic';
        }

        const beforeStock = this._getFoodCount(state, foodId);
        if (foodId !== 'basic' && isFinite(beforeStock) && state.foodStock) {
          state.foodStock[foodId] = Math.max(0, beforeStock - 1);
        }

        const pellet = {
          id: makeId('food'),
          nx: clamp(nx, 0.04, 0.96),
          ny: clamp(ny, 0.08, 0.84),
          foodId: foodId,
          ownerId: localId,
          ownerName: localName,
          createdAt: Date.now(),
          eaten: false
        };

        this.mp.addFood(pellet);
        this.mp.incrementStat(localId, 'feeds', 1);

        const remainingStock = this._getFoodCount(this.mp.getState() || state, foodId);
        if (foodId !== 'basic' && remainingStock <= 0) {
          const usedName = (Aquarium.FOODS[foodId] && Aquarium.FOODS[foodId].name) || foodId;
          this.selectedFoodId = 'basic';
          if (this.ui && typeof this.ui.showToast === 'function') {
            this.ui.showToast('Đã dùng hết ' + usedName + ', chuyển về Cám Cơ Bản!', 'info');
          }
        }

        const foodDef = (Aquarium.FOODS && Aquarium.FOODS[foodId]) || { color: '#fbbf24' };
        this.art.spawnRipple(pellet.nx, pellet.ny, foodDef.color || '#38bdf8', 0.65);
        if (this.audio && typeof this.audio.playFoodDrop === 'function') {
          this.audio.playFoodDrop();
        }
        this._refreshHud(true);
        return;
      }

      // 4. Ripple mode / fallback
      this.mp.sendRipple(nx, ny, this._getLocalPlayerColor());
      if (this.audio && typeof this.audio.playRipple === 'function') {
        this.audio.playRipple();
      }
      this._scatterNearbyFish(state.fishes, nx, ny);
    }

    _findNearestFishId(fishes, nx, ny, maxDist) {
      if (!fishes) return null;
      let bestId = null;
      let bestDistSq = maxDist * maxDist;
      const ids = Object.keys(fishes);
      for (let i = 0; i < ids.length; i++) {
        const f = fishes[ids[i]];
        if (!f) continue;
        const dx = f.nx - nx;
        const dy = f.ny - ny;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestDistSq) {
          bestDistSq = d2;
          bestId = f.id;
        }
      }
      return bestId;
    }

    _scatterNearbyFish(fishes, nx, ny) {
      if (!fishes) return;
      const ids = Object.keys(fishes);
      for (let i = 0; i < ids.length; i++) {
        const f = fishes[ids[i]];
        if (!f) continue;
        const dx = f.nx - nx;
        const dy = f.ny - ny;
        const dist = Math.hypot(dx, dy);
        if (dist > 0.001 && dist < 0.22) {
          const push = (0.22 - dist) / 0.22;
          const dirX = dx / dist;
          const dirY = dy / dist;
          f.vx = (f.vx || 0) + dirX * 0.16 * push;
          f.vy = (f.vy || 0) + dirY * 0.12 * push;
          f.targetNx = clamp(f.nx + dirX * 0.22, 0.07, 0.93);
          f.targetNy = clamp(f.ny + dirY * 0.16, 0.15, 0.82);
        }
      }
    }

    _handleRemoteRipple(evt) {
      if (!evt) return;
      this.art.spawnRipple(evt.nx, evt.ny, evt.color || '#38bdf8', evt.strength || 1.0);
      const state = this._getActiveState();
      if (state && state.fishes) {
        this._scatterNearbyFish(state.fishes, evt.nx, evt.ny);
      }
    }

    _handleRemoteEmote(evt) {
      if (!evt) return;
      this.art.spawnEmote(evt.nx, evt.ny, evt.emoji || '✨', evt.label || evt.playerName || '');
    }

    _handleRemoteHeart(evt) {
      if (!evt) return;
      if (evt.fishId) {
        this.art.triggerFishWiggle(evt.fishId);
      }
      this.art.spawnEmote(evt.nx, evt.ny, '❤️', '');
      this.art.spawnSparkle(evt.nx, evt.ny, '#fb7185', 8);
    }

    _handleCollectFX(evt) {
      if (!evt) return;
      const isPearl = evt.kind === 'pearl';
      const color = isPearl ? '#f472b6' : '#fbbf24';
      const label = isPearl ? ('+' + (evt.value || 1) + ' Ngọc') : ('+' + (evt.value || 10) + ' Xu');
      this.art.spawnSparkle(evt.nx, evt.ny, color, isPearl ? 14 : 10);
      this.art.spawnFloatingText(evt.nx, evt.ny, label, isPearl ? '#f9a8d4' : '#fde047');
    }

    _handleConnectionChange(info) {
      if (!info || !this.ui || typeof this.ui.showToast !== 'function') return;
      if (info.message) {
        this.ui.showToast(info.message, info.connected === false ? 'warn' : 'info');
      }
    }

    _handleStateChange(state, force) {
      if (!state || !this.ui) return;
      const localId = this.mp.getLocalPlayerId();

      const chat = Array.isArray(state.chat) ? state.chat : [];
      const lastMsg = chat.length > 0 ? chat[chat.length - 1] : null;
      const chatSig = chat.length + ':' + (lastMsg ? (lastMsg.id || lastMsg.time || lastMsg.text) : '');
      if (force || chatSig !== this._lastChatSig) {
        this._lastChatSig = chatSig;
        if (typeof this.ui.renderChat === 'function') {
          this.ui.renderChat(chat);
        }
      }

      const pool = state.pool || { coins: 0, pearls: 0 };
      const corals = Array.isArray(state.corals) ? state.corals : [];
      const stock = state.foodStock || {};
      const fishCount = state.fishes ? Object.keys(state.fishes).length : 0;
      const shopSig = pool.coins + ':' + pool.pearls + ':' + corals.join(',') + ':' + (stock.bloodworm || 0) + ':' + (stock.royal_algae || 0) + ':' + fishCount;
      if (force || shopSig !== this._lastShopSig) {
        this._lastShopSig = shopSig;
        if (typeof this.ui.renderShop === 'function') {
          this.ui.renderShop(state);
        }
      }

      const players = state.players || {};
      const pKeys = Object.keys(players).sort();
      let playersSig = '';
      for (let i = 0; i < pKeys.length; i++) {
        const p = players[pKeys[i]];
        if (!p) continue;
        const s = p.stats || {};
        playersSig += pKeys[i] + ':' + (p.online ? 1 : 0) + ':' + (s.score || 0) + ':' + (s.feeds || 0) + ':' + (s.collects || 0) + ':' + (s.hearts || 0) + ';';
      }
      if (force || playersSig !== this._lastPlayersSig) {
        this._lastPlayersSig = playersSig;
        if (typeof this.ui.renderLeaderboard === 'function') {
          this.ui.renderLeaderboard(players, localId);
        }
      }

      this._refreshHud(force);
    }

    _refreshHud(force) {
      if (!this.ui || typeof this.ui.updateHUD !== 'function' || !this.joined) return;
      const now = performance.now();
      if (!force && now - this._lastHudAt < 200) return;
      this._lastHudAt = now;
      const state = this.mp.getState();
      if (!state) return;
      const fps = this.art && typeof this.art.getFPS === 'function' ? this.art.getFPS() : 60;
      this.ui.updateHUD(state, this.mp.getLocalPlayerId(), this.selectedFoodId, this.clickMode, fps);
    }

    _simulateFishes(state, dt, now, isAuthoritative) {
      const fishes = state.fishes;
      if (!fishes) return;

      const SPECIES = Aquarium.SPECIES || {};
      const FOODS = Aquarium.FOODS || {};
      const bonuses = computeCoralBonuses(state.corals);
      const foods = state.foods || {};
      const drops = state.drops || {};

      // Visual sinking for foods & drops on all clients
      const foodIdsAll = Object.keys(foods);
      for (let i = 0; i < foodIdsAll.length; i++) {
        const id = foodIdsAll[i];
        const p = foods[id];
        if (!p) continue;
        if (!p.eaten) {
          p.ny = Math.min(0.86, (p.ny || 0.2) + 0.030 * dt);
        }
        if (isAuthoritative && ((p.eaten && now - (p.eatenAt || p.createdAt || now) > 1200) || (now - (p.createdAt || now) > 28000))) {
          delete foods[id];
        }
      }

      const dropIdsAll = Object.keys(drops);
      let activeDropCount = 0;
      for (let i = 0; i < dropIdsAll.length; i++) {
        const id = dropIdsAll[i];
        const d = drops[id];
        if (!d) continue;
        if (d.collectedBy || (isAuthoritative && now - (d.createdAt || now) > 45000)) {
          if (isAuthoritative) delete drops[id];
        } else {
          const sinkSpeed = d.kind === 'pearl' ? 0.018 : 0.026;
          d.ny = Math.min(0.85, (d.ny || 0.4) + sinkSpeed * dt);
          activeDropCount++;
        }
      }

      // Clean up stale foods & drops on host, run authoritative fish AI
      if (isAuthoritative) {

        // Collect active uneaten food list once per frame
        const activeFoods = [];
        const remainingFoodIds = Object.keys(foods);
        for (let i = 0; i < remainingFoodIds.length; i++) {
          const p = foods[remainingFoodIds[i]];
          if (p && !p.eaten) activeFoods.push(p);
        }

        const fishIds = Object.keys(fishes);
        for (let i = 0; i < fishIds.length; i++) {
          const fish = fishes[fishIds[i]];
          if (!fish) continue;
          const spec = SPECIES[fish.speciesId] || SPECIES.betta_halfmoon || { speed: 0.08, coinRate: 12, pearlChance: 0.1, coinValue: 12 };

          // Gentle stat decay
          fish.hunger = Math.max(15, (fish.hunger !== undefined ? fish.hunger : 80) - 0.45 * dt);
          const happyDecay = bonuses.hasMoonAnemone ? 0.12 : 0.25;
          fish.happiness = Math.max(35, (fish.happiness !== undefined ? fish.happiness : 85) - happyDecay * dt);

          // Find nearest uneaten food pellet
          let nearestFood = null;
          let nearestDistSq = 1.0;
          for (let j = 0; j < activeFoods.length; j++) {
            const p = activeFoods[j];
            if (p.eaten) continue;
            const dx = p.nx - fish.nx;
            const dy = p.ny - fish.ny;
            const d2 = dx * dx + dy * dy;
            if (d2 < nearestDistSq) {
              nearestDistSq = d2;
              nearestFood = p;
            }
          }

          let speedMult = 1.0;
          if (nearestFood) {
            fish.targetNx = nearestFood.nx;
            fish.targetNy = nearestFood.ny;
            speedMult = 1.55;

            if (nearestDistSq < 0.036 * 0.036) {
              nearestFood.eaten = true;
              nearestFood.eatenAt = now;
              this.mp.markFoodEaten(nearestFood.id);

              const foodDef = FOODS[nearestFood.foodId] || FOODS.basic || { growthBoost: 0.025, vibrancyBoost: 0.02, color: '#fbbf24' };
              fish.growth = Math.min(1.35, (fish.growth || 0.9) + (foodDef.growthBoost || 0.025) * (1 + bonuses.growthBoost));
              fish.vibrancy = Math.min(1.0, (fish.vibrancy || 0.75) + (foodDef.vibrancyBoost || 0.02) * (1 + bonuses.growthBoost));
              fish.hunger = Math.min(100, (fish.hunger || 75) + 28);
              fish.happiness = Math.min(100, (fish.happiness || 85) + (nearestFood.foodId === 'bloodworm' ? 18 : 12));
              if (nearestFood.foodId === 'royal_algae') {
                fish._royalBuffUntil = now + 22000;
              }
              this.art.triggerFishWiggle(fish.id);
              this.art.spawnSparkle(nearestFood.nx, nearestFood.ny, foodDef.color || '#fbbf24', 6);
            }
          } else {
            const tdx = (fish.targetNx !== undefined ? fish.targetNx : 0.5) - fish.nx;
            const tdy = (fish.targetNy !== undefined ? fish.targetNy : 0.5) - fish.ny;
            if ((tdx * tdx + tdy * tdy) < 0.045 * 0.045 || Math.random() < 0.28 * dt) {
              fish.targetNx = 0.08 + Math.random() * 0.84;
              fish.targetNy = 0.16 + Math.random() * 0.65;
            }
          }

          // Smooth steering
          const dx = (fish.targetNx !== undefined ? fish.targetNx : 0.5) - fish.nx;
          const dy = (fish.targetNy !== undefined ? fish.targetNy : 0.5) - fish.ny;
          const dist = Math.hypot(dx, dy) || 0.001;
          const desiredSpeed = (spec.speed || 0.08) * speedMult;
          const desiredVx = (dx / dist) * desiredSpeed;
          const desiredVy = (dy / dist) * desiredSpeed + Math.sin(now * 0.0016 + (fish.seed || 0)) * 0.008;

          const steer = Math.min(1, 3.2 * dt);
          fish.vx = (fish.vx || 0) + (desiredVx - (fish.vx || 0)) * steer;
          fish.vy = (fish.vy || 0) + (desiredVy - (fish.vy || 0)) * steer;

          fish.nx += fish.vx * dt;
          fish.ny += fish.vy * dt;

          if (fish.nx < 0.06) {
            fish.nx = 0.06;
            fish.vx = Math.abs(fish.vx);
            fish.targetNx = 0.25 + Math.random() * 0.5;
          } else if (fish.nx > 0.94) {
            fish.nx = 0.94;
            fish.vx = -Math.abs(fish.vx);
            fish.targetNx = 0.25 + Math.random() * 0.5;
          }
          if (fish.ny < 0.14) {
            fish.ny = 0.14;
            fish.vy = Math.abs(fish.vy);
            fish.targetNy = 0.30 + Math.random() * 0.4;
          } else if (fish.ny > 0.84) {
            fish.ny = 0.84;
            fish.vy = -Math.abs(fish.vy);
            fish.targetNy = 0.25 + Math.random() * 0.45;
          }

          // Treasure shedding (Coins & Pearls)
          if (this.joined && activeDropCount < 18) {
            const baseRate = spec.coinRate || 12;
            const happyFactor = 0.72 + 0.45 * ((fish.happiness || 85) / 100) + 0.25 * (fish.vibrancy || 0.75);
            const intervalMs = (baseRate / (happyFactor * (1 + bonuses.coinRate))) * 1000;
            if (now - (fish.lastDropAt || 0) >= intervalMs) {
              fish.lastDropAt = now;
              const royalBonus = (fish._royalBuffUntil && fish._royalBuffUntil > now) ? 0.15 : 0;
              const vibrancyBonus = (fish.vibrancy || 0.7) > 0.88 ? 0.05 : 0;
              const pearlProb = Math.min(0.75, (spec.pearlChance || 0.1) + bonuses.pearlChance + royalBonus + vibrancyBonus);
              const isPearl = Math.random() < pearlProb;
              const coinVal = Math.max(2, Math.round((spec.coinValue || 10) * (1 + bonuses.coinValue) * (0.85 + 0.3 * (fish.growth || 1))));

              this.mp.spawnDrop({
                id: makeId('drop'),
                kind: isPearl ? 'pearl' : 'coin',
                value: isPearl ? 1 : coinVal,
                nx: clamp(fish.nx, 0.08, 0.92),
                ny: clamp(fish.ny + 0.02, 0.18, 0.82),
                createdAt: now,
                collectedBy: null
              });
              activeDropCount++;
            }
          }
        }
      }
    }

    _startLoop() {
      const tick = (frameTime) => {
        if (this._destroyed) return;
        if (!this._lastFrameTime) this._lastFrameTime = frameTime;
        const dt = Math.min(0.05, Math.max(0.001, (frameTime - this._lastFrameTime) / 1000));
        this._lastFrameTime = frameTime;

        const now = Date.now();
        const state = this._getActiveState();
        const isAuthoritative = !this.joined || this.mp.isHost();

        this._simulateFishes(state, dt, now, isAuthoritative);

        if (this.joined && isAuthoritative && now - this._lastSnapshotAt >= 220) {
          this._lastSnapshotAt = now;
          this.mp.publishFishSnapshot(state.fishes);
        }

        const localId = this.joined ? this.mp.getLocalPlayerId() : null;
        this.art.update(dt, state, localId);
        this.art.render(state, localId);

        if (this.joined) {
          this._refreshHud(false);
        }

        this._rafId = global.requestAnimationFrame(tick);
      };

      this._rafId = global.requestAnimationFrame(tick);
    }

    destroy() {
      this._destroyed = true;
      if (this._rafId) {
        global.cancelAnimationFrame(this._rafId);
        this._rafId = 0;
      }
      if (this._onUnlockAudio) {
        window.removeEventListener('pointerdown', this._onUnlockAudio);
        window.removeEventListener('keydown', this._onUnlockAudio);
      }
      if (this._onResize) {
        window.removeEventListener('resize', this._onResize);
      }
      if (this.canvas) {
        if (this._onPointerMove) this.canvas.removeEventListener('pointermove', this._onPointerMove);
        if (this._onPointerLeave) this.canvas.removeEventListener('pointerleave', this._onPointerLeave);
        if (this._onCanvasClick) this.canvas.removeEventListener('click', this._onCanvasClick);
      }
      if (this.mp && typeof this.mp.leaveRoom === 'function') {
        this.mp.leaveRoom();
      }
      if (this.audio && typeof this.audio.stopAmbient === 'function') {
        this.audio.stopAmbient();
      }
      if (this.ui && typeof this.ui.destroy === 'function') {
        this.ui.destroy();
      }
    }

    debugSpawnFishes(count) {
      const total = Math.max(1, Math.floor(Number(count) || 1));
      const state = this._getActiveState();
      if (!state) return 0;
      if (!state.fishes) state.fishes = {};

      const speciesIds = Object.keys(Aquarium.SPECIES || {});
      if (speciesIds.length === 0) return 0;

      const existing = Object.keys(state.fishes).length;
      const ownerName = this.joined ? this._getLocalPlayerName() : 'QA Stress';

      for (let i = 0; i < total; i++) {
        const spId = speciesIds[(existing + i) % speciesIds.length];
        const name = STARTER_FISH_NAMES[(existing + i) % STARTER_FISH_NAMES.length] + ' #' + (existing + i + 1);
        const fish = createFishRecord(spId, name, ownerName, {
          growth: 0.78 + Math.random() * 0.45,
          vibrancy: 0.65 + Math.random() * 0.35
        });
        state.fishes[fish.id] = fish;
      }

      if (this.joined) {
        this.mp.publishFishSnapshot(state.fishes);
        this._handleStateChange(state, true);
      }

      return Object.keys(state.fishes).length;
    }
  }

  Aquarium.Game = Game;
  Aquarium.starterStateFactory = starterStateFactory;

  Aquarium.debugSpawnFishes = function (count) {
    if (Aquarium.game && typeof Aquarium.game.debugSpawnFishes === 'function') {
      return Aquarium.game.debugSpawnFishes(count);
    }
    return 0;
  };
})(window);

export function mountAquarium() {
  if (window.Aquarium && window.Aquarium.game && typeof window.Aquarium.game.destroy === 'function') {
    window.Aquarium.game.destroy();
  }
  window.Aquarium.game = new window.Aquarium.Game();
  return window.Aquarium.game;
}

export function unmountAquarium() {
  if (window.Aquarium && window.Aquarium.game) {
    if (typeof window.Aquarium.game.destroy === 'function') {
      window.Aquarium.game.destroy();
    }
    window.Aquarium.game = null;
  }
}
