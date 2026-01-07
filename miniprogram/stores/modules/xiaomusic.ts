/**
 * @file stores/modules/xiaomusic.ts
 * @description 小愛音箱播放器模組 - 透過 XiaoMusic API 控制遠端設備播放
 *
 * 此模組負責當使用者選擇小愛音箱設備時，
 * 透過 HTTP API 向 XiaoMusic 服務發送指令，
 * 實現遠端控制小愛音箱播放音樂的功能。
 */

import { makeAutoObservable, reaction, runInAction } from 'mobx-miniprogram';
import { DEFAULT_PRIMARY_COLOR, MusicPlayer, Store } from '..';
import { request, sleep } from '@/miniprogram/utils';

/**
 * 小愛音箱播放器模組類別
 *
 * 實現 MusicPlayer 介面，提供遠端控制小愛音箱的功能：
 * - 透過 API 發送播放/暫停/切歌指令
 * - 定期同步設備播放狀態
 * - 控制設備音量
 * - 設定定時關閉
 *
 * @class XiaomusicPlayerModule
 * @implements {MusicPlayer}
 */
export class XiaomusicPlayerModule implements MusicPlayer {
  /** 主 Store 實例的參照 */
  store: Store;

  /**
   * 播放速度倍率
   * 注意：小愛音箱不支援倍速播放，此屬性僅為介面相容
   */
  speed = 1;

  /** 設備音量（0-100） */
  volume = 20;

  /**
   * 狀態同步定時器 ID
   * 每 10 秒自動同步一次設備播放狀態
   */
  syncTimer: number | null = null;

  /**
   * 防抖定時器 ID
   * 防止頻繁發送同步請求
   */
  deboTimer: number | null = null;

  /**
   * 建構函式
   *
   * 初始化模組並設定響應式監聽器
   *
   * @param store - 主 Store 實例
   */
  constructor(store: Store) {
    makeAutoObservable(this);

    this.store = store;

    // 監聽歌曲名稱變化，取得歌詞和封面
    reaction(
      () => store.musicName,
      (name) => {
        // 本機播放時不處理
        if (store.did === 'host') return;
        // 清除進度更新計時器
        if (store.playTimer) clearTimeout(store.playTimer);
        if (name) {
          // 有歌曲時取得音樂標籤資訊（封面、歌詞等）
          store.lyric.fetchMusicTag();
        } else {
          // 無歌曲時清除封面
          store.setData({ musicCover: null });
        }
      },
    );

    // 監聽設備切換和伺服器版本變化
    // 切換到小愛音箱時啟動狀態同步
    reaction(
      () => ({
        did: this.store.did,
        version: this.store.version,
      }),
      ({ did }) => {
        // 清除舊的同步定時器
        if (this.syncTimer) clearInterval(this.syncTimer);
        // 本機播放時不需要同步
        if (did === 'host') return;
        // 立即同步一次狀態和音量
        this.syncMusic();
        this.syncVolume();
        // 設定每 10 秒同步一次
        this.syncTimer = setInterval(() => this.syncMusic(), 10 * 1000);
      },
      {
        fireImmediately: true, // 立即執行一次
      },
    );

    // 監聯音樂資訊變化，緩存到本地
    // 使用 delay: 300 進行防抖
    reaction(
      () => ({
        name: this.store.musicName,
        album: this.store.musicAlbum,
        cover: this.store.musicCover,
        color: this.store.primaryColor,
        lyric: this.store.musicLyric,
      }),
      (val) => {
        if (this.store.did === 'host') return;
        wx.setStorageSync('xiaoMusicInfo', val);
      },
      {
        delay: 300,
      },
    );
  }

  /**
   * 取得當前播放音樂的資訊
   *
   * 小愛音箱模式下無法直接取得音樂 URL
   *
   * @returns 空物件
   */
  getMusic() {
    return {};
  }

  /**
   * 播放音樂
   *
   * 透過 XiaoMusic API 控制小愛音箱播放指定歌曲
   * 支援兩種播放模式：
   * 1. 播放清單中的歌曲
   * 2. 直接搜尋並播放歌曲
   *
   * @param name - 歌曲名稱（可選）
   * @param album - 專輯/播放清單名稱（可選）
   * @param src - 直接播放的 URL（可選，用於播放網路音訊）
   */
  playMusic = async (name?: string, album?: string, src?: string) => {
    const { playApi } = this.store.feature;

    /**
     * 播放清單中的歌曲
     *
     * @param listname - 清單名稱
     * @param musicname - 歌曲名稱（可選）
     */
    const handlePlayList = async (listname: string, musicname?: string) => {
      if (playApi) {
        // 使用新版 API
        await request({
          url: '/playmusiclist',
          method: 'POST',
          data: {
            did: this.store.did,
            listname,
            musicname,
          },
        });
      } else {
        // 使用指令模式（舊版相容）
        await this.store.sendCommand(`播放清單${listname}|${musicname}`);
      }
    };

    /**
     * 直接播放歌曲
     *
     * @param musicname - 歌曲名稱（可選）
     */
    const handlePlay = async (musicname?: string) => {
      if (playApi) {
        // 使用新版 API
        await request({
          url: '/playmusic',
          method: 'POST',
          data: {
            did: this.store.did,
            musicname,
            searchkey: musicname,
          },
        });
      } else {
        // 使用指令模式
        const cmd = `播放歌曲${musicname ? `|${musicname}` : ''}`;
        await this.store.sendCommand(cmd);
      }
    };

    // 根據參數決定播放方式
    if (src) {
      // 直接播放 URL
      await request({
        url: `/playurl?url=${encodeURIComponent(src)}&did=${this.store.did}`,
      });
    } else {
      // 播放本地歌曲
      const list = album ?? this.store.musicAlbum;
      await (list ? handlePlayList(list, name) : handlePlay(name));
    }

    // 更新專輯資訊
    if (album) this.store.setData({ musicAlbum: album });

    // 同步播放狀態
    this.syncMusic();
  };

