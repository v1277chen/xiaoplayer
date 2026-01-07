/**
 * @file pages/player/components/lyric/large.ts
 * @description 大歌詞元件 - 全螢幕歌詞顯示
 *
 * 此元件用於播放器頁面歌詞模式下的全螢幕歌詞顯示，
 * 支援歌詞滾動和進階動畫效果。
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
        'musicLyricCurrent', // 當前歌詞行（含索引和文字）
        'musicLyricLoading', // 歌詞載入狀態
      ] as const,
      actions: [] as const,
    },
    {
      store: store.lyric,
      fields: ['linePercent'] as const, // 當前行播放進度（0-1）
      actions: [] as const,
    },
    {
      store: store.feature,
      fields: ['advanceLyric'] as const, // 是否啟用進階歌詞動畫
      actions: [] as const,
    },
  ],
});
