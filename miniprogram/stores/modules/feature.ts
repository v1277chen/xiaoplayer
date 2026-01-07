/**
 * @file stores/modules/feature.ts
 * @description 功能開關模組 - 管理應用程式功能的啟用狀態
 *
 * 此模組負責管理各種功能的開關狀態：
 * - 使用者可切換的功能（首頁裝置、進階歌詞、背景播放、廣告）
 * - 根據 XiaoMusic 版本自動啟用的功能（歌曲標籤、歌單管理等）
 */

import { makeAutoObservable, reaction } from 'mobx-miniprogram';
import { Store } from '..';
import { compareVersions } from 'compare-versions';

/**
 * 功能開關模組類別
 *
 * 管理兩類功能：
 * 1. 使用者偏好：可由使用者手動切換，儲存在本地
 * 2. 服務端功能：根據 XiaoMusic 版本自動判斷是否可用
 *
 * @class FeatureModule
 */
export class FeatureModule {
  /** 主 Store 實例的參照 */
  store: Store;

  // ==========================================================================
  // 使用者可切換的功能開關
  // ==========================================================================

  /**
   * 首頁裝置列表顯示開關
   * 啟用時在首頁顯示可用設備列表
   */
  homeDevices: boolean;

  /**
   * 進階歌詞（逐字歌詞）開關
   * 啟用時顯示歌詞行進度動畫效果
   */
  advanceLyric: boolean;

  /**
   * 後台播放開關
   * 啟用時使用 BackgroundAudioManager
   * 停用時使用 InnerAudioContext
   */
  bgAudio: boolean;

  /**
   * 小程式內廣告開關
   * 用於控制是否顯示廣告
   */
  ad: boolean;

  // ==========================================================================
  // 根據 XiaoMusic 版本自動判斷的功能
  // ==========================================================================

  /**
   * 歌曲標籤取得功能
   * 要求版本 >= 0.3.37
   * 用於從服務端取得歌曲的標籤資訊
   */
  musicTags: boolean = true;

  /**
   * 歌曲封面批量取得功能
   * 要求版本 >= 0.3.38
   * 用於批次取得多首歌曲的封面資訊
   */
  musicInfos: boolean = true;

  /**
   * 歌曲標籤刮削功能
   * 要求版本 >= 0.3.56
   * 用於將刮削的標籤資訊寫回服務端
   */
  musicScrape: boolean = false;

  /**
   * 自訂歌單功能
   * 要求版本 >= 0.3.59
   * 用於建立、編輯、刪除自訂播放清單
   */
  playlist: boolean = false;

  /**
   * 重新命名自訂歌單功能
   * 要求版本 >= 0.3.65
   * 用於重新命名已建立的播放清單
   */
  renamePlaylist: boolean = false;

  /**
   * 播放文字功能
   * 要求版本 >= 0.3.72
   * 用於 TTS 播報文字內容
   */
  playText: boolean = false;

  /**
   * 播放專用介面功能
   * 要求版本 >= 0.3.50
   * 使用新版 API 進行播放操作
   */
  playApi: boolean = false;

  /**
   * 定時播放功能
   * 要求版本 >= 0.3.38
   * 用於設定定時播放排程
   */
  schedule: boolean = false;

  /**
   * 節假日定時播放功能
   * 要求版本 >= 0.3.81
   * 用於設定節假日專用的播放排程
   */
  scheduleHolidays: boolean = false;

  /**
   * 建構函式
   *
   * 1. 從本地儲存讀取使用者偏好設定
   * 2. 監聽設定變化並自動儲存
   * 3. 監聽伺服器版本變化並更新功能狀態
   *
   * @param store - 主 Store 實例
   */
  constructor(store: Store) {
    this.store = store;
    makeAutoObservable(this);

    // 從本地儲存讀取使用者偏好，設定預設值
    const featureInfo = wx.getStorageSync('featureInfo') || {};
    this.homeDevices = featureInfo.homeDevices ?? true;
    this.advanceLyric = featureInfo.advanceLyric ?? true;
    this.bgAudio = featureInfo.bgAudio ?? true;
    this.ad = featureInfo.ad ?? true;

    // 監聽使用者偏好變化，同步到本地儲存
    // 使用 delay: 1000 防抖，避免頻繁寫入
    reaction(
      () => ({
        homeDevices: this.homeDevices,
        advanceLyric: this.advanceLyric,
        bgAudio: this.bgAudio,
        ad: this.ad,
      }),
      (val) => wx.setStorageSync('featureInfo', val),
      {
        delay: 1000,
      },
    );

    // 監聽伺服器版本變化，根據版本啟用對應功能
    reaction(
      () => store.version,
      (version) => {
        if (!version) return;

        // 使用 compareVersions 函式比較版本號
        // 返回值：-1（小於）、0（等於）、1（大於）
        this.musicTags = compareVersions(version, '0.3.37') >= 0;
        this.musicInfos = compareVersions(version, '0.3.38') >= 0;
        this.musicScrape = compareVersions(version, '0.3.56') >= 0;
        this.playlist = compareVersions(version, '0.3.59') >= 0;
        this.renamePlaylist = compareVersions(version, '0.3.65') >= 0;
        this.playText = compareVersions(version, '0.3.72') >= 0;
        this.playApi = compareVersions(version, '0.3.50') >= 0;
        this.schedule = compareVersions(version, '0.3.38') >= 0;
        this.scheduleHolidays = compareVersions(version, '0.3.81') >= 0;
      },
      {
        fireImmediately: true, // 立即執行一次
      },
    );
  }

  // ==========================================================================
  // 設定方法
  // ==========================================================================

  /**
   * 設定首頁裝置列表顯示
   *
   * @param value - 是否顯示
   */
  setHomeDevices(value: boolean) {
    this.homeDevices = value;
  }

  /**
   * 設定進階歌詞功能
   *
   * @param value - 是否啟用
   */
  setAdvanceLyric(value: boolean) {
    this.advanceLyric = value;
  }

  /**
   * 設定背景播放功能
   *
   * 切換時會停止當前播放的音訊上下文
   *
   * @param value - 是否啟用
   */
  setBgAudio(value: boolean) {
    this.bgAudio = value;
    // 停止當前音訊，下次播放時會使用新的音訊管理器
    this.store.hostPlayer.audioContext?.stop();
  }

  /**
   * 設定廣告顯示
   *
   * @param value - 是否顯示
   */
  setAd(value: boolean) {
    this.ad = value;
  }
}
