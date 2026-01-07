/**
 * @file types/index.ts
 * @description 型別定義 - 應用程式共用的介面和列舉
 *
 * 此檔案定義了應用程式中使用的所有 TypeScript 型別，
 * 包括播放順序、伺服器設定、裝置資訊和手勢狀態等。
 */

// ============================================================================
// 列舉定義
// ============================================================================

/**
 * 播放順序類型
 *
 * 定義音樂播放的循環模式
 *
 * @enum {number}
 */
export enum PlayOrderType {
  /** 單曲循環 - 重複播放當前歌曲 */
  One = 0,
  /** 列表循環 - 依序播放清單中的所有歌曲 */
  All = 1,
  /** 隨機播放 - 隨機選取下一首歌曲 */
  Rnd = 2,
}

/**
 * 手勢狀態
 *
 * 用於 Skyline 渲染器的手勢處理
 *
 * @enum {number}
 */
export enum GestureState {
  /** 可能觸發 - 手勢尚未確認 */
  POSSIBLE = 0,
  /** 開始 - 手勢已確認開始 */
  BEGIN = 1,
  /** 進行中 - 手勢正在進行 */
  ACTIVE = 2,
  /** 結束 - 手勢正常結束 */
  END = 3,
  /** 取消 - 手勢被取消 */
  CANCELLED = 4,
}

// ============================================================================
// 介面定義
// ============================================================================

/**
 * 伺服器設定介面
 *
 * 儲存 XiaoMusic 服務的連線資訊
 *
 * @interface ServerConfig
 */
export interface ServerConfig {
  /** 當前使用的域名（可能是 privateDomain 或 publicDomain） */
  domain: string;

  /**
   * 內網域名
   * 格式：IP:Port 或 hostname:Port
   * 例如：192.168.1.100:8082
   */
  privateDomain?: string;

  /**
   * 公網域名
   * 格式：域名或 IP:Port
   * 例如：music.example.com
   */
  publicDomain?: string;

  /** 是否啟用 Basic 認證 */
  auth?: boolean;

  /** 認證用戶名 */
  username?: string;

  /** 認證密碼 */
  password?: string;
}

/**
 * 裝置資訊介面
 *
 * 代表一個可用的播放裝置（本機或小愛音箱）
 *
 * @interface Device
 */
export interface Device {
  /** 裝置名稱（顯示用） */
  name: string;

  /**
   * 裝置 ID
   * - 'host'：本機播放
   * - 其他：小愛音箱的設備 ID
   */
  did: string;

  /** 當前播放的清單名稱 */
  cur_playlist?: string;

  /** 當前播放的歌曲名稱 */
  cur_music?: string;

  /** 硬體類型描述 */
  hardware: string;

  /** 播放順序模式 */
  play_type?: PlayOrderType;
}
