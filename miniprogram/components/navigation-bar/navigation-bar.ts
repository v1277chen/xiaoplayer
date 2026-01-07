/**
 * @file components/navigation-bar/navigation-bar.ts
 * @description 導航列元件 - 自訂頁面頂部導航
 *
 * 此元件用於替換微信小程式預設的導航列，
 * 支援返回按鈕、標題顯示、右側插槽等功能。
 * 適配全螢幕和半螢幕（bottom-sheet）模式。
 */

import { store } from '@/miniprogram/stores';
import { ComponentWithStore } from 'mobx-miniprogram-bindings';

// ============================================================================
// 元件定義
// ============================================================================

ComponentWithStore({
  /**
   * 元件選項
   */
  options: {
    multipleSlots: true, // 啟用多插槽支援
  },

  /**
   * 元件屬性
   */
  properties: {
    /** 額外的 CSS 類別 */
    extClass: {
      type: String,
      value: '',
    },
    /** 導航列標題 */
    title: {
      type: String,
      value: '',
    },
    /** 背景顏色 */
    background: {
      type: String,
      value: '',
    },
    /** 文字顏色 */
    color: {
      type: String,
      value: '',
    },
    /** 是否顯示返回按鈕 */
    back: {
      type: Boolean,
      value: true,
    },
    /** 是否為半螢幕模式（用於 bottom-sheet） */
    half: {
      type: Boolean,
      value: false,
    },
    /** 是否顯示載入中狀態 */
    loading: {
      type: Boolean,
      value: false,
    },
    /** 顯示/隱藏時是否使用動畫效果 */
    animated: {
      type: Boolean,
      value: true,
    },
    /**
     * 是否顯示導航列
     * 隱藏時高度佔位仍保留
     */
    show: {
      type: Boolean,
      value: true,
      observer: '_showChange',
    },
    /** 返回頁面深度（back 為 true 時有效） */
    delta: {
      type: Number,
      value: 1,
    },
  },

  /**
   * 元件資料
   */
  data: {
    /** 顯示樣式（用於動畫效果） */
    displayStyle: '',
    /** 容器樣式（包含高度和間距） */
    wrapperStyle: '',
    /** 標題寬度 */
    titleWidth: '',
    /** 膠囊按鈕高度 */
    menuHeight: 0,
  },

  /**
   * Store 綁定設定
   */
  storeBindings: {
    store,
    fields: ['isPC', 'serverConfig'] as const,
    actions: [] as const,
  },

  /**
   * 元件生命週期
   */
  lifetimes: {
    /**
     * 元件掛載
     *
     * 初始化佈局並在 PC 端設定原生導航列標題
     */
    attached() {
      this.initLayout();
      // PC 端使用原生導航列
      if (store.isPC) {
        wx.setNavigationBarTitle({
          title: this.data.title,
        });
      }
    },
  },

  /**
   * 頁面生命週期
   */
  pageLifetimes: {
    /**
     * 頁面尺寸變化時重新計算佈局
     */
    resize() {
      this.initLayout();
    },
  },

  /**
   * 元件方法
   */
  methods: {
    /**
     * 監聽 show 屬性變化
     *
     * 根據 animated 屬性決定使用透明度動畫或直接顯示/隱藏
     *
     * @param show - 是否顯示
     */
    _showChange(show: boolean) {
      const animated = this.data.animated;
      let displayStyle = '';
      if (animated) {
        displayStyle = `opacity: ${show ? '1' : '0'};transition:opacity 0.5s;`;
      } else {
        displayStyle = `display: ${show ? '' : 'none'};`;
      }
      this.setData({
        displayStyle,
      });
    },

    /**
     * 初始化佈局
     *
     * 根據膠囊按鈕位置計算導航列的高度和間距
     */
    initLayout() {
      const { windowWidth } = wx.getWindowInfo();
      const rect = wx.getMenuButtonBoundingClientRect();

      // 半螢幕模式使用簡化佈局
      if (this.data.half) {
        this.setData({
          wrapperStyle: 'padding: 8px 0;',
          menuHeight: rect.height,
        });
        return;
      }

      // 全螢幕模式根據膠囊按鈕位置計算
      this.setData({
        wrapperStyle: `
          height: calc(${rect.height} + ${rect.top + 10}px);
          padding-top: ${rect.top}px;
          padding-right: ${windowWidth - rect.left}px;
          padding-bottom: 10px;
        `,
        titleWidth: `width: ${windowWidth - rect.left}px`,
        menuHeight: rect.height,
      });
    },

    /**
     * 處理標題點擊
     *
     * 觸發 titletap 事件
     */
    handleTitleTap() {
      this.triggerEvent('titletap');
    },

    /**
     * 處理返回
     *
     * 返回上一頁或返回首頁（如果已是第一頁）
     */
    back() {
      const { delta } = this.data;
      const pages = getCurrentPages();

      if (pages.length > 1) {
        wx.navigateBack({
          delta,
        });
      } else {
        // 已是第一頁，返回首頁
        wx.reLaunch({ url: '/pages/index/index' });
      }

      // 觸發 back 事件
      this.triggerEvent('back', { delta }, {});
    },
  },
});
