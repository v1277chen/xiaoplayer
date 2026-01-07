/**
 * @file stores/modules/lyric.ts
 * @description 歌詞處理模組 - 歌詞解析、同步、刮削功能
 *
 * 此模組負責處理歌詞相關的所有功能：
 * - LRC 格式歌詞解析
 * - 歌詞與播放進度同步
 * - 從雲端取得歌詞資訊（刮削）
 * - 歌詞偏移調整
 */

import { makeAutoObservable, reaction } from 'mobx-miniprogram';
import { Store } from '..';
import { getCloudInstance, request } from '@/miniprogram/utils';

// ============================================================================
// 介面定義
// ============================================================================

/**
 * 歌詞項目介面
 *
 * @interface Lyric
 * @property {number} time - 時間戳記（毫秒）
 * @property {string} lrc - 歌詞文字
 */
export interface Lyric {
  time: number;
  lrc: string;
}

/**
 * 音樂標籤介面
 *
 * 用於儲存從雲端刮削取得的音樂資訊
 *
 * @interface Tag
 */
export interface Tag {
  /** 歌曲名稱 */
  name?: string;
  /** 歌手名稱 */
  artist?: string;
  /** 專輯名稱 */
  album?: string;
  /** 專輯封面圖片 URL */
  album_img?: string;
  /** 發行年份 */
  year?: string;
  /** LRC 格式歌詞 */
  lyric: string;
}

// ============================================================================
// 工具函式
// ============================================================================

/**
 * 解析 LRC 格式歌詞
 *
 * 將標準 LRC 格式的歌詞文字轉換為時間戳記與歌詞文字的陣列
 *
 * LRC 格式範例：
 * ```
 * [00:12.00]第一行歌詞
 * [00:17.20]第二行歌詞
 * ```
 *
 * @param lrc - LRC 格式的歌詞字串
 * @returns 解析後的歌詞陣列，每個元素包含時間（毫秒）和歌詞文字
 */
export const parseLrc = (lrc: string = ''): Lyric[] => {
  try {
    return (
      lrc
        .split('\n')
        .map((line) => {
          const trimmedLine = line.trim();
          // 匹配時間標記和歌詞內容，格式：[分鐘:秒.毫秒]歌詞
          const timeMatch = trimmedLine.match(/\[\d{2}:\d{2}(\.\d+)?\](.*)/);
          if (!timeMatch) return null;

          // 解析時間標記
          const timeStr = timeMatch[0].match(/\[(\d{2}):(\d{2})(\.\d+)?\]/);
          if (!timeStr) return null;

          // 計算時間（毫秒）：分鐘*60000 + 秒*1000 + 毫秒
          let timeMs =
            parseInt(timeStr[1], 10) * 60000 + parseInt(timeStr[2], 10) * 1000;
          if (timeStr[3]) {
            timeMs += parseFloat(timeStr[3]) * 1000;
          }

          const lrcText = timeMatch[2]?.trim();
          return { time: timeMs, lrc: lrcText } as Lyric;
        })
        // 過濾掉無效項目和空歌詞
        .filter((item): item is Lyric => !!item?.lrc)
    );
  } catch {
    return [];
  }
};

// ============================================================================
// 歌詞模組類別
// ============================================================================

/**
 * 歌詞處理模組類別
 *
 * 提供歌詞相關的所有功能：
 * - 歌詞與播放進度同步
 * - 歌詞偏移調整
 * - 從本地或雲端取得歌詞資訊
 *
 * @class LyricModule
 */
export class LyricModule {
  /** 主 Store 實例的參照 */
  store: Store;

  /**
   * 歌詞同步就緒狀態
   * 在歌詞載入完成並初始化後設為 true
   */
  ready = false;

  /**
   * 歌詞時間偏移（秒）
   * 用於調整歌詞與音樂的同步時機
   * 正值：歌詞提前顯示
   * 負值：歌詞延後顯示
   */
  offset = 0;

