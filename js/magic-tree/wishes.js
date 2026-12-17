/**
 * Dữ liệu & Lưu trữ Quả Châu Lời Chúc Giáng Sinh (Tiếng Việt — xưng "cậu")
 * - 6 lời chúc Giáng Sinh tiếng Việt ấm áp cài sẵn
 * - Lưu bền vững mọi lời chúc người dùng tự tạo trong localStorage
 */
(function (global) {
  'use strict';

  const NS = (global.MagicTreeApp = global.MagicTreeApp || {});
  const STORAGE_KEY = 'magicChristmasTree_wishes_v1';

  const DEFAULT_WISHES = [
    {
      id: 'wish-default-1',
      text: 'Giáng Sinh an lành! Chúc cậu luôn tràn ngập hạnh phúc và yêu thương.',
      author: 'Cây Thông Phép Thuật',
      color: '#ff2a5f',
      style: 'classic',
      isCustom: false,
    },
    {
      id: 'wish-default-2',
      text: 'Chúc mọi ước mơ đẹp nhất của cậu đều trở thành hiện thực trong mùa Giáng Sinh này.',
      author: 'Ánh Sao Đêm Noel',
      color: '#ffd748',
      style: 'star',
      isCustom: false,
    },
    {
      id: 'wish-default-3',
      text: 'Chúc cuộc sống của cậu luôn tỏa sáng rực rỡ hơn cả ánh đèn Giáng Sinh.',
      author: 'Xứ Sở Phép Màu',
      color: '#3ceeff',
      style: 'crystal',
      isCustom: false,
    },
    {
      id: 'wish-default-4',
      text: 'Chúc cậu thật nhiều bình an, ấm áp và những kỷ niệm tuyệt đẹp bên người thương.',
      author: 'Lời Chúc Mùa Đông',
      color: '#c06bff',
      style: 'ringed',
      isCustom: false,
    },
    {
      id: 'wish-default-5',
      text: 'Mong rằng từng khoảnh khắc mùa đông đều mang đến cho cậu niềm vui và điều kỳ diệu.',
      author: 'Phép Màu Bắc Cực',
      color: '#ff66c4',
      style: 'crystal',
      isCustom: false,
    },
    {
      id: 'wish-default-6',
      text: 'Gửi đến cậu trọn vẹn yêu thương, nụ cười và những điều may mắn nhất đêm Noel.',
      author: 'Trần Ngọc Bảo Châu Noel',
      color: '#2be89b',
      style: 'classic',
      isCustom: false,
    },
  ];

  const SPECIAL_3D_MESSAGES = [
    'GIÁNG SINH AN LÀNH 2026',
    'YÊU THƯƠNG & KỲ DIỆU',
    'ƯỚC NGUYỆN ĐÊM NOEL',
    'MÙA ĐÔNG ẤM ÁP BÊN NHAU',
    'TỎA SÁNG RỰC RỠ NHÉ',
  ];

  const STYLE_LABELS = {
    classic: '● Tròn Cổ Điển',
    crystal: '◆ Pha Lê Kim Cương',
    star: '★ Ngôi Sao Lấp Lánh',
    ringed: '◎ Hành Tinh Neon',
  };

  function loadWishes() {
    try {
      const raw = global.localStorage.getItem(STORAGE_KEY);
      if (!raw) return [...DEFAULT_WISHES];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [...DEFAULT_WISHES];

      const defaultIds = new Set(DEFAULT_WISHES.map((w) => w.id));
      const result = [...DEFAULT_WISHES];

      for (const item of parsed) {
        if (!item || typeof item.text !== 'string' || !item.text.trim()) continue;
        if (defaultIds.has(item.id) || !item.isCustom) continue;
        result.push({
          id: item.id || `wish-custom-${Date.now()}-${Math.random()}`,
          text: item.text.trim(),
          author: (item.author || 'Người Gửi Yêu Thương').trim(),
          color: item.color || '#ffd700',
          style: STYLE_LABELS[item.style] ? item.style : 'classic',
          isCustom: true,
        });
      }
      return result;
    } catch (_) {
      return [...DEFAULT_WISHES];
    }
  }

  function saveWishes(wishes) {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(wishes));
      return true;
    } catch (_) {
      return false;
    }
  }

  function createWish({ text, author, color, style }) {
    return {
      id: `wish-custom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      text: text.trim(),
      author: (author || '').trim() || 'Người Gửi Yêu Thương',
      color: color || '#ffd700',
      style: STYLE_LABELS[style] ? style : 'classic',
      isCustom: true,
      createdAt: Date.now(),
    };
  }

  NS.Wishes = {
    DEFAULT_WISHES,
    SPECIAL_3D_MESSAGES,
    STYLE_LABELS,
    loadWishes,
    saveWishes,
    createWish,
  };
})(window);
