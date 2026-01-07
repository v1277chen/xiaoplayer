/**
 * @file stores/modules/playlist.ts
 * @description 播放清單模組 - 管理歌曲播放清單
 *
 * 此模組負責播放清單的管理功能：
 * - 取得播放清單列表
 * - 建立、編輯、刪除播放清單
 * - 將歌曲加入或移出播放清單
 */

import { makeAutoObservable } from 'mobx-miniprogram';
import { Store } from '..';
import { getGlobalData, request } from '@/miniprogram/utils';

// ============================================================================
// 介面定義
// ============================================================================

/**
 * 播放清單項目介面
 *
 * @interface Item
 */
interface Item {
  /** 播放清單名稱 */
  name: string;
  /** 清單中的歌曲數量 */
  count: number;
  /** 清單圖示（可選） */
  icon?: string;
  /** 第一首歌曲名稱用於顯示（可選） */
  music?: string;
}

/**
 * 預設播放清單
 * 這些清單由系統自動建立，不可刪除
 */
const defaultLists = ['最近新增', '收藏', '所有歌曲'];

// ============================================================================
// 播放清單模組類別
// ============================================================================

/**
 * 播放清單模組類別
 *
 * 提供播放清單的完整管理功能，包括：
 * - 清單的 CRUD 操作
 * - 歌曲的加入/移除
 * - 與 XiaoMusic API 的互動
 *
 * @class PlaylistModule
 */
export class PlaylistModule {
  /** 主 Store 實例的參照 */
  store: Store;

  /** 所有播放清單的陣列 */
  playlists: Item[] = [];

  /**
   * 建構函式
   *
   * @param store - 主 Store 實例
   */
  constructor(store: Store) {
    this.store = store;
    makeAutoObservable(this);
  }

  /**
   * 取得自訂播放清單
   *
   * 過濾掉預設清單（最近新增、收藏、所有歌曲）
   *
   * @returns 使用者建立的自訂清單陣列
   */
  get customPlaylists() {
    return this.playlists.filter((item) => !defaultLists.includes(item.name));
  }

  /**
   * 設定播放清單
   *
   * 將清單按照預設順序排序，預設清單優先顯示
   *
   * @param lists - 播放清單陣列
   */
  setPlaylists = (lists: Item[]) => {
    this.playlists = lists.sort((a, b) => {
      return defaultLists.indexOf(b.name) - defaultLists.indexOf(a.name);
    });
  };

  /**
   * 取得播放清單名稱列表
   *
   * 優先從 API 取得，失敗時返回預設清單
   *
   * @returns 播放清單名稱陣列
   */
  async fetchPlaylists() {
    // 如果不支援播放清單功能，返回預設清單
    if (!this.store.feature.playlist) return defaultLists;

    try {
      // 呼叫 API 取得播放清單名稱
      const res = await request<Record<string, string[]>>({
        url: '/playlistnames',
      });

      if (res.statusCode !== 200 || !res.data.names) {
        return defaultLists;
      }

      // 合併預設清單和自訂清單
      return defaultLists.concat(res.data.names);
    } catch {
      return defaultLists;
    }
  }

  /**
   * 建立新播放清單
   *
   * 顯示輸入對話框讓使用者輸入清單名稱，
   * 然後呼叫 API 建立清單
   */
  createPlaylist() {
    // 檢查功能是否可用
    if (!this.store.feature.playlist) {
      wx.showToast({
        title: 'xiaomusic 版本較低，請更新後使用',
        icon: 'none',
      });
      return;
    }

    // 顯示輸入對話框
    wx.showModal({
      title: '新增歌單',
      content: '',
      editable: true,
      placeholderText: '請輸入歌單名稱',
      success: async (res) => {
        if (!res.confirm || !res.content) return;

        // 檢查名稱是否重複
        const oldItem = this.playlists.find(
          (item) => item.name === res.content,
        );
        if (oldItem) {
          wx.showToast({
            title: '歌單名稱不可重複',
            icon: 'none',
          });
          return;
        }

        // 呼叫 API 建立清單
        await request({
          url: '/playlistadd',
          method: 'POST',
          data: {
            name: res.content,
          },
        });

        // 更新本地清單
        this.playlists = this.playlists.concat({
          name: res.content,
          count: 0,
        });
      },
    });
  }

