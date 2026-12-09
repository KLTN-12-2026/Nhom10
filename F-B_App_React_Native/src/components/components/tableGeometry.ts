// Hình học của một bàn: thân bàn + các ghế xung quanh, suy ra từ maxPeople.
// Thuần TypeScript (không phụ thuộc React Native) để dễ kiểm tra.

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface TileLayout {
  W: number; // tổng chiều rộng (gồm ghế)
  H: number; // tổng chiều cao (gồm ghế)
  body: Rect;
  seats: Rect[]; // luôn có đúng `maxPeople` phần tử
}

export const SEAT_T = 8; // độ dày ghế
export const GAP = 4; // khoảng cách ghế - bàn, ghế - ghế
export const BODY_H = 64;
export const BODY_MIN_W = 64;
export const SEAT_LEN = 30; // chiều dài mỗi ghế (co lại nếu bàn quá dài)

// Chia ghế quanh bàn:
//  - từ 4 ghế trở lên: mỗi đầu bàn (trái/phải) 1 ghế, phần còn lại chia đều cạnh trên/dưới
//  - dưới 4 ghế: chỉ xếp ở cạnh trên/dưới
// Ví dụ: 2 -> 1/1, 4 -> trên 1, dưới 1, trái 1, phải 1; 6 -> 2/2 + 2 đầu; 8 -> 3/3 + 2 đầu
export function seatLayout(maxPeople: number) {
  const seats = Math.max(1, Math.floor(maxPeople) || 2);
  const sides = seats >= 4 ? 2 : 0;
  const rest = seats - sides;
  return {
    top: Math.ceil(rest / 2),
    bottom: Math.floor(rest / 2),
    left: sides ? 1 : 0,
    right: sides ? 1 : 0,
  };
}

// maxWidth: bề rộng tối đa cho cả bàn + ghế (để bàn rất dài không tràn màn hình)
export function computeTileLayout(
  maxPeople: number,
  maxWidth: number,
): TileLayout {
  const { top, bottom, left, right } = seatLayout(maxPeople);
  const hasSides = left + right > 0;
  const sideW = hasSides ? SEAT_T + GAP : 0;
  const perRow = Math.max(top, bottom, 1);

  let len = SEAT_LEN;
  const maxBodyW = maxWidth - 2 * sideW;
  if (perRow * len + (perRow - 1) * GAP > maxBodyW) {
    len = Math.max(10, Math.floor((maxBodyW - (perRow - 1) * GAP) / perRow));
  }

  const rowW = (n: number) => n * len + Math.max(0, n - 1) * GAP;
  const bodyW = Math.max(BODY_MIN_W, rowW(perRow));
  const bodyX = sideW;
  const bodyY = SEAT_T + GAP;
  const W = bodyW + 2 * sideW;
  const H = BODY_H + 2 * (SEAT_T + GAP);

  const seats: Rect[] = [];
  const row = (n: number, y: number) => {
    const startX = bodyX + (bodyW - rowW(n)) / 2;
    for (let i = 0; i < n; i++) {
      seats.push({ x: startX + i * (len + GAP), y, w: len, h: SEAT_T });
    }
  };
  row(top, 0);
  row(bottom, bodyY + BODY_H + GAP);

  const sideLen = BODY_H - 16;
  const sideY = bodyY + (BODY_H - sideLen) / 2;
  if (left) seats.push({ x: 0, y: sideY, w: SEAT_T, h: sideLen });
  if (right)
    seats.push({ x: bodyX + bodyW + GAP, y: sideY, w: SEAT_T, h: sideLen });

  return { W, H, body: { x: bodyX, y: bodyY, w: bodyW, h: BODY_H }, seats };
}
