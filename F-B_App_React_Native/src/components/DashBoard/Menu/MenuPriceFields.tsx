import { StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { useSelector } from "react-redux";
import { RootState } from "../../../store/store";

export interface PriceState {
  manySizes: boolean;
  S: string;
  M: string;
  L: string;
}

export const emptyPrice: PriceState = { manySizes: false, S: "", M: "", L: "" };

export const formatVnd = (n: number) =>
  new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(
    n,
  );

const toStr = (v: unknown) => (v === null || v === undefined ? "" : String(v));

// Dữ liệu món từ API -> state của form
export const priceFromDish = (dish: any): PriceState =>
  dish
    ? {
        manySizes: !!dish.many_sizes,
        S: toStr(dish.price_S),
        M: toStr(dish.price_M),
        L: toStr(dish.price_L),
      }
    : emptyPrice;

// Trả về thông báo lỗi, hoặc null nếu hợp lệ
export const validatePrice = (p: PriceState): string | null => {
  const ok = (v: string) => /^\d+$/.test(v) && parseInt(v, 10) > 0;
  if (p.manySizes) {
    return ok(p.S) && ok(p.M) && ok(p.L)
      ? null
      : "Please enter a price for every size (S, M, L)";
  }
  return ok(p.L) ? null : "Please enter a valid price";
};

// Gửi theo multipart/form-data. Món 1 giá dùng price_L (khớp backend).
export const appendPrice = (formData: FormData, p: PriceState) => {
  formData.append("many_sizes", p.manySizes ? "true" : "false");
  if (p.manySizes) {
    formData.append("price_S", p.S);
    formData.append("price_M", p.M);
  }
  formData.append("price_L", p.L);
};

// Dùng cho DetailMenu: giá có bị sửa so với dữ liệu gốc không
export const isSamePrice = (dish: any, p: PriceState) => {
  const old = priceFromDish(dish);
  if (old.manySizes !== p.manySizes) return false;
  return p.manySizes
    ? old.S === p.S && old.M === p.M && old.L === p.L
    : old.L === p.L;
};

// Nhãn giá cho card trong ListMenu: "45.000 ₫", "from 45.000 ₫" hoặc null
export const priceLabel = (m: any): string | null => {
  if (!m.many_sizes) return m.price_L ? formatVnd(m.price_L) : null;
  const values = [m.price_S, m.price_M, m.price_L].filter(
    (v) => !!v,
  ) as number[];
  return values.length ? `from ${formatVnd(Math.min(...values))}` : null;
};

interface Props {
  value: PriceState;
  onChange: (next: PriceState) => void;
}

export default function MenuPriceFields({ value, onChange }: Props) {
  const inforUser = useSelector((state: RootState) => state.app.inforUser);

  const setField = (key: "S" | "M" | "L", text: string) =>
    onChange({ ...value, [key]: text.replace(/[^0-9]/g, "") });

  return (
    <View>
      <View style={styles.header}>
        <Text style={styles.label}>Price (VND)</Text>
        {["R1", "R0"].includes(inforUser.roleId) && (
          <View style={styles.switchRow}>
            <Text style={styles.label}>Multiple sizes</Text>
            <Switch
              value={value.manySizes}
              onValueChange={(v) => onChange({ ...value, manySizes: v })}
              trackColor={{ false: "#6b6b6b", true: "#1b7f63" }}
            />
          </View>
        )}
      </View>

      {value.manySizes ? (
        <View style={{ flexDirection: "row", gap: 10 }}>
          {(["S", "M", "L"] as const).map((s) => (
            <TextInput
              key={s}
              style={[styles.input, { flex: 1 }]}
              value={value[s]}
              onChangeText={(t) => setField(s, t)}
              placeholder={`Size ${s}`}
              placeholderTextColor={"#AFAFAF"}
              keyboardType="number-pad"
              maxLength={9}
            />
          ))}
        </View>
      ) : (
        <TextInput
          style={styles.input}
          value={value.L}
          onChangeText={(t) => setField("L", t)}
          placeholder="Enter price"
          placeholderTextColor={"#AFAFAF"}
          keyboardType="number-pad"
          maxLength={9}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 5,
  },
  switchRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  label: { color: "#AFAFAF", fontSize: 15, fontWeight: "400" },
  input: {
    width: "100%",
    minHeight: 55,
    backgroundColor: "#40404a",
    borderRadius: 12,
    padding: 10,
    color: "white",
  },
});
