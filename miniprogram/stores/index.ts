/**
 * @file stores/index.ts
 * @description 全域狀態管理中心 - 使用 MobX 實現響應式狀態管理
 *
 * 此檔案定義了整個應用程式的核心狀態管理類別 Store，
 * 負責管理播放狀態、裝置資訊、音樂資訊等全域資料。
 * 同時整合了多個功能模組，如收藏、歌詞、播放清單等。
 */

import { reaction, makeAutoObservable } from 'mobx-miniprogram';
import { getImageColor, removeProtocol, request } from '../utils';
import { Device, PlayOrderType, ServerConfig } from '../types';
import { HostPlayerModule } from './modules/host';
import { XiaomusicPlayerModule } from './modules/xiaomusic';
import { FavoriteModule } from './modules/favorite';
import { LyricModule } from './modules/lyric';
import { FeatureModule } from './modules/feature';
import { PlaylistModule } from './modules/playlist';
import { InfoModule } from './modules/info';

// 取得設備平台資訊（windows、mac、ios、android、ohos 等）
const { platform } = wx.getDeviceInfo();

// ============================================================================
// 全域常數定義
// ============================================================================

/** 應用程式標語 - 顯示於分享卡片等位置 */
export const SLOGAN = '無限聽歌，解放小愛音箱';

/** 分享封面圖片 URL - 用於微信分享卡片的預設封面 */
export const SHARE_COVER =
  'https://assets-1251785959.cos.ap-beijing.myqcloud.com/xiaoplayer/cover.png';

/** 預設專輯封面圖片路徑 - 當歌曲無封面時使用 */
export const DEFAULT_COVER = '/assets/icon/changpian.svg';

/** 預設主題色 - 當無法從專輯封面提取顏色時使用 */
export const DEFAULT_PRIMARY_COLOR = '#7e7a91';

// ============================================================================
// 介面定義
// ============================================================================

/**
 * 音樂播放器介面
 * 定義所有播放器模組（本機播放、小愛音箱）必須實現的方法
 *
 * @interface MusicPlayer
 * @property {number} speed - 播放速度倍率（0.5 ~ 2.0）
 * @property {number} volume - 音量值（0 ~ 100）
 */
export interface MusicPlayer {
  /** 播放速度倍率 */
  speed: number;

  /** 音量值（0-100） */
  volume: number;

  /**
   * 設定播放速度
   * @param speed - 速度倍率（0.5、1.0、1.5、2.0）
   */
  setSpeed: (speed: number) => void;

  /**
   * 設定定時關閉
   * @param minute - 分鐘數，到達時間後自動暫停播放
   */
  setStopAt: (minute: number) => void;

  /**
   * 設定音量
   * @param volume - 音量值（0-100）
   * @returns 設定結果的 Promise 或 void
   */
  setVolume: (volume: number) => Promise<any> | void;

  /**
   * 取得當前播放音樂的資訊
   * @returns 包含音樂 URL 的物件
   */
  getMusic: () => { url?: string };

  /**
   * 播放音樂
   * @param name - 歌曲名稱（可選，不傳則繼續播放當前歌曲）
   * @param album - 專輯/播放清單名稱（可選）
   */
  playMusic: (name?: string, album?: string) => Promise<void>;

  /**
   * 暫停音樂播放
   */
  pauseMusic(): Promise<void>;

  /**
   * 同步播放狀態
   * 從伺服器或本機音訊上下文同步當前播放狀態
   */
  syncMusic: () => Promise<void>;

  /**
   * 跳轉播放進度
   * @param time - 目標時間（秒）
   */
  seekMusic: (time: number) => Promise<void>;

  /**
   * 播放上一首歌曲
   */
  playPrevMusic(): Promise<void>;

  /**
   * 播放下一首歌曲
   */
  playNextMusic(): Promise<void>;

  /**
   * 處理歌曲播放結束事件
   * 根據播放模式決定是否循環或播放下一首
   */
  handleMusicEnd(): Promise<void>;
}

// ============================================================================
// Store 類別定義
// ============================================================================

/**
 * 全域狀態管理類別
 *
 * 使用 MobX 實現響應式狀態管理，集中管理：
 * - 播放狀態（播放中、暫停、載入中）
 * - 當前播放的音樂資訊（名稱、封面、歌詞等）
 * - 裝置管理（本機、小愛音箱設備列表）
 * - 使用者偏好設定（伺服器設定、主題色等）
 *
 * @class Store
 */
export class Store {
  // ==========================================================================
  // 裝置與播放狀態
  // ==========================================================================

