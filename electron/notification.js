import { Notification } from 'electron';

export async function showBudgetNotification({ title, body }) {
  try {
    if (!Notification.isSupported()) {
      return {
        shown: false,
        message: '系统通知暂不可用，提醒已记录到提醒中心。',
      };
    }

    const notification = new Notification({
      title,
      body,
      silent: false,
    });
    notification.show();
    return { shown: true };
  } catch {
    return {
      shown: false,
      message: '系统通知暂不可用，提醒已记录到提醒中心。',
    };
  }
}