  /**
   * 編輯播放清單名稱
   *
   * @param name - 原清單名稱
   * @param index - 清單在陣列中的索引
   */
  editPlaylist(name: string, index: number) {
    wx.showModal({
      title: '編輯歌單',
      content: name,
      editable: true,
      placeholderText: '請輸入歌單名稱',
      success: async (res) => {
        if (!res.confirm || !res.content) return;

        // 檢查新名稱是否重複
        const oldItem = this.playlists.find(
          (item) => item.name === res.content,
        );
        if (oldItem) {
          wx.showToast({
            title: '歌單名稱不可重複',
            icon: 'none',
          });
          return;
        }

        // 呼叫 API 更新名稱
        await request({
          url: '/playlistupdatename',
          method: 'POST',
          data: {
            oldname: name,
            newname: res.content,
          },
        });

        // 更新本地清單
        const newList = [...this.playlists];
        newList[index].name = res.content;
        this.playlists = newList;
      },
    });
  }

  /**
   * 刪除播放清單
   *
   * @param name - 清單名稱
   * @param index - 清單在陣列中的索引
   */
  deletePlaylist(name: string, index: number) {
    wx.showModal({
      title: '確認刪除',
      content: '僅刪除歌單，歌曲檔案不會被刪除',
      success: async (res) => {
        if (!res.confirm) return;

        // 呼叫 API 刪除清單
        await request({
          url: '/playlistdel',
          method: 'POST',
          data: {
            name,
          },
        });

        // 更新本地清單
        const newList = [...this.playlists];
        newList.splice(index, 1);
        this.playlists = newList;
      },
    });
  }

  /**
   * 更新播放清單的歌曲數量
   *
   * 用於新增或移除歌曲後更新計數
   *
   * @param name - 清單名稱
   * @param modifer - 變化量（正數為新增，負數為移除）
   */
  updatePlaylistCount(name: string, modifer: number) {
    const newList = [...this.playlists];
    const index = newList.findIndex((item) => item.name === name);

    if (index === -1) {
      return;
    }

    newList[index].count += modifer;
    this.playlists = newList;
  }

  /**
   * 將歌曲加入播放清單
   *
   * @param playlist - 播放清單名稱
   * @param music - 歌曲名稱
   * @returns API 請求 Promise
   */
  addMusic(playlist: string, music: string) {
    return request({
      url: '/playlistaddmusic',
      method: 'POST',
      data: {
        name: playlist,
        music_list: [music],
      },
    });
  }

  /**
   * 從播放清單移除歌曲
   *
   * @param playlist - 播放清單名稱
   * @param music - 歌曲名稱
   * @returns API 請求 Promise
   */
  removeMusic(playlist: string, music: string) {
    return request({
      url: '/playlistdelmusic',
      method: 'POST',
      data: {
        name: playlist,
        music_list: [music],
      },
    });
  }

  /**
   * 將歌曲加入自訂播放清單
   *
   * 顯示清單選擇器讓使用者選擇要加入的清單
   *
   * @param name - 歌曲名稱
   */
  addToList(name: string) {
    const customLists = this.store.playlist.customPlaylists;

    // 檢查是否有自訂清單
    if (!customLists.length) {
      wx.showToast({
        title: '暫無自訂歌單',
        icon: 'none',
      });
      return;
    }

    // 限制最多顯示 6 個清單（ActionSheet 限制）
    if (customLists.length > 6) {
      wx.showToast({
        title: '暫僅支援至多 6 個自訂歌單',
        icon: 'none',
      });
      return;
    }

    // 顯示清單選擇器
    wx.showActionSheet({
      itemList: customLists.map((item) => item.name),
      success: async (res) => {
        const { name: playlist } = customLists[res.tapIndex];

        // 呼叫 API 加入歌曲
        await this.addMusic(playlist, name);
        // 更新清單計數
        this.updatePlaylistCount(playlist, 1);

        // 更新全域歌曲清單資料
        const musiclist = getGlobalData('musiclist');
        musiclist[playlist]?.push(name);

        wx.showToast({
          title: '新增成功',
          icon: 'none',
        });
      },
    });
  }
}
