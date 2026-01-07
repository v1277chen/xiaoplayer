/**
 * @file stores/modules/host.ts
 * @description 本機播放器模組 - 使用微信小程式音訊 API 實現本地播放
 *
 * 此模組負責在使用者選擇「本機」作為播放裝置時，
 * 使用 InnerAudioContext 或 BackgroundAudioManager 進行音樂播放。
 * 支援背景播放、播放清單管理、進度控制等功能。
 */

import { makeAutoObservable, observable, reaction } from 'mobx-miniprogram';
import { DEFAULT_PRIMARY_COLOR, MusicPlayer, Store } from '..';
import { getGlobalData, request } from '@/miniprogram/utils';
import { PlayOrderType } from '@/miniprogram/types';

/**
 * 本機播放器模組類別
 *
 * 實現 MusicPlayer 介面，提供完整的本地音樂播放功能：
 * - 使用 InnerAudioContext 進行前台播放
 * - 使用 BackgroundAudioManager 進行背景播放
 * - 支援播放清單管理和播放順序控制
 * - 支援定時關閉功能
 *
 * @class HostPlayerModule
 * @implements {MusicPlayer}
 */
export class HostPlayerModule implements MusicPlayer {
  /** 主 Store 實例的參照 */
  store: Store;

  /**
   * 定時關閉的目標時間戳記
   * 為 0 時表示未設定定時關閉
   */
  stopAt: number = 0;

  /** 播放速度倍率（0.5 ~ 2.0） */
  speed = 1;

  /**
   * 音量值（0 ~ 100）
   * 從本地儲存讀取，預設為 80
   */
  volume = wx.getStorageSync('hostVolume') || 80;

  /**
   * 當前播放清單的歌曲名稱陣列
   * 用於上一首/下一首切換
   */
  list: string[] = [];

  /**
   * 背景音訊管理器實例
   * 僅在啟用背景播放功能時使用
   * 使用 observable.ref 標記為參照型別，避免深度觀察
   */
  bgAudioContext?: WechatMiniprogram.BackgroundAudioManager;

  /**
   * 內部音訊上下文實例
   * 前台播放時使用
   * 使用 observable.ref 標記為參照型別，避免深度觀察
   */
  innerAudioContext?: WechatMiniprogram.InnerAudioContext;

  /**
   * 建構函式
   *
   * @param store - 主 Store 實例
   */
  constructor(store: Store) {
    this.store = store;

    // 使屬性成為響應式，但音訊上下文使用 ref 型別
    makeAutoObservable(this, {
      bgAudioContext: observable.ref,
      innerAudioContext: observable.ref,
    });

    // 監聽音量變化，同步到本地儲存
    reaction(
      () => this.volume,
      (val) => wx.setStorageSync('hostVolume', val),
    );

    // 監聽裝置切換，當切換到本機時同步播放狀態
    reaction(
      () => this.store.did,
      (did) => {
        if (did === 'host') this.syncMusic();
      },
    );

    // 監聽音樂資訊變化，緩存到本地儲存
    // 使用 delay: 300 進行防抖，避免頻繁寫入
    reaction(
      () => ({
        url: this.store.musicUrl,
        name: this.store.musicName,
        album: this.store.musicAlbum,
        cover: this.store.musicCover,
        color: this.store.primaryColor,
        lyric: this.store.musicLyric,
        order: this.store.playOrder,
      }),
      (val) => {
        if (this.store.did !== 'host') return;
        wx.setStorageSync('hostMusicInfo', val);
      },
      {
        delay: 300,
      },
    );
  }

  /**
   * 取得當前使用的音訊上下文
   *
   * 根據是否啟用背景播放功能，返回對應的音訊管理器
   *
   * @returns 背景音訊管理器或內部音訊上下文
   */
  get audioContext() {
    return this.store.feature.bgAudio
      ? this.bgAudioContext
      : this.innerAudioContext;
  }

