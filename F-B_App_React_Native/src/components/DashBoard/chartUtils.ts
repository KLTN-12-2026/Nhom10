// Phần tính toán THUẦN của biểu đồ doanh thu (không phụ thuộc React / React Native),
// nên test được bằng Node. RevenueChart.tsx chỉ việc vẽ theo các số này.

/* ============================== Kiểu dữ liệu ============================== */

export type ChartMode = "year" | "month";

export interface ChartPoint {
  x: string; // "Jan".."Dec" hoặc "1".."31"
  y: number;
}

export interface ChartData {
  mode: ChartMode;
  customer: ChartPoint[];
  staff: ChartPoint[];
  total: ChartPoint[];
}

// Một dòng API /get-data-chart (Postgres trả số dạng chuỗi)
export interface ChartRow {
  month: string | number;
  year: string | number;
  day?: string | number; // chỉ có khi lấy theo ngày
  total_price: string | number;
  customer_price: string | number;
  staff_price: string | number;
}

export interface ChartSeries {
  key: string;
  label: string; // tên trong chú thích
  tipLabel: string; // tên ngắn trong tooltip
  color: string;
  data: ChartPoint[];
}

/* ============================== Dựng dữ liệu ============================== */

export const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

type Field = "customer_price" | "staff_price" | "total_price";

export const daysInMonth = (year: number, month: number) =>
  new Date(year, month, 0).getDate();

export const emptyChartData = (mode: ChartMode = "year"): ChartData => {
  const zeros = () => MONTHS.map((x) => ({ x, y: 0 }));
  return { mode, customer: zeros(), staff: zeros(), total: zeros() };
};

// Luôn tạo mảng MỚI đủ 12 tháng (hoặc đủ số ngày của tháng); kỳ không có doanh thu = 0.
export function buildChartData(
  rows: ChartRow[],
  mode: ChartMode,
  year: number,
  month: number,
): ChartData {
  const isMonth = mode === "month";
  const byPeriod = new Map<number, ChartRow>(
    rows.map((r) => [Number(isMonth ? r.day : r.month), r]),
  );
  const labels = isMonth
    ? Array.from({ length: daysInMonth(year, month) }, (_, i) => String(i + 1))
    : MONTHS;

  const series = (field: Field): ChartPoint[] =>
    labels.map((x, i) => ({ x, y: Number(byPeriod.get(i + 1)?.[field]) || 0 }));

  return {
    mode,
    customer: series("customer_price"),
    staff: series("staff_price"),
    total: series("total_price"),
  };
}

export const SERIES_META = {
  customer: {
    label: "Đặt trước (app)",
    tipLabel: "Đặt trước",
    color: "#1b7f63",
  },
  staff: { label: "Tại nhà hàng", tipLabel: "Tại nhà hàng", color: "#4f4fe9" },
  total: { label: "Tổng cộng", tipLabel: "Tổng cộng", color: "#f5b942" },
} as const;

// Mọi thứ RevenueChart cần, tính 1 lần từ ChartData
export function deriveChart(chart: ChartData) {
  const labels = chart.total.map((p) => p.x);
  const xTicks =
    chart.mode === "month"
      ? labels.filter((_, i) => i === 0 || (i + 1) % 5 === 0) // 1, 5, 10, ...
      : MONTHS.filter((_, i) => i % 2 === 0); // Jan, Mar, May, ...
  const make = (key: keyof typeof SERIES_META): ChartSeries => ({
    key,
    ...SERIES_META[key],
    data: chart[key],
  });
  const yMax = Math.max(
    0,
    ...chart.customer.map((p) => p.y),
    ...chart.staff.map((p) => p.y),
    ...chart.total.map((p) => p.y),
  );
  return {
    labels,
    xTicks,
    yMax, // dùng chung cho cả hai chart để so sánh được với nhau
    split: [make("customer"), make("staff")],
    total: [make("total")],
  };
}

/* ============================== Định dạng số ============================== */

// 1500000 -> "1.5M", 45000 -> "45K", 800 -> "800"
export const shortMoney = (v: number) =>
  v >= 1000000
    ? `${+(v / 1000000).toFixed(1)}M`
    : v >= 1000
      ? `${+(v / 1000).toFixed(1)}K`
      : `${v}`;

