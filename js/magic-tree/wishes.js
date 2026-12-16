/**
 * Christmas Wish Ornaments Data & Persistence Store
 * - Includes 6 built-in wishes
 * - Persists user-created wishes in localStorage so they survive reload
 */
(function (global) {
  'use strict';

  const NS = (global.MagicTreeApp = global.MagicTreeApp || {});
  const STORAGE_KEY = 'magicChristmasTree_wishes_v1';

  const DEFAULT_WISHES = [
    {
      id: 'wish-default-1',
      text: 'Merry Christmas! Wishing you endless happiness and love.',
      author: 'Magic Christmas Tree',
      color: '#ff1e56',
      style: 'classic',
      isCustom: false,
    },
    {
      id: 'wish-default-2',
      text: 'May your dreams come true this Christmas.',
      author: 'Starlight Blessing',
      color: '#ffd700',
      style: 'star',
      isCustom: false,
    },
    {
      id: 'wish-default-3',
      text: 'May your life shine brighter than Christmas lights.',
      author: 'Neon Wonderland',
      color: '#00f0ff',
      style: 'crystal',
      isCustom: false,
    },
    {
      id: 'wish-default-4',
      text: 'Wishing you peace, warmth and beautiful memories.',
      author: 'Winter Wishes',
      color: '#b829ff',
      style: 'ringed',
      isCustom: false,
    },
    {
      id: 'wish-default-5',
      text: 'May every moment bring you joy and magic.',
      author: 'North Pole Magic',
      color: '#ff4ecd',
      style: 'crystal',
      isCustom: false,
    },
    {
      id: 'wish-default-6',
      text: 'Sending you love, happiness and Christmas blessings.',
      author: 'Trần Ngọc Bảo Châu Noel',
      color: '#00f59b',
      style: 'classic',
      isCustom: false,
    },
  ];

  const SPECIAL_3D_MESSAGES = [
    'MERRY CHRISTMAS 2026',
    'LOVE, JOY AND MAGIC',
    'MAKE A WISH TONIGHT',
    'CHRISTMAS IS BETTER TOGETHER',
    'LET YOUR HEART SHINE',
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

      const byId = new Map(DEFAULT_WISHES.map((w) => [w.id, w]));
      for (const item of parsed) {
        if (item && typeof item.text === 'string' && item.text.trim()) {
          byId.set(item.id || `wish-custom-${Date.now()}-${Math.random()}`, {
            id: item.id || `wish-custom-${Date.now()}`,
            text: item.text.trim(),
            author: (item.author || 'Christmas Dreamer').trim(),
            color: item.color || '#ffd700',
            style: STYLE_LABELS[item.style] ? item.style : 'classic',
            isCustom: Boolean(item.isCustom),
          });
        }
      }
      return Array.from(byId.values());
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
      author: (author || '').trim() || 'Christmas Dreamer',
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
