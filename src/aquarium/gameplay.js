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
      energy: options.energy !== undefined ? options.energy : (72 + Math.random() * 25),
      behavior: options.behavior || 'cruising',
      puffTimer: 0,
      nextBubbleAt: Date.now() + 2500 + Math.random() * 6000,
      nextSurfaceAt: Date.now() + 18000 + Math.random() * 22000,
      greetCooldownUntil: 0,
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
    const encyclopedia = {};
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
      const spDef = Aquarium.SPECIES && Aquarium.SPECIES[s.speciesId];
      encyclopedia[s.speciesId] = {
        key: s.speciesId,
        name: spDef ? spDef.name : s.name,
        speciesId: s.speciesId,
        customSpec: null,
        count: 1,
        maxGrowth: s.growth,
        firstSeenAt: Date.now()
      };
    }

    return {
      roomId: roomId,
      mode: mode || 'demo',
      pool: { coins: 150, pearls: 3 },
      foodStock: {
        basic: Infinity,
        floating_flakes: 6,
        sinking_wafer: 4,
        bloodworm: 5,
        brine_shrimp: 3,
        royal_algae: 2,
        golden_nectar: 1
      },
      corals: ['neon_staghorn'],
      fishes: fishes,
      foods: {},
      drops: {},
      players: {},
      chat: [],
      environment: {
        timeMode: 'auto',
        theme: 'deep_ocean',
        unlockedThemes: ['deep_ocean'],
        coralPositions: {}
      },
      worldEvent: null,
      eggs: {},
      quests: {
        progress: { feeds: 0, collects: 0, hearts: 0, eventsOrBreeds: 0 },
        claimed: {}
      },
      unlockedMythics: [],
      aiFreeCredits: 1,
      care: {
        algaeSpots: [
          { id: 'alg_1', nx: 0.14, ny: 0.34, r: 26 },
          { id: 'alg_2', nx: 0.86, ny: 0.48, r: 30 }
        ],
        aeratorOn: true,
        bubbleHoopOn: false,
        musicBoxOn: false,
        relics: [],
        chestOpenUntil: 0
      },
      encyclopedia: encyclopedia,
      pomodoro: null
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
      this._lastQuestsSig = '';
      this._draggingCoralId = null;
      this._coralDragMoved = false;
      this._lastEventSpawnAt = Date.now() - 45000;
      this._lastRainDropAt = 0;
      this._lastSynergyChimeAt = 0;
      this._lastAlgaeSpawnAt = Date.now();
      this._lastChestRewardAt = 0;
      this._pointerDown = false;
      this._lastEncyclopediaSig = '';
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
        onLeaveRoom: () => this.leaveRoom(),
        onCycleTimeMode: () => this.cycleTimeMode(),
        onSelectTheme: (themeId) => this.selectOrBuyTheme(themeId),
        onCapturePhoto: () => this.capturePhoto(),
        onBreedFishes: (aId, bId) => this.breedFishes(aId, bId),
        onDesignAIFish: (prompt) => this.designAIFish(prompt),
        onAdoptAIFish: (spec) => this.adoptAIFish(spec),
        onAskAI: (q, focusFishId) => this.askAI(q, focusFishId),
        onUpdateFishMeta: (fishId, patch) => this.updateFishMeta(fishId, patch),
        onClaimQuest: (questId) => this.claimQuest(questId),
        onTriggerEvent: (type) => this.triggerWorldEvent(type),
        onToggleAerator: () => this.toggleAerator(),
        onToggleBubbleHoop: () => this.toggleBubbleHoop(),
        onToggleMusicBox: () => this.toggleMusicBox(),
        onBuyRelic: (relicId) => this.buyRelic(relicId),
        onStartPomodoro: (mins) => this.startPomodoro(mins),
        onStopPomodoro: () => this.stopPomodoro(),
        onSetAudioChannel: (ch, val) => this.setAudioChannel(ch, val),
        onSummonFromEncyclopedia: (key) => this.summonFromEncyclopedia(key)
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

        const isLaser = this.clickMode === 'laser';
        if (this.art && typeof this.art.setLocalLaser === 'function') {
          this.art.setLocalLaser(norm.nx, norm.ny, this.joined && isLaser);
        }
        if (this.joined) {
          this.mp.sendCursor(norm.nx, norm.ny, true, isLaser);
        }

        const state = this._getActiveState();
        if (this.joined && this.clickMode === 'sponge' && this._pointerDown && state) {
          const algId = this.art.hitTestAlgae ? this.art.hitTestAlgae(norm.nx, norm.ny, state) : null;
          if (algId) {
            this._scrubAlgae(algId, norm.nx, norm.ny);
          }
        }
        if (this._draggingCoralId && state) {
          this._coralDragMoved = true;
          state.environment = state.environment || { coralPositions: {} };
          state.environment.coralPositions = state.environment.coralPositions || {};
          state.environment.coralPositions[this._draggingCoralId] = clamp(norm.nx, 0.09, 0.91);
          this.canvas.style.cursor = 'grabbing';
          return;
        }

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
          const jellyId = this.art.hitTestWorldEntity ? this.art.hitTestWorldEntity(norm.nx, norm.ny, state) : null;
          const coralId = norm.ny > 0.72 && this.art.hitTestCoral ? this.art.hitTestCoral(norm.nx, norm.ny, state) : null;
          if (dropId || jellyId) {
            this.canvas.style.cursor = 'pointer';
          } else if (coralId) {
            this.canvas.style.cursor = 'grab';
          } else {
            this.canvas.style.cursor = this.clickMode === 'feed' ? 'crosshair' : 'default';
          }
        }
      };

      this._onPointerDown = (e) => {
        if (!this.joined) return;
        this._pointerDown = true;
        const norm = this.art.screenToNorm(e.clientX, e.clientY);
        const state = this._getActiveState();
        if (this.clickMode === 'sponge') {
          const algId = this.art.hitTestAlgae ? this.art.hitTestAlgae(norm.nx, norm.ny, state) : null;
          if (algId) this._scrubAlgae(algId, norm.nx, norm.ny);
          return;
        }
        if (norm.ny > 0.72 && !this.art.hitTestDrop(norm.nx, norm.ny) && !this.art.hitTestEgg(norm.nx, norm.ny, state)) {
          const cid = this.art.hitTestCoral(norm.nx, norm.ny, state);
          if (cid) {
            this._draggingCoralId = cid;
            this._coralDragMoved = false;
            this.art.setDraggingCoral(cid);
          }
        }
      };

      this._onPointerUp = () => {
        this._pointerDown = false;
        if (!this._draggingCoralId) return;
        const cid = this._draggingCoralId;
        this._draggingCoralId = null;
        this.art.setDraggingCoral(null);
        const state = this._getActiveState();
        if (this._coralDragMoved && state && state.environment && state.environment.coralPositions) {
          this.mp.updateEnvironment({ coralPositions: state.environment.coralPositions });
          this.mp.sendRipple(state.environment.coralPositions[cid] || 0.5, 0.88, '#38bdf8');
          if (this.ui && typeof this.ui.showToast === 'function') {
            this.ui.showToast('Đã dời vị trí san hô!', 'success');
          }
        }
      };

      this._onDblClick = (e) => {
        if (!this.joined) return;
        const norm = this.art.screenToNorm(e.clientX, e.clientY);
        const state = this._getActiveState();
        const fishId = this.art.hitTestFish(norm.nx, norm.ny);
        if (fishId && state && state.fishes && state.fishes[fishId] && this.ui && typeof this.ui.showFishModal === 'function') {
          this.ui.showFishModal(state.fishes[fishId]);
        }
      };

      this._onPointerLeave = () => {
        this._pointerDown = false;
        this.localCursor.active = false;
        if (this.art && typeof this.art.setLocalLaser === 'function') {
          this.art.setLocalLaser(0.5, 0.5, false);
        }
        if (this.joined) {
          this.mp.sendCursor(this.localCursor.nx, this.localCursor.ny, false, false);
        }
        if (this.ui && typeof this.ui.hideFishTooltip === 'function') {
          this.ui.hideFishTooltip();
        }
      };

      this._onCanvasClick = (e) => {
        if (!this.joined) return;
        if (this._coralDragMoved) {
          this._coralDragMoved = false;
          return;
        }
        if (this.audio && typeof this.audio.unlock === 'function') {
          this.audio.unlock();
        }

        const norm = this.art.screenToNorm(e.clientX, e.clientY);
        this.localCursor.nx = norm.nx;
        this.localCursor.ny = norm.ny;
        this._handleCanvasClick(norm.nx, norm.ny);
      };

      this.canvas.addEventListener('pointermove', this._onPointerMove);
      this.canvas.addEventListener('pointerdown', this._onPointerDown);
      window.addEventListener('pointerup', this._onPointerUp);
      this.canvas.addEventListener('dblclick', this._onDblClick);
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
      if (trimmed.toLowerCase().startsWith('/ai')) {
        const q = trimmed.slice(3).trim() || 'Tình hình thủy cung hôm nay thế nào?';
        this.mp.sendChat(trimmed, false);
        this.askAI(q, null);
        return;
      }
      this.mp.sendChat(trimmed, false);
      if (this.audio && typeof this.audio.playEmote === 'function') {
        this.audio.playEmote();
      }
    }

    async askAI(question, focusFishId) {
      if (!this.joined) return;
      const state = this.mp.getState();
      const focusFish = (focusFishId && state && state.fishes) ? state.fishes[focusFishId] : null;
      if (!Aquarium.AI || typeof Aquarium.AI.askAquaGuide !== 'function') return;
      const res = await Aquarium.AI.askAquaGuide(question, state, focusFish);
      if (res && res.reply) {
        const speaker = focusFish ? ('🐟 ' + focusFish.name) : ('✨ Gemini Thủy Cung' + (res.source === 'local' ? ' (Nội bộ)' : ''));
        this.mp.sendAIMessage(res.reply, speaker);
        if (this.audio && typeof this.audio.playAISparkle === 'function') {
          this.audio.playAISparkle();
        }
      }
    }

    async designAIFish(prompt) {
      if (!Aquarium.AI || typeof Aquarium.AI.designFish !== 'function') return null;
      const res = await Aquarium.AI.designFish(prompt);
      if (this.audio && typeof this.audio.playAISparkle === 'function') {
        this.audio.playAISparkle();
      }
      return res;
    }

    adoptAIFish(spec) {
      if (!this.joined || !spec) return false;
      const state = this.mp.getState();
      if (!state) return false;
      const hasCredit = (Number(state.aiFreeCredits) || 0) > 0;
      const costCoins = hasCredit ? 0 : 90;
      const costPearls = hasCredit ? 0 : 1;

      if (!hasCredit && ((state.pool.coins || 0) < costCoins || (state.pool.pearls || 0) < costPearls)) {
        if (this.ui && typeof this.ui.showToast === 'function') {
          this.ui.showToast('Cần 90 Xu & 1 Ngọc để tạo thêm cá AI!', 'warn');
        }
        return false;
      }

      const newFish = createFishRecord(spec.baseTemplate || 'betta_halfmoon', spec.name || 'Linh Ngư AI', this._getLocalPlayerName(), {
        growth: 0.92,
        vibrancy: 0.92,
        hunger: 90,
        happiness: 98
      });
      newFish.customSpec = spec;
      newFish.backstory = spec.backstory || '';

      const ok = this.mp.createCustomFish({
        fish: newFish,
        costCoins,
        costPearls,
        useFreeCredit: hasCredit,
        buyerName: this._getLocalPlayerName()
      });

      if (ok) {
        this.mp.recordEncyclopedia(newFish);
        if (this.audio && typeof this.audio.playPurchase === 'function') this.audio.playPurchase();
        this.art.spawnSparkle(newFish.nx, newFish.ny, (spec.palette && spec.palette.glow) || '#a78bfa', 22);
        this.art.spawnFloatingText(newFish.nx, Math.max(0.12, newFish.ny - 0.05), '✨ ' + newFish.name, '#e0f2fe');
        if (this.ui && typeof this.ui.showToast === 'function') {
          this.ui.showToast('Đã thả cá AI "' + newFish.name + '" vào thủy cung!', 'success');
        }
        this._handleStateChange(this.mp.getState(), true);
      }
      return ok;
    }

    cycleTimeMode() {
      if (!this.joined) return;
      const state = this.mp.getState();
      const modes = Aquarium.TIME_MODES || [{ id: 'auto', label: 'Tự động', icon: '🌓' }];
      const cur = (state && state.environment && state.environment.timeMode) || 'auto';
      const idx = modes.findIndex((m) => m.id === cur);
      const next = modes[(idx + 1) % modes.length];
      this.mp.updateEnvironment({ timeMode: next.id });
      if (this.ui && typeof this.ui.showToast === 'function') {
        this.ui.showToast(next.icon + ' Chế độ ánh sáng: ' + next.label, 'info');
      }
      this._handleStateChange(this.mp.getState(), true);
    }

    selectOrBuyTheme(themeId) {
      if (!this.joined) return;
      const themeDef = Aquarium.THEMES && Aquarium.THEMES[themeId];
      const state = this.mp.getState();
      if (!themeDef || !state) return;
      const unlocked = (state.environment && state.environment.unlockedThemes) || ['deep_ocean'];
      if (unlocked.includes(themeId)) {
        this.mp.updateEnvironment({ theme: themeId });
        if (this.ui && typeof this.ui.showToast === 'function') {
          this.ui.showToast('Đã chuyển sang bể: ' + themeDef.name, 'success');
        }
      } else {
        const ok = this.mp.buyTheme(themeId, themeDef.priceCoins || 0, themeDef.pricePearls || 0, this._getLocalPlayerName());
        if (!ok) {
          if (this.ui && typeof this.ui.showToast === 'function') {
            this.ui.showToast('Quỹ chung chưa đủ Xu hoặc Ngọc trai!', 'warn');
          }
          return;
        }
        if (this.audio && typeof this.audio.playPurchase === 'function') this.audio.playPurchase();
        if (this.ui && typeof this.ui.showToast === 'function') {
          this.ui.showToast('Đã mở khóa ' + themeDef.name + '!', 'success');
        }
      }
      this._handleStateChange(this.mp.getState(), true);
    }

    capturePhoto() {
      if (!this.art || typeof this.art.capturePhoto !== 'function') return;
      const state = this._getActiveState();
      const dataUrl = this.art.capturePhoto(state, { roomId: this.mp.getRoomId() || 'AQUA' });
      if (this.audio && typeof this.audio.playShutter === 'function') this.audio.playShutter();
      if (this.ui && typeof this.ui.flashCamera === 'function') this.ui.flashCamera();
      try {
        const a = document.createElement('a');
        a.href = dataUrl;
        a.download = 'thuy-cung-' + (this.mp.getRoomId() || 'demo') + '.png';
        document.body.appendChild(a);
        a.click();
        a.remove();
      } catch (_) {}
      if (this.ui && typeof this.ui.showToast === 'function') {
        this.ui.showToast('📸 Đã lưu ảnh kỷ niệm thủy cung!', 'success');
      }
    }

    breedFishes(parentAId, parentBId) {
      if (!this.joined) return false;
      const state = this.mp.getState();
      if (!state || !state.fishes) return false;
      const a = state.fishes[parentAId];
      const b = state.fishes[parentBId];
      if (!a || !b || parentAId === parentBId) {
        if (this.ui && typeof this.ui.showToast === 'function') {
          this.ui.showToast('Hãy chọn 2 chú cá khác nhau để lai tạo!', 'warn');
        }
        return false;
      }
      if ((a.growth || 0) < 0.95 || (b.growth || 0) < 0.95 || (a.vibrancy || 0) < 0.75 || (b.vibrancy || 0) < 0.75) {
        if (this.ui && typeof this.ui.showToast === 'function') {
          this.ui.showToast('Cả 2 cá bố mẹ cần đạt 95% Kích thước & 75% Sắc màu!', 'warn');
        }
        return false;
      }
      if ((state.pool.coins || 0) < 100 || (state.pool.pearls || 0) < 2) {
        if (this.ui && typeof this.ui.showToast === 'function') {
          this.ui.showToast('Cần 100 Xu & 2 Ngọc để ấp Trứng Cá Lai!', 'warn');
        }
        return false;
      }

      const spec = Aquarium.AI ? Aquarium.AI.createHybridSpec(a, b) : null;
      if (!spec) return false;

      const ok = this.mp.applyPurchase({
        costCoins: 100,
        costPearls: 2,
        buyerName: this._getLocalPlayerName()
      });
      if (!ok) return false;

      const egg = {
        id: makeId('egg'),
        parentAName: a.name,
        parentBName: b.name,
        customSpec: spec,
        nx: clamp(0.24 + Math.random() * 0.52, 0.14, 0.86),
        ny: 0.87,
        createdAt: Date.now(),
        hatchAt: Date.now() + 18000,
        ownerName: this._getLocalPlayerName()
      };
      this.mp.addEgg(egg);
      if (this.audio && typeof this.audio.playPurchase === 'function') this.audio.playPurchase();
      this.art.spawnSparkle(egg.nx, 0.86, '#f472b6', 18);
      if (this.ui && typeof this.ui.showToast === 'function') {
        this.ui.showToast('🥚 Đã ấp Trứng Cá Lai dưới đáy bể! Click vào trứng để ấp nhanh.', 'success');
      }
      this._handleStateChange(this.mp.getState(), true);
      return true;
    }

    updateFishMeta(fishId, patch) {
      if (!this.joined || !fishId) return;
      this.mp.updateFishMeta(fishId, patch);
      if (this.ui && typeof this.ui.showToast === 'function') {
        this.ui.showToast('Đã cập nhật hồ sơ cá!', 'success');
      }
    }

    claimQuest(questId) {
      if (!this.joined || !questId) return;
      const state = this.mp.getState();
      const qDef = (Aquarium.QUESTS || []).find((q) => q.id === questId);
      if (!state || !qDef) return;
      const prog = (state.quests && state.quests.progress && state.quests.progress[qDef.metric]) || 0;
      if (prog < qDef.target) {
        if (this.ui && typeof this.ui.showToast === 'function') {
          this.ui.showToast('Nhiệm vụ chưa hoàn thành!', 'warn');
        }
        return;
      }
      const ok = this.mp.claimQuestReward(
        qDef.id,
        qDef.rewardCoins,
        qDef.rewardPearls,
        qDef.unlocksMythic,
        this._getLocalPlayerName()
      );
      if (ok) {
        this.mp.recordEncyclopedia(newFish);
        if (this.audio && typeof this.audio.playPurchase === 'function') this.audio.playPurchase();
        if (this.ui && typeof this.ui.showToast === 'function') {
          this.ui.showToast('🎯 Nhận thưởng +' + qDef.rewardCoins + ' Xu, +' + qDef.rewardPearls + ' Ngọc!', 'success');
        }
        this._handleStateChange(this.mp.getState(), true);
      }
    }

    triggerWorldEvent(forceType) {
      if (!this.joined) return;
      const state = this.mp.getState();
      if (!state || (state.worldEvent && !state.worldEvent.resolved)) return;
      const type = forceType || (Math.random() < 0.5 ? 'pearl_rain' : 'shadow_jelly');
      const now = Date.now();
      let ev;
      if (type === 'pearl_rain') {
        ev = {
          id: makeId('evt'),
          type: 'pearl_rain',
          startedAt: now,
          endsAt: now + 20000,
          progress: 0,
          target: 6,
          entities: [],
          resolved: false
        };
        this.mp.sendChat('🌧️ Sự kiện Mưa Ngọc Trai bắt đầu! Cả phòng cùng nhặt ngọc trong 20 giây!', true);
      } else {
        const entities = [];
        for (let i = 0; i < 3; i++) {
          entities.push({
            id: 'jelly_' + i + '_' + now,
            nx: 0.22 + i * 0.28,
            ny: 0.26 + (i % 2) * 0.16,
            vx: (Math.random() - 0.5) * 0.05,
            vy: (Math.random() - 0.5) * 0.03,
            hp: 3,
            maxHp: 3
          });
        }
        ev = {
          id: makeId('evt'),
          type: 'shadow_jelly',
          startedAt: now,
          endsAt: now + 30000,
          progress: 0,
          target: 3,
          entities: entities,
          resolved: false
        };
        this.mp.sendChat('🪼 Sứa Bóng Đêm xuất hiện! Cùng click trực tiếp vào sứa để đẩy lui & nhận thưởng!', true);
      }
      this._lastEventSpawnAt = now;
      this.mp.setWorldEvent(ev);
      if (this.audio && typeof this.audio.playEventStart === 'function') this.audio.playEventStart();
    }

    _scrubAlgae(algId, nx, ny) {
      if (!this.joined || !algId) return;
      const ok = this.mp.cleanAlgaeSpot(algId, this.mp.getLocalPlayerId(), this._getLocalPlayerName());
      if (ok) {
        this.art.spawnSparkle(nx, ny, '#86efac', 10);
        this.art.spawnFloatingText(nx, ny, '+8 Xu 🧽', '#bef264');
        if (this.audio && typeof this.audio.playScrub === 'function') this.audio.playScrub();
        this._refreshHud(true);
      }
    }

    toggleAerator() {
      if (!this.joined) return;
      const state = this.mp.getState();
      const next = !(state && state.care ? state.care.aeratorOn !== false : true);
      this.mp.updateCare({ aeratorOn: next });
      if (this.ui && typeof this.ui.showToast === 'function') {
        this.ui.showToast(next ? '💨 Đã bật Máy Sục Khí Oxy!' : 'Đã tắt Máy Sục Khí', 'info');
      }
    }

    toggleBubbleHoop() {
      if (!this.joined) return;
      const state = this.mp.getState();
      const next = !(state && state.care && state.care.bubbleHoopOn);
      this.mp.updateCare({ bubbleHoopOn: next });
      if (this.ui && typeof this.ui.showToast === 'function') {
        this.ui.showToast(next ? '⭕ Đã thả Vòng Bong Bóng! Cá sẽ bơi qua nhào lộn!' : 'Đã thu Vòng Bong Bóng', 'info');
      }
    }

    toggleMusicBox() {
      if (!this.joined) return;
      const state = this.mp.getState();
      const next = !(state && state.care && state.care.musicBoxOn);
      this.mp.updateCare({ musicBoxOn: next });
      if (this.audio && typeof this.audio.setMusicBox === 'function') {
        this.audio.setMusicBox(next);
      }
      if (this.ui && typeof this.ui.showToast === 'function') {
        this.ui.showToast(next ? '🎵 Đã bật Hộp Nhạc Đại Dương! Đàn cá đang xoay vòng nhảy múa!' : 'Đã tắt Hộp Nhạc', 'info');
      }
    }

    buyRelic(relicId) {
      if (!this.joined) return;
      const rDef = Aquarium.RELICS && Aquarium.RELICS[relicId];
      const state = this.mp.getState();
      if (!rDef || !state) return;
      const owned = state.care && Array.isArray(state.care.relics) && state.care.relics.includes(relicId);
      if (owned) return;
      if ((state.pool.coins || 0) < (rDef.priceCoins || 0) || (state.pool.pearls || 0) < (rDef.pricePearls || 0)) {
        if (this.ui && typeof this.ui.showToast === 'function') {
          this.ui.showToast('Quỹ chung chưa đủ Xu hoặc Ngọc trai!', 'warn');
        }
        return;
      }
      const ok = this.mp.buyRelic(relicId, rDef.priceCoins || 0, rDef.pricePearls || 0, this._getLocalPlayerName());
      if (ok) {
        if (this.audio && typeof this.audio.playPurchase === 'function') this.audio.playPurchase();
        this.art.spawnSparkle(rDef.anchorX || 0.5, 0.85, rDef.color || '#fbbf24', 20);
        if (this.ui && typeof this.ui.showToast === 'function') {
          this.ui.showToast('⚓ Đã đặt ' + rDef.name + '!', 'success');
        }
        this._handleStateChange(this.mp.getState(), true);
      }
    }

    startPomodoro(minutes) {
      if (!this.joined) return;
      const mins = Math.max(1, Math.min(60, Number(minutes) || 25));
      const now = Date.now();
      this.mp.setPomodoro({
        active: true,
        durationMin: mins,
        endsAt: now + mins * 60000,
        startedBy: this._getLocalPlayerName()
      });
      this.mp.sendChat('🍅 ' + this._getLocalPlayerName() + ' đã bật Đồng Hồ Tập Trung Co-op (' + mins + ' phút)!', true);
      if (this.audio && typeof this.audio.playEventStart === 'function') this.audio.playEventStart();
      if (this.ui && typeof this.ui.showToast === 'function') {
        this.ui.showToast('🍅 Bắt đầu phiên tập trung ' + mins + ' phút cùng cả phòng!', 'success');
      }
    }

    stopPomodoro() {
      if (!this.joined) return;
      this.mp.setPomodoro(null);
      if (this.ui && typeof this.ui.showToast === 'function') {
        this.ui.showToast('Đã dừng Đồng Hồ Tập Trung', 'info');
      }
    }

    setAudioChannel(channel, value) {
      if (this.audio && typeof this.audio.setChannelVolume === 'function') {
        this.audio.setChannelVolume(channel, value);
      }
    }

    summonFromEncyclopedia(entryKey) {
      if (!this.joined || !entryKey) return false;
      const state = this.mp.getState();
      const entry = state && state.encyclopedia && state.encyclopedia[entryKey];
      if (!entry) return false;

      if (entry.customSpec) {
        if ((state.pool.coins || 0) < 110 || (state.pool.pearls || 0) < 1) {
          if (this.ui && typeof this.ui.showToast === 'function') {
            this.ui.showToast('Cần 110 Xu & 1 Ngọc để triệu hồi lại ' + entry.name + '!', 'warn');
          }
          return false;
        }
        const baby = createFishRecord(entry.speciesId || 'betta_halfmoon', entry.name, this._getLocalPlayerName(), {
          growth: 0.88,
          vibrancy: 0.90,
          hunger: 90,
          happiness: 95
        });
        baby.customSpec = entry.customSpec;
        baby.backstory = entry.customSpec.backstory || '';
        const ok = this.mp.applyPurchase({
          costCoins: 110,
          costPearls: 1,
          newFish: baby,
          buyerName: this._getLocalPlayerName()
        });
        if (ok) {
          this.mp.recordEncyclopedia(baby);
          if (this.audio && typeof this.audio.playPurchase === 'function') this.audio.playPurchase();
          this.art.spawnSparkle(baby.nx, baby.ny, '#a78bfa', 18);
          if (this.ui && typeof this.ui.showToast === 'function') {
            this.ui.showToast('📖 Đã triệu hồi lại ' + baby.name + '!', 'success');
          }
        }
        return ok;
      }
      this.buyFish(entry.speciesId);
      return true;
    }

    buyFish(speciesId) {
      if (!this.joined) return;
      const spec = Aquarium.SPECIES && Aquarium.SPECIES[speciesId];
      const state = this.mp.getState();
      if (!spec || !state || !state.pool) return;

      if (spec.questId) {
        const unlocked = Array.isArray(state.unlockedMythics) ? state.unlockedMythics : [];
        if (unlocked.indexOf(speciesId) === -1) {
          if (this.ui && typeof this.ui.showToast === 'function') {
            this.ui.showToast('Hãy hoàn thành Nhiệm Vụ Cộng Tác để mở khóa loài Huyền Thoại này!', 'warn');
          }
          return;
        }
      }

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
        this.mp.recordEncyclopedia(newFish);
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

      // 0. Priority: Repel World Event Shadow Jellyfish
      const jellyId = this.art.hitTestWorldEntity ? this.art.hitTestWorldEntity(nx, ny, state) : null;
      if (jellyId) {
        const res = this.mp.hitWorldEntity(jellyId);
        if (res.hit) {
          this.mp.sendRipple(nx, ny, '#c084fc');
          this.art.spawnSparkle(nx, ny, '#e879f9', 12);
          if (this.audio && typeof this.audio.playJellyHit === 'function') this.audio.playJellyHit();
          if (res.eventCompleted) {
            this._rewardWorldEventSuccess(state, 'Đã đẩy lui toàn bộ Sứa Bóng Đêm! +120 Xu & +2 Ngọc cho Quỹ chung!');
          }
        }
        return;
      }

      // 0b. Priority: Tap Hybrid Egg to speed up hatching
      const eggId = this.art.hitTestEgg ? this.art.hitTestEgg(nx, ny, state) : null;
      if (eggId) {
        this.mp.boostEgg(eggId, 4000);
        this.art.spawnSparkle(nx, ny, '#f9a8d4', 10);
        this.art.spawnFloatingText(nx, Math.max(0.12, ny - 0.04), '⚡ Ấp nhanh!', '#fbcfe8');
        if (this.audio && typeof this.audio.playPearl === 'function') this.audio.playPearl();
        return;
      }

      // 0c. Priority: Sponge cleans algae spot
      if (this.clickMode === 'sponge') {
        const algId = this.art.hitTestAlgae ? this.art.hitTestAlgae(nx, ny, state) : null;
        if (algId) {
          this._scrubAlgae(algId, nx, ny);
        }
        return;
      }

      // 0d. Priority: Click Treasure Chest relic
      const relicId = this.art.hitTestRelic ? this.art.hitTestRelic(nx, ny, state) : null;
      if (relicId === 'treasure_chest') {
        const now = Date.now();
        this.mp.updateCare({ chestOpenUntil: now + 5000 });
        if (this.audio && typeof this.audio.playChestOpen === 'function') this.audio.playChestOpen();
        this.art.spawnSparkle(nx, ny, '#fde047', 16);
        if (now - this._lastChestRewardAt > 15000) {
          this._lastChestRewardAt = now;
          this.mp.spawnDrop({
            id: makeId('drop'),
            kind: 'coin',
            value: 20,
            nx: clamp(nx, 0.12, 0.88),
            ny: 0.78,
            createdAt: now,
            collectedBy: null
          });
        }
        return;
      }

      // 1. Priority: Claim drop
      const dropId = this.art.hitTestDrop(nx, ny);
      if (dropId) {
        const drop = state.drops && state.drops[dropId];
        const claimed = this.mp.claimDrop(dropId, localId, localName);
        if (claimed) {
          this.mp.recordQuestMetric('collects', 1);
          if (state.worldEvent && state.worldEvent.type === 'pearl_rain' && !state.worldEvent.resolved) {
            state.worldEvent.progress = (state.worldEvent.progress || 0) + 1;
            if (state.worldEvent.progress >= (state.worldEvent.target || 6)) {
              state.worldEvent.resolved = true;
              this._rewardWorldEventSuccess(state, 'Cả phòng hoàn thành Mưa Ngọc Trai! +100 Xu & +2 Ngọc!');
            } else {
              this.mp.setWorldEvent(state.worldEvent);
            }
          }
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
          this.mp.recordQuestMetric('hearts', 1);
          this.art.triggerFishWiggle(targetFishId);
          const fObj = state.fishes && state.fishes[targetFishId];
          if (fObj) {
            fObj.energy = Math.min(100, (fObj.energy != null ? fObj.energy : 80) + 12);
            if (fObj.speciesId === 'puffer_golden') {
              fObj.puffTimer = 3.2;
              fObj.behavior = 'puffed';
            } else if (fObj.behavior === 'sleeping') {
              fObj.behavior = 'cruising';
            }
          }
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
        this.mp.recordQuestMetric('feeds', 1);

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
          if (f.speciesId === 'puffer_golden') {
            f.puffTimer = 3.4;
            f.behavior = 'puffed';
          } else if (f.behavior === 'sleeping') {
            f.behavior = 'cruising';
          }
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
      const env = state.environment || {};
      const eggsCount = state.eggs ? Object.keys(state.eggs).length : 0;
      const stockSig = Object.keys(stock).sort().map((k) => k + '=' + (stock[k] === Infinity ? 'inf' : (stock[k] || 0))).join(',');
      const shopSig = pool.coins + ':' + pool.pearls + ':' + corals.join(',') + ':' + stockSig + ':' + fishCount + ':' + (env.theme || '') + ':' + eggsCount + ':' + (state.aiFreeCredits || 0) + ':' + (state.unlockedMythics || []).join(',');
      if (force || shopSig !== this._lastShopSig) {
        this._lastShopSig = shopSig;
        if (typeof this.ui.renderShop === 'function') {
          this.ui.renderShop(state);
        }
      }

      const q = state.quests || { progress: {}, claimed: {} };
      const qSig = JSON.stringify(q);
      if (force || qSig !== this._lastQuestsSig) {
        this._lastQuestsSig = qSig;
        if (typeof this.ui.renderQuests === 'function') {
          this.ui.renderQuests(state);
        }
      }

      const encSig = JSON.stringify(state.encyclopedia || {});
      if (force || encSig !== this._lastEncyclopediaSig) {
        this._lastEncyclopediaSig = encSig;
        if (typeof this.ui.renderEncyclopedia === 'function') {
          this.ui.renderEncyclopedia(state);
        }
      }

      if (this.audio && typeof this.audio.setMusicBox === 'function') {
        this.audio.setMusicBox(Boolean(state.care && state.care.musicBoxOn));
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

      // Physics by food buoyancy (float / fast_sink / swim / slow_sink) on all clients
      const foodIdsAll = Object.keys(foods);
      for (let i = 0; i < foodIdsAll.length; i++) {
        const id = foodIdsAll[i];
        const p = foods[id];
        if (!p) continue;
        if (!p.eaten) {
          const fDef = FOODS[p.foodId] || FOODS.basic || {};
          const buoy = fDef.buoyancy || 'slow_sink';
          if (buoy === 'float') {
            p.ny = Math.max(0.11, (p.ny || 0.2) - 0.045 * dt);
            p.nx = clamp((p.nx || 0.5) + Math.sin(now * 0.0015 + i) * 0.008 * dt, 0.05, 0.95);
          } else if (buoy === 'fast_sink') {
            p.ny = Math.min(0.865, (p.ny || 0.2) + 0.085 * dt);
          } else if (buoy === 'swim') {
            p.nx = clamp((p.nx || 0.5) + Math.cos(now * 0.005 + i * 2.1) * 0.055 * dt, 0.06, 0.94);
            p.ny = clamp((p.ny || 0.4) + Math.sin(now * 0.007 + i * 1.7) * 0.040 * dt, 0.14, 0.84);
          } else {
            p.ny = Math.min(0.86, (p.ny || 0.2) + 0.028 * dt);
          }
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
        const nightFactor = this.art ? (this.art._nightFactor || 0) : 0;
        const coralPosMap = (state.environment && state.environment.coralPositions) || {};
        const CORALS = Aquarium.CORALS || {};
        const care = state.care || {};
        const algaeSpots = Array.isArray(care.algaeSpots) ? care.algaeSpots : [];
        const activePlayers = state.players ? Object.values(state.players).filter((pl) => pl && pl.online && pl.cursor && pl.cursor.active) : [];
        const activeLaser = (this.art && this.art._localLaser && this.art._localLaser.active)
          ? this.art._localLaser
          : ((activePlayers.find((pl) => pl.cursor && pl.cursor.laserActive) || {}).cursor || null);

        for (let i = 0; i < fishIds.length; i++) {
          const fish = fishes[fishIds[i]];
          if (!fish) continue;
          const spec = SPECIES[fish.speciesId] || SPECIES.betta_halfmoon || { speed: 0.08, coinRate: 12, pearlChance: 0.1, coinValue: 12 };

          // Pufferfish puff countdown
          if (fish.puffTimer > 0) {
            fish.puffTimer = Math.max(0, fish.puffTimer - dt);
          }

          // Gentle stat decay & energy lifecycle (aerator boosts recovery)
          fish.hunger = Math.max(15, (fish.hunger !== undefined ? fish.hunger : 80) - 0.45 * dt);
          const happyDecay = bonuses.hasMoonAnemone ? 0.12 : 0.25;
          fish.happiness = Math.max(35, (fish.happiness !== undefined ? fish.happiness : 85) - happyDecay * dt);
          if (fish.energy === undefined) fish.energy = 85;
          const nearAerator = care.aeratorOn !== false && Math.abs((fish.nx || 0.5) - 0.14) < 0.09;
          if (fish.behavior === 'sleeping') {
            fish.energy = Math.min(100, fish.energy + 6.5 * dt);
          } else if (nearAerator) {
            fish.energy = Math.min(100, fish.energy + 3.0 * dt);
          } else {
            fish.energy = Math.max(10, fish.energy - 0.55 * dt);
          }

          // Bubble Hoop stunt check
          if (care.bubbleHoopOn && now >= (fish._hoopCooldownUntil || 0)) {
            const hd = Math.hypot((fish.nx || 0.5) - 0.50, (fish.ny || 0.5) - 0.40);
            if (hd < 0.045) {
              fish._hoopCooldownUntil = now + 8000;
              fish.happiness = Math.min(100, (fish.happiness || 85) + 10);
              this.art.triggerFishWiggle(fish.id);
              if (typeof this.art.triggerHoopFlash === 'function') this.art.triggerHoopFlash();
              if (this.audio && typeof this.audio.playHoop === 'function') this.audio.playHoop();
              if (this.joined) {
                this.mp.addPoolBonus(6, 0);
                this.art.spawnFloatingText(0.50, 0.34, '⭕ +6 Xu!', '#67e8f9');
              }
            }
          }

          // Natural mouth breathing bubbles
          if (now >= (fish.nextBubbleAt || 0) && fish.behavior !== 'sleeping') {
            fish.nextBubbleAt = now + 5000 + Math.random() * 7000;
            if (this.art && typeof this.art.spawnFishBubble === 'function') {
              this.art.spawnFishBubble(fish.nx + (fish.vx >= 0 ? 0.015 : -0.015), fish.ny - 0.01, 2.2);
            }
          }

          // Find nearest uneaten food pellet (with favorite-food & golden_nectar affinity)
          let nearestFood = null;
          let nearestScore = 1.0;
          for (let j = 0; j < activeFoods.length; j++) {
            const p = activeFoods[j];
            if (p.eaten) continue;
            const dx = p.nx - fish.nx;
            const dy = p.ny - fish.ny;
            const d2 = dx * dx + dy * dy;
            const weight = (p.foodId === spec.favoriteFood || p.foodId === 'golden_nectar') ? 0.65 : 1.0;
            if (d2 * weight < nearestScore) {
              nearestScore = d2 * weight;
              nearestFood = p;
            }
          }

          let speedMult = 1.0;
          if (nearestFood) {
            fish.targetNx = nearestFood.nx;
            fish.targetNy = nearestFood.ny;
            const fDef = FOODS[nearestFood.foodId] || FOODS.basic || { growthBoost: 0.025, vibrancyBoost: 0.02, color: '#fbbf24' };
            fish.behavior = fDef.buoyancy === 'swim' ? 'chasing' : 'foraging';
            speedMult = fDef.buoyancy === 'swim' ? 1.80 : 1.55;

            const foodDistSq = (nearestFood.nx - fish.nx) * (nearestFood.nx - fish.nx) + (nearestFood.ny - fish.ny) * (nearestFood.ny - fish.ny);
            if (foodDistSq < 0.036 * 0.036) {
              nearestFood.eaten = true;
              nearestFood.eatenAt = now;
              this.mp.markFoodEaten(nearestFood.id);

              const isFav = spec.favoriteFood && spec.favoriteFood === nearestFood.foodId;
              const favMult = isFav ? 1.45 : 1.0;
              fish.growth = Math.min(1.35, (fish.growth || 0.9) + (fDef.growthBoost || 0.025) * (1 + bonuses.growthBoost) * favMult);
              fish.vibrancy = Math.min(1.0, (fish.vibrancy || 0.75) + (fDef.vibrancyBoost || 0.02) * (1 + bonuses.growthBoost) * favMult);
              fish.hunger = Math.min(100, (fish.hunger || 75) + (nearestFood.foodId === 'golden_nectar' ? 35 : 28));
              fish.happiness = Math.min(100, (fish.happiness || 85) + (nearestFood.foodId === 'golden_nectar' ? 28 : (isFav ? 22 : (nearestFood.foodId === 'bloodworm' ? 18 : 12))));
              fish.energy = Math.min(100, fish.energy + (nearestFood.foodId === 'golden_nectar' ? 32 : 12));
              if (nearestFood.foodId === 'royal_algae' || nearestFood.foodId === 'golden_nectar') {
                fish._royalBuffUntil = now + 24000;
              }
              if (fDef.buoyancy === 'float') {
                this.art.spawnRipple(nearestFood.nx, nearestFood.ny, '#bae6fd', 0.55);
              }
              if (isFav) {
                this.art.spawnFloatingText(fish.nx, Math.max(0.10, fish.ny - 0.04), '♥ Khoái khẩu!', '#fde047');
              }
              this.art.triggerFishWiggle(fish.id);
              this.art.spawnSparkle(nearestFood.nx, nearestFood.ny, fDef.color || '#fbbf24', isFav ? 10 : 6);
            }
          } else if (fish.puffTimer > 0) {
            fish.behavior = 'puffed';
            speedMult = 0.45;
          } else if (activeLaser && Math.hypot(activeLaser.nx - fish.nx, activeLaser.ny - fish.ny) < 0.48) {
            fish.behavior = 'laser_chase';
            fish.targetNx = clamp(activeLaser.nx, 0.06, 0.94);
            fish.targetNy = clamp(activeLaser.ny, 0.12, 0.84);
            speedMult = 1.68;
          } else if (care.musicBoxOn) {
            fish.behavior = 'dancing';
            const orbitAng = (now * 0.0012) + (i * 1.15);
            const orbitR = 0.14 + (i % 3) * 0.065;
            fish.targetNx = clamp(0.50 + Math.cos(orbitAng) * orbitR, 0.10, 0.90);
            fish.targetNy = clamp(0.46 + Math.sin(orbitAng) * orbitR * 0.58, 0.18, 0.78);
            speedMult = 1.05;
          } else if (fish.speciesId === 'pleco_cleaner' && algaeSpots.length > 0) {
            const spot = algaeSpots[0];
            fish.behavior = 'cleaning';
            fish.targetNx = spot.nx;
            fish.targetNy = spot.ny;
            speedMult = 1.35;
            if (Math.hypot(spot.nx - fish.nx, spot.ny - fish.ny) < 0.045) {
              this.mp.cleanAlgaeSpot(spot.id, null, fish.name);
              this.art.spawnSparkle(spot.nx, spot.ny, '#bef264', 8);
              this.art.spawnFloatingText(spot.nx, spot.ny, '🧽 Sạch bóng! +8 Xu', '#bef264');
            }
          } else {
            // Natural Living Ecosystem AI when no food is present
            const wantsSleep = (nightFactor > 0.58 && (fish.seed % 10) > 2) || fish.energy < 20;
            if (wantsSleep && fish.energy < 92) {
              fish.behavior = 'sleeping';
              speedMult = 0.25;
              if ((fish.ny || 0.5) < 0.65 || Math.random() < 0.15 * dt) {
                fish.targetNx = clamp(fish.nx + (Math.random() - 0.5) * 0.16, 0.12, 0.88);
                fish.targetNy = 0.68 + ((Math.sin(fish.seed || 1) * 0.5 + 0.5) * 0.13);
              }
            } else {
              // Check surface gulp for top-zone species
              if (spec.waterZone === 'top' && now >= (fish.nextSurfaceAt || 0)) {
                fish.behavior = 'surfacing';
                fish.targetNx = clamp(fish.nx + (Math.random() - 0.5) * 0.14, 0.12, 0.88);
                fish.targetNy = 0.115;
                speedMult = 1.15;
                if (fish.ny <= 0.135) {
                  fish.nextSurfaceAt = now + 22000 + Math.random() * 20000;
                  this.art.spawnRipple(fish.nx, 0.11, '#bae6fd', 0.45);
                  if (typeof this.art.spawnFishBubble === 'function') {
                    this.art.spawnFishBubble(fish.nx, 0.12, 2.8);
                    this.art.spawnFishBubble(fish.nx + 0.01, 0.13, 2.0);
                  }
                  fish.behavior = 'cruising';
                  fish.targetNy = 0.25 + Math.random() * 0.25;
                }
              } else {
                // Check curious glass-following near player cursor
                let curiousCursor = null;
                if (fish.hunger < 60 || fish.happiness > 86) {
                  for (let cIdx = 0; cIdx < activePlayers.length; cIdx++) {
                    const cur = activePlayers[cIdx].cursor;
                    const cd = Math.hypot(cur.nx - fish.nx, cur.ny - fish.ny);
                    if (cd < 0.24 && cd > 0.05) {
                      curiousCursor = cur;
                      break;
                    }
                  }
                }

                if (curiousCursor) {
                  fish.behavior = 'curious';
                  fish.targetNx = clamp(curiousCursor.nx, 0.08, 0.92);
                  fish.targetNy = clamp(curiousCursor.ny, 0.14, 0.82);
                  speedMult = 0.92;
                } else {
                  // Check nose-to-nose greeting or same-species schooling
                  let socialDone = false;
                  if (now >= (fish.greetCooldownUntil || 0)) {
                    for (let j = i + 1; j < fishIds.length; j++) {
                      const other = fishes[fishIds[j]];
                      if (!other || other.behavior === 'sleeping') continue;
                      const d = Math.hypot(other.nx - fish.nx, other.ny - fish.ny);
                      if (d < 0.065) {
                        fish.behavior = 'greeting';
                        other.behavior = 'greeting';
                        fish.greetCooldownUntil = now + 18000;
                        other.greetCooldownUntil = now + 18000;
                        fish.happiness = Math.min(100, (fish.happiness || 85) + 3);
                        other.happiness = Math.min(100, (other.happiness || 85) + 3);
                        socialDone = true;
                        break;
                      }
                      if (other.speciesId === fish.speciesId && d < 0.20 && Math.random() < 0.35 * dt) {
                        fish.behavior = 'schooling';
                        fish.targetNx = clamp(other.nx + (Math.random() - 0.5) * 0.08, 0.08, 0.92);
                        fish.targetNy = clamp(other.ny + (Math.random() - 0.5) * 0.06, 0.15, 0.82);
                        socialDone = true;
                        break;
                      }
                    }
                  }

                  if (!socialDone) {
                    const tdx = (fish.targetNx !== undefined ? fish.targetNx : 0.5) - fish.nx;
                    const tdy = (fish.targetNy !== undefined ? fish.targetNy : 0.5) - fish.ny;
                    const needNewTarget = (tdx * tdx + tdy * tdy) < 0.045 * 0.045 || Math.random() < 0.28 * dt;
                    if (needNewTarget) {
                      if (spec.waterZone === 'bottom') {
                        fish.behavior = 'sifting';
                        fish.targetNx = 0.09 + Math.random() * 0.82;
                        fish.targetNy = 0.76 + Math.random() * 0.085;
                      } else if (spec.waterZone === 'coral' && Array.isArray(state.corals) && state.corals.length > 0 && Math.random() < 0.65) {
                        const cid = state.corals[Math.floor(Math.random() * state.corals.length)];
                        const cDef = CORALS[cid];
                        const cx = coralPosMap[cid] != null ? coralPosMap[cid] : (cDef ? cDef.anchorX : 0.5);
                        fish.behavior = 'sheltering';
                        fish.targetNx = clamp(cx + (Math.random() - 0.5) * 0.14, 0.09, 0.91);
                        fish.targetNy = 0.62 + Math.random() * 0.18;
                      } else if (spec.waterZone === 'top') {
                        fish.behavior = 'cruising';
                        fish.targetNx = 0.08 + Math.random() * 0.84;
                        fish.targetNy = 0.16 + Math.random() * 0.34;
                      } else {
                        fish.behavior = 'cruising';
                        fish.targetNx = 0.08 + Math.random() * 0.84;
                        fish.targetNy = 0.20 + Math.random() * 0.56;
                      }
                    }
                  }
                }
              }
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
        this._updateSynergyZones(state, now);
        if (this.joined && isAuthoritative) {
          this._simulateWorldEventsAndEggs(state, dt, now);
        }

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
        if (this._onPointerDown) this.canvas.removeEventListener('pointerdown', this._onPointerDown);
        if (this._onDblClick) this.canvas.removeEventListener('dblclick', this._onDblClick);
        if (this._onPointerLeave) this.canvas.removeEventListener('pointerleave', this._onPointerLeave);
        if (this._onCanvasClick) this.canvas.removeEventListener('click', this._onCanvasClick);
      }
      if (this._onPointerUp) {
        window.removeEventListener('pointerup', this._onPointerUp);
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

    _rewardWorldEventSuccess(state, chatText) {
      this.mp.addPoolBonus(110, 2);
      this.mp.setWorldEvent(null);
      this.mp.recordQuestMetric('eventsOrBreeds', 1);
      this.mp.sendChat('🎉 ' + chatText, true);
      if (this.audio && typeof this.audio.playPurchase === 'function') this.audio.playPurchase();
      if (this.ui && typeof this.ui.showToast === 'function') {
        this.ui.showToast(chatText, 'success');
      }
      this._handleStateChange(this.mp.getState(), true);
    }

    _updateSynergyZones(state, now) {
      if (!state || !state.players || !this.art) return;
      const activeCursors = [];
      const players = Object.values(state.players);
      for (let i = 0; i < players.length; i++) {
        const p = players[i];
        if (p && p.online && p.cursor && p.cursor.active) {
          activeCursors.push(p.cursor);
        }
      }
      const zones = [];
      for (let i = 0; i < activeCursors.length; i++) {
        for (let j = i + 1; j < activeCursors.length; j++) {
          const a = activeCursors[i];
          const b = activeCursors[j];
          const dist = Math.hypot(a.nx - b.nx, a.ny - b.ny);
          if (dist < 0.14) {
            zones.push({ nx: (a.nx + b.nx) * 0.5, ny: (a.ny + b.ny) * 0.5 });
          }
        }
      }
      this.art.setSynergyZones(zones);
      if (zones.length > 0 && now - this._lastSynergyChimeAt > 9000) {
        this._lastSynergyChimeAt = now;
        if (this.audio && typeof this.audio.playResonance === 'function') this.audio.playResonance();
        if (state.fishes) {
          const z = zones[0];
          Object.values(state.fishes).forEach((f) => {
            if (f && Math.hypot(f.nx - z.nx, f.ny - z.ny) < 0.16) {
              f.vibrancy = Math.min(1.0, (f.vibrancy || 0.75) + 0.02);
              f.happiness = Math.min(100, (f.happiness || 80) + 5);
            }
          });
        }
      }
    }

    _simulateWorldEventsAndEggs(state, dt, now) {
      // 1. Egg hatching
      if (state.eggs) {
        const eggIds = Object.keys(state.eggs);
        for (let i = 0; i < eggIds.length; i++) {
          const egg = state.eggs[eggIds[i]];
          if (!egg) continue;
          if (now >= (egg.hatchAt || 0)) {
            const spec = egg.customSpec || {};
            const baby = createFishRecord(spec.baseTemplate || 'betta_halfmoon', spec.name || 'Cá Lai Tinh Tú', egg.ownerName || 'Cộng Tác', {
              nx: egg.nx || 0.5,
              ny: 0.78,
              growth: 0.85,
              vibrancy: 0.94,
              hunger: 90,
              happiness: 100
            });
            baby.customSpec = spec;
            baby.backstory = spec.backstory || '';
            this.mp.hatchEgg(eggIds[i], baby);
            this.mp.recordEncyclopedia(baby);
            this.mp.recordQuestMetric('eventsOrBreeds', 1);
            this.art.spawnSparkle(baby.nx, baby.ny, (spec.palette && spec.palette.glow) || '#fde047', 24);
            this.art.spawnFloatingText(baby.nx, 0.74, '🐣 Nở bé ' + baby.name + '!', '#fde047');
            if (this.audio && typeof this.audio.playHatch === 'function') this.audio.playHatch();
          }
        }
      }

      // 1b. Glass Algae gentle growth & Co-op Pomodoro completion (always runs even when no worldEvent is active)
      const care = state.care || {};
      const spots = Array.isArray(care.algaeSpots) ? care.algaeSpots : [];
      if (spots.length < 8 && now - this._lastAlgaeSpawnAt > 36000) {
        this._lastAlgaeSpawnAt = now;
        const nextSpots = spots.concat([{
          id: makeId('alg'),
          nx: 0.08 + Math.random() * 0.84,
          ny: 0.16 + Math.random() * 0.62,
          r: 24 + Math.random() * 14
        }]);
        this.mp.updateCare({ algaeSpots: nextSpots });
      }

      if (state.pomodoro && state.pomodoro.active && now >= state.pomodoro.endsAt) {
        const mins = state.pomodoro.durationMin || 25;
        this.mp.setPomodoro(null);
        this.mp.addPoolBonus(150, 3);
        this.mp.sendChat('🍅 Hoàn thành phiên tập trung ' + mins + ' phút! Cả phòng nhận Rương Ngọc Trai (+150 Xu, +3 Ngọc)!', true);
        if (this.audio && typeof this.audio.playPomodoroDone === 'function') this.audio.playPomodoroDone();
        if (this.ui && typeof this.ui.showToast === 'function') {
          this.ui.showToast('🍅 Tập trung hoàn tất! +150 Xu & +3 Ngọc cho Quỹ chung!', 'success');
        }
      }

      // 2. World events lifecycle
      const ev = state.worldEvent;
      if (!ev) {
        if (now - this._lastEventSpawnAt > 95000) {
          this.triggerWorldEvent();
        }
        return;
      }

      if (ev.resolved) return;
      if (now >= ev.endsAt) {
        this.mp.setWorldEvent(null);
        this.mp.sendChat('⏳ Sự kiện đã kết thúc!', true);
        return;
      }

      if (ev.type === 'pearl_rain' && now - this._lastRainDropAt > 1600) {
        this._lastRainDropAt = now;
        this.mp.spawnDrop({
          id: makeId('drop'),
          kind: 'pearl',
          value: 1,
          nx: 0.12 + Math.random() * 0.76,
          ny: 0.12,
          createdAt: now,
          collectedBy: null
        });
      } else if (ev.type === 'shadow_jelly' && Array.isArray(ev.entities)) {
        for (let i = 0; i < ev.entities.length; i++) {
          const ent = ev.entities[i];
          if (!ent || ent.hp <= 0) continue;
          ent.nx += (ent.vx || 0.02) * dt;
          ent.ny += (ent.vy || 0.01) * dt;
          if (ent.nx < 0.12 || ent.nx > 0.88) ent.vx = -(ent.vx || 0.02);
          if (ent.ny < 0.18 || ent.ny > 0.72) ent.vy = -(ent.vy || 0.01);
        }
      }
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

  Aquarium.triggerWorldEvent = function (type) {
    if (Aquarium.game && typeof Aquarium.game.triggerWorldEvent === 'function') {
      Aquarium.game.triggerWorldEvent(type);
    }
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