  /**
   * 當前選中的裝置 ID
   * - 'host': 表示本機播放
   * - 其他值: 小愛音箱的設備 ID
   */
  did: string = wx.getStorageSync('did') || 'host';

  /**
   * 當前播放狀態
   * - 'paused': 暫停中
   * - 'loading': 載入中
   * - 'playing': 播放中
   */
  status: 'paused' | 'loading' | 'playing' = 'paused';

  // ==========================================================================
  // 主題與顏色
  // ==========================================================================

  /**
   * 主題色 - 從專輯封面動態提取
   * 用於播放器介面的背景漸層等視覺效果
   */
  primaryColor: string = DEFAULT_PRIMARY_COLOR;

  // ==========================================================================
  // 音樂資訊
  // ==========================================================================

  /** 當前播放的歌曲名稱 */
  musicName?: string;

  /** 當前播放的歌曲封面圖片 URL */
  musicCover?: string;

  /** 當前播放的專輯/播放清單名稱 */
  musicAlbum?: string;

  /**
   * 當前歌曲的歌詞陣列
   * 每個元素包含時間戳記（毫秒）和對應的歌詞文字
   */
  musicLyric: { time: number; lrc: string }[] = [];

  /**
   * 當前顯示的歌詞
   * - index: 當前歌詞在 musicLyric 陣列中的索引
   * - lrc: 當前歌詞文字
   */
  musicLyricCurrent: { index: number; lrc: string } = { index: 0, lrc: '' };

  /** 歌詞載入狀態標記 */
  musicLyricLoading = false;

  /** 當前播放音樂的 URL 地址 */
  musicUrl?: string;

  // ==========================================================================
  // 播放控制
  // ==========================================================================

  /** 歌曲總時長（秒） */
  duration = 0;

  /** 當前播放進度（秒） */
  currentTime = 0;

  /**
   * 播放順序模式
   * - All: 列表循環
   * - One: 單曲循環
   * - Rnd: 隨機播放
   */
  playOrder: PlayOrderType = PlayOrderType.All;

  /**
   * 播放進度更新計時器
   * 用於每 100ms 更新一次 currentTime
   */
  playTimer: number | null = null;

  // ==========================================================================
  // 應用程式狀態
  // ==========================================================================

  /** 是否顯示底部應用程式列（在播放器全螢幕時隱藏） */
  showAppBar = true;

  /** XiaoMusic 伺服器版本號 */
  version: null | string = wx.getStorageSync('serverVersion') || null;

  /** 可用的設備列表（包含本機和小愛音箱設備） */
  devices: Device[] = [];

  /**
   * 是否為桌面平台
   * PC 端使用 WebView，行動端使用 Skyline 渲染器
   * 鴻蒙系統(ohos) 特殊處理
   */
  isPC =
    platform !== 'ohos' &&
    (platform === 'windows' ||
      platform === 'mac' ||
      !wx.getSkylineInfoSync?.().isSupported);

  /** 伺服器連線設定（網域、帳號密碼等） */
  serverConfig: ServerConfig = wx.getStorageSync('serverConfig') || {};

  // ==========================================================================
  // 功能模組實例
  // ==========================================================================

  /** 音樂資訊緩存模組 */
  info: InfoModule;

  /** 歌詞處理模組 */
  lyric: LyricModule;

  /** 功能開關模組 */
  feature: FeatureModule;

  /** 收藏功能模組 */
  favorite: FavoriteModule;

  /** 播放清單模組 */
  playlist: PlaylistModule;

  /** 本機播放器模組 */
  hostPlayer: HostPlayerModule;

  /** 小愛音箱播放器模組 */
  xiaomusicPlayer: XiaomusicPlayerModule;

  /**
   * 專輯封面顏色緩存
   * key: 封面圖片 URL
   * value: 提取的主題色
   */
  colorsMap = new Map<string, string>();

  // ==========================================================================
  // 建構函式
  // ==========================================================================

