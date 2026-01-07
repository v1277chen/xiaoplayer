/**
 * @file components/music-item/music-item.ts
 * @description 音樂項目元件 - 通用的列表項目顯示元件
 *
 * 此元件用於顯示歌曲、專輯或播放清單項目，
 * 支援封面圖片、標題、描述和操作按鈕。
 */

// ============================================================================
// 元件定義
// ============================================================================

Component({
  /**
   * 元件屬性
   */
  properties: {
    /** 主標題（歌曲名稱或專輯名稱） */
    title: {
      type: String,
      value: '',
    },
    /** 副標題 */
    subTitle: {
      type: String,
      value: '',
    },
    /** 描述文字（如歌曲數量、專輯名稱等） */
    description: {
      type: String,
      value: '',
    },
    /** 圖示名稱（用於系統播放清單） */
    icon: {
      type: String,
      value: '',
    },
    /** 封面圖片 URL */
    cover: {
      type: String,
      value: '',
    },
    /** 項目索引（用於操作事件回傳） */
    index: {
      type: Number,
    },
    /** 是否顯示操作按鈕 */
    operation: {
      type: Boolean,
      value: false,
    },
  },

  /**
   * 元件方法
   */
  methods: {
    /**
     * 處理操作按鈕點擊
     *
     * 觸發 operation 事件，傳遞項目標題和索引
     */
    handleOperation() {
      this.triggerEvent('operation', {
        value: this.data.title,
        index: this.data.index,
      });
    },
  },
});
