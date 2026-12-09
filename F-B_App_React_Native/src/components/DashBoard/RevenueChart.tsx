// Biểu đồ đường tự vẽ bằng react-native-svg.
//  - Mỗi chart TỰ giữ state tooltip của mình -> chạm chart này không thể làm chart kia hiện tooltip.
//  - Chỉ nhận cú CHẠM (tap): ngón tay dịch chuyển nhiều hoặc giữ lâu = đang cuộn, bỏ qua.
//  - Chỉ trúng khi chạm gần một đường (bán kính HIT_RADIUS), không phải cả cột dọc.
import { memo, useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Easing,
  GestureResponderEvent,
  LayoutChangeEvent,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Svg, {
  Circle,
  G,
  Line,
  Polyline,
  Text as SvgText,
} from "react-native-svg";
import {
  ChartSeries,
  formatVnd,
  hitTest,
  makeLayout,
  niceScale,
  Padding,
  placeTooltip,
  shortMoney,
} from "./chartUtils";

const PADDING: Padding = { left: 52, right: 14, top: 16, bottom: 28 };
const HIT_RADIUS = 20; // px quanh đường được tính là "chạm trúng"
const TAP_SLOP = 10; // dịch quá ngần này px = đang cuộn
const TAP_MAX_MS = 400; // giữ lâu hơn = không phải tap
const TOOLTIP_TTL = 5000; // tự tắt tooltip sau 5 giây

interface Props {
  series: ChartSeries[]; // các đường, cùng độ dài và cùng thứ tự nhãn X
  labels: string[]; // nhãn X của từng điểm
  xTicks: string[]; // nhãn X nào được hiển thị trên trục
  yMax: number; // đỉnh trục Y dùng chung giữa các chart
  mode: string; // đổi mode -> chạy animation và tắt tooltip
  tooltipTitle: (label: string) => string;
  height?: number;
}

interface TouchStart {
  lx: number; // vị trí trong vùng chart (để xác định đường được chạm)
  ly: number;
  px: number; // vị trí trên màn hình (để đo ngón tay có dịch chuyển không)
  py: number;
  t: number;
}

function RevenueChartBase({
  series,
  labels,
  xTicks,
  yMax,
  mode,
  tooltipTitle,
  height = 350,
}: Props) {
  const [width, setWidth] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [tip, setTip] = useState({ w: 0, h: 0 });

  const fade = useRef(new Animated.Value(1)).current;
  const firstRun = useRef(true);
  const touch = useRef<TouchStart | null>(null);

  const scale = useMemo(() => niceScale(yMax), [yMax]);
  const layout = useMemo(
    () => makeLayout(width, height, PADDING, labels.length, scale.max),
    [width, height, labels.length, scale.max],
  );
  const values = useMemo(
    () => series.map((s) => s.data.map((p) => p.y)),
    [series],
  );
  const dotRadius = labels.length > 14 ? 3 : 4.5;

  // Đổi Year <-> Month: tắt tooltip + hiệu ứng hiện dần (bỏ qua lần render đầu)
  useEffect(() => {
    setSelected(null);
    if (firstRun.current) {
      firstRun.current = false;
      return;
    }
    fade.setValue(0);
    const animation = Animated.timing(fade, {
      toValue: 1,
      duration: 500,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [mode, fade]);

  // Tự tắt tooltip sau 5s; chọn điểm khác thì tính lại từ đầu
  useEffect(() => {
    if (selected === null) return;
    const id = setTimeout(() => setSelected(null), TOOLTIP_TTL);
    return () => clearTimeout(id);
  }, [selected]);

  /* ---------- xử lý chạm: chỉ nhận tap, bỏ qua khi đang cuộn ---------- */
  const onTouchStart = (e: GestureResponderEvent) => {
    const n = e.nativeEvent;
    touch.current =
      n.touches.length > 1
        ? null
        : {
            lx: n.locationX,
            ly: n.locationY,
            px: n.pageX,
            py: n.pageY,
            t: Date.now(),
          };
  };

  const onTouchMove = (e: GestureResponderEvent) => {
    const start = touch.current;
    if (!start) return;
    const n = e.nativeEvent;
    if (Math.hypot(n.pageX - start.px, n.pageY - start.py) > TAP_SLOP) {
      touch.current = null; // đang cuộn / kéo -> không phải tap
    }
  };

  const onTouchEnd = () => {
    const start = touch.current;
    touch.current = null;
    if (!start || Date.now() - start.t > TAP_MAX_MS) return;
    const idx = hitTest(layout, values, start.lx, start.ly, HIT_RADIUS);
    // Chạm ra ngoài đường -> tắt; chạm lại đúng điểm đang chọn -> tắt
    setSelected((prev) => (idx === null || idx === prev ? null : idx));
  };

  const onTouchCancel = () => {
    touch.current = null;
  };

  /* ---------- dữ liệu tooltip ---------- */
  const active =
    selected !== null && selected < labels.length ? selected : null;
  const rows =
    active === null
      ? []
      : series.map((s) => ({
          key: s.key,
          label: s.tipLabel,
          color: s.color,
          value: s.data[active]?.y ?? 0,
        }));
  const pos =
    active !== null && tip.w > 0
      ? placeTooltip(
          layout.xAt(active),
          Math.min(...rows.map((r) => layout.yAt(r.value))),
          tip.w,
          tip.h,
          { width, height },
        )
      : null;

  const tickSet = useMemo(() => new Set(xTicks), [xTicks]);

  return (
    <Animated.View
      style={{
        width: "100%",
        opacity: fade,
        transform: [
          {
            translateY: fade.interpolate({
              inputRange: [0, 1],
              outputRange: [-10, 0],
            }),
          },
        ],
      }}
    >
      <View
        style={{ width: "100%", height }}
        onLayout={(e: LayoutChangeEvent) =>
          setWidth(Math.floor(e.nativeEvent.layout.width))
        }
      >
        {width > 0 && (
          <>
            <Svg width={width} height={height}>
              {/* lưới ngang + nhãn trục Y */}
              {scale.ticks.map((v) => {
                const y = layout.yAt(v);
                return (
                  <G key={v}>
                    <Line
                      x1={layout.left}
                      x2={layout.right}
                      y1={y}
                      y2={y}
                      stroke={v === 0 ? "#6b6f7b" : "#33363f"}
                      strokeWidth={1}
                    />
                    <SvgText
                      x={layout.left - 8}
                      y={y + 4}
                      fill="white"
                      fontSize={11}
                      textAnchor="end"
                    >
                      {shortMoney(v)}
                    </SvgText>
                  </G>
                );
              })}

              {/* nhãn trục X */}
              {labels.map((label, i) =>
                tickSet.has(label) ? (
                  <SvgText
                    key={label}
                    x={layout.xAt(i)}
                    y={height - 8}
                    fill="white"
                    fontSize={11}
                    textAnchor="middle"
                  >
                    {label}
                  </SvgText>
                ) : null,
              )}

              {/* đường chỉ điểm đang chọn */}
              {active !== null && (
                <Line
                  x1={layout.xAt(active)}
                  x2={layout.xAt(active)}
                  y1={layout.top}
                  y2={layout.bottom}
                  stroke="#555967"
                  strokeWidth={1}
                  strokeDasharray="4,4"
                />
              )}

              {/* các đường + điểm */}
              {series.map((s) => (
                <G key={s.key}>
                  <Polyline
                    points={s.data
                      .map((p, i) => `${layout.xAt(i)},${layout.yAt(p.y)}`)
                      .join(" ")}
                    fill="none"
                    stroke={s.color}
                    strokeWidth={2}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                  {s.data.map((p, i) => (
                    <Circle
                      key={i}
                      cx={layout.xAt(i)}
                      cy={layout.yAt(p.y)}
                      r={dotRadius}
                      fill={s.color}
                    />
                  ))}
                </G>
              ))}

              {/* điểm nổi bật của điểm đang chọn */}
              {active !== null &&
                rows.map((r) => (
                  <Circle
                    key={r.key}
                    cx={layout.xAt(active)}
                    cy={layout.yAt(r.value)}
                    r={dotRadius + 2}
                    fill="white"
                    stroke={r.color}
                    strokeWidth={2}
                  />
                ))}
            </Svg>

            {/* tooltip (không nhận chạm) */}
            {active !== null && (
              <View
                pointerEvents="none"
                onLayout={(e) =>
                  setTip({
                    w: e.nativeEvent.layout.width,
                    h: e.nativeEvent.layout.height,
                  })
                }
                style={[
                  styles.tooltip,
                  { left: pos?.x ?? 0, top: pos?.y ?? 0, opacity: pos ? 1 : 0 },
                ]}
              >
                <Text style={styles.tipTitle}>
                  {tooltipTitle(labels[active])}
                </Text>
                {rows.map((r) => (
                  <View key={r.key} style={styles.tipRow}>
                    <View style={[styles.dot, { backgroundColor: r.color }]} />
                    <Text style={styles.tipText}>
                      {r.label}: {formatVnd(r.value)}
                    </Text>
                  </View>
                ))}
              </View>
            )}

            {/* lớp bắt chạm phủ lên trên cùng; raw touch events nên KHÔNG chặn cuộn của ScrollView */}
            <View
              style={StyleSheet.absoluteFill}
              onTouchStart={onTouchStart}
              onTouchMove={onTouchMove}
              onTouchEnd={onTouchEnd}
              onTouchCancel={onTouchCancel}
            />
          </>
        )}
      </View>
    </Animated.View>
  );
}

// memo: màn hình re-render (refresh, picker...) không làm vẽ lại chart khi props không đổi
const RevenueChart = memo(RevenueChartBase);
export default RevenueChart;

const styles = StyleSheet.create({
  tooltip: {
    position: "absolute",
    backgroundColor: "#30333d",
    borderColor: "#555967",
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 4,
  },
  tipTitle: {
    color: "white",
    fontSize: 12,
    fontWeight: "600",
    marginBottom: 2,
  },
  tipRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  tipText: { color: "white", fontSize: 11 },
});