  /**
   * 同步播放狀態
   *
   * 從本地緩存和音訊上下文中恢復播放狀態，
   * 用於切換到本機播放時或頁面恢復時。
   */
  async syncMusic() {
    // 非本機播放時不執行
    if (this.store.did !== 'host') {
      return;
    }

    const audioContext = this.audioContext;
    // 從本地緩存讀取之前的播放資訊
    const musicInfo = wx.getStorageSync('hostMusicInfo') || {};

    // 恢復音樂資訊和播放狀態
    this.store.setData({
      musicUrl: musicInfo.url,
      musicName: musicInfo.name || '',
      musicAlbum: musicInfo.album || '',
      musicCover: musicInfo.cover,
      primaryColor: musicInfo.color || DEFAULT_PRIMARY_COLOR,
      musicLyric: musicInfo.lyric || [],
      playOrder: musicInfo.playOrder || PlayOrderType.All,
      // 如果有音訊上下文，同步其播放狀態
      ...(audioContext && {
        status: audioContext.paused ? 'paused' : 'playing',
        duration: audioContext.duration,
        currentTime: audioContext.currentTime,
      }),
    });

    // 開始更新播放時間
    this.store.updateCurrentTime();
  }

  /**
   * 設定當前播放清單
   *
   * @param name - 播放清單名稱
   */
  setList(name: string) {
    // 從全域資料取得音樂清單
    const musiclist = getGlobalData('musiclist');
    const list = musiclist[name] || [];

    // 根據播放順序模式處理清單
    // 隨機播放時打亂順序
    this.list =
      this.store.playOrder === PlayOrderType.Rnd
        ? list.sort(() => Math.random() - 0.5)
        : list;

    // 緩存當前播放清單名稱
    wx.setStorageSync('musicList', name);
  }

  /**
   * 取得當前播放音樂的資訊
   *
   * @returns 包含音樂 URL 的物件
   */
  getMusic() {
    return {
      url: this.audioContext?.src,
    };
  }