// 1250000 -> "1.250.000 VND" (tự định dạng, không phụ thuộc Intl của Hermes)
export const formatVnd = (v: number) =>
  `${String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ".")} VND`;

/* ============================== Thang đo ============================== */

// Trục Y "đẹp": bước 1/2/5 x 10^k, đỉnh luôn >= giá trị lớn nhất.
export function niceScale(maxValue: number, tickCount = 5) {
  if (!(maxValue > 0)) return { max: 1000, ticks: [0, 500, 1000] };
  const rawStep = maxValue / tickCount;
  const pow = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const f = rawStep / pow;
  const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * pow;
  const n = Math.ceil(maxValue / step - 1e-9);
  return {
    max: n * step,
    ticks: Array.from({ length: n + 1 }, (_, i) => i * step),
  };
}

export interface Padding {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface ChartLayout {
  width: number;
  height: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
  count: number;
  stepX: number;
  xAt: (i: number) => number;
  yAt: (v: number) => number;
}

// Điểm đầu nằm sát lề trái, điểm cuối sát lề phải; trục Y chạy 0..yMax.
export function makeLayout(
  width: number,
  height: number,
  pad: Padding,
  count: number,
  yMax: number,
): ChartLayout {
  const left = pad.left;
  const right = width - pad.right;
  const top = pad.top;
  const bottom = height - pad.bottom;
  const plotW = Math.max(0, right - left);
  const plotH = Math.max(0, bottom - top);
  const stepX = count > 1 ? plotW / (count - 1) : 0;
  return {
    width,
    height,
    left,
    right,
    top,
    bottom,
    count,
    stepX,
    xAt: (i) => (count > 1 ? left + i * stepX : left + plotW / 2),
    yAt: (v) =>
      yMax > 0
        ? bottom - (Math.min(Math.max(v, 0), yMax) / yMax) * plotH
        : bottom,
  };
}

/* ============================== Chạm / chọn điểm ============================== */

const clamp = (v: number, lo: number, hi: number) =>
  Math.min(Math.max(v, lo), hi);

export function nearestIndex(layout: ChartLayout, tx: number) {
  if (layout.count <= 1) return 0;
  return clamp(
    Math.round((tx - layout.left) / layout.stepX),
    0,
    layout.count - 1,
  );
}

export function distToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return Math.hypot(px - ax, py - ay);
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / len2, 0, 1);
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

// Chạm tại (tx, ty): chỉ trúng khi ngón tay nằm trong `radius` px quanh một ĐƯỜNG
// (không phải cả cột dọc như voronoi). Trả về chỉ số điểm gần nhất theo trục X, hoặc null.
export function hitTest(
  layout: ChartLayout,
  values: number[][], // mỗi phần tử = các giá trị y của một đường
  tx: number,
  ty: number,
  radius: number,
): number | null {
  if (layout.count === 0) return null;
  if (
    tx < layout.left - radius ||
    tx > layout.right + radius ||
    ty < layout.top - radius ||
    ty > layout.bottom + radius
  ) {
    return null;
  }
  const idx = nearestIndex(layout, tx);
  const from = Math.max(0, idx - 1);
  const to = Math.min(layout.count - 1, idx + 1);
  for (const line of values) {
    for (let i = from; i <= to; i++) {
      const ax = layout.xAt(i);
      const ay = layout.yAt(line[i] ?? 0);
      const d =
        i < to
          ? distToSegment(
              tx,
              ty,
              ax,
              ay,
              layout.xAt(i + 1),
              layout.yAt(line[i + 1] ?? 0),
            )
          : Math.hypot(tx - ax, ty - ay);
      if (d <= radius) return idx;
    }
  }
  return null;
}

// Đặt tooltip phía trên điểm cao nhất; thiếu chỗ thì xuống dưới; luôn nằm trong khung chart.
export function placeTooltip(
  anchorX: number,
  anchorY: number,
  w: number,
  h: number,
  bounds: { width: number; height: number },
  gap = 12,
  margin = 4,
) {
  const x = clamp(
    anchorX - w / 2,
    margin,
    Math.max(margin, bounds.width - w - margin),
  );
  let y = anchorY - h - gap;
  if (y < margin) y = anchorY + gap;
  y = clamp(y, margin, Math.max(margin, bounds.height - h - margin));
  return { x, y };
}