  /**
   * 處理歌曲播放結束
   *
   * 重新同步播放狀態以取得新歌曲資訊
   */
  handleMusicEnd = async () => {
    await this.syncMusic();
  };

  /**
   * 播放上一首歌曲
   *
   * 發送「上一首」指令並同步狀態
   */
  playPrevMusic = async () => {
    // 設定載入狀態
    this.store.setData({
      status: 'loading',
      currentTime: 0,
      musicLyric: [],
      musicLyricLoading: true,
    });

    // 發送指令
    await this.store.sendCommand('上一首');

    // 等待設備切換歌曲
    await sleep(1000);

    // 同步新狀態
    this.syncMusic();
  };

  /**
   * 播放下一首歌曲
   *
   * 發送「下一首」指令並同步狀態
   */
  playNextMusic = async () => {
    // 設定載入狀態
    this.store.setData({
      status: 'loading',
      currentTime: 0,
      musicLyric: [],
      musicLyricLoading: true,
    });

    // 發送指令
    await this.store.sendCommand('下一首');

    // 等待設備切換歌曲
    await sleep(1000);

    // 同步新狀態
    this.syncMusic();
  };

  /**
   * 暫停音樂播放
   *
   * 發送「關機」指令讓小愛音箱停止播放
   */
  pauseMusic = async () => {
    await this.store.sendCommand('關機');
    this.syncMusic();
  };

  /**
   * 跳轉播放進度
   *
   * 注意：小愛音箱不支援進度跳轉，此方法為空實作
   */
  seekMusic = async () => {};

  /**
   * 同步播放狀態
   *
   * 從 XiaoMusic API 取得設備當前的播放狀態，包括：
   * - 當前播放的歌曲名稱
   * - 當前播放清單
   * - 播放/暫停狀態
   * - 播放進度和時長
   */
  syncMusic = async () => {
    // 若無歌曲名稱，先從緩存恢復
    if (!this.store.musicName) {
      const musicInfo = wx.getStorageSync('xiaoMusicInfo') || {};
      this.store.setData({
        musicName: musicInfo.name || '',
        musicAlbum: musicInfo.album || '',
        musicCover: musicInfo.cover,
        primaryColor: musicInfo.color || DEFAULT_PRIMARY_COLOR,
        musicLyric: musicInfo.lyric || [],
      });
    }

    // 使用防抖避免頻繁請求
    if (this.deboTimer) clearTimeout(this.deboTimer);
    this.deboTimer = setTimeout(async () => {
      // 呼叫 API 取得播放狀態
      const res = await request<{
        cur_music: string; // 當前歌曲名稱
        cur_playlist?: string; // 當前播放清單
        is_playing: boolean; // 是否正在播放
        offset: number; // 當前播放位置（秒）
        duration: number; // 歌曲總時長（秒）
      }>({
        url: `/playingmusic?did=${this.store.did}`,
      });

      const { cur_music, cur_playlist, is_playing, offset, duration } =
        res.data;

      // 已切換回本機，不處理
      if (this.store.did === 'host') {
        return;
      }

      // 時長相同表示同一首歌，只更新播放狀態
      if (duration === this.store.duration) {
        this.store.setData({
          status: is_playing ? 'playing' : 'paused',
        });
        return;
      }

      // 更新完整的播放資訊
      this.store.setData(
        is_playing
          ? {
              musicName: cur_music,
              musicAlbum: cur_playlist,
              status: 'playing',
              currentTime: offset > 0 && offset < duration ? offset : 0,
              duration: duration > 0 ? duration : 0,
            }
          : {
              musicName: cur_music,
              musicAlbum: cur_playlist,
              status: 'paused',
            },
      );

      // 啟動進度更新
      this.store.updateCurrentTime();
    }, 100);
  };

  /**
   * 同步設備音量
   *
   * 從 API 取得設備當前音量
   * 使用 runInAction 確保在 MobX action 中更新狀態
   */
  private syncVolume = async () => {
    const res = await request<{
      volume: number;
    }>({
      url: `/getvolume?did=${this.store.did}`,
    });

    runInAction(() => {
      this.volume = res.data.volume;
    });
  };

  /**
   * 設定設備音量
   *
   * @param volume - 音量值（0-100）
   * @returns 請求 Promise
   */
  setVolume = (volume: number) => {
    this.volume = volume;
    return request({
      url: '/setvolume',
      method: 'POST',
      data: {
        volume,
        did: this.store.did,
      },
    });
  };

  /**
   * 設定播放速度
   *
   * 注意：小愛音箱不支援倍速播放，此方法為空實作
   */
  setSpeed() {}

  /**
   * 設定定時關閉
   *
   * 發送「X分鐘後關機」指令
   *
   * @param minute - 分鐘數
   */
  setStopAt(minute: number) {
    this.store.sendCommand(`${minute}分鐘後關機`);
  }
}
