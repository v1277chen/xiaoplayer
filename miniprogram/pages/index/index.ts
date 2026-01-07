/**
 * @file pages/index/index.ts
 * @description 首頁 - 音樂清單瀏覽與搜尋
 *
 * 此頁面為應用程式的主頁面，提供：
 * - 播放清單和專輯列表展示
 * - 歌曲搜尋功能
 * - 下拉刷新歌曲清單
 * - 無限滾動載入更多
 * - 網路切換（內網/公網）
 */

import { SHARE_COVER, SLOGAN, store } from '@/miniprogram/stores';
import { ServerConfig } from '@/miniprogram/types';
import {
  getGlobalData,
  parseAuthUrl,
  request,
  safeJSONParse,
  setGlobalData,
} from '@/miniprogram/utils';
import { ComponentWithStore } from 'mobx-miniprogram-bindings';

// ============================================================================
// 介面定義
// ============================================================================

/**
 * 清單項目介面
 *
 * @interface Item
 */
interface Item {
  /** 清單/專輯名稱 */
  name: string;
  /** 歌曲數量 */
  count: number;
  /** 圖示名稱（用於系統播放清單） */
  icon?: string;
  /** 第一首歌曲名稱（用於顯示封面） */
  music?: string;
  /** 封面圖片 URL */
  cover?: string;
}

// ============================================================================
// 模組變數
// ============================================================================

/** 完整的專輯列表（未過濾） */
let list: Item[] = [];

/** 每頁載入的項目數量 */
const pageSize = 25;

/**
 * 系統播放清單圖示映射
 * 將系統預設的播放清單名稱映射到對應的圖示
 */
const playlistIconMap: Record<string, string> = {
  所有歌曲: 'suoyougequ',
  最近新增: 'zuijinxinzeng',
  收藏: 'shoucanggedan',
};

// ============================================================================
// 頁面元件定義
// ============================================================================

