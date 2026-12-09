import { useEffect, useState } from "react";
import {
  Dimensions,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { useDispatch, useSelector } from "react-redux";
import { RootState } from "../../../store/store";
import {
  getUnitPrice,
  makeCartKey,
  addItem,
} from "../../../store/slices/cartSlice";
import formatCurrency from "../../../store/format/formatPrice";
import { Menu, MenuSize } from "../../../store/types/ticket";

const { width } = Dimensions.get("window");

const getSizeOptions = (menu?: Menu): MenuSize[] =>
  menu && menu.many_sizes
    ? (["S", "M", "L"] as MenuSize[]).filter((s) => getUnitPrice(menu, s))
    : [];

export default function DetailDish({ valueDish }: { valueDish?: Menu }) {
  const dispatch = useDispatch();
  const sizeOptions = getSizeOptions(valueDish);
  const [size, setSize] = useState<MenuSize | null>(null);

  // Mỗi lần chọn món khác: chọn lại size đầu tiên (hoặc null nếu món 1 giá)
  useEffect(() => {
    setSize(getSizeOptions(valueDish)[0] ?? null);
  }, [valueDish?.id]);

  const key = valueDish ? makeCartKey(valueDish.id, size) : "";
  const inCart = useSelector(
    (state: RootState) =>
      state.cart.items.find((i) => i.key === key)?.quantity ?? 0,
  );
  const unitPrice = valueDish ? getUnitPrice(valueDish, size) : null;

  return (
    <View style={styles.viewBoxUser}>
      <View
        style={{
          flexDirection: "row",
          gap: 5,
          paddingVertical: 5,
        }}
      >
        <Image
          style={styles.avatar}
          source={{
            uri: valueDish && valueDish.image,
          }}
        />
        <View
          style={{
            gap: 5,
            flex: 1,
            justifyContent: "center",
          }}
        >
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Text
              style={{
                fontSize: 20,
                fontWeight: "500",
                flex: 1,
              }}
            >
              {valueDish && valueDish.name}
            </Text>
            <View
              style={{
                padding: 5,
                backgroundColor: "grey",
                width: 70,
                height: 30,
                borderRadius: 5,
              }}
            >
              <Text style={{ textAlign: "center", color: "white" }}>
                {valueDish && valueDish.categoryData?.valueEn}
              </Text>
            </View>
          </View>
          <View
            style={{
              gap: 3,
              alignItems: "flex-start",
              flexDirection: "row",
            }}
          >
            <Feather name="star" size={15} color={"#219778"} />
            <Feather name="star" size={15} color={"#219778"} />
            <Feather name="star" size={15} color={"#219778"} />
            <Feather name="star" size={15} color={"#219778"} />
            <Feather name="star" size={15} color={"#219778"} />
          </View>
        </View>
      </View>
      <Text
        style={{
          paddingLeft: 20,
          fontSize: 15,
          fontWeight: "400",
          color: "grey",
          width: "100%",
          marginBottom: 10,
        }}
      >
        {valueDish && valueDish.description}
      </Text>

      {/* GIÁ + THÊM VÀO ĐƠN */}
      {valueDish && (
        <View style={styles.orderBox}>
          {sizeOptions.length > 0 && (
            <View style={styles.sizeRow}>
              {sizeOptions.map((s) => (
                <Pressable
                  key={s}
                  onPress={() => setSize(s)}
                  style={[styles.sizeChip, size === s && styles.sizeChipActive]}
                >
                  <Text
                    style={[styles.sizeText, size === s && { color: "white" }]}
                  >
                    {s} · {formatCurrency(getUnitPrice(valueDish, s) as number)}
                  </Text>
                </Pressable>
              ))}
            </View>
          )}
          <View style={styles.orderRow}>
            <View>
              <Text style={styles.price}>
                {unitPrice ? formatCurrency(unitPrice) : "—"}
              </Text>
              {inCart > 0 && (
                <Text style={styles.inCart}>Món đã chọn: {inCart}</Text>
              )}
            </View>
            <Pressable
              disabled={!unitPrice}
              onPress={() => dispatch(addItem({ menu: valueDish, size }))}
              style={[styles.addBtn, !unitPrice && { opacity: 0.5 }]}
            >
              <Feather name="plus" size={20} color="white" />
              <Text style={styles.addText}>Thêm vào đơn</Text>
            </Pressable>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  viewBoxUser: {
    width: width,
    minHeight: 140,
    backgroundColor: "white",
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    paddingHorizontal: 30,
    paddingBottom: 24,
  },
  avatar: {
    height: 150,
    width: 150,
    borderRadius: 150 / 2,
    marginTop: -150 / 2,
    borderWidth: 2,
    borderColor: "white",
  },
  orderBox: { gap: 12 },
  sizeRow: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  sizeChip: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#c4c1c1",
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  sizeChipActive: { backgroundColor: "#1b7f63", borderColor: "#1b7f63" },
  sizeText: { fontSize: 14, color: "#343434" },
  orderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  price: { fontSize: 22, fontWeight: "bold", color: "#1b7f63" },
  inCart: { fontSize: 13, color: "grey" },
  addBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#1b7f63",
    borderRadius: 12,
    paddingHorizontal: 18,
    height: 48,
  },
  addText: { color: "white", fontSize: 17, fontWeight: "500" },
});
