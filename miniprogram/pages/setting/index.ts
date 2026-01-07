/**
 * @file pages/setting/index.ts
 * @description 設定頁面 - 應用程式設定和伺服器連線配置
 *
 * 此頁面提供應用程式的設定功能：
 * - 伺服器連線設定（內外網域名、帳號密碼）
 * - 功能開關（首頁裝置、進階歌詞、背景播放）
 * - 分享設定給朋友
 * - 系統公告顯示
 */

import { SHARE_COVER, SLOGAN, store } from '@/miniprogram/stores';
import { ServerConfig } from '@/miniprogram/types';
import { isPrivateDomain, random } from '@/miniprogram/utils';
import { ComponentWithStore } from 'mobx-miniprogram-bindings';

// ============================================================================
// 頁面元件定義
// ============================================================================

ComponentWithStore({
  /**
   * 頁面資料
   */
  data: {
    /** 伺服器設定表單資料 */
    serverConfig: {} as ServerConfig,
    /** 廣告單元 ID */
    ADUnitId: import.meta.env.VITE_AD_SETTING_UNITID,
    /** 系統公告 */
    notice: wx.getStorageSync('notice') || {
      text: '',
      link: '',
    },
  },

  /**
   * Store 綁定設定
   */
  storeBindings: [
    {
      store,
      fields: ['did', 'version'] as const, // 當前設備和版本
      actions: [] as const,
    },
    {
      store: store.feature,
      fields: [
        'homeDevices', // 首頁裝置開關
        'advanceLyric', // 進階歌詞開關
        'bgAudio', // 背景播放開關
        'ad', // 廣告開關
        'schedule', // 定時播放功能
      ] as const,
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
     * 1. 隱藏底部應用程式列
     * 2. 從 Store 複製伺服器設定到表單
     * 3. 載入系統公告
     */
    attached() {
      store.setData({ showAppBar: false });
      this.setData({
        serverConfig: { ...store.serverConfig },
      });
      this.fetchNotice();
    },

    /**
     * 元件卸載
     *
     * 還原底部應用程式列
     */
    detached() {
      store.setData({ showAppBar: true });
    },
  },

  /**
   * 頁面方法
   */
  methods: {
    /**
     * 分享給朋友回調
     *
     * 分享時會帶入當前的伺服器設定
     */
    onShareAppMessage() {
      return {
        path: `/pages/index/index?shareConfig=${JSON.stringify(this.data.serverConfig)}`,
        title: SLOGAN,
        imageUrl: SHARE_COVER,
      };
    },

    /**
     * 載入系統公告
     *
     * 從遠端取得公告列表，隨機選取一則顯示
     */
    async fetchNotice() {
      wx.request({
        url: 'https://assets-1251785959.cos.ap-beijing.myqcloud.com/xiaoplayer/assets/notices.json',
        success: (res) => {
          // 無公告時清除本地緩存
          if (!Array.isArray(res.data) || !res.data.length) {
            this.setData({ notice: [] });
            wx.removeStorageSync('notice');
            return;
          }
          // 隨機選取一則公告
          const notice = random(res.data);
          this.setData({ notice });
          wx.setStorageSync('notice', notice);
        },
      });
    },

    /**
     * 處理公告點擊
     *
     * 根據連結類型執行不同動作：
     * - 小程式連結：跳轉到對應小程式
     * - 網頁連結：複製到剪貼簿
     */
    handleNotice() {
      const { link } = this.data.notice;

      if (!link) {
        return;
      }

      // 小程式短連結
      if (link.startsWith('#小程序')) {
        wx.navigateToMiniProgram({
          shortLink: link,
        });
        return;
      }

      // 一般連結 - 複製到剪貼簿
      wx.setClipboardData({
        data: link,
        success: () => {
          wx.showToast({
            title: '連結已複製，請在瀏覽器中訪問～',
            icon: 'none',
          });
        },
      });
    },

    /**
     * 處理表單欄位變化
     *
     * 更新 serverConfig 表單資料
     *
     * @param e - 輸入事件
     */
    handleFormChange(e: {
      currentTarget: {
        dataset: {
          name: string; // 欄位名稱
        };
      };
      detail: {
        value: string; // 欄位值
      };
    }) {
      const { name } = e.currentTarget.dataset;
      if (!name) return;
      this.setData({
        serverConfig: {
          ...this.data.serverConfig,
          [name]: e.detail.value,
        },
      });
    },

    /**
     * 處理首頁裝置開關變化
     *
     * @param e - 開關事件
     */
    handleHomeDevicesChange(e: {
      detail: {
        value: boolean;
      };
    }) {
      store.feature.setHomeDevices(e.detail.value);
    },

    /**
     * 處理進階歌詞開關變化
     *
     * @param e - 開關事件
     */
    handleAdvanceLyricChange(e: {
      detail: {
        value: boolean;
      };
    }) {
      store.feature.setAdvanceLyric(e.detail.value);
    },

    /**
     * 處理背景播放開關變化
     *
     * @param e - 開關事件
     */
    handleBgAudioChange(e: {
      detail: {
        value: boolean;
      };
    }) {
      store.feature.setBgAudio(e.detail.value);
    },

    /**
     * 處理儲存設定
     *
     * 驗證並儲存伺服器設定，然後重新載入首頁
     */
    async handleSaveConfig() {
      wx.showToast({
        title: '儲存成功',
        icon: 'none',
      });

      const { serverConfig } = this.data;
      const { privateDomain, publicDomain } = serverConfig;

      // 處理設定
      const config = {
        ...serverConfig,
        // 移除域名末尾的斜線
        publicDomain: publicDomain?.trim().replace(/\/$/, ''),
        privateDomain: privateDomain?.trim().replace(/\/$/, ''),
        // 自動選擇當前使用的域名
        domain:
          serverConfig.domain && isPrivateDomain(serverConfig.domain)
            ? privateDomain || publicDomain!
            : publicDomain || privateDomain!,
      };

      await store.updateServerConfig(config);
      // 返回首頁並重新載入
      wx.reLaunch({ url: '/pages/index/index' });
    },

    /**
     * 導航到更多設定頁面
     */
    navigateToMore() {
      wx.navigateTo({
        url: '/pages/setting/more',
      });
    },

    /**
     * 導航到定時播放設定頁面
     */
    navigateToSchedule() {
      wx.navigateTo({
        url: '/pages/schedule/index',
      });
    },
  },
});
