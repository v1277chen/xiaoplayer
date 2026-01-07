/**
 * @file components/search-bar/search-bar.ts
 * @description 搜尋列元件 - 提供搜尋和文字輸入功能
 *
 * 此元件用於首頁和清單頁面的搜尋功能，
 * 支援即時過濾、搜尋播放和 TTS 文字播放。
 */

// ============================================================================
// 元件定義
// ============================================================================

Component({
  /**
   * 元件屬性
   */
  properties: {
    /** 輸入框佔位文字 */
    placeholder: {
      type: String,
      value: '',
    },
    /** 搜尋按鈕文字 */
    btnText: {
      type: String,
      value: '搜索',
    },
  },

  /**
   * 元件資料
   */
  data: {
    /** 輸入框是否獲得焦點 */
    focus: false,
    /** 當前輸入值 */
    value: '',
  },

  /**
   * 元件方法
   */
  methods: {
    /**
     * 處理輸入框獲得焦點
     */
    handleFocus() {
      this.setData({ focus: true });
    },

    /**
     * 處理輸入框失去焦點
     *
     * 延遲 300ms 後設定失焦狀態，避免按鈕點擊事件被取消
     */
    handleBlur() {
      setTimeout(() => this.setData({ focus: false }), 300);
    },

    /**
     * 處理鍵盤確認（Enter 鍵）
     *
     * @param e - 輸入事件
     */
    handleConfirm(e: {
      detail: {
        value: string;
      };
    }) {
      this.setData({
        value: e.detail.value,
      });
      this.handleSearch();
    },

    /**
     * 處理輸入變化
     *
     * 觸發 change 事件供父元件進行即時過濾
     *
     * @param e - 輸入事件
     */
    handleInput(e: {
      detail: {
        value: string;
      };
    }) {
      const { value } = e.detail;
      this.setData({ value });
      // 觸發 change 事件
      this.triggerEvent('change', {
        value,
      });
    },

    /**
     * 處理搜尋
     *
     * 觸發 search 事件並清空輸入
     */
    handleSearch() {
      this.triggerEvent('search', {
        value: this.data.value,
      });
      // 清空輸入
      this.setData({ value: '' });
      this.triggerEvent('change', {
        value: '',
      });
    },

    /**
     * 處理文字播放
     *
     * 觸發 playtext 事件用於 TTS 播放
     */
    handlePlayText() {
      this.triggerEvent('playtext', {
        value: this.data.value,
      });
      // 清空輸入
      this.setData({ value: '' });
      this.triggerEvent('change', {
        value: '',
      });
    },
  },
});
