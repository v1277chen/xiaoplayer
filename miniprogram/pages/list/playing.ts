/**
 * @file pages/list/playing.ts
 * @description 正在播放清單頁面 - 顯示當前播放清單中的歌曲
 *
 * 此頁面以底部彈出表形式顯示當前播放清單的內容，
 * 用於快速切換播放清單中的歌曲。
 */

import { store } from '@/miniprogram/stores';
import { getGlobalData, request } from '@/miniprogram/utils';
import { ComponentWithStore } from 'mobx-miniprogram-bindings';

/** 每頁載入的歌曲數量 */
const pageSize = 25;

// ============================================================================
// 頁面元件定義
// ============================================================================

ComponentWithStore({
  /**
   * 頁面屬性
   */
  properties: {
    /** 頁面標題（預設：正在播放） */
    title: String,
  },

  /**
   * 頁面資料
   */
  data: {
    /** 歌曲列表 */
    list: [] as {
      name: string; // 歌曲名稱
      cover?: string; // 封面圖片 URL
      album?: string; // 專輯名稱
    }[],
  },

  /**
   * Store 綁定設定
   */
  storeBindings: {
    store,
    fields: ['musicName'] as const, // 當前播放歌曲（用於高亮顯示）
    actions: [] as const,
  },

  /**
   * 元件生命週期
   */
  lifetimes: {
    /**
     * 元件掛載
     *
     * 載入當前播放清單並取得歌曲封面資訊
     */
    async attached() {
      // 如果沒有當前播放清單資訊，從服務端取得
      if (!store.musicAlbum) {
        await this.fetchPlaylist();
      }

      // 從全域資料載入歌曲清單
      const musiclist = getGlobalData('musiclist');
      const curlist: string[] = musiclist[store.musicAlbum] || [];
      const list = curlist.slice(0, pageSize).map((name) => ({ name }));
      this.setData({ list });

      // 取得封面資訊
      this.handleFetchInfos();
    },
  },

  /**
   * 頁面方法
   */
  methods: {
    /**
     * 從服務端取得當前播放清單名稱
     *
     * 用於小愛音箱模式下同步播放清單資訊
     */
    async fetchPlaylist() {
      const { data: musicAlbum } = await request({
        url: '/curplaylist',
        method: 'GET',
        data: {
          did: store.did,
        },
      });
      store.setData({ musicAlbum });
    },

    /**
     * 處理歌曲點擊
     *
     * 播放選中的歌曲
     *
     * @param e - 點擊事件
     */
    async handleViewTap(e: {
      target: {
        dataset: {
          name: string;
        };
      };
    }) {
      const { name } = e.target.dataset;
      await store.player.playMusic(name, store.musicAlbum);
    },

    /**
     * 處理載入更多
     *
     * 滾動到底部時載入下一頁歌曲
     */
    handleLoadMore() {
      const musiclist = getGlobalData('musiclist');
      const curlist: string[] = musiclist[store.musicAlbum] || [];

      const loadedCount = this.data.list.length;
      // 已載入完畢
      if (loadedCount >= curlist.length) return;

      // 計算新增項目的索引
      const indexes = new Array(pageSize)
        .fill(null)
        .map((_, index) => index + loadedCount);

      // 建構增量更新資料
      const data = indexes.reduce((result, index) => {
        if (!curlist[index]) return result;
        return {
          ...result,
          [`list[${index}]`]: { name: curlist[index] },
        };
      }, {});

      this.setData(data);
      // 取得新項目的封面資訊
      this.handleFetchInfos(loadedCount);
    },

    /**
     * 批次取得封面資訊
     *
     * @param offset - 起始位置偏移量
     */
    async handleFetchInfos(offset: number = 0) {
      const curlist = this.data.list;

      // 計算需要取得資訊的項目索引
      const indexes = new Array(pageSize)
        .fill(null)
        .map((_, index) => index + offset);

      // 收集歌曲名稱
      const names = indexes.reduce((result, index) => {
        if (!curlist[index]) return result;
        return result.concat(curlist[index].name);
      }, [] as string[]);

      // 呼叫 API 取得封面資訊
      await store.info.fetchInfos(names);

      // 建構更新資料
      const data = indexes.reduce((result, index) => {
        const music = curlist[index]?.name;
        const cover = store.info.getCover(music);
        const album = store.info.getAlbum(music);
        if (!music || (!cover && !album)) return result;
        return {
          ...result,
          [`list[${index}].cover`]: cover,
          [`list[${index}].album`]: album,
        };
      }, {});

      this.setData(data);
    },
  },
});
