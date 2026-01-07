/**
 * @file pages/schedule/index.ts
 * @description 定時播放頁面 - 設定定時播放和自動化任務
 *
 * 此頁面用於設定和管理定時任務，支援：
 * - 單次、每天、每週、工作日、節假日等執行頻率
 * - 多種任務類型（播放歌曲、播放清單、TTS、設定音量等）
 * - Cron 表達式生成和解析
 * - 任務列表管理
 */

import 'intl';
import { Device } from '@/miniprogram/types';
import {
  generateCron,
  CronType,
  request,
  safeJSONParse,
} from '../../utils/index';
import { CronExpressionParser } from 'cron-parser';
import { store } from '@/miniprogram/stores';

// ============================================================================
// 介面定義
// ============================================================================

/**
 * 定時任務介面
 *
 * @interface Schedule
 */
interface Schedule {
  /** 目標裝置 ID */
  did: string;
  /** 任務類型 ID */
  name: string;
  /** Cron 表達式 */
  expression: string;
  /** 任務參數（如歌曲名稱、音量值等） */
  arg1?: string | number;
}

// ============================================================================
// 頁面定義
// ============================================================================

Page({
  /**
   * 頁面資料
   */
  data: {
    /** 可用裝置列表 */
    devices: [] as {
      did: string;
      name: string;
    }[],

    /** 執行頻率類型 */
    types: ['單次', '每天', '每週'],

    /**
     * 任務類型列表
     * id: 任務 ID（用於 API）
     * name: 任務名稱（顯示用）
     * arg: 是否需要參數
     * argType: 參數類型
     */
    tasks: [
      { id: 'play', name: '播放歌曲', arg: true },
      { id: 'play_music_list', name: '播放清單', arg: true },
      { id: 'tts', name: '文字轉語音', arg: true },
      { id: 'refresh_music_list', name: '刷新播放清單', arg: false },
      { id: 'set_volume', name: '設定音量', arg: true, argType: 'number' },
      { id: 'set_play_type', name: '設定播放類型', arg: true },
      {
        id: 'set_pull_ask',
        name: '設定是否拉取對話記錄，每天定時關閉，可緩解風控問題',
        arg: true,
      },
      {
        id: 'reinit',
        name: '重新初始化，每天執行一次可緩解登入失效問題',
        arg: false,
      },
      { id: 'stop', name: '關機', arg: false },
    ],

    /** 播放類型選項 */
    playTypes: [
      { id: 0, name: '單曲循環' },
      { id: 1, name: '全部循環' },
      { id: 2, name: '隨機播放' },
      { id: 3, name: '單曲播放' },
      { id: 4, name: '順序播放' },
    ],

    /** 當前選擇的執行頻率索引（預設：每天） */
    typeIndex: 1,
    /** 當前選擇的裝置索引 */
    deviceIndex: 0,
    /** 當前選擇的任務類型索引 */
    taskIndex: 0,
    /** 任務參數值 */
    taskArg: undefined as string | number | undefined,
    /** 當前選擇的播放類型索引 */
    playTypeIndex: 0,
    /** 執行時間 */
    time: '08:00',
    /** 星期幾標籤 */
    weekdays: ['日', '一', '二', '三', '四', '五', '六'],
    /** 選中的星期幾（預設：週一到週五） */
    selectedWeekdays: [false, true, true, true, true, true, false],
    /** 已設定的定時任務列表 */
    schedules: [] as Schedule[],
    /** 下次執行資訊 */
    nextExecution: {
      date: null as string | null,
      task: '暫無定時任務',
    },
    /** 伺服器原始設定（用於儲存時合併） */
    _settings: {},
  },

  /**
   * 頁面載入
   *
   * 初始化頁面資料和載入已設定的任務
   */
  onLoad() {
    this.loadAd();
    this.loadSchedules();

    // 如果支援節假日功能，新增對應選項
    if (store.feature.scheduleHolidays) {
      this.setData({
        types: ['單次', '每天', '每週', '工作日', '節假日'],
      });
    }
  },

  /**
   * 載入插屏廣告
   */
  loadAd() {
    if (!wx.createInterstitialAd) {
      return;
    }
    if (!store.feature.ad) {
      return;
    }
    const interstitialAd = wx.createInterstitialAd({
      adUnitId: 'adunit-8c7b9cad4f6b1d28',
    });
    interstitialAd.onError((err) => {
      console.error('插屏廣告載入失敗', err);
    });
    interstitialAd.show().catch((err) => {
      console.error('插屏廣告顯示失敗', err);
    });
  },

  /**
   * 計算最近一次執行時間
   *
   * 遍歷所有定時任務，找出最近即將執行的任務
   */
  calculateNextExecution() {
    const { schedules } = this.data;

    // 無任務時顯示提示
    if (!schedules || schedules.length === 0) {
      this.setData({
        nextExecution: {
          date: null,
          task: '暫無定時任務',
        },
      });
      return;
    }

    // 解析每個任務的 Cron 表達式，計算下次執行時間
    const dates = schedules.map((item) => {
      const cron = CronExpressionParser.parse(item.expression, {
        startDate: new Date(),
      });
      return {
        date: cron.next().toDate(),
        name: item.name,
        arg1: item.arg1,
      };
    });

    // 按時間排序，取最近的一個
    const [nextExecution] = dates
      .flat()
      .sort((a, b) => (a.date > b.date ? 1 : -1));

    // 輔助函式：根據 ID 找任務名稱
    const findTask = (id: string) =>
      this.data.tasks.find((item) => item.id === id);
    const findPlayType = (id?: string | number) =>
      this.data.playTypes.find((item) => item.id === id);

    this.setData({
      nextExecution: nextExecution
        ? {
            date: nextExecution.date.toLocaleString(),
            task: `${findTask(nextExecution.name)?.name?.split('，')[0] || ''} ${nextExecution.name === 'set_play_type' ? findPlayType(nextExecution.arg1)?.name : nextExecution.arg1 || ''}`,
          }
        : {
            date: null,
            task: '暫無即將執行的任務',
          },
    });
  },

  /**
   * 載入已儲存的定時任務
   *
   * 從伺服器取得設定並解析 crontab_json
   */
  async loadSchedules() {
    try {
      wx.showLoading({
        title: '載入中',
      });

      // 呼叫 API 取得設定
      const res = await request<{
        devices: Device[];
        crontab_json: string;
      }>({
        url: '/getsetting',
      });

      // 解析 Cron 設定
      const schedules = safeJSONParse(res.data.crontab_json, []);
      const devices = Object.values(res.data.devices);

      // 儲存原始設定供後續修改使用
      this.data._settings = res.data;
      this.setData({ schedules, devices });

      // 計算下次執行時間
      this.calculateNextExecution();
    } catch (e) {
      console.error('載入定時任務失敗', e);
      wx.showToast({
        title: '載入定時任務失敗',
        icon: 'none',
      });
    } finally {
      wx.hideLoading();
    }
  },

  /**
   * 儲存定時任務到伺服器
   *
   * @param schedules - 要儲存的任務列表
   */
  async saveSchedules(schedules: Schedule[]) {
    try {
      wx.showLoading({
        title: '儲存中',
      });

      // 將任務列表序列化並儲存
      await request({
        url: '/savesetting',
        method: 'POST',
        data: {
          ...this.data._settings,
          crontab_json: JSON.stringify(schedules, null, 2),
        },
      });
    } catch (e) {
      console.error('儲存定時任務失敗', e);
      wx.showToast({
        title: '儲存定時任務失敗',
        icon: 'none',
      });
    } finally {
      wx.hideLoading();
    }
  },

  // ==========================================================================
  // 表單事件處理
  // ==========================================================================

  /**
   * 裝置選擇變更
   */
  bindDeviceChange(e: any) {
    this.setData({
      deviceIndex: Number(e.detail.value),
    });
  },

  /**
   * 任務類型選擇變更
   */
  bindTaskChange(e: any) {
    this.setData({
      taskIndex: Number(e.detail.value),
      taskArg: undefined, // 重置參數
    });
  },

  /**
   * 執行頻率選擇變更
   */
  bindTypeChange(e: any) {
    this.setData({
      typeIndex: Number(e.detail.value),
    });
  },

  /**
   * 播放類型選擇變更
   */
  bindPlayTypeChange(e: any) {
    const val = Number(e.detail.value);
    this.setData({
      playTypeIndex: val,
      taskArg: this.data.playTypes[val].id,
    });
  },

  /**
   * 時間選擇器變更
   */
  bindTimeChange(e: any) {
    this.setData({
      time: e.detail.value,
    });
  },

  /**
   * 切換星期幾選擇
   */
  toggleWeekday(e: any) {
    const index = e.currentTarget.dataset.index;
    const selectedWeekdays = [...this.data.selectedWeekdays];
    selectedWeekdays[index] = !selectedWeekdays[index];

    this.setData({
      selectedWeekdays,
    });
  },

  /**
   * 任務參數變更
   */
  bindArgChange(e: any) {
    this.setData({ taskArg: e.detail.value });
  },

  /**
   * 儲存新定時任務
   *
   * 根據表單選項生成 Cron 表達式並儲存任務
   */
  async saveSchedule() {
    const { typeIndex, time, selectedWeekdays } = this.data;

    // 解析時間
    const [hours, minutes] = time.split(':').map(Number);

    let cronType: CronType;
    let cronOptions: any = { hours, minutes };

    // 根據執行頻率類型設定 Cron 參數
    switch (typeIndex) {
      case 0: // 單次
        // 判斷執行日期：如果時間已過則設為明天
        const now = new Date();
        const today = new Date(
          now.getFullYear(),
          now.getMonth(),
          now.getDate(),
          hours,
          minutes,
        );

        const execDate =
          today <= now
            ? new Date(
                now.getFullYear(),
                now.getMonth(),
                now.getDate() + 1,
                hours,
                minutes,
              )
            : today;

        cronType = CronType.ONCE;
        cronOptions.type = cronType;
        cronOptions.date = execDate;
        break;

      case 1: // 每天
      case 3: // 工作日
      case 4: // 節假日
        cronType = CronType.DAILY;
        cronOptions.type = cronType;
        break;

      case 2: // 每週
        cronType = CronType.WEEKLY;
        cronOptions.type = cronType;

        // 取得選中的星期幾
        const weekdays = selectedWeekdays
          .map((selected, index) => (selected ? index : -1))
          .filter((index) => index !== -1);

        if (weekdays.length === 0) {
          wx.showToast({
            title: '請至少選擇一天',
            icon: 'none',
          });
          return;
        }

        cronOptions.daysOfWeek = weekdays;
        break;
    }

    try {
      // 生成 Cron 表達式
      let expression = generateCron(cronOptions);

      // 新增工作日/節假日標記
      if (typeIndex === 3) {
        expression += ' #workday';
      } else if (typeIndex === 4) {
        expression += ' #offday';
      }

      // 建構新任務物件
      const newSchedule: Schedule = {
        did: this.data.devices[this.data.deviceIndex].did,
        name: this.data.tasks[this.data.taskIndex].id,
        arg1: this.data.taskArg,
        expression,
      };

      // 特殊處理：set_pull_ask 需要轉換為 enable/disable
      if (newSchedule.name === 'set_pull_ask') {
        newSchedule.arg1 = newSchedule.arg1 ? 'enable' : 'disable';
      }

      // 新增到任務列表並儲存
      const schedules = [...this.data.schedules, newSchedule];

      await this.saveSchedules(schedules);
      this.setData({ schedules });
      this.calculateNextExecution();
    } catch (error) {
      wx.showToast({
        title: `設定失敗: ${error.message}`,
        icon: 'none',
      });
    }
  },

  /**
   * 刪除定時任務
   *
   * @param e - 事件物件，包含任務索引
   */
  async deleteSchedule(e: any) {
    const idx = e.currentTarget.dataset.index;

    // 從列表中移除
    const schedules = this.data.schedules.filter((_, index) => index !== idx);

    // 儲存更新後的列表
    await this.saveSchedules(schedules);
    this.setData({ schedules });
    this.calculateNextExecution();

    wx.showToast({
      title: '已刪除',
      icon: 'success',
    });
  },
});