  /**
   * 建構函式
   *
   * @param store - 主 Store 實例
   */
  constructor(store: Store) {
    this.store = store;
    makeAutoObservable(this);

    // 監聽歌詞陣列變化，重置狀態並啟動同步
    reaction(
      () => this.store.musicLyric,
      () => {
        this.ready = false;
        this.setOffset(0);
        // 延遲 1 秒後開始同步，確保播放已開始
        setTimeout(() => this.syncLyric(), 1000);
      },
    );

    // 監聽播放時間變化，更新當前歌詞
    reaction(
      () => this.store.currentTime,
      (val) => {
        // 歌詞未就緒時不處理
        if (!this.ready) return;

        // 播放開始時重新同步
        if (val < 1) {
          this.syncLyric();
          return;
        }

        // 計算當前時間（加上偏移，轉換為毫秒）
        const currentTime = (val + this.offset) * 1000;
        const { index: currentIndex } = this.store.musicLyricCurrent;
        const nextIndex = currentIndex + 1;
        const nextLyric = this.store.musicLyric[nextIndex];
        const { time: nextTime, lrc } = nextLyric || {};

        // 如果下一句歌詞的時間已過，更新當前歌詞
        if (nextTime && nextTime < currentTime) {
          this.store.setData({
            musicLyricCurrent: {
              lrc,
              index: nextIndex,
            },
          });
        }
      },
    );
  }

  /**
   * 計算當前歌詞行的進度百分比
   *
   * 用於逐字歌詞動畫效果，計算當前歌詞行播放了多少比例
   *
   * @returns 0~1 之間的進度值
   */
  get linePercent() {
    // 非播放狀態或未啟用進階歌詞時返回 1
    if (this.store.status !== 'playing' || !this.store.feature.advanceLyric) {
      return 1;
    }

    const { musicLyric, currentTime } = this.store;
    const { index } = this.store.musicLyricCurrent;

    // 取得當前行和下一行的時間戳記
    const a = musicLyric[index]?.time;
    const b = musicLyric[index + 1]?.time;
    const time = currentTime + this.offset;

    // 計算進度：(當前時間 - 當前行開始時間) / (下一行開始時間 - 當前行開始時間)
    return b ? Math.max((time * 1000 - a) / (b - a), 0) : 0;
  }

  /**
   * 同步歌詞到指定時間
   *
   * 根據時間找到對應的歌詞索引並更新顯示
   *
   * @param currentTime - 目標時間（秒），預設為當前播放時間
   */
  syncLyric(currentTime = this.store.currentTime) {
    const time = currentTime + this.offset;
    const index = this.findCurrentIndex(time);
    // 使用前一個索引，確保歌詞不會提前顯示
    const preIndex = Math.max(0, index - 1);

    this.store.setData({
      musicLyricCurrent: {
        index: preIndex,
        lrc: this.store.musicLyric[preIndex]?.lrc,
      },
    });

    this.ready = true;
  }

  /**
   * 設定歌詞時間偏移
   *
   * @param val - 偏移值（秒）
   */
  setOffset(val: number) {
    this.offset = val;
    this.syncLyric();
  }

  /**
   * 根據時間查找歌詞索引
   *
   * 使用線性搜尋找到第一個時間戳記大於目標時間的歌詞
   *
   * @param time - 目標時間（秒）
   * @returns 對應的歌詞索引
   */
  findCurrentIndex = (time: number) => {
    let index = 0;
    const list = this.store.musicLyric;
    // 找到第一個時間戳記大於目標時間的歌詞
    while (list[index] && list[index].time < time * 1000) {
      index += 1;
    }
    return Math.min(index, list.length - 1);
  };