  /**
   * 播放音樂
   *
   * 主要流程：
   * 1. 若無參數且有音訊上下文，繼續播放當前歌曲
   * 2. 否則銷毀舊的音訊上下文，取得新歌曲 URL
   * 3. 根據是否啟用背景播放，建立對應的音訊管理器
   * 4. 設定音訊事件監聽器
   *
   * @param name - 歌曲名稱（可選）
   * @param album - 專輯/播放清單名稱（可選）
   * @param src - 直接指定的音樂 URL（可選，用於分享連結播放）
   */
  playMusic = async (name?: string, album?: string, src?: string) => {
    const musicName = name || this.store.musicName;
    const musicAlbum = album || this.store.musicAlbum;

    // 設定載入狀態
    this.store.setData({
      status: 'loading',
      currentTime: 0,
      musicUrl: undefined,
    });

    // 無名稱且已有音訊上下文時，繼續播放當前歌曲
    if (!name && this.audioContext?.src) {
      this.store.setData({
        musicName,
        musicAlbum,
        status: 'playing',
        currentTime: this.audioContext.currentTime,
      });
      this.audioContext.play();
      this.store.updateCurrentTime();
      return;
    }

    // 銷毀舊的內部音訊上下文
    this.innerAudioContext?.destroy();

    /**
     * 取得音樂播放 URL
     *
     * @returns 音樂檔案的 URL
     */
    const getMusicUrl = async () => {
      // 如果直接傳入 URL，直接使用
      if (src) return src;

      // 否則呼叫 API 取得音樂資訊
      const res = await request<{
        url: string;
      }>({
        url: `/musicinfo?name=${musicName}`,
      });

      // 處理內外網域名轉換
      return this.store.getResourceUrl(res.data.url || '');
    };

    const musicUrl = await getMusicUrl();

    // 驗證 URL 格式是否正確
    if (!musicUrl.replace(/\?.*$/, '').match(/\/music\/(.*)/)?.[1]) {
      wx.showToast({
        title: '播放地址取得失敗',
        icon: 'none',
      });
      this.pauseMusic();
      return;
    }

    // 更新 Store 中的音樂資訊
    this.store.setData({
      musicName,
      musicAlbum,
      musicUrl,
    });

    // 設定播放清單
    if (musicAlbum) this.setList(musicAlbum);

    // M3U8 格式需要特殊處理（用於廣播電台）
    if (this.store.isM3U8) {
      return;
    }

    // 顯示載入提示
    wx.showLoading({
      title: '載入中',
    });

    // ========================================================================
    // 背景播放模式
    // ========================================================================
    if (this.store.feature.bgAudio) {
      this.store.setData({ status: 'loading' });

      // 先取得歌詞和封面資訊
      await this.store.lyric.fetchMusicTag();

      // 建立背景音訊管理器
      const bgAudioContext = wx.getBackgroundAudioManager();
      bgAudioContext.audioType = 'music';
      bgAudioContext.title = this.store.musicName!;
      bgAudioContext.singer = this.store.musicAlbum!;
      bgAudioContext.coverImgUrl = this.store.musicCover!;
      bgAudioContext.playbackRate = this.speed;
      bgAudioContext.src = musicUrl;
      bgAudioContext.play();

      // 設定系統媒體控制按鈕回呼
      bgAudioContext.onPrev(() => {
        this.playPrevMusic();
      });
      bgAudioContext.onNext(() => {
        this.playNextMusic();
      });

      // 處理播放錯誤
      bgAudioContext.onError(() => {
        this.store.setData({ status: 'paused' });
        wx.showModal({
          title: '播放失敗，是否關閉後台播放後重試',
          success: (res) => {
            if (!res.confirm) return;
            // 關閉背景播放功能並重試
            this.store.feature.setBgAudio(false);
            this.playMusic(name, album, src);
          },
        });
      });

      // 加入通用事件監聽器
      this.addCommonListener(bgAudioContext);
      this.bgAudioContext = bgAudioContext;
      return;
    }

    // ========================================================================
    // 前台播放模式
    // ========================================================================
    // 非同步取得歌詞資訊
    this.store.lyric.fetchMusicTag();

    // 建立內部音訊上下文
    const innerAudioContext = wx.createInnerAudioContext();
    innerAudioContext.volume = this.volume / 100;
    innerAudioContext.playbackRate = this.speed;
    innerAudioContext.src = musicUrl;
    innerAudioContext.play();

    // 處理播放錯誤
    innerAudioContext.onError((err) => {
      this.store.setData({ status: 'paused' });
      wx.showToast({
        title: err.errMsg || '載入失敗',
        icon: 'none',
      });
    });

    // 加入通用事件監聽器
    this.addCommonListener(innerAudioContext);
    this.innerAudioContext = innerAudioContext;
  };

  /**
   * 為音訊上下文加入通用事件監聽器
   *
   * 處理 canplay、play、pause、stop、timeupdate、ended 等事件
   *
   * @param context - 背景音訊管理器或內部音訊上下文
   */
  addCommonListener(
    context:
      | WechatMiniprogram.BackgroundAudioManager
      | WechatMiniprogram.InnerAudioContext,
  ) {
    // 音訊可播放時隱藏載入提示
    context.onCanplay(() => {
      wx.hideLoading();
    });

    // 開始播放事件
    context.onPlay(() => {
      if (this.store.did !== 'host') return;
      if (this.store.status === 'playing') return;
      wx.hideLoading();
      this.store.setData({
        status: 'playing',
        duration: context.duration,
        currentTime: context.currentTime,
      });
      this.store.updateCurrentTime();
    });

    // 暫停事件
    context.onPause(() => {
      if (this.store.did !== 'host') return;
      this.store.setData({ status: 'paused' });
      if (this.store.playTimer) {
        clearTimeout(this.store.playTimer);
      }
    });

    // 停止事件
    context.onStop(() => {
      if (this.store.did !== 'host') return;
      this.store.setData({ status: 'paused' });
      if (this.store.playTimer) {
        clearTimeout(this.store.playTimer);
      }
    });

    // 時間更新事件 - 用於同步時長
    context.onTimeUpdate(() => {
      const duration = context.duration;
      // 僅在時長變化時更新（避免頻繁觸發）
      if (duration !== this.store.duration) {
        this.store.setData({
          duration,
          currentTime: context.currentTime,
        });
        this.store.updateCurrentTime();
      }
    });

    // 播放結束事件
    context.onEnded(() => this.handleMusicEnd());
  }

