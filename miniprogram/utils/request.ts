/**
 * @file utils/request.ts
 * @description HTTP 請求工具 - 封裝 API 請求和雲函式呼叫
 *
 * 此模組提供統一的 HTTP 請求介面，支援：
 * - 內網直連請求
 * - 公網透過雲函式代理請求
 * - Basic 認證
 * - 多種雲開發環境配置
 */

import { store } from '../stores';
import { weBtoa } from './base64';

// ============================================================================
// 介面定義
// ============================================================================

/**
 * 請求參數介面
 *
 * @interface RequestParams
 */
interface RequestParams {
  /** API 路徑（如 '/musiclist'） */
  url: string;
  /** HTTP 方法 */
  method?:
    | 'OPTIONS'
    | 'GET'
    | 'HEAD'
    | 'POST'
    | 'PUT'
    | 'DELETE'
    | 'TRACE'
    | 'CONNECT';
  /** 請求資料 */
  data?: any;
  /** 超時時間（毫秒） */
  timeout?: number;
}

// ============================================================================
// 雲開發實例管理
// ============================================================================

/**
 * 雲開發實例緩存
 * 避免重複初始化
 */
let cachedCloudInstance: Promise<WxCloud>;

/**
 * 取得共享雲開發實例
 *
 * 用於跨帳號雲開發資源共享場景
 *
 * @returns 雲開發實例
 */
const getSharedCloudInstance = async () => {
  const cloud = new wx.cloud.Cloud({
    resourceAppid: import.meta.env.VITE_CLOUD_RESOURCE_APPID,
    resourceEnv: import.meta.env.VITE_CLOUD_RESOURCE_ENV,
  });
  await cloud.init();
  return cloud;
};

/**
 * 取得雲托管服務實例
 *
 * 將雲函式呼叫轉換為 HTTP 請求到雲托管服務
 *
 * @returns 模擬的雲開發實例
 */
const getHostedCloudInstance = () => {
  /**
   * 模擬 callFunction 方法
   * 將請求轉發到雲托管服務
   */
  const callFunction = ({
    name,
    data,
    method,
    success,
    fail,
    complete,
  }: {
    name: string;
    method?: RequestParams['method'];
    data: RequestParams & {
      headers: {
        Authorization?: string;
      };
    };
    success: (res: any) => void;
    fail: (err: any) => void;
    complete: () => void;
  }) => {
    wx.request({
      url: `${import.meta.env.VITE_CLOUD_HOSTED_SERVER}/${name}`,
      method: method || 'POST',
      data,
      success: (res) => {
        // 非 200 狀態碼或返回錯誤時呼叫 fail
        if (res.statusCode !== 200 || res.data?.name === 'Error') {
          return fail(res.data);
        }
        // 將結果包裝為雲函式返回格式
        success({ result: res.data });
      },
      fail,
      complete,
    });
  };

  return Promise.resolve({
    callFunction,
  }) as Promise<WxCloud>;
};

/**
 * 取得雲開發實例
 *
 * 根據環境變數配置，自動選擇適合的雲開發方式：
 * 1. 自有雲環境（VITE_CLOUD_ENV）
 * 2. 共享雲環境（VITE_CLOUD_RESOURCE_ENV）
 * 3. 雲托管服務（VITE_CLOUD_HOSTED_SERVER）
 *
 * @returns 雲開發實例
 * @throws 當所有配置都未設定時拋出錯誤
 *
 * @example
 * ```ts
 * const cloud = await getCloudInstance();
 * cloud.callFunction({ name: 'musictag', data: {...} });
 * ```
 */
export const getCloudInstance = () => {
  // 返回緩存的實例
  if (cachedCloudInstance) {
    return cachedCloudInstance;
  }

  // 優先使用自有雲環境
  if (import.meta.env.VITE_CLOUD_ENV) {
    wx.cloud.init({
      env: import.meta.env.VITE_CLOUD_ENV,
    });
    cachedCloudInstance = Promise.resolve(wx.cloud);
    return cachedCloudInstance;
  }

  // 其次使用共享雲環境
  if (import.meta.env.VITE_CLOUD_RESOURCE_ENV) {
    cachedCloudInstance = getSharedCloudInstance();
  }
  // 最後使用雲托管服務
  else if (import.meta.env.VITE_CLOUD_HOSTED_SERVER) {
    cachedCloudInstance = getHostedCloudInstance();
  }
  // 無配置時拋出錯誤
  else {
    throw new Error('服务配置缺失');
  }

  return cachedCloudInstance;
};

// ============================================================================
// HTTP 請求函式
// ============================================================================

/**
 * 發送 HTTP 請求
 *
 * 根據域名自動選擇請求方式：
 * - 內網域名：直接發送請求
 * - 公網域名：透過雲函式代理請求
 *
 * 自動處理：
 * - Basic 認證
 * - 協定補全
 * - 錯誤處理
 *
 * @param params - 請求參數
 * @returns Promise，解決時返回 { data, statusCode }
 *
 * @example
 * ```ts
 * const res = await request<{ version: string }>({
 *   url: '/getversion',
 * });
 * console.log(res.data.version);
 * ```
 */
export const request = <T>({ url, method, data, timeout }: RequestParams) => {
  // 準備請求標頭
  const header: {
    Authorization?: string;
  } = {};

  // 取得伺服器設定
  const serverConfig = store
    ? store.serverConfig
    : wx.getStorageSync('serverConfig');
  const { domain, privateDomain, auth, username, password } =
    serverConfig || {};

  // 檢查域名設定
  if (!domain) return Promise.reject('domain error');

  // 設定 Basic 認證標頭
  if (auth && username && password) {
    header.Authorization = `Basic ${weBtoa(username + ':' + password)}`;
  }

  return new Promise<{ data: T; statusCode: number }>(
    async (resolve, reject) => {
      // 自動補全協定
      const prefix = domain.startsWith('http') ? '' : 'http://';

      const options = {
        url: `${prefix}${domain}${url}`,
        method,
        data,
        timeout,
      };

      // ====================================================================
      // 內網直連
      // ====================================================================
      if (domain === privateDomain) {
        wx.request({
          ...options,
          header,
          success: resolve,
          fail: reject,
        });
      }
      // ====================================================================
      // 公網透過雲函式代理
      // ====================================================================
      else {
        const cloud = await getCloudInstance();
        cloud.callFunction({
          name: 'proxy', // 代理雲函式名稱
          data: {
            ...options,
            headers: header,
          },
          success: (res) =>
            resolve({
              data: res.result as T,
              statusCode: 200,
            }),
          fail: reject,
        });
      }
    },
  );
};
