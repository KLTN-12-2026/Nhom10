// UTC 0h của đúng ngày lịch (năm/tháng/ngày) mà người dùng thấy trên máy
export const toUTCMidnight = (d: Date) =>
  Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