  /**
   * 處理歌曲播放結束
   *
   * 根據播放模式和定時關閉設定決定下一步動作：
   * - 定時關閉已到達：停止播放
   * - 單曲循環：重新播放當前歌曲
   * - 其他模式：播放下一首
   */
  handleMusicEnd = async () => {
    // 檢查定時關閉
    if (this.stopAt && this.stopAt < Date.now()) {
      this.stopAt = 0;
      return;
    }

    // 根據播放模式處理
    if (this.store.playOrder === PlayOrderType.One) {
      // 單曲循環：重新播放
      this.playMusic();
    } else {
      // 其他模式：播放下一首
      this.playNextMusic();
    }
  };

  /**
   * 播放上一首歌曲
   *
   * 根據播放清單找到當前歌曲位置，播放前一首
   * 若在清單開頭則循環到最後一首
   */
  playPrevMusic = async () => {
    // 檢查是否有播放清單
    if (!this.list.length) {
      wx.showToast({
        title: '暫無播放中的清單',
        icon: 'none',
      });
      return;
    }

    // 清單只有一首歌時，重新載入清單
    if (this.list.length === 1) {
      this.setList(this.store.musicAlbum || '所有歌曲');
    }

    if (!this.store.musicName) return;

    // 找到當前歌曲在清單中的位置
    const index = this.list.indexOf(this.store.musicName);
    if (index === -1) {
      // 找不到時播放第一首
      this.playMusic(this.list[0]);
      return;
    }

    // 計算上一首索引（循環處理）
    const preIndex = index ? index - 1 : this.list.length - 1;
    this.playMusic(this.list[preIndex]);
  };

  /**
   * 播放下一首歌曲
   *
   * 根據播放清單找到當前歌曲位置，播放下一首
   * 若在清單末尾則循環到第一首
   */
  playNextMusic = async () => {
    // 檢查是否有播放清單
    if (!this.list.length) {
      wx.showToast({
        title: '暂无播放中的列表',
        icon: 'none',
      });
      return;
    }

    // 清單只有一首歌時，重新載入清單
    if (this.list.length === 1) {
      this.setList(this.store.musicAlbum || '所有歌曲');
    }

    if (!this.store.musicName) return;

    // 找到當前歌曲在清單中的位置
    const index = this.list.indexOf(this.store.musicName);
    if (index === -1) {
      // 找不到時播放第一首
      this.playMusic(this.list[0]);
      return;
    }

    // 計算下一首索引（循環處理）
    const nextIndex = index === this.list.length - 1 ? 0 : index + 1;
    this.playMusic(this.list[nextIndex]);
  };

  /**
   * 暫停音樂播放
   */
  pauseMusic = async () => {
    this.audioContext?.pause();
    this.store.setData({ status: 'paused' });
  };

  /**
   * 跳轉播放進度
   *
   * @param time - 目標時間（秒）
   */
  seekMusic = async (time: number) => {
    this.audioContext?.seek(time);
    this.store.setData({
      currentTime: time,
    });
    // 同步歌詞到對應位置
    this.store.lyric.syncLyric(time);
  };

  /**
   * 設定音量
   *
   * @param volume - 音量值（0-100）
   */
  setVolume = (volume: number) => {
    this.volume = volume;
    // InnerAudioContext 的音量範圍是 0-1
    if (this.innerAudioContext) {
      this.innerAudioContext.volume = volume / 100;
    }
  };

  /**
   * 設定播放速度
   *
   * @param speed - 速度倍率（0.5、1.0、1.5、2.0）
   */
  setSpeed = (speed: number) => {
    this.speed = speed;
    if (this.audioContext) {
      this.audioContext.playbackRate = speed;
    }
  };

  /**
   * 設定定時關閉
   *
   * @param minute - 分鐘數，到達時間後自動停止播放
   */
  setStopAt = (minute: number) => {
    // 計算目標時間戳記
    this.stopAt = Date.now() + minute * 60 * 1000;
  };
}
