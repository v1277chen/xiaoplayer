/**
 * @file pages/setting/more.ts
 * @description 更多設定頁面 - XiaoMusic 服務進階設定
 *
 * 此頁面用於設定 XiaoMusic 服務的進階選項：
 * - 小米帳號密碼
 * - 裝置選擇
 * - 歌曲刮削
 * - 語音控制
 * - 相容模式
 * - 控制台密碼驗證
 */

import { store } from '@/miniprogram/stores';
import { request } from '@/miniprogram/utils';
import { ComponentWithStore } from 'mobx-miniprogram-bindings';

// ============================================================================
// 頁面元件定義
// ============================================================================

ComponentWithStore({
  /**
   * 頁面資料
   */
  data: {
    /**
     * 表單資料
     * 包含所有可編輯的設定項
     */
    formData: {} as {
      /** 小米帳號 */
      account: string;
      /** 小米密碼 */
      password: string;
      /** 是否啟用歌曲刮削儲存 */
      enable_save_tag: boolean;
      /** 是否啟用語音控制（拉取對話記錄） */
      pull_ask: boolean;
      /** 是否勾選所有裝置 */
      device_all: boolean;
      /** 是否使用相容模式 API */
      use_music_api: string;
      /** 是否繼續播放 */
      continue_play: string;
      /** 延遲播放秒數 */
      delay_sec: string;
      /** 播放口令關鍵字 */
      keywords_play: string;
      /** 停止口令關鍵字 */
      keywords_stop: string;
      /** 是否啟用控制台密碼驗證 */
      auth: boolean;
      /** 控制台密碼 */
      httpauth_password: string;
      /** 控制台帳戶 */
      httpauth_username: string;
    },

    /**
     * 伺服器原始設定
     * 用於儲存時合併未修改的欄位
     */
    _settings: {} as {
      port: number;
      mi_did: string;
      device_list: {
        miotDID: string;
      }[];
    },
  },

  /**
   * Store 綁定設定
   */
  storeBindings: [
    {
      store,
      fields: ['version'] as const, // 伺服器版本
      actions: [] as const,
    },
    {
      store: store.feature,
      fields: ['musicScrape'] as const, // 是否支援歌曲刮削功能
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
     * 從伺服器載入當前設定
     */
    async attached() {
      // 延遲顯示載入中提示（避免快速載入時閃爍）
      setTimeout(() => {
        if (!this.data._settings.port) {
          wx.showLoading({
            title: '載入中',
          });
        }
      }, 600);

      // 呼叫 API 取得設定（包含裝置清單）
      const { data } = await request<any>({
        url: '/getsetting?need_device_list=true',
      });

      const devices = data.device_list || [];
      const allDids = Object.keys(data.devices || {});

      // 儲存原始設定
      this.data._settings = data;

      // 更新表單資料
      this.setData({
        formData: {
          account: data.account,
          password: data.password,
          enable_save_tag: data.enable_save_tag,
          pull_ask: !!data.pull_ask_sec,
          // 如果沒有裝置清單或全部裝置都已選取，則勾選「所有裝置」
          device_all: !devices.length || devices.length === allDids.length,
          use_music_api: data.use_music_api,
          continue_play: data.continue_play,
          delay_sec: data.delay_sec,
          keywords_play: data.keywords_play,
          keywords_stop: data.keywords_stop,
          auth: !data.disable_httpauth,
          httpauth_password: data.httpauth_password,
          httpauth_username: data.httpauth_username,
        },
      });

      wx.hideLoading();
    },

    /**
     * 元件卸載
     */
    detached() {
      wx.hideLoading();
    },
  },

  /**
   * 頁面方法
   */
  methods: {
    /**
     * 處理表單欄位變更
     *
     * 更新 formData 中對應的欄位值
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
        formData: {
          ...this.data.formData,
          [name]: e.detail.value,
        },
      });
    },

    /**
     * 處理儲存設定
     *
     * 將表單資料儲存到伺服器，並更新本地設定
     */
    async handleSaveConfig() {
      wx.showLoading({
        title: '儲存中',
      });

      const { formData, _settings } = this.data;

      // 呼叫 API 儲存設定
      await request({
        url: '/savesetting',
        method: 'POST',
        data: {
          ..._settings,
          ...formData,
          // 轉換布林值為 API 需要的格式
          pull_ask_sec: formData.pull_ask ? 1 : 0,
          enable_pull_ask: formData.pull_ask ? true : false,
          // 處理裝置選取
          mi_did: formData.device_all
            ? _settings.device_list?.map((item) => item.miotDID).join(',')
            : _settings.mi_did,
          disable_httpauth: !formData.auth,
          // 排除不需要儲存的欄位
          device_list: undefined,
          devices: undefined,
          key_match_order: undefined,
          key_word_dict: undefined,
          user_key_word_dict: undefined,
        },
      });

      // 更新本地伺服器設定（認證資訊）
      await store.updateServerConfig({
        ...store.serverConfig,
        auth: formData.auth,
        username: formData.httpauth_username,
        password:
          formData.httpauth_password === '******'
            ? store.serverConfig.password // 密碼未修改時保留原值
            : formData.httpauth_password,
      });

      wx.showToast({
        title: '儲存成功',
        icon: 'none',
      });

      // 返回首頁並重新載入
      wx.reLaunch({ url: '/pages/index/index' });
    },
  },
});
