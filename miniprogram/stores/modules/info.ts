/**
 * @file stores/modules/info.ts
 * @description 音樂資訊緩存模組 - 管理歌曲封面和專輯資訊的緩存
 *
 * 此模組負責管理歌曲的元資料緩存：
 * - 封面圖片 URL 緩存
 * - 專輯名稱緩存
 * - 批次取得歌曲資訊
 * - 即時更新頁面顯示
 */

import { makeAutoObservable } from 'mobx-miniprogram';
import { Store } from '..';
import { request } from '@/miniprogram/utils';

/**
 * 音樂資訊緩存模組類別
 *
 * 使用 Map 結構緩存歌曲資訊，提供快速查詢和批次取得功能。
 * 當取得新資訊時，會自動更新相關頁面的顯示。
 *
 * @class InfoModule
 */
export class InfoModule {
  /** 主 Store 實例的參照 */
  store: Store;

  /**
   * 封面圖片緩存
   * key: 歌曲名稱
   * value: 封面圖片 URL
   */
  private coverMap = new Map<string, string>();

  /**
   * 專輯名稱緩存
   * key: 歌曲名稱
   * value: 專輯名稱
   */
  private albumMap = new Map<string, string>();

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
   * 設定歌曲資訊
   *
   * 將資訊存入緩存，並即時更新相關頁面的顯示。
   * 會檢查並更新以下頁面：
   * - pages/list/index（歌曲清單頁）
   * - pages/index/index（首頁）
   *
   * @param name - 歌曲名稱
   * @param info - 資訊物件，包含封面和專輯名稱
   */
  setInfo = (
    name?: string,
    info?: {
      cover?: string;
      album?: string;
    },
  ) => {
    if (!name || !info) return;

    // 更新緩存
    if (info.cover) this.coverMap.set(name, info.cover);
    if (info.album) this.albumMap.set(name, info.album);

    // 取得當前頁面堆疊
    const pages = getCurrentPages();
    const { musicAlbum } = this.store;

    // ========================================================================
    // 更新歌曲清單頁面
    // ========================================================================
    const listPage = pages.find((page) => page.route === 'pages/list/index');
    if (listPage && listPage.data.name === musicAlbum) {
      // 找到對應歌曲的索引
      const itemIndex = listPage.data.list.findIndex(
        (item: { name: string }) => item.name === name,
      );
      if (itemIndex === -1) return;

      // 使用 setData 更新頁面資料
      // 使用路徑格式 `list[index].property` 進行精確更新
      listPage.setData({
        [`list[${itemIndex}].cover`]: info.cover,
        [`list[${itemIndex}].album`]: info.album,
      });
    }

    // ========================================================================
    // 更新首頁
    // ========================================================================
    const homePage = pages.find((page) => page.route === 'pages/index/index');
    if (homePage) {
      // 在首頁清單中找到對應的播放清單項目
      const itemIndex = homePage.data.list.findIndex(
        (item: { name: string; music?: string; cover?: string }) => {
          return item.name === musicAlbum && item.music === name;
        },
      );
      if (itemIndex === -1) return;

      // 更新封面顯示
      homePage.setData({
        [`list[${itemIndex}].cover`]: info.cover,
      });
    }
  };

  /**
   * 取得歌曲封面
   *
   * @param name - 歌曲名稱
   * @returns 封面 URL，若不存在則返回 undefined
   */
  getCover = (name?: string) => name && this.coverMap.get(name);

  /**
   * 取得歌曲專輯名稱
   *
   * @param name - 歌曲名稱
   * @returns 專輯名稱，若不存在則返回 undefined
   */
  getAlbum = (name?: string) => name && this.albumMap.get(name);

  /**
   * 批次取得歌曲資訊
   *
   * 從 XiaoMusic API 批次取得多首歌曲的標籤資訊，
   * 用於在歌曲清單顯示時預先載入封面和專輯資訊。
   *
   * 注意：
   * - 需要 XiaoMusic 版本 >= 0.3.38
   * - 已在緩存中的歌曲會被過濾，避免重複請求
   *
   * @param names - 要取得資訊的歌曲名稱陣列
   */
  fetchInfos = async (names: string[]) => {
    // 檢查功能是否可用
    if (!this.store.feature.musicInfos) {
      return;
    }

    // 過濾掉已有緩存的歌曲，建構查詢參數
    const params = names
      .filter((name) => !this.coverMap.has(name))
      .reduce((result, name) => `${result}name=${name}&`, '');

    // 沒有需要請求的歌曲
    if (!params) return;

    // 呼叫 API 批次取得資訊
    const { data: infos } = await request<
      {
        name: string;
        tags: {
          album: string;
          picture: string;
        };
      }[]
    >({
      url: `/musicinfos?${params}musictag=true`,
    });

    // 驗證返回資料格式
    if (!Array.isArray(infos)) return;

    // 將結果存入緩存
    infos.forEach((info) => {
      // 處理內外網域名轉換
      const cover = this.store.getResourceUrl(info.tags?.picture);
      this.coverMap.set(info.name, cover);
      this.albumMap.set(info.name, info.tags?.album);
    });
  };
}
