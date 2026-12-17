// HƯỚNG DẪN CẤU HÌNH FIREBASE: Dán thông tin Firebase Realtime Database của bạn vào FIREBASE_CONFIG bên dưới để chơi online nhiều người.
// Bật Realtime Database (Test Mode hoặc quy tắc đọc/ghi rooms/) trên Firebase Console rồi điền apiKey, databaseURL, projectId...
// Nếu để trống các trường bên dưới, ứng dụng sẽ tự động chạy Chế Độ Demo Nội Bộ (có bạn ảo AI & đồng bộ trực tiếp giữa 2 tab cùng trình duyệt).
const FIREBASE_CONFIG = {
  apiKey: "",
  authDomain: "",
  databaseURL: "",
  projectId: "",
  storageBucket: "",
  messagingSenderId: "",
  appId: ""
};

(function (global) {
  'use strict';

  const Aquarium = global.Aquarium = global.Aquarium || {};

  Aquarium.FIREBASE_CONFIG = FIREBASE_CONFIG;

  Aquarium.SPECIES = {
    betta_halfmoon: {
      id: 'betta_halfmoon',
      name: 'Betta Bán Nguyệt',
      subtitle: 'Đuôi xòe bán nguyệt mềm mại như dải lụa',
      rarity: 'Phổ biến',
      priceCoins: 60,
      pricePearls: 0,
      baseSize: 26,
      speed: 0.075,
      segments: 6,
      coinRate: 14,
      pearlChance: 0.08,
      coinValue: 10,
      waterZone: 'top',
      diet: 'surface',
      favoriteFood: 'floating_flakes',
      palette: {
        primary: '#ef4444',
        secondary: '#fb7185',
        accent: '#fde047',
        fin: 'rgba(244, 63, 94, 0.72)',
        glow: '#fb7185'
      }
    },
    ranchu_goldfish: {
      id: 'ranchu_goldfish',
      name: 'Vàng Ranchu',
      subtitle: 'Thân tròn phúc hậu, mào đầu bông mềm',
      rarity: 'Phổ biến',
      priceCoins: 75,
      pricePearls: 0,
      baseSize: 28,
      speed: 0.065,
      segments: 5,
      coinRate: 13,
      pearlChance: 0.09,
      coinValue: 12,
      waterZone: 'bottom',
      diet: 'omnivore',
      favoriteFood: 'sinking_wafer',
      palette: {
        primary: '#f97316',
        secondary: '#fef3c7',
        accent: '#fbbf24',
        fin: 'rgba(251, 146, 60, 0.72)',
        glow: '#fb923c'
      }
    },
    koi_kohaku: {
      id: 'koi_kohaku',
      name: 'Koi Kohaku',
      subtitle: 'Bạch ngọc điểm son đỏ rực rỡ may mắn',
      rarity: 'Quý hiếm',
      priceCoins: 110,
      pricePearls: 0,
      baseSize: 34,
      speed: 0.085,
      segments: 6,
      coinRate: 12,
      pearlChance: 0.12,
      coinValue: 16,
      waterZone: 'mid',
      diet: 'omnivore',
      favoriteFood: 'floating_flakes',
      palette: {
        primary: '#f8fafc',
        secondary: '#ef4444',
        accent: '#fca5a5',
        fin: 'rgba(248, 250, 252, 0.75)',
        glow: '#fca5a5'
      }
    },
    angelfish_altum: {
      id: 'angelfish_altum',
      name: 'Thần Tiên Altum',
      subtitle: 'Dáng kim cương thanh thoát, vây dài kiêu sa',
      rarity: 'Quý hiếm',
      priceCoins: 140,
      pricePearls: 1,
      baseSize: 32,
      speed: 0.070,
      segments: 5,
      coinRate: 11,
      pearlChance: 0.16,
      coinValue: 20,
      waterZone: 'mid',
      diet: 'omnivore',
      favoriteFood: 'bloodworm',
      palette: {
        primary: '#cbd5e1',
        secondary: '#38bdf8',
        accent: '#67e8f9',
        fin: 'rgba(125, 211, 252, 0.68)',
        glow: '#38bdf8'
      }
    },
    arowana_red: {
      id: 'arowana_red',
      name: 'Huyết Long',
      subtitle: 'Vảy ánh kim đỏ thắm uy nghi như rồng biển',
      rarity: 'Tuyệt phẩm',
      priceCoins: 220,
      pricePearls: 2,
      baseSize: 42,
      speed: 0.095,
      segments: 7,
      coinRate: 10,
      pearlChance: 0.20,
      coinValue: 28,
      waterZone: 'top',
      diet: 'carnivore',
      favoriteFood: 'brine_shrimp',
      palette: {
        primary: '#dc2626',
        secondary: '#fb923c',
        accent: '#fde047',
        fin: 'rgba(239, 68, 68, 0.75)',
        glow: '#f87171'
      }
    },
    betta_galaxy: {
      id: 'betta_galaxy',
      name: 'Betta Ngân Hà',
      subtitle: 'Ánh sao phát quang lấp lánh trên nền tím thẫm',
      rarity: 'Tuyệt phẩm',
      priceCoins: 190,
      pricePearls: 2,
      baseSize: 27,
      speed: 0.082,
      segments: 6,
      coinRate: 10.5,
      pearlChance: 0.24,
      coinValue: 24,
      waterZone: 'top',
      diet: 'omnivore',
      favoriteFood: 'royal_algae',
      palette: {
        primary: '#6366f1',
        secondary: '#ec4899',
        accent: '#38bdf8',
        fin: 'rgba(167, 139, 250, 0.74)',
        glow: '#a78bfa'
      }
    },
    koi_tancho: {
      id: 'koi_tancho',
      name: 'Koi Tancho',
      subtitle: 'Ngọc trai trắng muốt với dấu ấn nhật nguyệt',
      rarity: 'Huyền thoại',
      priceCoins: 280,
      pricePearls: 3,
      baseSize: 36,
      speed: 0.090,
      segments: 6,
      coinRate: 9.5,
      pearlChance: 0.28,
      coinValue: 34,
      waterZone: 'mid',
      diet: 'omnivore',
      favoriteFood: 'golden_nectar',
      palette: {
        primary: '#ffffff',
        secondary: '#e2e8f0',
        accent: '#ef4444',
        fin: 'rgba(226, 232, 240, 0.78)',
        glow: '#f1f5f9'
      }
    },
    arowana_gold: {
      id: 'arowana_gold',
      name: 'Kim Long Quá Bối',
      subtitle: 'Hoàng kim rực rỡ, mang lại tài lộc vô tận',
      rarity: 'Huyền thoại',
      priceCoins: 360,
      pricePearls: 5,
      baseSize: 44,
      speed: 0.100,
      segments: 7,
      coinRate: 8.5,
      pearlChance: 0.34,
      coinValue: 45,
      waterZone: 'top',
      diet: 'carnivore',
      favoriteFood: 'brine_shrimp',
      palette: {
        primary: '#fbbf24',
        secondary: '#f59e0b',
        accent: '#fef08a',
        fin: 'rgba(251, 191, 36, 0.78)',
        glow: '#fde047'
      }
    },
    leafy_seadragon: {
      id: 'leafy_seadragon',
      name: 'Rồng Biển Lá Ngọc',
      subtitle: 'Huyền thoại ẩn mình với vây lá phát quang kỳ ảo',
      rarity: 'Huyền thoại',
      questId: 'quest_hearts',
      priceCoins: 360,
      pricePearls: 6,
      baseSize: 42,
      speed: 0.072,
      segments: 7,
      coinRate: 8.2,
      pearlChance: 0.36,
      coinValue: 48,
      waterZone: 'coral',
      diet: 'omnivore',
      favoriteFood: 'golden_nectar',
      palette: {
        primary: '#10b981',
        secondary: '#34d399',
        accent: '#fde047',
        fin: 'rgba(52, 211, 153, 0.72)',
        glow: '#6ee7b7'
      }
    },
    moonlight_manta: {
      id: 'moonlight_manta',
      name: 'Cá Đuối Manta Ánh Trăng',
      subtitle: 'Sải cánh đại dương lấp lánh như dải ngân hà',
      rarity: 'Huyền thoại',
      questId: 'quest_special',
      priceCoins: 450,
      pricePearls: 8,
      baseSize: 48,
      speed: 0.082,
      segments: 6,
      coinRate: 7.5,
      pearlChance: 0.42,
      coinValue: 58,
      waterZone: 'mid',
      diet: 'omnivore',
      favoriteFood: 'royal_algae',
      palette: {
        primary: '#1d4ed8',
        secondary: '#38bdf8',
        accent: '#e0f2fe',
        fin: 'rgba(56, 189, 248, 0.74)',
        glow: '#7dd3fc'
      }
    },
    clownfish_nemo: {
      id: 'clownfish_nemo',
      name: 'Cá Hề San Hô',
      subtitle: 'Vui nhộn tinh nghịch, thích ẩn mình quanh hải quỳ & san hô',
      rarity: 'Phổ biến',
      priceCoins: 75,
      pricePearls: 0,
      baseSize: 23,
      speed: 0.082,
      segments: 5,
      coinRate: 13,
      pearlChance: 0.11,
      coinValue: 13,
      waterZone: 'coral',
      diet: 'omnivore',
      favoriteFood: 'brine_shrimp',
      palette: {
        primary: '#f97316',
        secondary: '#ffffff',
        accent: '#1e293b',
        fin: 'rgba(251, 146, 60, 0.80)',
        glow: '#fdba74'
      }
    },
    corydoras_panda: {
      id: 'corydoras_panda',
      name: 'Cá Chuột Panda',
      subtitle: 'Chăm chỉ sục cát tầng đáy tìm thức ăn như gấu trúc nhỏ',
      rarity: 'Phổ biến',
      priceCoins: 85,
      pricePearls: 0,
      baseSize: 22,
      speed: 0.078,
      segments: 5,
      coinRate: 12.5,
      pearlChance: 0.12,
      coinValue: 14,
      waterZone: 'bottom',
      diet: 'bottom_feeder',
      favoriteFood: 'sinking_wafer',
      palette: {
        primary: '#fef3c7',
        secondary: '#1e293b',
        accent: '#cbd5e1',
        fin: 'rgba(241, 245, 249, 0.74)',
        glow: '#fde68a'
      }
    },
    puffer_golden: {
      id: 'puffer_golden',
      name: 'Cá Nóc Vàng Mini',
      subtitle: 'Đáng yêu hay tò mò, biết phồng tròn khi giật mình hoặc được vuốt ve',
      rarity: 'Quý hiếm',
      priceCoins: 140,
      pricePearls: 1,
      baseSize: 25,
      speed: 0.068,
      segments: 5,
      coinRate: 11,
      pearlChance: 0.18,
      coinValue: 22,
      waterZone: 'mid',
      diet: 'carnivore',
      favoriteFood: 'brine_shrimp',
      palette: {
        primary: '#eab308',
        secondary: '#a16207',
        accent: '#fef9c3',
        fin: 'rgba(250, 204, 21, 0.68)',
        glow: '#fde047'
      }
    },
    discus_turquoise: {
      id: 'discus_turquoise',
      name: 'Cá Dĩa Lam Ngọc',
      subtitle: 'Nữ hoàng thủy sinh dáng đĩa tròn với vân lam ngọc óng ánh',
      rarity: 'Tuyệt phẩm',
      priceCoins: 210,
      pricePearls: 2,
      baseSize: 34,
      speed: 0.065,
      segments: 5,
      coinRate: 10,
      pearlChance: 0.25,
      coinValue: 29,
      waterZone: 'mid',
      diet: 'omnivore',
      favoriteFood: 'golden_nectar',
      palette: {
        primary: '#0284c7',
        secondary: '#2dd4bf',
        accent: '#fb7185',
        fin: 'rgba(45, 212, 191, 0.72)',
        glow: '#5eead4'
      }
    },
    lionfish_royal: {
      id: 'lionfish_royal',
      name: 'Cá Sư Tử Hoàng Gia',
      subtitle: 'Vây lông vũ kiêu hãnh sọc đỏ ngà, oai vệ giữa tầng nước',
      rarity: 'Tuyệt phẩm',
      priceCoins: 260,
      pricePearls: 3,
      baseSize: 36,
      speed: 0.072,
      segments: 6,
      coinRate: 9.2,
      pearlChance: 0.29,
      coinValue: 35,
      waterZone: 'mid',
      diet: 'carnivore',
      favoriteFood: 'brine_shrimp',
      palette: {
        primary: '#be123c',
        secondary: '#fff1f2',
        accent: '#fda4af',
        fin: 'rgba(244, 63, 94, 0.68)',
        glow: '#fb7185'
      }
    },
    pleco_cleaner: {
      id: 'pleco_cleaner',
      name: 'Cá Lau Kính Hoàng Kim',
      subtitle: 'Người giữ vệ sinh cần mẫn, tự động bơi tìm và ăn rêu bám kính',
      rarity: 'Quý hiếm',
      priceCoins: 115,
      pricePearls: 0,
      baseSize: 30,
      speed: 0.074,
      segments: 6,
      coinRate: 11.5,
      pearlChance: 0.14,
      coinValue: 18,
      waterZone: 'bottom',
      diet: 'bottom_feeder',
      favoriteFood: 'sinking_wafer',
      palette: {
        primary: '#ca8a04',
        secondary: '#78350f',
        accent: '#fef08a',
        fin: 'rgba(234, 179, 8, 0.72)',
        glow: '#fde047'
      }
    }
  };

  Aquarium.CORALS = {
    neon_staghorn: {
      id: 'neon_staghorn',
      name: 'San Hô Sừng Hươu Neon',
      description: 'Tăng +12% giá trị Xu khi đàn cá nhả báu vật',
      priceCoins: 80,
      pricePearls: 0,
      bonusType: 'coinValue',
      bonusValue: 0.12,
      anchorX: 0.79,
      color: '#22d3ee',
      glowColor: '#67e8f9'
    },
    moon_anemone: {
      id: 'moon_anemone',
      name: 'Hải Quỳ Ánh Trăng',
      description: 'Giúp cá vui vẻ hơn & nhả Xu nhanh hơn 15%',
      priceCoins: 130,
      pricePearls: 1,
      bonusType: 'coinRate',
      bonusValue: 0.15,
      anchorX: 0.27,
      color: '#c084fc',
      glowColor: '#d8b4fe'
    },
    sunset_fan: {
      id: 'sunset_fan',
      name: 'San Hô Quạt Hoàng Hôn',
      description: 'Tăng +18% độ rực rỡ và tốc độ trưởng thành của cá',
      priceCoins: 170,
      pricePearls: 1,
      bonusType: 'growthBoost',
      bonusValue: 0.18,
      anchorX: 0.62,
      color: '#fb7185',
      glowColor: '#fda4af'
    },
    pearl_clam: {
      id: 'pearl_clam',
      name: 'Trai Ngọc Thần Bí',
      description: 'Tăng +12% tỷ lệ cá nhả Ngọc Trai quý giá',
      priceCoins: 220,
      pricePearls: 2,
      bonusType: 'pearlChance',
      bonusValue: 0.12,
      anchorX: 0.42,
      color: '#f472b6',
      glowColor: '#f9a8d4'
    },
    starlight_kelp: {
      id: 'starlight_kelp',
      name: 'Rong Sao Biển Sâu',
      description: 'Tỏa ánh sáng dịu mát, tăng +20% giá trị mọi báu vật',
      priceCoins: 280,
      pricePearls: 3,
      bonusType: 'coinValue',
      bonusValue: 0.20,
      anchorX: 0.87,
      color: '#34d399',
      glowColor: '#6ee7b7'
    }
  };

  Aquarium.FOODS = {
    basic: {
      id: 'basic',
      name: 'Cám Cơ Bản',
      description: 'Thức ăn miễn phí vô tận cho đàn cá hằng ngày',
      priceCoins: 0,
      pricePearls: 0,
      packSize: Infinity,
      growthBoost: 0.025,
      vibrancyBoost: 0.02,
      buoyancy: 'slow_sink',
      color: '#fbbf24',
      glowColor: '#fde68a'
    },
    floating_flakes: {
      id: 'floating_flakes',
      name: 'Vảy Cám Nổi',
      description: 'Gói 15 phần: nổi nhẹ trên mặt nước, thu hút cá bơi lên đớp mồi',
      priceCoins: 25,
      pricePearls: 0,
      packSize: 15,
      growthBoost: 0.04,
      vibrancyBoost: 0.04,
      buoyancy: 'float',
      color: '#fb923c',
      glowColor: '#fed7aa'
    },
    sinking_wafer: {
      id: 'sinking_wafer',
      name: 'Viên Tảo Chìm Đáy',
      description: 'Gói 12 phần: chìm nhanh xuống cát, món khoái khẩu của cá tầng đáy',
      priceCoins: 30,
      pricePearls: 0,
      packSize: 12,
      growthBoost: 0.055,
      vibrancyBoost: 0.04,
      buoyancy: 'fast_sink',
      color: '#10b981',
      glowColor: '#6ee7b7'
    },
    bloodworm: {
      id: 'bloodworm',
      name: 'Trùng Huyết Dinh Dưỡng',
      description: 'Gói 12 phần: giúp cá lớn nhanh & tăng mạnh hạnh phúc',
      priceCoins: 35,
      pricePearls: 0,
      packSize: 12,
      growthBoost: 0.06,
      vibrancyBoost: 0.05,
      buoyancy: 'slow_sink',
      color: '#fb7185',
      glowColor: '#fda4af'
    },
    brine_shrimp: {
      id: 'brine_shrimp',
      name: 'Tép Sống Artemia',
      description: 'Gói 10 phần: tự bơi lội sinh động, kích thích bản năng săn mồi của cá',
      priceCoins: 45,
      pricePearls: 0,
      packSize: 10,
      growthBoost: 0.075,
      vibrancyBoost: 0.08,
      buoyancy: 'swim',
      color: '#f43f5e',
      glowColor: '#fda4af'
    },
    royal_algae: {
      id: 'royal_algae',
      name: 'Tảo Hoàng Gia Phát Quang',
      description: 'Gói 8 phần: kích màu rực rỡ & tăng tỷ lệ nhả Ngọc Trai',
      priceCoins: 55,
      pricePearls: 1,
      packSize: 8,
      growthBoost: 0.08,
      vibrancyBoost: 0.12,
      buoyancy: 'slow_sink',
      color: '#2dd4bf',
      glowColor: '#5eead4'
    },
    golden_nectar: {
      id: 'golden_nectar',
      name: 'Mật Hoa San Hô',
      description: 'Gói 6 phần: tỏa hương lấp lánh hồi phục Năng lượng & Vui vẻ tối đa',
      priceCoins: 65,
      pricePearls: 1,
      packSize: 6,
      growthBoost: 0.095,
      vibrancyBoost: 0.14,
      buoyancy: 'slow_sink',
      color: '#facc15',
      glowColor: '#fef08a'
    }
  };

  Aquarium.BEHAVIOR_LABELS = {
    cruising: '🌊 Đang bơi thư giãn',
    foraging: '🍽️ Đang tìm thức ăn',
    chasing: '🦐 Đang săn tép sống',
    sleeping: '💤 Đang ngủ nghỉ bình yên',
    surfacing: '🫧 Ngoi lên mặt nước đớp khí',
    greeting: '🤝 Đang chào hỏi bạn cá',
    schooling: '🐟 Bơi đồng hành theo đàn',
    curious: '👀 Tò mò nhìn con trỏ của bạn',
    sheltering: '🪸 Đang lượn quanh san hô',
    sifting: '🏖️ Sục cát tìm mồi đáy',
    puffed: '🎈 Đang phồng tròn tự vệ!',
    cleaning: '🧽 Đang dọn rêu làm sạch kính',
    laser_chase: '🔴 Hào hứng đuổi tia sáng Laser!',
    dancing: '🎵 Đang nhảy múa theo Hộp Nhạc',
    exploring: '⚓ Khám phá di tích đáy biển'
  };

  Aquarium.EMOTES = ['❤️', '✨', '🐟', '👏', '🫧'];

  Aquarium.PLAYER_COLORS = [
    '#38bdf8',
    '#f472b6',
    '#fbbf24',
    '#34d399',
    '#a78bfa',
    '#fb7185',
    '#2dd4bf',
    '#f97316'
  ];

  Aquarium.THEMES = {
    deep_ocean: {
      id: 'deep_ocean',
      name: 'Đại Dương Sâu',
      description: 'Ánh sáng khúc xạ xanh lam sâu thẳm và rạn san hô phát quang',
      priceCoins: 0,
      pricePearls: 0,
      previewGrad: 'linear-gradient(135deg, #072a47, #020b16)'
    },
    koi_pond: {
      id: 'koi_pond',
      name: 'Hồ Koi Lá Sen',
      description: 'Nước ngọc lục bảo thanh tĩnh với lá sen & hoa súng nổi trên mặt hồ',
      priceCoins: 80,
      pricePearls: 0,
      previewGrad: 'linear-gradient(135deg, #0d4a46, #042224)'
    },
    tropical_reef: {
      id: 'tropical_reef',
      name: 'Rạn San Hô Nhiệt Đới',
      description: 'Làn nước lam ngọc rực rỡ, cát sáng ấm áp đầy sức sống',
      priceCoins: 120,
      pricePearls: 1,
      previewGrad: 'linear-gradient(135deg, #0369a1, #0c4a6e)'
    }
  };

  Aquarium.ACCESSORIES = {
    none: { id: 'none', name: 'Không phụ kiện', icon: '—' },
    crown: { id: 'crown', name: 'Vương miện', icon: '👑' },
    halo: { id: 'halo', name: 'Hào quang', icon: '✨' },
    bowtie: { id: 'bowtie', name: 'Nơ biển', icon: '🎀' }
  };

  Aquarium.TIME_MODES = [
    { id: 'auto', label: 'Tự động', icon: '🌓' },
    { id: 'dawn', label: 'Bình minh', icon: '🌅' },
    { id: 'day', label: 'Ban ngày', icon: '☀️' },
    { id: 'sunset', label: 'Hoàng hôn', icon: '🌇' },
    { id: 'night', label: 'Đêm phát quang', icon: '🌙' }
  ];

  Aquarium.QUESTS = [
    {
      id: 'quest_feeds',
      title: 'Bữa Tiệc Đại Dương',
      description: 'Cả phòng cùng cho cá ăn 15 lần',
      metric: 'feeds',
      target: 15,
      rewardCoins: 100,
      rewardPearls: 2,
      unlocksMythic: null
    },
    {
      id: 'quest_collects',
      title: 'Thợ Săn Kho Báu',
      description: 'Cùng thu thập 12 Xu vàng hoặc Ngọc trai',
      metric: 'collects',
      target: 12,
      rewardCoins: 120,
      rewardPearls: 3,
      unlocksMythic: null
    },
    {
      id: 'quest_hearts',
      title: 'Trái Tim Gắn Kết',
      description: 'Cả phòng thả tim cho cá 10 lần (Mở khóa Rồng Biển Lá Ngọc)',
      metric: 'hearts',
      target: 10,
      rewardCoins: 90,
      rewardPearls: 2,
      unlocksMythic: 'leafy_seadragon'
    },
    {
      id: 'quest_special',
      title: 'Kỳ Quan Cộng Tác',
      description: 'Hoàn thành 1 Sự kiện Co-op hoặc Lai tạo 1 cá mới (Mở khóa Cá Đuối Manta)',
      metric: 'eventsOrBreeds',
      target: 1,
      rewardCoins: 150,
      rewardPearls: 3,
      unlocksMythic: 'moonlight_manta'
    }
  ];

  Aquarium.RELICS = {
    treasure_chest: {
      id: 'treasure_chest',
      name: 'Rương Kho Báu Phun Bọt',
      description: 'Tự động hé nắp nhả bọt khí; click trực tiếp vào rương để tìm Xu thưởng!',
      priceCoins: 140,
      pricePearls: 1,
      anchorX: 0.34,
      color: '#f59e0b'
    },
    torii_gate: {
      id: 'torii_gate',
      name: 'Cổng Torii Chìm',
      description: 'Cổng đền đỏ son cổ kính giữa đáy hồ, nơi đàn cá thích bơi xuyên qua',
      priceCoins: 160,
      pricePearls: 1,
      anchorX: 0.52,
      color: '#ef4444'
    },
    sunken_ship: {
      id: 'sunken_ship',
      name: 'Tàu Đắm Cướp Biển Mini',
      description: 'Con tàu gỗ huyền bí mang nét phiêu lưu đại dương sâu thẳm',
      priceCoins: 190,
      pricePearls: 2,
      anchorX: 0.70,
      color: '#92400e'
    }
  };

  Aquarium.AQUARIUM_LEVELS = [
    { level: 1, minXp: 0, title: 'Bể Thủy Sinh Mini' },
    { level: 2, minXp: 180, title: 'Rạn San Hô Sống Động' },
    { level: 3, minXp: 450, title: 'Thủy Cung Ngọc Bích' },
    { level: 4, minXp: 850, title: 'Thánh Địa Đại Dương' },
    { level: 5, minXp: 1400, title: 'Vương Quốc Thủy Triều' }
  ];
})(window);

export { FIREBASE_CONFIG };
