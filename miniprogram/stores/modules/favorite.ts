/**
 * @file stores/modules/favorite.ts
 * @description 收藏功能模組 - 管理使用者的歌曲收藏
 *
 * 此模組負責管理使用者收藏的歌曲，提供新增、移除、查詢收藏等功能。
 * 收藏資訊會同步到 XiaoMusic 服務端的「收藏」播放清單。
 */

import { makeAutoObservable } from 'mobx-miniprogram';
import { Store } from '..';
import { getGlobalData } from '@/miniprogram/utils';

/**
 * 收藏功能模組類別
 *
 * 使用 Map 結構快速查詢歌曲是否已收藏，
 * 並與 PlaylistModule 配合管理「收藏」播放清單。
 *
 * @class FavoriteModule
 */
export class FavoriteModule {
  /** 主 Store 實例的參照 */
  store: Store;

  /**
   * 收藏歌曲映射表
   * key: 歌曲名稱
   * value: 是否收藏（true/false）
   * 使用 Map 確保 O(1) 的查詢效率
   */
  musics: Map<string, boolean> = new Map();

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
   * 批次設定收藏歌曲
   *
   * 用於初始化時從伺服器載入收藏清單
   *
   * @param names - 已收藏歌曲名稱陣列
   */
  setMusics(names: string[] = []) {
    // 將陣列轉換為 Map，所有值設為 true
    this.musics = new Map(names.map((name) => [name, true]));
  }

  /**
   * 檢查歌曲是否已收藏
   *
   * @param name - 歌曲名稱
   * @returns 是否已收藏
   */
  isFavorite(name: string) {
    return this.musics.get(name);
  }

  /**
   * 切換收藏狀態
   *
   * 如果歌曲已收藏則取消收藏，否則加入收藏。
   * 操作會同步到：
   * 1. 本地 musics Map
   * 2. 全域 musiclist 資料
   * 3. 服務端（透過指令或 API）
   *
   * @param name - 歌曲名稱
   */
  toggleFavorite(name: string) {
    if (this.isFavorite(name)) {
      // ================================================================
      // 取消收藏
      // ================================================================
      this.musics.set(name, false);

      if (this.store.feature.playlist) {
        // 使用新版 API 從播放清單移除
        this.store.playlist.removeMusic('收藏', name);
      } else {
        // 使用舊版指令模式
        this.store.sendCommand('取消收藏');
      }

      // 更新全域歌曲清單資料
      const musiclist = getGlobalData('musiclist');
      const index = musiclist['收藏']?.indexOf(name);
      musiclist['收藏']?.splice(index, 1);

      // 更新播放清單數量
      this.store.playlist.updatePlaylistCount('收藏', -1);
    } else {
      // ================================================================
      // 加入收藏
      // ================================================================
      this.musics.set(name, true);

      if (this.store.feature.playlist) {
        // 使用新版 API 加入播放清單
        this.store.playlist.addMusic('收藏', name);
      } else {
        // 使用舊版指令模式
        this.store.sendCommand('加入收藏');
      }

      // 更新全域歌曲清單資料
      const musiclist = getGlobalData('musiclist');
      musiclist['收藏']?.push(name);

      // 更新播放清單數量
      this.store.playlist.updatePlaylistCount('收藏', 1);
    }
  }
}
