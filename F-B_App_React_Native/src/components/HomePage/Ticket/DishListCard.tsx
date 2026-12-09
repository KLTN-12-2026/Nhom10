import { StyleSheet, Text, View } from "react-native";
import formatCurrency from "../../../store/format/formatPrice";
import { TicketDish } from "../../../store/types/ticket";

interface Props {
  dishes?: TicketDish[];
  legacyDishOrder?: string | null; // vé cũ lưu món dạng chuỗi
  bill: number; // tiền món đặt lúc booking
  priceOrder: number; // tiền món gọi thêm tại quán
}

export default function DishListCard({
  dishes,
  legacyDishOrder,
  bill,
  priceOrder,
}: Props) {
  const hasDishes = !!dishes && dishes.length > 0;
  if (!hasDishes && !legacyDishOrder) return null;

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Món ăn</Text>

      {hasDishes ? (
        dishes!.map((d) => (
          <View key={d.id} style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>
                {d.quantity} × {d.dishName}
                {d.size ? ` (${d.size})` : ""}
              </Text>
              {d.source === "ONSITE" && (
                <Text style={styles.tag}>Được thêm tại nhà hàng</Text>
              )}
            </View>
            <Text style={styles.price}>
              {formatCurrency(d.unitPrice * d.quantity)}
            </Text>
          </View>
        ))
      ) : (
        <Text style={styles.name}>{legacyDishOrder}</Text>
      )}

      <View style={styles.divider} />
      <View style={styles.row}>
        <Text style={styles.name}>Tổng cộng</Text>
        <Text style={styles.price}>
          {formatCurrency(bill + (priceOrder || 0))}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: 300,
    marginTop: 16,
    backgroundColor: "#181a20",
    borderRadius: 16,
    padding: 16,
    gap: 10,
  },
  title: { color: "white", fontSize: 18, fontWeight: "bold" },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  name: { color: "white", fontSize: 15, flexShrink: 1 },
  tag: { color: "#FFC107", fontSize: 12 },
  price: { color: "#29d297", fontSize: 15, fontWeight: "bold" },
  divider: { height: 1, backgroundColor: "#343434" },
});
