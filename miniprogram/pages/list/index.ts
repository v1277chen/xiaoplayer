/**
 * @file pages/list/index.ts
 * @description 歌曲清單頁面 - 顯示播放清單或專輯中的所有歌曲
 *
 * 此頁面用於顯示特定播放清單或專輯中的歌曲列表，提供：
 * - 歌曲列表顯示（含封面和專輯資訊）
 * - 搜尋過濾功能
 * - 無限滾動載入
 * - 歌曲操作（播放、投放、加入歌單、刪除）
 */

import { store } from '@/miniprogram/stores';
import { getGlobalData, request, sleep } from '@/miniprogram/utils';

/** 每頁載入的歌曲數量 */
const pageSize = 25;

// ============================================================================
// 頁面元件定義
// ============================================================================

Component({
  /**
   * 頁面屬性
   */
  properties: {
    /** 清單/專輯名稱 */
    name: String,
    /** 頁面標題（可選，預設使用 name） */
    title: String,
    /**
     * 清單類型
     * - 'playlist': 自訂播放清單（可移除歌曲）
     * - 其他: 一般專輯（可新增到其他清單）
     */
    type: String,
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
    /** 搜尋過濾值 */
    filterValue: '',
  },

  /**
   * 元件生命週期
   */
  lifetimes: {
    /**
     * 元件掛載
     *
     * 從全域資料載入歌曲清單並取得封面資訊
     */
    attached() {
      const musiclist = getGlobalData('musiclist');
      const curlist: string[] = musiclist[this.data.name] || [];
      // 載入第一頁資料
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
      const { name: album } = this.data;
      await store.player.playMusic(name, album);
    },

    /**
     * 處理載入更多
     *
     * 滾動到底部時載入下一頁歌曲
     */
    handleLoadMore() {
      const musiclist = getGlobalData('musiclist');
      const curlist = musiclist[this.data.name] || [];

      // 根據搜尋過濾值篩選
      const { filterValue } = this.data;
      const filteredList: string[] = filterValue
        ? curlist.filter((item: string) => item.includes(filterValue))
        : curlist;

      const loadedCount = this.data.list.length;
      // 已載入完畢
      if (loadedCount >= filteredList.length) return;

      // 計算新增項目的索引
      const indexes = new Array(pageSize)
        .fill(null)
        .map((_, index) => index + loadedCount);

      // 建構增量更新資料
      const data = indexes.reduce((result, index) => {
        if (!filteredList[index]) return result;
        return {
          ...result,
          [`list[${index}]`]: { name: filteredList[index] },
        };
      }, {});

      this.setData(data);
      // 取得新項目的封面資訊
      this.handleFetchInfos(loadedCount);
    },

    /**
     * 處理搜尋過濾
     *
     * 根據輸入值過濾歌曲列表
     *
     * @param e - 輸入事件
     */
    handleFilter(e: {
      detail: {
        value: string;
      };
    }) {
      const { value } = e.detail;
      const musiclist = getGlobalData('musiclist');
      const curlist = musiclist[this.data.name] || [];

      // 過濾歌曲
      const filteredList: string[] = value
        ? curlist.filter((item: string) => item.includes(value))
        : curlist;

      const list = filteredList.slice(0, pageSize).map((name) => ({ name }));
      this.setData({
        list,
        filterValue: value,
      });
      // 取得封面資訊
      this.handleFetchInfos();
    },

    /**
     * 批次取得封面資訊
     *
     * @param offset - 起始位置偏移量
     */
    async handleFetchInfos(offset: number = 0) {
      const curlist = this.data.list;

      // 找出需要取得封面的項目索引
      const indexes = new Array(pageSize)
        .fill(null)
        .map((_, index) => index + offset)
        .filter((index) => !curlist[index]?.cover);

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

    /**
     * 將歌曲投放到指定設備
     *
     * 顯示設備選擇器，選擇後在該設備上播放歌曲
     *
     * @param name - 歌曲名稱
     */
    handleSendToDevice(name: string) {
      // 取得可用設備（排除當前設備）
      const items = store.devices
        .filter((item) => item.did !== store.did)
        .slice(0, 6);

      wx.showActionSheet({
        alertText: '裝置投放',
        itemList: items.map((i) => String(i.name || i.did)),
        success: async (res) => {
          const device = items[res.tapIndex];
          const { name: album } = this.data;
          // 切換設備並播放
          store.setData({ did: device.did });
          await store.player.playMusic(name, album);
        },
      });
    },

    /**
     * 將歌曲加入自訂播放清單
     *
     * @param name - 歌曲名稱
     */
    handleAddToList(name: string) {
      const customLists = store.playlist.customPlaylists;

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
          await store.playlist.addMusic(playlist, name);
          store.playlist.updatePlaylistCount(playlist, 1);

          // 更新全域歌曲清單資料
          const musiclist = getGlobalData('musiclist');
          musiclist[playlist]?.push(name);

          wx.showToast({
            title: '新增成功',
            icon: 'none',
          });
        },
      });
    },

    /**
     * 刪除歌曲
     *
     * 永久刪除歌曲檔案（不可撤銷）
     *
     * @param name - 歌曲名稱
     * @param index - 歌曲在列表中的索引
     */
    handleDeleteMusic(name: string, index: number) {
      wx.showModal({
        title: '確認刪除',
        content: '注意：該操作會永久刪除該歌曲且不可撤銷！',
        success: async (res) => {
          if (!res.confirm) return;

          // 呼叫 API 刪除歌曲
          await request({
            url: '/delmusic',
            method: 'POST',
            data: {
              name,
            },
          });

          // 從列表中移除
          const newList = [...this.data.list];
          newList.splice(index, 1);
          this.setData({ list: newList });
        },
      });
    },

    /**
     * 從播放清單移除歌曲
     *
     * 僅從播放清單移除，不刪除歌曲檔案
     *
     * @param name - 歌曲名稱
     * @param index - 歌曲在列表中的索引
     */
    async handleRemoveMusic(name: string, index: number) {
      const playlist = this.data.name;

      // 呼叫 API 移除歌曲
      await store.playlist.removeMusic(playlist, name);
      store.playlist.updatePlaylistCount(playlist, -1);

      // 從列表中移除
      const newList = [...this.data.list];
      newList.splice(index, 1);
      this.setData({ list: newList });

      // 更新全域歌曲清單資料
      const musiclist = getGlobalData('musiclist');
      musiclist[playlist]?.splice(index, 1);
    },

    /**
     * 處理歌曲操作選單
     *
     * 根據清單類型顯示不同的操作選項
     *
     * @param e - 事件物件
     */
    handleItemOperation(e: {
      detail: {
        value: string;
        index: number;
      };
    }) {
      const name = e.detail.value;
      const index = e.detail.index;

      // 根據清單類型決定操作選項
      const items =
        this.data.type === 'playlist'
          ? [
              { label: '投放到', value: 'sendTo' },
              { label: '移除歌曲', value: 'remove' }, // 自訂清單可移除
              { label: '刪除歌曲', value: 'delete' },
            ]
          : [
              { label: '投放到', value: 'sendTo' },
              { label: '新增到', value: 'addTo' }, // 一般專輯可新增到其他清單
              { label: '刪除歌曲', value: 'delete' },
            ];

      wx.showActionSheet({
        alertText: '歌曲操作',
        itemList: items.map((i) => i.label),
        success: (res) => {
          const { value } = items[res.tapIndex];
          switch (value) {
            case 'sendTo':
              this.handleSendToDevice(name);
              break;
            case 'addTo':
              store.playlist.addToList(name);
              break;
            case 'remove':
              this.handleRemoveMusic(name, index);
              break;
            case 'delete':
              this.handleDeleteMusic(name, index);
              break;
            default:
              break;
          }
        },
      });
    },
  },
});
