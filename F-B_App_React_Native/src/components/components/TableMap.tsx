// Sơ đồ chọn bàn: tab theo tầng/khu vực (idGroup), mỗi bàn vẽ kèm đúng `maxPeople` ghế.
// Đặt cạnh BookingScreen.tsx (và tableGeometry.ts).
import { useEffect, useMemo, useState } from "react";
import {
  Pressable,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { computeTileLayout } from "./tableGeometry";

export interface MapTable {
  id: number;
  tableNumber: number;
  maxPeople: number;
  isEmpty: boolean; // false = đã có người đặt
  isChooose: boolean; // đang được chọn
  idGroup: number | string; // tầng / khu vực
}

interface Props<T extends MapTable> {
  tables: T[];
  onChoose: (table: T) => void;
  // idGroup -> tên hiển thị của tab (vd lấy từ schedule.groupData.nameGroup)
  groupLabels?: Record<string, string>;
  // Dòng chữ nhỏ dưới số bàn (vd đếm ngược ở app nhân viên)
  caption?: (table: T) => string | null | undefined | false;
  variant?: "dark" | "light";
  // true: tự cuộn dọc. false: dùng khi màn cha đã có ScrollView
  scrollable?: boolean;
  width?: number; // bề rộng khung sơ đồ, mặc định = màn hình - 20
}

const PALETTES = {
  dark: {
    text: "#e5e7eb",
    muted: "#9ca3af",
    body: "#3a3f4b",
    seat: "#555b69",
    bodySel: "#1b7f63",
    seatSel: "#29d297",
    textSel: "#ffffff",
    chipBg: "#343434",
    chipText: "#c4c1c1",
    chipActiveBg: "#1b7f63",
    chipActiveText: "#ffffff",
  },
  light: {
    text: "#3b4252",
    muted: "#8a8f98",
    body: "#e8ebef",
    seat: "#dde1e6",
    bodySel: "#a9d8cd",
    seatSel: "#9ccfc2",
    textSel: "#111111",
    chipBg: "#ffffff",
    chipText: "#6b7280",
    chipActiveBg: "#000000",
    chipActiveText: "#ffffff",
  },
};
type Palette = typeof PALETTES.dark;

function TableTile<T extends MapTable>({
  table,
  maxWidth,
  palette,
  caption,
  onPress,
}: {
  table: T;
  maxWidth: number;
  palette: Palette;
  caption?: string | null | false;
  onPress: (t: T) => void;
}) {
  const seatsCount = table.maxPeople || 2;
  const layout = useMemo(
    () => computeTileLayout(seatsCount, maxWidth),
    [seatsCount, maxWidth],
  );
  const selected = table.isChooose && table.isEmpty;
  const unavailable = !table.isEmpty;
  const seatColor = selected ? palette.seatSel : palette.seat;

  return (
    <Pressable
      disabled={unavailable}
      onPress={() => onPress(table)}
      accessibilityRole="button"
      accessibilityLabel={`Table ${table.tableNumber}, ${seatsCount} seats, ${
        unavailable ? "unavailable" : selected ? "selected" : "available"
      }`}
      style={{
        width: layout.W,
        height: layout.H,
        opacity: unavailable ? 0.35 : 1,
      }}
    >
      {layout.seats.map((s, i) => (
        <View
          key={i}
          style={{
            position: "absolute",
            left: s.x,
            top: s.y,
            width: s.w,
            height: s.h,
            borderRadius: 4,
            backgroundColor: seatColor,
          }}
        />
      ))}
      <View
        style={{
          position: "absolute",
          left: layout.body.x,
          top: layout.body.y,
          width: layout.body.w,
          height: layout.body.h,
          borderRadius: 12,
          backgroundColor: selected ? palette.bodySel : palette.body,
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        <Text
          style={{
            fontSize: 17,
            fontWeight: selected ? "600" : "400",
            color: selected ? palette.textSel : palette.text,
          }}
        >
          {table.tableNumber}
        </Text>
        {!!caption && (
          <Text style={{ fontSize: 11, color: palette.text }}>{caption}</Text>
        )}
        {selected && (
          <View style={{ position: "absolute", top: 5, right: 5 }}>
            <Feather name="check-circle" size={15} color={palette.textSel} />
          </View>
        )}
      </View>
    </Pressable>
  );
}

function LegendItem({
  body,
  seat,
  label,
  faded,
  palette,
}: {
  body: string;
  seat: string;
  label: string;
  faded?: boolean;
  palette: Palette;
}) {
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        opacity: faded ? 0.4 : 1,
      }}
    >
      <View style={{ width: 22, height: 22 }}>
        <View
          style={{
            position: "absolute",
            top: 0,
            left: 4,
            width: 14,
            height: 4,
            borderRadius: 2,
            backgroundColor: seat,
          }}
        />
        <View
          style={{
            position: "absolute",
            top: 6,
            left: 0,
            width: 22,
            height: 12,
            borderRadius: 4,
            backgroundColor: body,
          }}
        />
      </View>
      <Text style={{ color: palette.muted, fontSize: 13 }}>{label}</Text>
    </View>
  );
}

