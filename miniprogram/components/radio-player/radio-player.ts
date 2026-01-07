/**
 * @file components/radio-player/radio-player.ts
 * @description 廣播播放器元件 - 用於播放 M3U8 直播串流
 *
 * 此元件用於處理 M3U8 格式的直播串流播放，
 * 使用原生 video 標籤進行播放（因為 audio 標籤不支援 M3U8）。
 */

import { ComponentWithStore } from 'mobx-miniprogram-bindings';
import { store } from '../../stores';

// ============================================================================
// 元件定義
// ============================================================================

ComponentWithStore({
  /**
   * Store 綁定設定
   *
   * 綁定播放狀態和 M3U8 相關資訊
   */
  storeBindings: [
    {
      store,
      fields: [
        'status', // 播放狀態
        'isM3U8', // 是否為 M3U8 格式
        'musicUrl', // 音樂 URL
      ] as const,
      actions: [] as const,
    },
  ],
});
