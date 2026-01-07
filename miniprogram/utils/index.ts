/**
 * @file utils/index.ts
 * @description 工具函式索引 - 匯出所有工具函式
 *
 * 此檔案作為工具函式模組的入口點，
 * 統一匯出各種工具函式供其他模組使用。
 */

// ============================================================================
// 模組匯出
// ============================================================================

/** 顏色處理工具：從圖片提取主色調 */
export { getImageColor, getAverageColor } from './color';

/** 排程工具：Cron 表達式生成 */
export { generateCron, CronType } from './cron';

/** HTTP 請求工具：封裝 API 請求和雲函式呼叫 */
export { request, getCloudInstance } from './request';

// ============================================================================
// 全域資料存取
// ============================================================================

/**
 * 取得全域資料
 *
 * 從 App 實例的 globalData 中讀取指定鍵的值
 *
 * @param key - 資料鍵名
 * @returns 對應的資料值
 *
 * @example
 * ```ts
 * const musiclist = getGlobalData('musiclist');
 * ```
 */
export const getGlobalData = (key: keyof IAppOption['globalData']) => {
  return getApp().globalData?.[key];
};

/**
 * 設定全域資料
 *
 * 將資料儲存到 App 實例的 globalData 中
 *
 * @param key - 資料鍵名
 * @param value - 要儲存的值
 *
 * @example
 * ```ts
 * setGlobalData('musiclist', data);
 * ```
 */
export const setGlobalData = (
  key: keyof IAppOption['globalData'],
  value: any,
) => {
  const { globalData } = getApp();
  if (globalData) globalData[key] = value;
};

// ============================================================================
// 通用工具函式
// ============================================================================

/**
 * 空函式
 *
 * 用於佔位或預設回呼
 */
export const noop = () => {};

/**
 * 從陣列中隨機取得一個元素
 *
 * @param arr - 來源陣列
 * @returns 隨機選取的元素
 *
 * @example
 * ```ts
 * const item = random(['a', 'b', 'c']);
 * ```
 */
export const random = <T>(arr: T[]) =>
  arr[Math.floor(Math.random() * arr.length)];

/**
 * 安全的 JSON 解析
 *
 * 解析 JSON 字串，發生錯誤時返回預設值而非拋出例外
 *
 * @param str - JSON 字串
 * @param defaultValue - 解析失敗時的預設值
 * @returns 解析結果或預設值
 *
 * @example
 * ```ts
 * const config = safeJSONParse<Config>(jsonStr, {});
 * ```
 */
export const safeJSONParse = <T>(
  str: string,
  defaultValue?: T,
): T | undefined => {
  try {
    return JSON.parse(str);
  } catch (err) {
    console.log(err);
    return defaultValue;
  }
};

// ============================================================================
// 日期時間工具
// ============================================================================

/**
 * 格式化數字為兩位數
 *
 * @param n - 要格式化的數字
 * @returns 兩位數字串（如 '01', '12'）
 */
const formatNumber = (n: number) => {
  const s = n.toString();
  return s[1] ? s : '0' + s;
};

/**
 * 格式化日期時間
 *
 * 將 Date 物件格式化為 'YYYY/MM/DD HH:mm:ss' 格式
 *
 * @param date - 日期物件
 * @returns 格式化後的字串
 *
 * @example
 * ```ts
 * const str = formatTime(new Date()); // '2024/01/15 10:30:00'
 * ```
 */
export const formatTime = (date: Date) => {
  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hour = date.getHours();
  const minute = date.getMinutes();
  const second = date.getSeconds();

  return (
    [year, month, day].map(formatNumber).join('/') +
    ' ' +
    [hour, minute, second].map(formatNumber).join(':')
  );
};

// ============================================================================
// 網路工具
// ============================================================================

/**
 * 移除 URL 的協定前綴
 *
 * @param domain - 包含協定的 URL
 * @returns 移除 http:// 或 https:// 後的字串
 *
 * @example
 * ```ts
 * removeProtocol('https://example.com'); // 'example.com'
 * ```
 */
export const removeProtocol = (domain?: string) => {
  return domain ? domain.replace(/^https?\:\/\//, '') : '';
};

/**
 * 判斷是否為內網域名
 *
 * 檢查域名是否符合以下條件：
 * - 以 'local.' 開頭
 * - 以 '.local' 結尾
 * - 符合私有 IP 位址範圍（10.x.x.x、172.16-31.x.x、192.168.x.x）
 *
 * @param domain - 要檢查的域名
 * @returns 是否為內網域名
 *
 * @example
 * ```ts
 * isPrivateDomain('192.168.1.100:8888'); // true
 * isPrivateDomain('example.com');         // false
 * ```
 */
export const isPrivateDomain = (domain: string = '') => {
  const ip = removeProtocol(domain).split(':')[0];

  // 檢查 local 域名
  if (/^local\./.test(ip) || /\.local$/.test(ip)) {
    return true;
  }

  // 檢查私有 IP 位址範圍
  const privateIPRegex =
    /^(?:10(?:\.\d{1,3}){3}|172\.(?:1[6-9]|2[0-9]|3[0-1])(?:\.\d{1,3}){2}|192\.168(?:\.\d{1,3}){2})$/;
  return privateIPRegex.test(ip);
};

/**
 * 延遲執行
 *
 * 返回一個在指定時間後解決的 Promise
 *
 * @param time - 延遲時間（毫秒）
 * @returns Promise
 *
 * @example
 * ```ts
 * await sleep(1000); // 等待 1 秒
 * ```
 */
export const sleep = (time?: number) => {
  return new Promise((resolve) => {
    setTimeout(() => resolve(null), time);
  });
};

/**
 * 解析帶認證資訊的 URL
 *
 * 支援格式：
 * - 'domain.com'
 * - 'username:password@domain.com'
 *
 * @param url - 要解析的 URL
 * @returns 解析後的設定物件
 *
 * @example
 * ```ts
 * parseAuthUrl('admin:123456@192.168.1.100:8888');
 * // {
 * //   domain: '192.168.1.100:8888',
 * //   privateDomain: '192.168.1.100:8888',
 * //   auth: true,
 * //   username: 'admin',
 * //   password: '123456'
 * // }
 * ```
 */
export const parseAuthUrl = (url: string = '') => {
  // 移除末尾斜線並按 @ 分割
  const values = url.trim().replace(/\/$/, '').split('@');

  // 無認證資訊的情況
  if (values.length <= 1) {
    const domain = values[0];
    const isPrivate = isPrivateDomain(domain);
    return {
      domain,
      [isPrivate ? 'privateDomain' : 'publicDomain']: domain,
    };
  }

  // 有認證資訊的情況
  const [account, domain] = values;
  const [username, password] = account.split(':');
  const isPrivate = isPrivateDomain(domain);

  return {
    domain,
    [isPrivate ? 'privateDomain' : 'publicDomain']: domain,
    auth: !!username && !!password,
    username,
    password,
  };
};
