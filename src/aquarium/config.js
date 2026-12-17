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
      palette: {
        primary: '#fbbf24',
        secondary: '#f59e0b',
        accent: '#fef08a',
        fin: 'rgba(251, 191, 36, 0.78)',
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
      color: '#fbbf24',
      glowColor: '#fde68a'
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
      color: '#fb7185',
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
      color: '#2dd4bf',
      glowColor: '#5eead4'
    }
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
})(window);

export { FIREBASE_CONFIG };
