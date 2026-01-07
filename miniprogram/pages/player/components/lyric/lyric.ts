/**
 * @file pages/player/components/lyric/lyric.ts
 * @description 迷你歌詞元件 - 播放器頁面的歌詞顯示
 *
 * 此元件用於在播放器頁面封面模式下顯示當前歌詞，
 * 支援歌詞進階動畫效果（逐字顯示）。
 */

import { store } from '@/miniprogram/stores';
import { ComponentWithStore } from 'mobx-miniprogram-bindings';

// ============================================================================
// 元件定義
// ============================================================================

ComponentWithStore({
  /**
   * Store 綁定設定
   *
   * 綁定歌詞相關的狀態到元件
   */
  storeBindings: [
    {
      store,
      fields: [
        'isPC', // 是否為 PC 端
        'musicLyric', // 歌詞陣列
        'musicLyricCurrent', // 當前歌詞行
        'musicLyricLoading', // 歌詞載入狀態
      ] as const,
      actions: [] as const,
    },
    {
      store: store.lyric,
      fields: ['linePercent'] as const, // 當前行播放進度
      actions: [] as const,
    },
    {
      store: store.feature,
      fields: ['advanceLyric'] as const, // 是否啟用進階歌詞
      actions: [] as const,
    },
  ],
});
