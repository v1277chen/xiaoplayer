/**
 * @file app.ts
 * @description 應用程式入口 - 小程式生命週期管理
 *
 * 此檔案為微信小程式的入口點，負責：
 * - 初始化全域資料
 * - 管理應用程式生命週期
 * - 初始化伺服器連線
 * - 處理全域錯誤
 */

import { store } from './stores';

// 設定全域 global 物件（Node.js 相容性）
globalThis.global = globalThis;

// ============================================================================
// 應用程式實例
// ============================================================================

App<IAppOption>({
  /**
   * 全域資料
   * 存放應用程式層級的共享資料
   */
  globalData: {
    /**
     * 音樂清單資料
     * key: 清單名稱
     * value: 歌曲名稱陣列
     */
    musiclist: {},
  },

  /**
   * 應用程式顯示事件
   *
   * 當小程式從背景切換到前台時觸發
   * 用於同步當前的播放狀態
   */
  onShow() {
    store.player.syncMusic();
  },

  /**
   * 應用程式啟動事件
   *
   * 小程式初始化完成時觸發（僅觸發一次）
   * 用於初始化伺服器連線和取得設備列表
   */
  onLaunch() {
    store.initServer();
  },

  /**
   * 錯誤事件
   *
   * 當小程式發生腳本錯誤或 API 呼叫失敗時觸發
   *
   * @param err - 錯誤資訊
   */
  onError(err) {
    console.log('error', err);
  },

  /**
   * 未處理的 Promise 拒絕事件
   *
   * 當 Promise 被拒絕且未被 catch 處理時觸發
   *
   * @param err - 錯誤資訊
   */
  onUnhandledRejection(err) {
    console.log('rejection', err);
  },
});
