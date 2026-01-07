/**
 * @file utils/color.ts
 * @description 顏色處理工具 - 從圖片提取主色調
 *
 * 此模組提供從圖片提取顏色的功能，用於：
 * - 從專輯封面提取主題色
 * - 確保提取的顏色適合作為白色文字的背景
 * - 自動調暗過亮的顏色
 */

// ============================================================================
// 內部工具函式
// ============================================================================

/**
 * 判斷顏色是否適合作為白色文字的背景
 *
 * 使用 YIQ 色彩模型計算亮度值，
 * 亮度超過 120 表示顏色較亮，適合加深後使用
 *
 * @param r - 紅色分量 (0-255)
 * @param g - 綠色分量 (0-255)
 * @param b - 藍色分量 (0-255)
 * @returns 是否需要調暗處理
 */
function isColorSuitableForWhiteText(r: number, g: number, b: number) {
  // YIQ 亮度公式：Y = 0.299*R + 0.587*G + 0.114*B
  const brightness = (r * 299 + g * 587 + b * 114) / 1000;
  return brightness > 120;
}

/**
 * 將顏色調暗
 *
 * @param r - 紅色分量 (0-255)
 * @param g - 綠色分量 (0-255)
 * @param b - 藍色分量 (0-255)
 * @param amount - 調暗程度（預設 40）
 * @returns RGB 顏色字串
 */
function darkenColor(r: number, g: number, b: number, amount = 40) {
  // 確保結果在 0-255 範圍內
  r = Math.max(0, Math.min(255, r - amount));
  g = Math.max(0, Math.min(255, g - amount));
  b = Math.max(0, Math.min(255, b - amount));
  return `rgb(${r}, ${g}, ${b})`;
}

/**
 * 調整背景色以適合白色文字
 *
 * 如果顏色太亮，會自動調暗以確保可讀性
 *
 * @param r - 紅色分量 (0-255)
 * @param g - 綠色分量 (0-255)
 * @param b - 藍色分量 (0-255)
 * @returns 調整後的 RGB 顏色字串
 */
function adjustBackgroundForWhiteText(r: number, g: number, b: number) {
  if (isColorSuitableForWhiteText(r, g, b)) {
    // 顏色太亮，需要調暗
    return darkenColor(r, g, b);
  } else {
    // 顏色適中，直接使用
    return `rgb(${r}, ${g}, ${b})`;
  }
}

// ============================================================================
// 匯出函式
// ============================================================================

/**
 * 從 RGBA 像素陣列計算平均顏色
 *
 * @param rgbaValues - RGBA 像素值陣列（每 4 個元素為一個像素）
 * @returns 調整後的 RGB 顏色字串
 *
 * @example
 * ```ts
 * const color = getAverageColor([255, 128, 64, 255, 200, 100, 50, 255]);
 * ```
 */
export function getAverageColor(rgbaValues: number[]) {
  let rSum = 0,
    gSum = 0,
    bSum = 0;

  // 遍歷所有像素，累加 RGB 值
  for (let i = 0; i < rgbaValues.length; i += 4) {
    rSum += rgbaValues[i]; // R
    gSum += rgbaValues[i + 1]; // G
    bSum += rgbaValues[i + 2]; // B
    // 跳過 Alpha 通道 (i + 3)
  }

  // 計算平均值
  const rAvg = Math.round(rSum / (rgbaValues.length / 3));
  const gAvg = Math.round(gSum / (rgbaValues.length / 3));
  const bAvg = Math.round(bSum / (rgbaValues.length / 3));

  // 調整顏色以適合白色文字
  return adjustBackgroundForWhiteText(rAvg, gAvg, bAvg);
}

/**
 * 從圖片 URL 提取主色調
 *
 * 使用 Canvas 將圖片縮小到 3x3 像素，
 * 然後計算所有像素的平均顏色作為主色調
 *
 * @param url - 圖片 URL
 * @returns Promise，解決時返回 RGB 顏色字串
 *
 * @example
 * ```ts
 * const color = await getImageColor('https://example.com/cover.jpg');
 * // 返回 'rgb(120, 80, 60)'
 * ```
 */
export async function getImageColor(url: string) {
  // 建立離屏 Canvas（3x3 像素）
  const canvas = wx.createOffscreenCanvas({ type: '2d', width: 3, height: 3 });
  const context = canvas.getContext('2d');

  // 載入圖片
  const image = canvas.createImage();
  await new Promise((resolve, reject) => {
    image.onload = resolve;
    image.onerror = reject;
    image.src = url;
  });

  // 清除 Canvas 並繪製圖片（縮小到 3x3）
  context.clearRect(0, 0, 3, 3);
  context.drawImage(image, 0, 0, 3, 3);

  // 取得所有像素的顏色資料
  const { data: colors } = context.getImageData(0, 0, 3, 3);

  // 計算平均顏色
  return getAverageColor(colors);
}
