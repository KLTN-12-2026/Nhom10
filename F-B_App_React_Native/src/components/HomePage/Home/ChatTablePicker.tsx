// Màn chọn bàn trong khung chat (giống cách chọn món): hiện sơ đồ bàn để khách tự chọn.
// Đặt cạnh ChatYesil.tsx. Dùng lại TableMap của màn đặt bàn.
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import axios from "axios";
import { useDispatch, useSelector } from "react-redux";
import { REACT_APP_BACKEND_URL } from "@env";
import { RootState } from "../../../store/store";
import { setAuth } from "../../../store/slices/appSlice";
import saveToken from "../../../store/token/savetoken";
// Đổi đường dẫn cho đúng vị trí thư mục Booking trong project của bạn
import TableMap, { MapTable } from "../../components/TableMap";

interface Props {
  date: string | null; // ISO ngày khách đã chọn (bot trả về)
  timeType: string | null; // khung giờ khách đã chọn (bot trả về)
  numberPeople: number;
  submitting: boolean;
  onBack: () => void;
  onConfirm: (tableIds: number[], tableNumbers: number[]) => void;
}

export default function ChatTablePicker({
  date,
  timeType,
  numberPeople,
  submitting,
  onBack,
  onConfirm,
}: Props) {
  const dispatch = useDispatch();
  const token = useSelector((state: RootState) => state.app.token);

  const [tables, setTables] = useState<MapTable[]>([]);
  const [groupLabels, setGroupLabels] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  // Gọi API + xử lý hết hạn đăng nhập (giống các màn khác)
  const post = useCallback(
    async (path: string, body: object): Promise<any | null> => {
      try {
        const response = await axios.post(
          `${REACT_APP_BACKEND_URL}${path}`,
          body,
          {
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
          },
        );
        return response.data;
      } catch (e: any) {
        if (e.response && [401, 403].includes(e.response.status)) {
          await saveToken("token", "");
          dispatch(setAuth(false));
        } else {
          console.log(e);
        }
        return null;
      }
    },
    [token, dispatch],
  );

  const load = useCallback(async () => {
    if (!date || !timeType) {
      setError(true);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(false);
    // Cùng API và cùng cách truyền ngày với màn đặt bàn (date = timestamp)
    const timestamp = new Date(date).getTime();
    const [tableRes, scheduleRes] = await Promise.all([
      post("/api/user/get-table-empty", { date: timestamp, timeType }),
      post("/api/user/get-schedule2", { date: timestamp }),
    ]);

    if (tableRes && Array.isArray(tableRes.dataTable)) {
      setTables(
        tableRes.dataTable.map((t: MapTable) => ({ ...t, isChooose: false })),
      );
    } else {
      setError(true);
    }
    // Tên tầng cho các tab (không có cũng không sao: tab hiện "Area N")
    const labels: Record<string, string> = {};
    (scheduleRes?.dataSchedule || []).forEach((s: any) => {
      if (s.groupData) labels[String(s.groupData.id)] = s.groupData.nameGroup;
    });
    setGroupLabels(labels);
    setLoading(false);
  }, [date, timeType, post]);

  useEffect(() => {
    load();
  }, [load]);

  // Nút Back của Android
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      onBack();
      return true;
    });
    return () => sub.remove();
  }, [onBack]);

  const chosen = tables.filter((t) => t.isChooose && t.isEmpty);
  const seats = chosen.reduce((sum, t) => sum + (t.maxPeople || 2), 0);
  const enough = seats >= numberPeople;

  // Cùng luật với màn đặt bàn: đủ chỗ rồi thì không cho chọn thêm bàn (bỏ chọn thì luôn được)
  const onChoose = (table: MapTable) => {
    if (!table.isEmpty) return;
    if (!table.isChooose && seats >= numberPeople) {
      Alert.alert("Warning", "No more choose");
      return;
    }
    setTables((prev) =>
      prev.map((t) =>
        t.id === table.id ? { ...t, isChooose: !t.isChooose } : t,
      ),
    );
  };

  const canSend = enough && chosen.length > 0 && !submitting;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Chọn bàn</Text>
        </View>
        <Pressable onPress={onBack} style={{ height: 70 }}>
          <LinearGradient
            colors={["transparent", "transparent"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.backBtn}
          >
            <Text style={styles.backText}>Quay lại</Text>
          </LinearGradient>
        </Pressable>
      </View>

      <View style={{ flex: 1, paddingBottom: 110 }}>
        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color="white" />
          </View>
        ) : error ? (
          <View style={styles.center}>
            <Text style={styles.subtitle}>Could not load the tables.</Text>
            <Pressable onPress={load} style={styles.retryBtn}>
              <Text style={{ color: "white", fontSize: 16 }}>Try again</Text>
            </Pressable>
          </View>
        ) : tables.length === 0 ? (
          <View style={styles.center}>
            <Text style={styles.subtitle}>
              No tables available for this time.
            </Text>
          </View>
        ) : (
          <TableMap
            tables={tables}
            onChoose={onChoose}
            groupLabels={groupLabels}
          />
        )}
      </View>

      <View style={styles.footer}>
        <View>
          <Text style={{ color: "grey", fontWeight: "500" }}>
            Seat {seats}/{numberPeople}
          </Text>
          <Text style={styles.footerTables} numberOfLines={1}>
            {chosen.length > 0
              ? chosen
                  .map((t) => `B${t.tableNumber}`)
                  .sort()
                  .join(", ")
              : "No table yet"}
          </Text>
        </View>
        <Pressable
          disabled={!canSend}
          onPress={() =>
            onConfirm(
              chosen.map((t) => t.id),
              chosen.map((t) => t.tableNumber),
            )
          }
          style={{ flex: 1, marginLeft: 16 }}
        >
          <LinearGradient
            colors={canSend ? ["#1b7f63", "#29d297"] : ["#747373", "#cdcdcd"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.sendBtn}
          >
            {submitting ? (
              <ActivityIndicator color="white" />
            ) : (
              <Text style={styles.sendText}>Send to Yesil</Text>
            )}
          </LinearGradient>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 10, backgroundColor: "transparent" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingVertical: 10,
  },
  title: {
    color: "#c4c1c1",
    fontSize: 30,
    fontWeight: "500",
    letterSpacing: 1,
  },
  subtitle: { color: "grey", fontSize: 17 },
  backBtn: {
    height: "100%",
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 12,
    backgroundColor: "#1b7f63",
    gap: 2,
    paddingHorizontal: 30,
  },
  backText: { color: "white", fontWeight: "400", fontSize: 20 },
  center: { flex: 1, justifyContent: "center", alignItems: "center", gap: 12 },
  retryBtn: {
    backgroundColor: "#1b7f63",
    borderRadius: 10,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  footer: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: 110,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#e7fff8",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 20,
  },
  footerTables: {
    color: "#181a20",
    fontWeight: "bold",
    fontSize: 20,
    maxWidth: 140,
  },
  sendBtn: {
    height: 54,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
  },
  sendText: { color: "white", fontSize: 20, fontWeight: "500" },
});
