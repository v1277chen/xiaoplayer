/**
 * @file pages/player/index.ts
 * @description 播放器頁面 - 全螢幕音樂播放界面
 *
 * 此頁面為應用程式的核心播放器頁面，提供：
 * - 專輯封面/歌詞切換顯示
 * - 播放控制（播放/暫停、上下首、循環模式）
 * - 音量調整
 * - 裝置切換
 * - 分享功能
 * - 手勢下滑關閉
 */

import { ComponentWithStore } from 'mobx-miniprogram-bindings';
import { DEFAULT_COVER, store } from '../../stores';
import { GestureState, PlayOrderType } from '../../types';
import { sleep } from '@/miniprogram/utils';

// ============================================================================
// Worklet 共用變數
// ============================================================================

/**
 * 手勢進度值（用於 Skyline 渲染器）
 * 追蹤下滑手勢的 Y 軸位移，超過閾值時關閉頁面
 */
const progress = wx.worklet.shared(0);

// ============================================================================
// 頁面元件定義
// ============================================================================

ComponentWithStore({
  /**
   * 頁面屬性
   * 用於接收頁面參數（主要用於分享連結打開時）
   */
  properties: {
    /** 音樂 URL（分享連結帶入） */
    src: String,
    /** 歌曲名稱（分享連結帶入） */
    name: String,
    /** 封面圖片 URL（分享連結帶入） */
    cover: String,
  },

  /**
   * 頁面資料
   */
  data: {
    /**
     * 顯示模式
     * - 'cover': 顯示專輯封面
     * - 'lyric': 顯示大歌詞
     */
    mode: 'cover' as 'cover' | 'lyric',

    /** 狀態列高度（用於安全區域計算） */
    statusBarHeight: 0,

    /** 螢幕高度 */
    screenHeight: 0,

    /**
     * 播放順序圖示映射
     * 將 PlayOrderType 枚舉值映射到對應的圖示名稱
     */
    orderIconMap: {
      [PlayOrderType.One]: 'danquxunhuan', // 單曲循環
      [PlayOrderType.Rnd]: 'suijibofang', // 隨機播放
      [PlayOrderType.All]: 'liebiaoxunhuan', // 列表循環
    },

    /** 分享資訊（用於歌詞分享功能，目前未使用） */
    sharing: null as null | { date: string; lyrics: string[] },

    /** 預設封面圖片 */
    DEFAULT_COVER,
  },

  /**
   * Store 綁定設定
   * 將 MobX Store 的狀態綁定到頁面 data
   */
  storeBindings: [
    {
      store,
      fields: [
        'did', // 當前裝置 ID
        'status', // 播放狀態
        'currentDevice', // 當前裝置資訊
        'musicName', // 歌曲名稱
        'musicCover', // 封面圖片
        'primaryColor', // 主題色
        'playOrder', // 播放順序
        'speed', // 播放速度
        'volume', // 音量
        'isFavorite', // 是否已收藏
      ] as const,
      actions: [] as const,
    },
    {
      store: store.feature,
      fields: ['playlist'] as const, // 是否支援播放清單功能
      actions: [] as const,
    },
  ],

  /**
   * 元件生命週期
   */
  lifetimes: {
    /**
     * 元件掛載
     *
     * 初始化頁面狀態：
     * 1. 讀取使用者偏好的顯示模式
     * 2. 取得螢幕尺寸資訊
     * 3. 隱藏底部應用程式列
     * 4. 設定螢幕常亮
     */
    async attached() {
      // 從本地儲存讀取使用者偏好的模式
      const mode = wx.getStorageSync('playerMode');
      const { statusBarHeight, screenHeight } = wx.getWindowInfo();

      this.setData({
        statusBarHeight,
        screenHeight,
        mode: mode || 'cover',
      });

      // 隱藏底部應用程式列
      store.setData({ showAppBar: false });

      // 設定螢幕常亮，防止播放時螢幕關閉
      wx.setKeepScreenOn({
        keepScreenOn: true,
      });
    },

    /**
     * 元件卸載
     *
     * 還原頁面狀態：
     * 1. 顯示底部應用程式列
     * 2. 取消螢幕常亮
     */
    detached() {
      store.setData({ showAppBar: true });
      wx.setKeepScreenOn({
        keepScreenOn: false,
      });
    },
  },

  /**
   * 頁面生命週期
   */
  pageLifetimes: {
    /**
     * 頁面顯示
     *
     * 處理分享連結打開的情況，
     * 根據 URL 參數設定播放資訊
     */
    show() {
      this.setData({ sharing: null });

      // 如果有傳入 src 參數（分享連結），設定播放資訊
      if (!this.properties.src) return;

      store.setData({
        did: 'host', // 強制使用本機播放
        musicName: this.properties.name,
        musicAlbum: '分享',
        musicUrl: decodeURIComponent(this.properties.src),
        musicLyric: [],
      });

      // 取得歌詞資訊
      store.lyric.fetchMusicTag(this.properties.name, '');
    },
  },

  /**
   * 頁面方法
   */
  methods: {
    /**
     * 產生分享訊息
     *
     * @returns 分享配置物件
     */
    getShareMessage() {
      return {
        title: store.musicName,
        imageUrl: store.musicCover,
        path: `/pages/player/index?name=${store.musicName}&src=${encodeURIComponent(store.musicUrl || '')}`,
      };
    },

    /**
     * 分享給朋友回調
     */
    onShareAppMessage() {
      return this.getShareMessage();
    },

    /**
     * 分享到朋友圈回調
     */
    onShareTimeline() {
      return this.getShareMessage();
    },

    /**
     * 處理關閉頁面
     *
     * 優先返回上一頁，若無上一頁則跳轉到首頁
     */
    handleClose() {
      const pages = getCurrentPages();
      if (pages.length > 1) {
        wx.navigateBack();
      } else {
        wx.reLaunch({ url: '/pages/index/index' });
      }
    },

    /**
     * 處理垂直拖曳手勢
     *
     * Worklet 函式，在 UI 執行緒執行
     * 下滑超過閾值時關閉頁面
     *
     * @param evt - 手勢事件物件
     */
    handleGesture(evt: {
      deltaY: number; // Y 軸位移增量
      velocityY: number; // Y 軸速度
      state: GestureState; // 手勢狀態
    }) {
      'worklet';
      if (evt.state === GestureState.ACTIVE) {
        // 手勢進行中，累加位移
        progress.value = progress.value + evt.deltaY;
      } else if (evt.state === GestureState.END && progress.value > 50) {
        // 手勢結束且下滑超過 50px，關閉頁面
        progress.value = 0;
        wx.worklet.runOnJS(this.handleClose)('Skyline');
      }
    },

    /**
     * 切換封面/歌詞顯示模式
     */
    handleModeToggle() {
      const mode = this.data.mode === 'cover' ? 'lyric' : 'cover';
      this.setData({ mode });
      // 儲存使用者偏好
      wx.setStorageSync('playerMode', mode);
    },

    /**
     * 處理播放/暫停切換
     */
    async handlePlayToggle() {
      if (store.status !== 'paused') {
        // 正在播放，暫停
        await store.player.pauseMusic();
      } else if (this.properties.src) {
        // 有分享 URL，播放分享內容
        await store.player.playMusic(
          store.musicName,
          store.musicAlbum,
          store.musicUrl,
        );
      } else {
        // 一般播放
        await store.player.playMusic();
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

    /**
     * 處理音量調整中
     *
     * 即時顯示音量提示
     *
     * @param e - 滑動事件
     */
    handleVolumeChanging(e: {
      detail: {
        value: number;
      };
    }) {
      const volume = e.detail.value;
      wx.showToast({
        title: `音量 ${volume}`,
        icon: 'none',
      });
    },

    /**
     * 處理音量調整完成
     *
     * 設定新的音量值
     *
     * @param e - 滑動事件
     */
    async handleVolumeChange(e: {
      detail: {
        value: number;
      };
    }) {
      const volume = e.detail.value;
      await store.player.setVolume(volume);
      wx.showToast({
        title: `音量已調整為 ${volume}`,
        icon: 'none',
      });
    },

    /**
     * 音量增加
     */
    handleVolumeUp() {
      this.handleVolumeChange({
        detail: {
          value: Math.min(store.volume + 1, 100),
        },
      });
    },

    /**
     * 音量減少
     */
    handleVolumeDown() {
      this.handleVolumeChange({
        detail: {
          value: Math.max(0, store.volume - 1),
        },
      });
    },

    /**
     * 切換播放順序
     *
     * 循環切換：單曲循環 -> 隨機播放 -> 列表循環
     */
    async handleSwitchOrder() {
      let cmd = '';
      let playOrder = store.playOrder;

      switch (playOrder) {
        case PlayOrderType.One:
          cmd = '隨機播放';
          playOrder = PlayOrderType.Rnd;
          break;
        case PlayOrderType.Rnd:
          cmd = '全部循環';
          playOrder = PlayOrderType.All;
          break;
        default:
          cmd = '單曲循環';
          playOrder = PlayOrderType.One;
      }

      store.setData({ playOrder });
      // 如果是遠端設備，發送指令
      await store.sendCommand(cmd);
    },

    /**
     * 處理倍速設定
     *
     * 顯示倍速選擇選單
     */
    handleSpeed() {
      const items = [
        { label: '0.5', value: 0.5 },
        { label: '1.0', value: 1.0 },
        { label: '1.5', value: 1.5 },
        { label: '2.0', value: 2.0 },
      ];

      wx.showActionSheet({
        alertText: '倍速播放',
        itemList: items.map((i) => i.label),
        success: (res) => {
          const { value } = items[res.tapIndex];
          store.player.setSpeed(value);
        },
      });
    },

    /**
     * 處理裝置切換
     *
     * 顯示可用裝置列表，切換播放裝置
     */
    async handleSwitchDevice() {
      // 過濾掉當前裝置，最多顯示 6 個
      const items = store.devices
        .filter((item) => item.did !== store.did)
        .slice(0, 6);

      wx.showActionSheet({
        alertText: '裝置投放',
        itemList: items.map((i) => String(i.name || i.did)),
        success: async (res) => {
          const device = items[res.tapIndex];
          const status = store.status;
          const album = store.musicAlbum;

          // 如果正在播放，先暫停
          if (status === 'playing') {
            await store.player.pauseMusic();
            await sleep(300);
          }

          // 切換裝置
          store.setData({
            did: device.did,
          });

          // 如果之前正在播放，在新裝置上繼續播放
          if (status === 'playing') {
            await store.player.playMusic(store.musicName, album);
          }
        },
      });
    },

    /**
     * 處理定時關閉
     *
     * 顯示定時選項選單
     */
    async handleSchedule() {
      const items = [
        { label: '10 分鐘', value: 10 },
        { label: '30 分鐘', value: 30 },
        { label: '60 分鐘', value: 60 },
      ];

      wx.showActionSheet({
        alertText: '定時關閉',
        itemList: items.map((i) => i.label),
        success: (res) => {
          const { value } = items[res.tapIndex];
          store.player.setStopAt(value);
        },
      });
    },

    /**
     * 切換收藏狀態
     */
    handleToggleFavorite() {
      store.favorite.toggleFavorite(store.musicName!);
    },

    /**
     * 將歌曲加入播放清單
     */
    handleAddToList() {
      store.playlist.addToList(store.musicName!);
    },

    /**
     * 處理更多操作
     *
     * 顯示更多操作選單
     */
    handleMoreOperation() {
      const items = [
        { label: '定時關閉', value: 'schedule' },
        { label: '歌詞調整', value: 'lyric' },
        { label: '歌曲刮削', value: 'scrape' },
        { label: '模式切換', value: 'mode' },
      ];

      // 歌詞模式下額外顯示倍速選項
      if (this.data.mode === 'lyric') {
        items.push({ label: '倍速播放', value: 'speed' });
      }

      wx.showActionSheet({
        alertText: '更多操作',
        itemList: items.map((i) => i.label),
        success: (res) => {
          const { value } = items[res.tapIndex];
          switch (value) {
            case 'schedule':
              this.handleSchedule();
              break;
            case 'lyric':
              this.hanldeLyricOffset();
              break;
            case 'scrape':
              this.handleFetchLyric();
              break;
            case 'mode':
              this.handleModeToggle();
              break;
            case 'speed':
              this.handleSpeed();
              break;
            default:
              break;
          }
        },
      });
    },

    /**
     * 處理歌詞刮削
     *
     * 顯示輸入框讓使用者輸入歌手-歌曲名稱，
     * 然後從網路搜尋歌詞
     */
    handleFetchLyric() {
      const cacheKey = `musicInfo:${store.musicName}`;
      const musicInfo = wx.getStorageSync(cacheKey) || {};

      wx.showModal({
        title: '請輸入歌手名稱 - 歌曲名稱',
        content:
          musicInfo.name && musicInfo.artist
            ? `${musicInfo.artist}-${musicInfo.name}`
            : musicInfo.name || store.musicName,
        editable: true,
        confirmText: '搜尋歌詞',
        success: (res) => {
          if (!res.confirm || !res.content) return;
          // 解析輸入格式：歌手-歌曲 或 歌曲
          const [name, artist] = res.content.split('-').reverse();
          store.lyric.fetchMusicTag(name, '', artist, true);
        },
      });
    },

    /**
     * 處理歌詞偏移調整
     *
     * 顯示輸入框讓使用者設定歌詞時間偏移
     */
    hanldeLyricOffset() {
      wx.showModal({
        title: '請輸入歌詞偏移時長',
        content: String(store.lyric.offset || ''),
        placeholderText: '請輸入數字',
        editable: true,
        success: (e) => {
          if (!e.confirm) return;
          const offset = parseInt(e.content || '0');
          if (isNaN(offset)) {
            wx.showToast({
              title: '請輸入數字',
              icon: 'none',
            });
            return;
          }
          store.lyric.setOffset(offset);
        },
      });
    },

    /**
     * 打開正在播放清單
     *
     * 導航到底部彈出的播放清單頁面
     */
    handlePlayingList() {
      wx.navigateTo({
        url: `/pages/list/playing?title=${store.musicAlbum}`,
        routeType: 'wx://bottom-sheet',
      });
    },

    /**
     * 處理複製歌曲連結
     *
     * 長按封面時複製當前播放歌曲的 URL
     */
    handleCopyLink() {
      // 僅本機播放時可複製
      if (store.did !== 'host') {
        wx.showToast({
          title: '本機播放時可長按複製歌曲連結',
          icon: 'none',
        });
        return;
      }

      const { url } = store.hostPlayer.getMusic();
      if (!url) {
        wx.showToast({
          title: '暫無播放中的歌曲',
          icon: 'none',
        });
        return;
      }

      wx.setClipboardData({
        data: url,
        success: () => {
          wx.showToast({
            title: '歌曲連結已複製～',
            icon: 'none',
          });
        },
      });
    },
  },
});