export default function TableMap<T extends MapTable>({
  tables,
  onChoose,
  groupLabels,
  caption,
  variant = "dark",
  scrollable = true,
  width,
}: Props<T>) {
  const palette = PALETTES[variant];
  const windowWidth = useWindowDimensions().width;
  const containerWidth = width ?? windowWidth - 20;

  const groups = useMemo(() => {
    const ids = Array.from(new Set(tables.map((t) => String(t.idGroup))));
    return ids.sort((a, b) => Number(a) - Number(b) || a.localeCompare(b));
  }, [tables]);

  const [active, setActive] = useState<string | null>(null);
  // Giữ tab hợp lệ khi danh sách bàn được tải lại (đổi giờ / ngày)
  useEffect(() => {
    if (active === null || !groups.includes(active)) {
      setActive(groups[0] ?? null);
    }
  }, [groups]);

  const visible = useMemo(
    () =>
      tables
        .filter((t) => String(t.idGroup) === active)
        .sort((a, b) => a.tableNumber - b.tableNumber),
    [tables, active],
  );

  const content = (
    <View style={{ width: containerWidth, alignSelf: "center" }}>
      {groups.length > 1 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ flexGrow: 0 }}
          contentContainerStyle={{ gap: 8, paddingVertical: 8 }}
        >
          {groups.map((g) => {
            const isActive = g === active;
            // Số bàn đã chọn ở tầng này, để khách không "quên" khi chuyển tầng
            const picked = tables.filter(
              (t) => String(t.idGroup) === g && t.isChooose && t.isEmpty,
            ).length;
            return (
              <Pressable
                key={g}
                onPress={() => setActive(g)}
                style={{
                  backgroundColor: isActive
                    ? palette.chipActiveBg
                    : palette.chipBg,
                  borderRadius: 20,
                  paddingHorizontal: 16,
                  paddingVertical: 9,
                }}
              >
                <Text
                  style={{
                    fontSize: 15,
                    color: isActive ? palette.chipActiveText : palette.chipText,
                  }}
                >
                  {groupLabels?.[g] ?? `Area ${g}`}
                  {picked > 0 ? `  ·  ${picked}` : ""}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          justifyContent: "center",
          columnGap: 14,
          rowGap: 14,
          paddingVertical: 14,
        }}
      >
        {visible.map((t) => (
          <TableTile
            key={t.id}
            table={t}
            maxWidth={containerWidth}
            palette={palette}
            caption={caption ? caption(t) : null}
            onPress={onChoose}
          />
        ))}
      </View>

      <View
        style={{
          flexDirection: "row",
          justifyContent: "center",
          gap: 18,
          paddingVertical: 8,
        }}
      >
        <LegendItem
          body={palette.body}
          seat={palette.seat}
          label="Available"
          palette={palette}
        />
        <LegendItem
          body={palette.bodySel}
          seat={palette.seatSel}
          label="Selected"
          palette={palette}
        />
        <LegendItem
          body={palette.body}
          seat={palette.seat}
          label="Unavailable"
          faded
          palette={palette}
        />
      </View>
    </View>
  );

  return scrollable ? (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{ paddingBottom: 20 }}
      showsVerticalScrollIndicator={false}
    >
      {content}
    </ScrollView>
  ) : (
    content
  );
}
