/**
 * @file pages/player/components/time-bar/time-bar.ts
 * @description 時間進度條元件 - 顯示播放進度和時間
 *
 * 此元件用於播放器頁面顯示播放進度條，
 * 支援拖曳和點擊調整播放進度（僅本機播放）。
 */

import { store } from '@/miniprogram/stores';
import { ComponentWithStore } from 'mobx-miniprogram-bindings';

// ============================================================================
// 元件定義
// ============================================================================

ComponentWithStore({
  /**
   * 元件資料
   */
  data: {
    /** 拖曳中的新時間位置（秒） */
    newTime: 0,
    /** 視窗寬度（用於計算進度位置） */
    windowWidth: wx.getWindowInfo().windowWidth,
  },

  /**
   * Store 綁定設定
   */
  storeBindings: {
    store,
    fields: ['status', 'currentTime', 'duration'] as const, // 播放狀態、當前時間、總時長
    actions: [] as const,
  },

  /**
   * 元件方法
   */
  methods: {
    /**
     * 處理拖曳變化
     *
     * 根據觸摸位置計算新的播放時間
     *
     * @param e - 觸摸事件
     */
    handleChange(e: { touches: { clientX: number }[] }) {
      // 無總時長或無觸摸點時不處理
      if (!store.duration || !e.touches.length) {
        return;
      }

      // 僅本機播放支援進度調整
      if (store.did !== 'host') {
        wx.showToast({
          title: '僅本機播放支援調整進度',
          icon: 'none',
        });
        return;
      }

      const [touch] = e.touches;

      // 限制觸摸位置在視窗範圍內
      const clientX =
        touch.clientX > this.data.windowWidth
          ? this.data.windowWidth
          : touch.clientX > 0
            ? touch.clientX
            : 0;

      // 計算進度百分比和對應時間
      const persent = clientX / this.data.windowWidth;
      const time = store.duration * persent;

      // 避免頻繁更新（變化超過 10 秒才更新）
      if (Math.abs(time - this.data.newTime) > 10) {
        this.setData({ newTime: time });
      }
    },

    /**
     * 處理進度跳轉
     *
     * 將播放位置設定到拖曳的位置
     */
    handleSeek() {
      if (!this.data.newTime) return;
      store.player.seekMusic(this.data.newTime);
      this.setData({ newTime: 0 });
    },

    /**
     * 處理點擊
     *
     * 點擊進度條時直接跳轉到該位置
     *
     * @param e - 觸摸事件
     */
    handleTap(e: { touches: { clientX: number }[] }) {
      this.handleChange(e);
      this.handleSeek();
    },
  },
});