  /**
   * 初始化 Store
   *
   * 1. 使用 makeAutoObservable 使所有屬性變為響應式
   * 2. 初始化各功能模組
   * 3. 設定響應式監聽器（reaction）
   */
  constructor() {
    // 使所有屬性成為可觀察的響應式資料
    makeAutoObservable(this);

    // 初始化各功能模組，並傳入 Store 實例以便模組間互相存取
    this.info = new InfoModule(this);
    this.lyric = new LyricModule(this);
    this.feature = new FeatureModule(this);
    this.favorite = new FavoriteModule(this);
    this.playlist = new PlaylistModule(this);
    this.hostPlayer = new HostPlayerModule(this);
    this.xiaomusicPlayer = new XiaomusicPlayerModule(this);

    // 監聽裝置 ID 變化，同步到本地儲存
    reaction(
      () => this.did,
      (val) => wx.setStorageSync('did', val),
    );

    // 監聽封面變化，自動更新主題色
    reaction(
      () => this.musicCover,
      () => this.updateColor(),
    );

    // 監聽歌曲名稱變化，同步更新裝置列表中的當前播放資訊
    reaction(
      () => this.musicName,
      () => {
        // 本機播放時不需要同步到設備列表
        if (this.deviceIndex === -1) return;
        const newDevices = [...this.devices];
        newDevices[this.deviceIndex].cur_music = this.musicName;
        this.devices = newDevices;
      },
    );
  }

  // ==========================================================================
  // 計算屬性（Getters）
  // ==========================================================================

  /**
   * 判斷當前播放的是否為 M3U8 串流格式
   * M3U8 通常用於直播廣播電台，需要特殊處理
   */
  get isM3U8() {
    return this.musicUrl?.split('?')[0].endsWith('m3u8');
  }

  /**
   * 取得當前使用的播放器模組
   * 根據 did 自動切換本機播放器或小愛音箱播放器
   */
  get player() {
    return this.did === 'host' ? this.hostPlayer : this.xiaomusicPlayer;
  }

  /**
   * 取得當前播放速度（代理到當前播放器）
   */
  get speed() {
    return this.player.speed;
  }

  /**
   * 取得當前音量（代理到當前播放器）
   */
  get volume() {
    return this.player.volume;
  }

  /**
   * 判斷當前歌曲是否已收藏
   */
  get isFavorite() {
    return this.musicName && this.favorite.isFavorite(this.musicName);
  }

  /**
   * 取得當前裝置在 devices 陣列中的索引
   * 找不到時返回 -1
   */
  get deviceIndex() {
    return this.devices.findIndex((item) => item.did === this.did);
  }

  /**
   * 取得當前裝置的詳細資訊
   * 找不到時返回本機預設資訊
   */
  get currentDevice() {
    return this.devices[this.deviceIndex] || { name: '本機', cur_music: '' };
  }

  // ==========================================================================
  // 公用方法
  // ==========================================================================

  /**
   * 批次更新 Store 狀態
   * 使用 Object.assign 合併多個屬性更新
   *
   * @param values - 要更新的鍵值對物件
   */
  setData = (values: any) => {
    Object.assign(this, values);
  };

  /**
   * 更新伺服器連線設定
   * 儲存到本地並重新初始化伺服器連線
   *
   * @param config - 新的伺服器設定
   */
  updateServerConfig = async (config: ServerConfig) => {
    this.serverConfig = config;
    wx.setStorageSync('serverConfig', config);
    await store.initServer();
  };

  /**
   * 從專輯封面提取主題色並更新
   *
   * 使用顏色緩存避免重複計算
   * 當封面 URL 為空時使用預設顏色
   */
  async updateColor() {
    const image = this.musicCover;
    // 先檢查緩存中是否已有該封面的顏色
    const cachedColor = image && this.colorsMap.get(image);
    if (cachedColor || !image) {
      this.primaryColor = cachedColor || DEFAULT_PRIMARY_COLOR;
      return;
    }
    // 呼叫工具函式提取圖片主色調
    const color = await getImageColor(image);
    // 緩存顏色以供下次使用
    this.colorsMap.set(image, color);
    this.primaryColor = color;
  }

