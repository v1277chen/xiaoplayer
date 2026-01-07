/**
 * @file components/device-list/device-list.ts
 * @description 裝置列表元件 - 顯示可用的播放裝置
 *
 * 此元件用於在首頁顯示所有可用的播放裝置，
 * 包括本機播放和小愛音箱裝置。
 */

import { store } from '@/miniprogram/stores';
import { request } from '@/miniprogram/utils';
import { ComponentWithStore } from 'mobx-miniprogram-bindings';

// ============================================================================
// 元件定義
// ============================================================================

ComponentWithStore({
  /**
   * Store 綁定設定
   */
  storeBindings: {
    store,
    fields: ['did', 'devices'] as const, // 當前裝置 ID 和裝置列表
    actions: [] as const,
  },

  /**
   * 元件方法
   */
  methods: {
    /**
     * 處理裝置切換
     *
     * 點擊裝置項目時切換到該裝置
     *
     * @param e - 點擊事件
     */
    handleSwitchDevice(e: {
      currentTarget: {
        dataset: {
          did: string; // 裝置 ID
        };
      };
    }) {
      const { did } = e.currentTarget.dataset;
      if (did) store.setData({ did });
    },

    /**
     * 處理停止所有裝置播放
     *
     * 遍歷所有裝置，停止正在播放的裝置
     */
    async handleStopMusic() {
      // 對每個裝置發送停止指令
      const queue = store.devices.map(async (item) => {
        // 本機播放：直接暫停
        if (item.did === 'host') {
          if (store.status === 'playing') {
            await store.player.pauseMusic();
            return true;
          }
          return false;
        }

        // 遠端裝置：查詢播放狀態後發送關機指令
        const res = await request<{
          cur_music: string;
          is_playing: boolean;
        }>({
          url: `/playingmusic?did=${item.did}`,
        });

        if (res.data.is_playing) {
          await store.sendCommand('关机', item.did);
        }
        return res.data.is_playing;
      });

      // 等待所有操作完成
      const res = await Promise.all(queue);

      // 顯示結果提示
      if (res.every((r) => !r)) {
        wx.showToast({
          title: '暫無設備播放中',
          icon: 'none',
        });
      } else {
        wx.showToast({
          title: '設備已全部關閉',
          icon: 'none',
        });
      }
    },
  },
});