ComponentWithStore({
  /**
   * 頁面屬性
   * 用於接收頁面參數（來自分享連結或小程式碼）
   */
  properties: {
    /** 小程式碼場景參數 */
    scene: String,
    /** 分享的伺服器設定（JSON 字串） */
    shareConfig: String,
  },

  /**
   * 頁面資料
   */
  data: {
    /** 是否已連線到伺服器 */
    connected: true,
    /** 當前顯示的清單項目 */
    list: [] as Item[],
    /** 搜尋到的歌曲列表 */
    musics: [] as string[],
    /** 音樂資訊緩存 */
    infos: {} as Record<string, string>,
    /** 錯誤訊息 */
    error: null as null | string,
    /** 搜尋過濾值 */
    filterValue: '',
  },

  /**
   * Store 綁定設定
   */
  storeBindings: [
    {
      store,
      fields: ['serverConfig', 'isPC', 'status'] as const,
      actions: [] as const,
    },
    {
      store: store.playlist,
      fields: ['playlists'] as const, // 播放清單列表
      actions: ['createPlaylist'] as const, // 建立播放清單方法
    },
    {
      store: store.feature,
      fields: ['homeDevices'] as const, // 是否顯示首頁裝置列表
      actions: [] as const,
    },
  ],

  /**
   * 元件生命週期
   */
  lifetimes: {
    /**
     * 元件掛載
     * 載入音樂清單
     */
    attached() {
      this.fetchMusicList();
    },
  },

  /**
   * 頁面生命週期
   */
  pageLifetimes: {
    /**
     * 頁面顯示
     *
     * 處理分享連結和小程式碼帶入的參數
     */
    show() {
      const { shareConfig, scene } = this.properties;

      // 處理分享連結帶入的伺服器設定
      if (shareConfig) {
        const config = safeJSONParse<ServerConfig>(shareConfig);
        if (config) store.updateServerConfig(config);
        return;
      }

      // 處理小程式碼場景參數
      if (!scene) return;
      const { domain } = decodeURIComponent(scene)
        .split('&')
        .reduce(
          (result, current: string) => {
            const [key, val] = current.split('=');
            return { ...result, [key]: val };
          },
          {} as Record<string, string>,
        );

      if (!domain) return;
      store.updateServerConfig({
        ...store.serverConfig,
        ...parseAuthUrl(domain),
      });
    },
  },

  /**
   * 頁面方法
   */
  methods: {
    /**
     * 分享給朋友回調
     */
    onShareAppMessage() {
      return {
        title: SLOGAN,
        imageUrl: SHARE_COVER,
      };
    },

    /**
     * 分享到朋友圈回調
     */
    onShareTimeline() {
      return {
        title: SLOGAN,
        imageUrl: SHARE_COVER,
      };
    },

    /**
     * 取得音樂清單
     *
     * 從 XiaoMusic API 載入所有音樂清單，並處理：
     * 1. 分離系統播放清單和使用者專輯
     * 2. 過濾無效清單
     * 3. 設定收藏列表
     * 4. 載入封面資訊
     */
    async fetchMusicList() {
      try {
        wx.showLoading({
          title: '載入中',
        });

        // 呼叫 API 取得音樂清單
        const res = await request<Record<string, string[]>>({
          url: '/musiclist',
        });

        if (res.statusCode !== 200) {
          return;
        }

        // 取得播放清單名稱列表
        const playlists: Item[] = [];
        const listNames = await store.playlist.fetchPlaylists();

        // 處理清單資料
        list = Object.entries(res.data)
          .map(([name, items]) => ({
            name,
            count: items.length,
            music: items[0], // 取第一首歌用於顯示封面
          }))
          .filter(({ name, count }) => {
            // 將系統播放清單分離出來
            if (listNames.includes(name)) {
              const icon = playlistIconMap[name] || 'zhuanji';
              playlists.push({ name, count, icon });
              return false;
            }
            // 過濾空清單和特殊清單
            return (
              count && !['全部', '臨時搜尋清單', '所有電台'].includes(name)
            );
          });

        // 根據搜尋過濾值過濾清單
        const { filterValue } = this.data;
        const filteredList = filterValue
          ? list.filter((item) => item.name.includes(filterValue))
          : list;

        // 更新頁面資料
        this.setData({
          connected: true,
          list: filteredList.slice(0, pageSize),
        });

        // 設定全域資料
        setGlobalData('musiclist', res.data);
        store.playlist.setPlaylists(playlists);
        store.favorite.setMusics(res.data['收藏']);
        store.hostPlayer.setList(store.musicAlbum!);

        // 載入封面資訊
        this.handleFetchInfos();
      } catch (err) {
        const message = (err as { errMsg: string }).errMsg || '';

        // 處理連線失敗
        if (!this.data.list.length) {
          this.setData({
            connected: false,
            error: message,
          });
        }

        // 處理網域不在白名單錯誤
        if (message === 'request:fail url not in domain list') {
          wx.showModal({
            title: '網路異常',
            content: '局域網訪問請確保小程式與 xiaomusic 服務在同一網段下',
          });
        }

        // 處理本地網路權限錯誤
        if (message.includes('-109')) {
          wx.showModal({
            title: '請求異常',
            content: '局域網訪問請確認【系統設定-隱私-本地網路】權限已授予微信',
          });
        }

        console.error(err);
      } finally {
        wx.hideLoading();
      }
    },

    /**
     * 處理載入更多
     *
     * 滾動到底部時載入下一頁資料
     */
    handleLoadMore() {
      const { filterValue } = this.data;
      const filteredList = filterValue
        ? list.filter((item) => item.name.includes(filterValue))
        : list;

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
          [`list[${index}]`]: filteredList[index],
        };
      }, {});

      this.setData(data);
      // 載入新項目的封面資訊
      this.handleFetchInfos(loadedCount);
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
        if (!curlist[index]?.music) return result;
        return result.concat(curlist[index].music);
      }, [] as string[]);

      // 呼叫 API 取得封面資訊
      await store.info.fetchInfos(names);

      // 建構更新資料
      const data = indexes.reduce((result, index) => {
        const music = curlist[index]?.music;
        const cover = store.info.getCover(music);
        if (!music || !cover) return result;
        return {
          ...result,
          [`list[${index}].cover`]: cover,
        };
      }, {});

      this.setData(data);
    },

    /**
     * 清除音樂資訊緩存
     *
     * 刪除本地儲存中所有以 musicInfo: 開頭的快取
     */
    handleClearCache() {
      const { keys } = wx.getStorageInfoSync();
      if (!Array.isArray(keys)) return;
      keys.forEach((key) => {
        if (key.startsWith('musicInfo:')) {
          wx.removeStorage({ key });
        }
      });
    },

    /**
     * 處理下拉刷新
     *
     * 發送刷新指令到服務端並重新載入清單
     */
    handleRefresh() {
      wx.createSelectorQuery()
        .select('#scrollview')
        .node()
        .exec(async (res) => {
          const scrollView = res[0].node;
          // 發送刷新指令到第一個遠端設備
          await store.sendCommand('刷新列表', store.devices[1]?.did);
          // 重新載入清單
          await this.fetchMusicList();
          // 關閉刷新動畫
          scrollView.closeRefresh();
          // 清除本地緩存
          this.handleClearCache();
          wx.showToast({
            title: '清單刷新成功',
            icon: 'none',
          });
        });
    },

    /**
     * 處理清單項目點擊
     *
     * 導航到歌曲清單頁面
     *
     * @param e - 點擊事件
     */
    handleViewTap(e: {
      currentTarget: {
        dataset: {
          name: string;
          type?: string;
        };
      };
    }) {
      const { name, type } = e.currentTarget.dataset;
      wx.navigateTo({
        url: `/pages/list/index?name=${name}&type=${type}`,
      });
    },

    /**
     * 處理歌曲播放
     *
     * 直接播放指定歌曲
     *
     * @param e - 點擊事件
     */
    async handlePlayMusic(e: {
      target: {
        dataset: {
          name: string;
        };
      };
    }) {
      const { name } = e.target.dataset;
      await store.player.playMusic(name);
    },

    /**
     * 處理網路切換
     *
     * 在內網和公網之間切換連線
     */
    async handleSwitchDomain() {
      const { serverConfig } = store;

      // 需要同時設定內外網域名才能切換
      if (!serverConfig.privateDomain || !serverConfig.publicDomain) {
        return;
      }

      const isPrivate = serverConfig.domain === serverConfig.privateDomain;
      const config = {
        ...serverConfig,
        domain: isPrivate
          ? serverConfig.publicDomain!
          : serverConfig.privateDomain!,
      };

      wx.showLoading({
        title: '網路切換中',
      });

      await store.updateServerConfig(config);
      this.fetchMusicList();

      wx.hideLoading();
      wx.showToast({
        title: isPrivate ? '已切换为公网连接' : '已切换为内网连接',
        icon: 'none',
      });
    },

    /**
     * 處理搜尋過濾
     *
     * 即時過濾清單和歌曲
     *
     * @param e - 輸入事件
     */
    handleFilter(e: {
      detail: {
        value: string;
      };
    }) {
      const { value } = e.detail;

      // 清空搜尋時還原列表
      if (!value) {
        this.setData({
          filterValue: value,
          list: list.slice(0, pageSize),
          musics: [],
        });
        this.handleFetchInfos();
        return;
      }

      // 過濾專輯清單
      const filteredList = list.filter((item) => item.name.includes(value));

      // 搜尋歌曲
      const musiclist = getGlobalData('musiclist');
      const searchKey = value.toLocaleLowerCase();
      const allmusics = Object.values(musiclist).flat(1) as string[];
      const musics = allmusics.filter((item) => {
        return (item as string).toLocaleLowerCase().includes(searchKey);
      });

      this.setData({
        filterValue: value,
        list: filteredList.slice(0, pageSize),
        musics: Array.from(new Set(musics)), // 去重
      });

      this.handleFetchInfos();
    },

    /**
     * 處理搜尋提交
     *
     * 使用搜尋關鍵字直接播放
     *
     * @param e - 提交事件
     */
    handleSearch(e: {
      detail: {
        value: string;
      };
    }) {
      store.player.playMusic(e.detail.value, '');
      // 清空搜尋
      this.handleFilter({ detail: { value: '' } });
    },

    /**
     * 處理文字播放
     *
     * 使用 TTS 功能播放文字（僅遠端設備支援）
     *
     * @param e - 提交事件
     */
    async handlePlayText(e: {
      detail: {
        value: string;
      };
    }) {
      const text = e.detail.value;

      // 檢查條件
      if (!text || store.did === 'host') {
        return;
      }

      // 檢查功能支援
      if (!store.feature.playText) {
        wx.showToast({
          title: 'xiaomusic 版本較低，暫不支援文字播放',
          icon: 'none',
        });
        return;
      }

      try {
        await request({
          url: '/playtts',
          data: {
            text,
            did: store.did,
          },
        });
        wx.showToast({
          title: '文字內容已播放',
          icon: 'none',
        });
      } catch {
        wx.showToast({
          title: '文字內容播放失敗',
          icon: 'none',
        });
      }
    },

    /**
     * 處理播放清單操作
     *
     * 顯示操作選單（編輯名稱、刪除）
     *
     * @param e - 事件物件
     */
    handleListOperation(e: {
      detail: {
        value: string;
        index: number;
      };
    }) {
      const name = e.detail.value;
      const index = e.detail.index;

      const items = [{ label: '刪除歌單', value: 'delete' }];
      // 需要特定版本才支援重新命名
      if (store.feature.renamePlaylist) {
        items.unshift({ label: '編輯名稱', value: 'edit' });
      }

      wx.showActionSheet({
        alertText: '歌單操作',
        itemList: items.map((i) => i.label),
        success: (res) => {
          const { value } = items[res.tapIndex];
          switch (value) {
            case 'edit':
              store.playlist.editPlaylist(name, index);
              break;
            case 'delete':
              store.playlist.deletePlaylist(name, index);
              break;
            default:
              break;
          }
        },
      });
    },
  },
});