  /**
   * 初始化伺服器連線
   *
   * 主要功能：
   * 1. 呼叫 /getsetting API 取得設備列表
   * 2. 處理 401 驗證失敗錯誤
   * 3. 取得伺服器版本號
   * 4. 顯示無可用裝置提示
   */
  initServer = async () => {
    try {
      // 呼叫 XiaoMusic API 取得設定資訊和設備列表
      const res = await request<{
        detail?: string;
        devices: Record<string, Device>;
      }>({
        url: '/getsetting',
      });
      console.info('@@@ settings', res.data);

      // 非 200 狀態碼處理
      if (res.statusCode !== 200) {
        if (res.statusCode === 401) {
          throw new Error('Request failed with status code 401');
        }
        return;
      }

      // 從本地緩存讀取本機播放資訊
      const cachedHost = wx.getStorageSync('hostMusicInfo') || {};

      // 建構本機設備資訊（始終作為第一個選項）
      const host: Device = {
        name: '本機',
        did: 'host',
        hardware: '本機',
        cur_music: this.did === 'host' ? store.musicName : cachedHost.name,
        cur_playlist: this.did === 'host' ? store.musicAlbum : cachedHost.album,
      };

      // 合併本機和遠端設備列表
      const devices = [host].concat(Object.values(res.data.devices || {}));

      // 如果當前選中的是遠端設備，同步其播放順序設定
      if (this.did !== 'host') {
        const playOrder = res.data.devices?.[this.did]?.play_type;
        this.setData({ playOrder: playOrder ?? PlayOrderType.All });
      }

      this.setData({ devices });

      // 當沒有可用的遠端設備時，顯示提示對話框
      if (devices.length <= 1 && !wx.getStorageSync('disableDeviceTip')) {
        wx.showModal({
          title: '無可用裝置',
          content: '未發現可用裝置，僅可使用本機播放',
          cancelText: '不再提醒',
          confirmText: '前往設定',
          success(res) {
            if (res.confirm) {
              // 跳轉到更多設定頁面
              wx.navigateTo({
                url: '/pages/setting/more',
              });
            } else if (res.cancel) {
              // 記住使用者選擇，不再提醒
              wx.setStorageSync('disableDeviceTip', true);
            }
          },
        });
      }

      // 取得 XiaoMusic 伺服器版本號
      const { data } = await request<{
        version: string;
      }>({
        url: '/getversion',
      });

      if (!data.version) {
        return;
      }

      // 更新並緩存版本號
      this.setData({
        version: data.version,
      });
      wx.setStorageSync('serverVersion', data.version);
    } catch (err: any) {
      // 處理 401 驗證失敗
      if (err.message?.includes(401)) {
        wx.showModal({
          title: '驗證失敗',
          content: '請確認帳號密碼是否設定正確',
          success: (res) => {
            if (!res.confirm) return;
            // 跳轉到設定頁面修改帳號密碼
            wx.navigateTo({
              url: '/pages/setting/index',
            });
          },
        });
      }
      console.error(err);
    }
  };

  /**
   * 取得資源的完整 URL
   *
   * 處理內外網域名轉換：
   * 當使用公網域名時，將私網域名替換為公網域名
   *
   * @param url - 原始 URL（可能是內網地址）
   * @returns 處理後的完整 URL
   */
  getResourceUrl(url?: string) {
    if (!url) return '';
    const { domain, publicDomain = '', privateDomain } = this.serverConfig;
    // 提取協定（http 或 https）
    const protocol = publicDomain.match(/(.*):\/\//)?.[1] || 'http';
    // 如果當前使用公網域名且設定了私網域名，則進行域名替換
    return domain === publicDomain && privateDomain
      ? `${protocol}://${removeProtocol(url).replace(
          removeProtocol(privateDomain),
          removeProtocol(publicDomain),
        )}`
      : url;
  }

  /**
   * 向小愛音箱發送指令
   *
   * @param cmd - 指令字串（如：播放歌曲、下一首、暫停等）
   * @param did - 目標設備 ID，預設為當前選中的設備
   * @returns 請求 Promise，本機播放時返回 undefined
   */
  sendCommand = (cmd: String, did: string | null = this.did) => {
    // 本機播放不需要發送遠端指令
    if (did === 'host') return;
    return request({
      url: '/cmd',
      method: 'POST',
      data: {
        cmd,
        did,
      },
    });
  };

  /**
   * 更新當前播放時間
   *
   * 使用 setTimeout 實現每 100ms 遞增更新
   * 根據播放速度調整時間增量
   * 當播放結束時呼叫 handleMusicEnd 處理
   */
  updateCurrentTime = () => {
    // 清除之前的計時器
    if (this.playTimer) clearTimeout(this.playTimer);
    // 非播放狀態不需要更新
    if (this.status !== 'playing') return;
    // 檢查是否播放結束
    if (this.duration && this.currentTime >= this.duration) {
      this.player.handleMusicEnd();
      return;
    }
    // 根據播放速度計算時間增量（100ms * speed）
    this.setData({
      currentTime: this.currentTime + 0.1 * this.speed,
    });
    // 設定下一次更新
    this.playTimer = setTimeout(() => this.updateCurrentTime(), 100);
  };
}

// ============================================================================
// 匯出單例實例
// ============================================================================

/**
 * 全域 Store 單例
 * 應用程式中所有元件共享此實例
 */
export const store = new Store();