  /**
   * 取得音樂標籤資訊（封面、歌詞等）
   *
   * 嘗試順序：
   * 1. 本地緩存
   * 2. XiaoMusic 服務端（如果支援 musicTags）
   * 3. 雲函式刮削（從網路音樂資料庫取得）
   *
   * @param name - 歌曲名稱，預設為當前播放的歌曲
   * @param album - 專輯名稱，預設為當前專輯
   * @param artist - 歌手名稱
   * @param force - 是否強制重新取得（忽略緩存）
   */
  fetchMusicTag = async (
    name: string = this.store.musicName?.replace(/^\d+\.\s?/g, '') || '',
    album: string = this.store.musicAlbum?.replace(/（.*）/g, '') || '',
    artist = '',
    force?: boolean,
  ) => {
    this.store.setData({ musicLyricLoading: true });

    const originMusicName = this.store.musicName;
    const cackeKey = `musicInfo:${originMusicName}`;
    const cachedInfo = wx.getStorageSync(cackeKey) || {};

    let musicName = name.trim();
    let musicAlbum = album.trim();
    let musicArtist = artist.trim();

    // ========================================================================
    // 步驟 1：檢查本地緩存
    // ========================================================================
    if (!force && cachedInfo.lyric?.length) {
      this.store.setData({
        musicLyric: cachedInfo.lyric,
        musicCover: cachedInfo.cover,
        musicLyricLoading: false,
      });
      return;
    }

    let tags: {
      album?: string;
      artist?: string;
      genre?: string;
      lyrics?: string;
      picture?: string;
      title?: string;
      year?: string;
    } = {};

    // ========================================================================
    // 步驟 2：從 XiaoMusic 服務端取得標籤
    // ========================================================================
    if (!force && this.store.feature.musicTags) {
      const res = await request<{
        tags: typeof tags;
      }>({
        url: `/musicinfo?name=${name}&musictag=true`,
      });

      // 如果歌曲已切換，放棄更新
      if (originMusicName !== this.store.musicName) {
        return;
      }

      tags = {
        ...res.data.tags,
        picture: this.store.getResourceUrl(res.data.tags?.picture),
      };

      // 使用服務端返回的資訊更新搜尋參數
      if (tags.title) musicName = tags.title;
      if (tags.album) musicAlbum = tags.album;
      if (tags.artist) musicArtist = tags.artist;

      // 如果有封面，更新顯示
      if (tags.picture) {
        this.store.setData({
          musicCover: tags.picture,
        });
      }

      // 如果有歌詞，更新顯示
      if (tags.lyrics) {
        this.store.setData({
          musicLyric: parseLrc(tags.lyrics),
          musicLyricLoading: false,
        });
      }

      // 如果封面和歌詞都有了，無需繼續
      if (tags.picture && tags.lyrics) {
        return;
      }
    }

    // ========================================================================
    // 步驟 3：從雲函式刮削取得資訊
    // ========================================================================
    if (force) wx.showLoading({ title: '請求中' });

    // 取得雲開發實例
    const cloud = await getCloudInstance();

    await new Promise((resolve) =>
      cloud.callFunction({
        name: 'musictag',
        data: {
          title: musicName,
          album: musicAlbum,
          artist: musicArtist,
        },
        success: (res) => {
          const result = res.result as Tag;

          // 結果為空或歌曲已切換，不處理
          if (!result || originMusicName !== this.store.musicName) {
            return;
          }

          // 應用刮削結果
          this.applyScrapedMusicTag(
            {
              ...result,
              name: result.name || musicName,
              artist: result.artist || musicArtist,
              album: result.album || musicAlbum,
              album_img:
                tags.picture || result.album_img?.replace('http:', 'https:'),
              lyric: result.lyric,
            },
            !tags.picture,
          );
        },
        complete: () => {
          this.store.setData({
            musicLyricLoading: false,
          });
          wx.hideLoading();
          resolve(null);
        },
      }),
    );
  };

  /**
   * 應用刮削取得的音樂標籤
   *
   * 將刮削結果更新到 Store 和本地緩存，
   * 如果啟用了 musicScrape 功能，還會同步到服務端
   *
   * @param tag - 音樂標籤資訊
   * @param remote - 是否同步到遠端服務
   */
  applyScrapedMusicTag(tag: Tag, remote: boolean = true) {
    const cackeKey = `musicInfo:${this.store.musicName}`;
    const cachedInfo = wx.getStorageSync(cackeKey) || {};

    // M3U8 格式（直播）不需要歌詞
    const musicLyric = this.store.isM3U8 ? [] : parseLrc(tag.lyric);

    // 更新 Store 中的歌詞和封面
    this.store.setData({
      musicLyric,
      musicCover: tag.album_img,
    });

    // 更新資訊模組的緩存
    this.store.info.setInfo(this.store.musicName, {
      cover: tag.album_img,
      album: tag.album,
    });

    // 儲存到本地緩存
    wx.setStorage({
      key: cackeKey,
      data: {
        ...cachedInfo,
        name: tag.name,
        lyric: musicLyric,
        cover: tag.album_img,
        album: tag.album,
        artist: tag.artist,
      },
    });

    // 如果不需要同步到遠端，或沒有封面，或未啟用刮削功能，則結束
    if (!remote || !tag.album_img || !this.store.feature.musicScrape) {
      return;
    }

    // ========================================================================
    // 同步標籤到 XiaoMusic 服務端
    // ========================================================================
    // 先下載封面圖片
    wx.request({
      url: tag.album_img,
      responseType: 'arraybuffer',
      success: async (res) => {
        // 呼叫 API 設定音樂標籤
        request({
          url: '/setmusictag',
          method: 'POST',
          data: {
            musicname: this.store.musicName,
            title: tag.name,
            artist: tag.artist,
            album: tag.album,
            year: tag.year,
            lyrics: tag.lyric,
            // 將圖片轉為 Base64 傳輸
            picture: wx.arrayBufferToBase64(res.data as ArrayBuffer),
          },
        });
      },
    });
  }
}
