(function (global) {
  'use strict';

  const Aquarium = global.Aquarium = global.Aquarium || {};

  const VALID_TEMPLATES = [
    'betta_halfmoon',
    'koi_kohaku',
    'angelfish_altum',
    'arowana_red',
    'ranchu_goldfish',
    'leafy_seadragon',
    'moonlight_manta'
  ];

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function hexToRgb(hex) {
    if (typeof hex !== 'string') return [56, 189, 248];
    const clean = hex.trim();
    if (!clean.startsWith('#')) return [56, 189, 248];
    if (clean.length === 4) {
      return [
        parseInt(clean[1] + clean[1], 16) || 0,
        parseInt(clean[2] + clean[2], 16) || 0,
        parseInt(clean[3] + clean[3], 16) || 0
      ];
    }
    if (clean.length >= 7) {
      return [
        parseInt(clean.slice(1, 3), 16) || 0,
        parseInt(clean.slice(3, 5), 16) || 0,
        parseInt(clean.slice(5, 7), 16) || 0
      ];
    }
    return [56, 189, 248];
  }

  function rgbToHex(r, g, b) {
    const toHex = (n) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
    return '#' + toHex(r) + toHex(g) + toHex(b);
  }

  function blendColors(c1, c2, t) {
    const a = hexToRgb(c1);
    const b = hexToRgb(c2);
    return rgbToHex(
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
      a[2] + (b[2] - a[2]) * t
    );
  }

  function hexWithAlpha(hex, alpha) {
    const rgb = hexToRgb(hex);
    return 'rgba(' + rgb[0] + ', ' + rgb[1] + ', ' + rgb[2] + ', ' + clamp(alpha, 0.2, 0.95).toFixed(2) + ')';
  }

  function sanitizeColor(c, fallback) {
    if (typeof c === 'string' && (/^#[0-9a-fA-F]{3,8}$/.test(c.trim()) || /^rgba?\(/.test(c.trim()))) {
      return c.trim();
    }
    return fallback;
  }

  function normalizeSpec(raw, fallbackPrompt) {
    const rawObj = raw && typeof raw === 'object' ? raw : {};
    const template = VALID_TEMPLATES.includes(rawObj.baseTemplate) ? rawObj.baseTemplate : 'betta_halfmoon';
    const pal = rawObj.palette && typeof rawObj.palette === 'object' ? rawObj.palette : {};
    const primary = sanitizeColor(pal.primary, '#6366f1');
    const secondary = sanitizeColor(pal.secondary, '#38bdf8');
    const accent = sanitizeColor(pal.accent, '#fde047');
    const glow = sanitizeColor(pal.glow, secondary);
    const fin = sanitizeColor(pal.fin, hexWithAlpha(secondary, 0.76));

    return {
      name: String(rawObj.name || 'Linh Ngư AI').trim().slice(0, 32),
      subtitle: String(rawObj.subtitle || fallbackPrompt || 'Sinh vật biển được AI kiến tạo').trim().slice(0, 64),
      baseTemplate: template,
      palette: { primary, secondary, accent, fin, glow },
      lenMult: clamp(Number(rawObj.lenMult) || 2.2, 1.7, 3.05),
      tailSize: clamp(Number(rawObj.tailSize) || 0.68, 0.45, 0.88),
      glowIntensity: clamp(Number(rawObj.glowIntensity) || 0.78, 0.35, 1.0),
      isAI: true,
      isHybrid: Boolean(rawObj.isHybrid),
      backstory: String(rawObj.backstory || 'Sinh ra từ ánh sáng thủy triều và trí tưởng tượng của cả thủy cung.').trim().slice(0, 140)
    };
  }

  function localDesignFish(prompt) {
    const text = String(prompt || '').toLowerCase();

    // Detect base body template
    let baseTemplate = 'betta_halfmoon';
    let lenMult = 2.25;
    let tailSize = 0.74;
    if (/manta|đuối|cánh/.test(text)) {
      baseTemplate = 'moonlight_manta';
      lenMult = 1.95;
      tailSize = 0.62;
    } else if (/lá|seadragon|rong bien|rồng biển/.test(text)) {
      baseTemplate = 'leafy_seadragon';
      lenMult = 2.55;
      tailSize = 0.68;
    } else if (/rồng|arowana|huyết long|kim long|dragon/.test(text)) {
      baseTemplate = 'arowana_red';
      lenMult = 2.85;
      tailSize = 0.56;
    } else if (/koi|chép|nhật/.test(text)) {
      baseTemplate = 'koi_kohaku';
      lenMult = 2.42;
      tailSize = 0.54;
    } else if (/thiên thần|angel|kiếm/.test(text)) {
      baseTemplate = 'angelfish_altum';
      lenMult = 1.76;
      tailSize = 0.64;
    } else if (/vàng|ranchu|mập|béo/.test(text)) {
      baseTemplate = 'ranchu_goldfish';
      lenMult = 1.88;
      tailSize = 0.58;
    }

    // Detect color mood
    let primary = '#6366f1';
    let secondary = '#38bdf8';
    let accent = '#fde047';
    let prefix = 'Ngân Hà';

    if (/băng|tuyết|ice|lạnh|xanh băng/.test(text)) {
      primary = '#0284c7';
      secondary = '#67e8f9';
      accent = '#f0f9ff';
      prefix = 'Băng Tuyết';
    } else if (/tím|violet|lavender|huyền bí|vũ trụ/.test(text)) {
      primary = '#7c3aed';
      secondary = '#c084fc';
      accent = '#fde047';
      prefix = 'Tử Tinh';
    } else if (/vàng|kim|hoàng kim|nắng|mặt trời|gold/.test(text)) {
      primary = '#d97706';
      secondary = '#fbbf24';
      accent = '#fef08a';
      prefix = 'Hoàng Kim';
    } else if (/đỏ|lửa|hỏa|phượng|huyết|crimson/.test(text)) {
      primary = '#dc2626';
      secondary = '#fb7185';
      accent = '#fde047';
      prefix = 'Hỏa Phượng';
    } else if (/hồng|đào|sakura|pink/.test(text)) {
      primary = '#db2777';
      secondary = '#f472b6';
      accent = '#fbcfe8';
      prefix = 'Anh Đào';
    } else if (/ngọc|lục|rừng|emerald|xanh lá/.test(text)) {
      primary = '#059669';
      secondary = '#34d399';
      accent = '#a7f3d0';
      prefix = 'Phỉ Thúy';
    } else if (/hoàng hôn|cam|sunset/.test(text)) {
      primary = '#ea580c';
      secondary = '#fb7185';
      accent = '#fde047';
      prefix = 'Hoàng Hôn';
    }

    if (/vây dài|bán nguyệt|lụa|xòe/.test(text)) {
      tailSize = Math.min(0.86, tailSize + 0.1);
    }

    const bodyLabel = {
      betta_halfmoon: 'Betta',
      koi_kohaku: 'Koi',
      angelfish_altum: 'Thiên Thần',
      arowana_red: 'Long Ngư',
      ranchu_goldfish: 'Ranchu',
      leafy_seadragon: 'Rồng Biển',
      moonlight_manta: 'Manta'
    }[baseTemplate] || 'Linh Ngư';

    const glowIntensity = /phát sáng|neon|ngân hà|lấp lánh|sao/.test(text) ? 0.94 : 0.78;

    return normalizeSpec({
      name: bodyLabel + ' ' + prefix,
      subtitle: 'Tạo hình độc bản từ ý tưởng của bạn',
      baseTemplate: baseTemplate,
      palette: {
        primary: primary,
        secondary: secondary,
        accent: accent,
        fin: hexWithAlpha(secondary, 0.76),
        glow: secondary
      },
      lenMult: lenMult,
      tailSize: tailSize,
      glowIntensity: glowIntensity,
      isAI: true,
      backstory: 'Chú cá mang sắc thái ' + prefix.toLowerCase() + ', tỏa sáng dịu dàng mỗi khi màn đêm buông xuống thủy cung.'
    }, prompt);
  }

  function summarizeTank(state) {
    if (!state) return 'Bể đang khởi tạo.';
    const fishes = Object.values(state.fishes || {});
    const pool = state.pool || { coins: 0, pearls: 0 };
    const corals = (state.corals || []).length;
    const env = state.environment || {};
    const names = fishes.slice(0, 6).map((f) => f.name).join(', ');
    return (
      'Số cá: ' + fishes.length + ' (' + (names || 'chưa có') + '). ' +
      'Quỹ chung: ' + Math.floor(pool.coins || 0) + ' Xu, ' + Math.floor(pool.pearls || 0) + ' Ngọc. ' +
      'San hô: ' + corals + '. Chủ đề: ' + (env.theme || 'deep_ocean') + ', Thời gian: ' + (env.timeMode || 'auto') + '.'
    );
  }

  function localAskAquaGuide(question, state, focusFish) {
    const q = String(question || '').toLowerCase();
    const fishes = Object.values((state && state.fishes) || {});

    if (focusFish) {
      const name = focusFish.name || 'Mình';
      const happy = Math.round(focusFish.happiness != null ? focusFish.happiness : 85);
      const hunger = Math.round(focusFish.hunger != null ? focusFish.hunger : 75);
      if (hunger < 45) {
        return name + ': "Bụng mình đang réo rắt rồi nè! Cho mình xin chút Trùng Huyết nha, mình sẽ nhả Xu liền!"';
      }
      if (happy >= 88) {
        return name + ': "Bơi cạnh mọi người vui quá đi! Vây mình đang lấp lánh hết cỡ luôn đó ✨"';
      }
      return name + ': "Hôm nay nước mát ghê! Thả tim cho mình thêm chút nữa để mình tỏa sáng rực rỡ nhé 💙"';
    }

    if (/màu|đẹp|rực rỡ|ngọc|xu|nhanh/.test(q)) {
      return 'Mẹo từ Thủy Cung: Dùng Tảo Hoàng Gia để tăng sắc màu & tỷ lệ nhả Ngọc Trai, đặt thêm Hải Quỳ Ánh Trăng và cùng bạn bè chụm con trỏ tạo Vòng Cộng Hưởng nhé!';
    }
    if (/lai|trứng|hybrid|ghép/.test(q)) {
      return 'Để lai tạo cá mới, hãy vào Cửa Hàng -> tab "Bể & Lai", chọn 2 chú cá đã đạt 95% Kích thước & 75% Sắc màu để ấp Trứng Cá Lai độc nhất!';
    }
    if (/đêm|sáng|chủ đề|san hô/.test(q)) {
      return 'Bạn có thể bấm nút 🌓 trên thanh công cụ để chuyển sang Đêm Phát Quang, và kéo thả trực tiếp các rạn san hô dưới đáy bể đến vị trí ưng ý!';
    }

    const avgHappy = fishes.length
      ? Math.round(fishes.reduce((acc, f) => acc + (f.happiness != null ? f.happiness : 80), 0) / fishes.length)
      : 85;
    const pool = (state && state.pool) || { coins: 0, pearls: 0 };
    return 'Thủy cung đang có ' + fishes.length + ' chú cá với độ vui vẻ trung bình ' + avgHappy + '%. Quỹ chung hiện có ' + Math.floor(pool.coins || 0) + ' Xu và ' + Math.floor(pool.pearls || 0) + ' Ngọc. Chúc cả nhà chăm cá thật vui!';
  }

  function getFishVisualTemplate(fish) {
    if (fish && fish.customSpec) {
      return fish.customSpec;
    }
    const sp = (Aquarium.SPECIES && Aquarium.SPECIES[fish && fish.speciesId]) || null;
    const pal = (sp && sp.palette) || {
      primary: '#38bdf8',
      secondary: '#0ea5e9',
      accent: '#fde047',
      fin: 'rgba(56, 189, 248, 0.72)',
      glow: '#7dd3fc'
    };
    const baseTemplate = VALID_TEMPLATES.includes(fish && fish.speciesId)
      ? fish.speciesId
      : (fish && fish.speciesId === 'betta_galaxy' ? 'betta_halfmoon'
        : (fish && fish.speciesId === 'koi_tancho' ? 'koi_kohaku'
          : (fish && fish.speciesId === 'arowana_gold' ? 'arowana_red' : 'betta_halfmoon')));
    return {
      name: (fish && fish.name) || (sp && sp.name) || 'Cá Cảnh',
      baseTemplate: baseTemplate,
      palette: pal,
      lenMult: 2.2,
      tailSize: 0.65,
      glowIntensity: 0.6
    };
  }

  Aquarium.AI = {
    async designFish(prompt) {
      const cleanPrompt = String(prompt || '').trim();
      if (!cleanPrompt) {
        return { spec: localDesignFish('Cá betta ngân hà phát sáng'), source: 'local' };
      }
      try {
        const res = await fetch('/api/ai/design-fish', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt: cleanPrompt })
        });
        if (res.ok) {
          const data = await res.json();
          if (data && data.spec && !data.fallback) {
            return { spec: normalizeSpec(data.spec, cleanPrompt), source: 'gemini' };
          }
        }
      } catch (_) {}

      return { spec: localDesignFish(cleanPrompt), source: 'local' };
    },

    async askAquaGuide(question, state, focusFish) {
      const cleanQ = String(question || '').trim() || 'Tình hình thủy cung hôm nay thế nào?';
      const tankSummary = summarizeTank(state);
      const focusPayload = focusFish ? {
        name: focusFish.name,
        speciesName: (Aquarium.SPECIES && Aquarium.SPECIES[focusFish.speciesId] && Aquarium.SPECIES[focusFish.speciesId].name) || 'Cá Lai',
        happiness: Math.round(focusFish.happiness != null ? focusFish.happiness : 85),
        vibrancy: Math.round((focusFish.vibrancy != null ? focusFish.vibrancy : 0.8) * 100)
      } : null;

      try {
        const res = await fetch('/api/ai/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            question: cleanQ,
            tankSummary: tankSummary,
            focusFish: focusPayload
          })
        });
        if (res.ok) {
          const data = await res.json();
          if (data && data.reply && !data.fallback) {
            return { reply: String(data.reply).trim(), source: 'gemini' };
          }
        }
      } catch (_) {}

      return { reply: localAskAquaGuide(cleanQ, state, focusFish), source: 'local' };
    },

    createHybridSpec(fishA, fishB) {
      const a = getFishVisualTemplate(fishA);
      const b = getFishVisualTemplate(fishB);
      const pickA = Math.random() < 0.5;
      const primary = blendColors(a.palette.primary, b.palette.primary, 0.45);
      const secondary = blendColors(a.palette.secondary, b.palette.secondary, 0.55);
      const accent = blendColors(a.palette.accent, b.palette.accent, 0.5);
      const glow = blendColors(a.palette.glow || a.palette.secondary, b.palette.glow || b.palette.secondary, 0.5);

      const shortA = String(fishA.name || a.name).split(' ')[0];
      const shortB = String(fishB.name || b.name).split(' ').slice(-1)[0];
      const hybridName = (shortA === shortB ? shortA + ' Tinh Tú' : shortA + ' ' + shortB).slice(0, 26);

      return {
        name: hybridName,
        subtitle: 'Cá Lai Thế Hệ Mới (' + (fishA.name || 'Cha') + ' × ' + (fishB.name || 'Mẹ') + ')',
        baseTemplate: pickA ? a.baseTemplate : b.baseTemplate,
        palette: {
          primary: primary,
          secondary: secondary,
          accent: accent,
          fin: hexWithAlpha(secondary, 0.78),
          glow: glow
        },
        lenMult: clamp(((a.lenMult || 2.2) + (b.lenMult || 2.2)) * 0.5, 1.75, 2.95),
        tailSize: clamp(((a.tailSize || 0.65) + (b.tailSize || 0.65)) * 0.5 + 0.06, 0.48, 0.86),
        glowIntensity: 0.92,
        isHybrid: true,
        isAI: false,
        backstory: 'Kết tinh từ ' + (fishA.name || 'cá bố') + ' và ' + (fishB.name || 'cá mẹ') + ', mang ánh vảy giao thoa lấp lánh.'
      };
    }
  };
})(window);

export {};
