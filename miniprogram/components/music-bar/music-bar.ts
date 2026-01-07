/**
 * @file components/music-bar/music-bar.ts
 * @description 音樂控制列元件 - 底部迷你播放器
 *
 * 此元件顯示於頁面底部，提供：
 * - 當前播放歌曲資訊（封面、名稱、歌詞）
 * - 播放/暫停控制
 * - 下一首切換
 * - 手勢操作（上滑展開、左右滑動切歌）
 */

import { ComponentWithStore } from 'mobx-miniprogram-bindings';
import { DEFAULT_COVER, store } from '../../stores';
import { GestureState } from '../../types';

// ============================================================================
// Worklet 共用變數
// ============================================================================

/**
 * 手勢 X 軸進度值
 * 用於追蹤左右滑動手勢
 */
const progressX = wx.worklet.shared(0);

/**
 * 手勢 Y 軸進度值
 * 用於追蹤上滑展開手勢
 */
const progressY = wx.worklet.shared(0);

// ============================================================================
// 元件定義
// ============================================================================

ComponentWithStore({
  /**
   * 元件屬性
   */
  properties: {},

  /**
   * Store 綁定設定
   */
  storeBindings: [
    {
      store,
      fields: [
        'did', // 當前裝置 ID
        'status', // 播放狀態
        'currentDevice', // 當前裝置資訊
        'musicName', // 歌曲名稱
        'musicAlbum', // 專輯名稱
        'musicCover', // 封面圖片
        'musicLyricCurrent', // 當前歌詞
        'primaryColor', // 主題色
        'version', // 伺服器版本
        'devices', // 裝置列表
      ] as const,
      actions: [] as const,
    },
    {
      store: store.lyric,
      fields: ['linePercent'] as const, // 歌詞行進度
      actions: [] as const,
    },
    {
      store: store.feature,
      fields: ['homeDevices', 'advanceLyric'] as const,
      actions: [] as const,
    },
  ],

  /**
   * 元件資料
   */
  data: {
    /** 預設封面圖片 */
    DEFAULT_COVER,
  },

  /**
   * 元件方法
   */
  methods: {
    /**
     * 展開播放器頁面
     *
     * 導航到全螢幕播放器頁面
     */
    handleExpand() {
      wx.navigateTo({
        url: '/pages/player/index',
        routeType: 'wx://upwards', // 向上滑動動畫
      });
    },

    /**
     * 處理平移手勢
     *
     * Worklet 函式，在 UI 執行緒執行
     * 支援以下手勢：
     * - 上滑（Y < -5）：展開播放器
     * - 右滑（X > 20）：上一首
     * - 左滑（X < -20）：下一首
     *
     * @param evt - 手勢事件物件
     */
    handleGesture(evt: {
      deltaX: number; // X 軸位移增量
      deltaY: number; // Y 軸位移增量
      state: GestureState; // 手勢狀態
    }) {
      'worklet';
      if (evt.state === GestureState.ACTIVE) {
        // 手勢進行中，累加位移
        progressX.value = progressX.value + evt.deltaX;
        progressY.value = progressY.value + evt.deltaY;
      } else if (evt.state === GestureState.END && progressY.value < -5) {
        // 上滑展開播放器
        progressY.value = 0;
        wx.worklet.runOnJS(this.handleExpand)('Skyline');
      } else if (evt.state === GestureState.END && progressX.value > 20) {
        // 右滑播放上一首
        progressX.value = 0;
        wx.worklet.runOnJS(this.handlePlayPrevMusic)('Skyline');
      } else if (evt.state === GestureState.END && progressX.value < -20) {
        // 左滑播放下一首
        progressX.value = 0;
        wx.worklet.runOnJS(this.handlePlayNextMusic)('Skyline');
      }
    },

    /**
     * 處理播放/暫停切換
     */
    async handlePlayToggle() {
      if (store.status === 'paused') {
        await store.player.playMusic();
      } else {
        await store.player.pauseMusic();
      }
    },

    /**
     * 播放上一首
     */
    handlePlayPrevMusic() {
      store.player.playPrevMusic();
    },

    /**
     * 播放下一首
     */
    handlePlayNextMusic() {
      store.player.playNextMusic();
    },
  },
});
