// Đặt cạnh CreateTicket.tsx. Giao diện lấy theo SelectDishScreen mới của bạn
// (header có nút Back, footer do màn cha vẽ), nhưng giỏ món truyền qua props.
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  BackHandler,
  FlatList,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { AntDesign, Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import axios from "axios";
import { useDispatch, useSelector } from "react-redux";
import { REACT_APP_BACKEND_URL } from "@env";
import { RootState } from "../../../store/store";
import { setAuth } from "../../../store/slices/appSlice";
import saveToken from "../../../store/token/savetoken";
import formatCurrency from "../../../store/format/formatPrice";
import { Cart, getUnitPrice, makeCartKey } from "./StaffCart";
import { CartItem, Menu, MenuSize } from "./TicketTypes";

// Route nhân viên lấy menu (giống ListMenu): GET ...?category=ALL
const MENU_URL = `${REACT_APP_BACKEND_URL}/api/get-all-menu`;

export type DishStep = "select" | "review";

interface Props {
  cart: Cart;
  numberPeople: number;
  refreshKey: number; // tăng lên để tải lại menu (vd: backend báo món không hợp lệ)
  step: DishStep;
  onStepChange: (step: DishStep) => void;
  onBack: () => void; // quay lại bước chọn bàn
}

/* ---------- Một dòng món trong menu ---------- */
function DishRow({ menu, cart }: { menu: Menu; cart: Cart }) {
  const sizeOptions = useMemo<MenuSize[]>(
    () =>
      menu.many_sizes
        ? (["S", "M", "L"] as MenuSize[]).filter((s) => getUnitPrice(menu, s))
        : [],
    [menu],
  );
  const [size, setSize] = useState<MenuSize | null>(
    menu.many_sizes ? (sizeOptions[0] ?? null) : null,
  );
  const key = makeCartKey(menu.id, size);
  const quantity =
    cart.items.find((i: CartItem) => i.key === key)?.quantity ?? 0;
  const unitPrice = getUnitPrice(menu, size);

  // Món chưa có giá thì không thể gọi
  if (!unitPrice) return null;

  return (
    <View style={styles.dishCard}>
      <Image
        source={{ uri: menu.image }}
        style={styles.dishImage}
        resizeMode="cover"
      />
      <View style={styles.dishInfo}>
        <Text style={styles.dishName} numberOfLines={2}>
          {menu.name}
        </Text>
        {!!menu.description && (
          <Text style={styles.dishDesc} numberOfLines={2}>
            {menu.description}
          </Text>
        )}
        {sizeOptions.length > 0 && (
          <View style={styles.sizeRow}>
            {sizeOptions.map((s) => (
              <Pressable
                key={s}
                onPress={() => setSize(s)}
                style={[styles.sizeChip, size === s && styles.sizeChipActive]}
              >
                <Text style={styles.sizeText}>{s}</Text>
              </Pressable>
            ))}
          </View>
        )}
        <View style={styles.dishBottom}>
          <Text style={styles.dishPrice}>{formatCurrency(unitPrice)}</Text>
          <View style={styles.stepper}>
            {quantity > 0 && (
              <>
                <Pressable hitSlop={8} onPress={() => cart.changeQty(key, -1)}>
                  <AntDesign name="minus-circle" size={28} color="#b62525" />
                </Pressable>
                <Text style={styles.qty}>{quantity}</Text>
              </>
            )}
            <Pressable hitSlop={8} onPress={() => cart.add(menu, size)}>
              <AntDesign name="plus-circle" size={28} color="#1b7f63" />
            </Pressable>
          </View>
        </View>
      </View>
    </View>
  );
}

/* ---------- Một dòng trong bước xem lại đơn ---------- */
function ReviewRow({ item, cart }: { item: CartItem; cart: Cart }) {
  return (
    <View style={styles.reviewRow}>
      <View style={{ flex: 1 }}>
        <Text style={styles.dishName} numberOfLines={2}>
          {item.name}
          {item.size ? ` (${item.size})` : ""}
        </Text>
        <Text style={styles.dishDesc}>
          {formatCurrency(item.unitPrice)} × {item.quantity}
        </Text>
      </View>
      <View style={styles.stepper}>
        <Pressable hitSlop={8} onPress={() => cart.changeQty(item.key, -1)}>
          <AntDesign name="minus-circle" size={26} color="#b62525" />
        </Pressable>
        <Text style={styles.qty}>{item.quantity}</Text>
        <Pressable hitSlop={8} onPress={() => cart.changeQty(item.key, 1)}>
          <AntDesign name="plus-circle" size={26} color="#1b7f63" />
        </Pressable>
      </View>
      <View style={{ width: 90, alignItems: "flex-end", gap: 6 }}>
        <Text style={styles.dishPrice}>
          {formatCurrency(item.unitPrice * item.quantity)}
        </Text>
        <Pressable hitSlop={8} onPress={() => cart.remove(item.key)}>
          <Text style={{ color: "#b62525", fontSize: 13 }}>Bỏ chọn</Text>
        </Pressable>
      </View>
    </View>
  );
}

/* ---------- Màn hình chính ---------- */
export default function SelectDish({
  cart,
  numberPeople,
  refreshKey,
  step,
  onStepChange,
  onBack,
}: Props) {
  const dispatch = useDispatch();
  const token = useSelector((state: RootState) => state.app.token);
  const { sync } = cart;

  const [menus, setMenus] = useState<Menu[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("ALL");

  const fetchMenu = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const response = await axios.get(MENU_URL, {
        params: { category: "ALL" },
        headers: { Authorization: `Bearer ${token}` },
      });
      if (response.data.errCode === 0) {
        const list: Menu[] = response.data.menus;
        setMenus(list);
        sync(list); // dọn giỏ nếu món đã bị xóa / đổi giá
      } else {
        setError(true);
      }
    } catch (e: any) {
      if (e.response && [401, 403].includes(e.response.status)) {
        await saveToken("token", "");
        dispatch(setAuth(false));
      } else {
        console.log(e);
        setError(true);
      }
    } finally {
      setLoading(false);
    }
  }, [token, sync]);

  useEffect(() => {
    fetchMenu();
  }, [fetchMenu, refreshKey]);

  // Nút Back của Android
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (step === "review") onStepChange("select");
      else onBack();
      return true;
    });
    return () => sub.remove();
  }, [step, onBack, onStepChange]);

  const categories = useMemo(() => {
    const map = new Map<string, string>();
    menus.forEach((m) => {
      if (!map.has(m.category)) {
        map.set(m.category, m.categoryData?.valueEn || m.category);
      }
    });
    return [
      { key: "ALL", label: "All" },
      ...Array.from(map, ([key, label]) => ({ key, label })),
    ];
  }, [menus]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return menus.filter(
      (m) =>
        (category === "ALL" || m.category === category) &&
        (!q || m.name.toLowerCase().includes(q)),
    );
  }, [menus, category, search]);

  return (
    <View style={styles.container}>
      {/* HEADER */}
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>
            {step === "select" ? "Chọn món" : "Tổng đơn"}
          </Text>
        </View>
      </View>

      {/* BODY */}
      {step === "select" ? (
        <View style={{ flex: 1 }}>
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Tìm món ăn..."
            placeholderTextColor="grey"
            style={styles.search}
          />
          <View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ flexGrow: 0 }}
              contentContainerStyle={styles.chips}
            >
              {categories.map((c) => (
                <Pressable
                  key={c.key}
                  onPress={() => setCategory(c.key)}
                  style={[
                    styles.categoryChip,
                    category === c.key && styles.categoryChipActive,
                  ]}
                >
                  <Text style={styles.categoryText}>{c.label}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>

          {loading ? (
            <View style={styles.center}>
              <ActivityIndicator size="large" color="white" />
            </View>
          ) : error ? (
            <View style={styles.center}>
              <Text style={styles.subtitle}>Không thể tải thực đơn.</Text>
              <Pressable onPress={fetchMenu} style={styles.retryBtn}>
                <Text style={{ color: "white", fontSize: 16 }}>Thử lại</Text>
              </Pressable>
            </View>
          ) : (
            <FlatList
              data={filtered}
              keyExtractor={(item) => item.id.toString()}
              renderItem={({ item }) => <DishRow menu={item} cart={cart} />}
              extraData={cart.items}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ paddingBottom: 170, gap: 12 }}
              ListEmptyComponent={
                <Text style={[styles.subtitle, { textAlign: "center" }]}>
                  Không tìm thấy món ăn.
                </Text>
              }
            />
          )}
        </View>
      ) : (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingBottom: 170, gap: 12 }}
        >
          {cart.items.length === 0 ? (
            <Text style={[styles.subtitle, { textAlign: "center" }]}>
              Không có món nào được chọn. Bạn vẫn có thể xác nhận đơn đặt bàn.
            </Text>
          ) : (
            cart.items.map((item: CartItem) => (
              <ReviewRow key={item.key} item={item} cart={cart} />
            ))
          )}
          <View style={styles.summary}>
            <View style={styles.summaryRow}>
              <Text style={styles.dishDesc}>Số lượng</Text>
              <Text style={styles.dishName}>{numberPeople}</Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.dishDesc}>Món ăn</Text>
              <Text style={styles.dishName}>{cart.count}</Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.dishDesc}>Tổng cộng</Text>
              <Text style={styles.dishPrice}>{formatCurrency(cart.total)}</Text>
            </View>
          </View>
        </ScrollView>
      )}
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
  backBtn: {
    height: "100%",
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 12,
    backgroundColor: "#1b7f63",
    gap: 2,
    paddingHorizontal: 30,
  },
  title: {
    color: "#c4c1c1",
    fontSize: 30,
    fontWeight: "500",
    letterSpacing: 1,
  },
  subtitle: { color: "grey", fontSize: 17 },
  search: {
    backgroundColor: "#343434",
    color: "white",
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 44,
    fontSize: 16,
  },
  chips: { gap: 8, paddingVertical: 10, height: 60 },
  categoryChip: {
    backgroundColor: "#343434",
    borderRadius: 16,
    paddingHorizontal: 16,
    flex: 1,
    justifyContent: "center",
  },
  categoryChipActive: { backgroundColor: "#1b7f63" },
  categoryText: { color: "white", fontSize: 15 },
  center: { flex: 1, justifyContent: "center", alignItems: "center", gap: 12 },
  retryBtn: {
    backgroundColor: "#1b7f63",
    borderRadius: 10,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  dishCard: {
    flexDirection: "row",
    backgroundColor: "#343434",
    borderRadius: 14,
    padding: 10,
    gap: 12,
  },
  dishImage: {
    width: 90,
    height: 90,
    borderRadius: 10,
    backgroundColor: "#222",
  },
  dishInfo: { flex: 1, gap: 4 },
  dishName: { color: "white", fontSize: 17, fontWeight: "500" },
  dishDesc: { color: "#a8a8a8", fontSize: 14 },
  dishBottom: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: "auto",
  },
  dishPrice: { color: "#29d297", fontSize: 16, fontWeight: "bold" },
  sizeRow: { flexDirection: "row", gap: 6 },
  sizeChip: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#6b6b6b",
    paddingHorizontal: 10,
    paddingVertical: 2,
  },
  sizeChipActive: { backgroundColor: "#1b7f63", borderColor: "#1b7f63" },
  sizeText: { color: "white", fontSize: 14 },
  stepper: { flexDirection: "row", alignItems: "center", gap: 10 },
  qty: { color: "white", fontSize: 18, minWidth: 22, textAlign: "center" },
  reviewRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#343434",
    borderRadius: 14,
    padding: 12,
    gap: 10,
  },
  summary: {
    backgroundColor: "#343434",
    borderRadius: 14,
    padding: 14,
    gap: 10,
    marginTop: 8,
  },
  summaryRow: { flexDirection: "row", justifyContent: "space-between" },
});
