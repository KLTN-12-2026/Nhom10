import { createSlice, PayloadAction } from "@reduxjs/toolkit";
import { CartItem, Menu, MenuSize } from "../types/ticket";
import formatCurrency from "../format/formatPrice";

export const MAX_QTY = 99; // trùng giới hạn ở backend (buildOrderItems)

export const makeCartKey = (menuId: number, size: MenuSize | null) =>
  `${menuId}_${size ?? ""}`;

// Giá để HIỂN THỊ ở app. Backend luôn tính lại giá từ DB khi tạo đơn.
export const getUnitPrice = (
  menu: Menu,
  size: MenuSize | null,
): number | null => {
  if (!menu.many_sizes) return menu.price_L ?? null;
  if (!size) return null;
  const map = { S: menu.price_S, M: menu.price_M, L: menu.price_L };
  return map[size] ?? null;
};

export const getMinPrice = (menu: Menu): number | null => {
  if (!menu.many_sizes) return menu.price_L ?? null;
  const values = [menu.price_S, menu.price_M, menu.price_L].filter(
    (v): v is number => !!v,
  );
  return values.length ? Math.min(...values) : null;
};

// "45.000 ₫" hoặc "from 45.000 ₫" (món nhiều size); null nếu chưa có giá
export const getPriceLabel = (menu: Menu): string | null => {
  const min = getMinPrice(menu);
  if (min === null) return null;
  return `${menu.many_sizes ? "from " : ""}${formatCurrency(min)}`;
};

export interface CartState {
  items: CartItem[];
}

const initialState: CartState = { items: [] };

const cartSlice = createSlice({
  name: "cart",
  initialState,
  reducers: {
    addItem: (
      state,
      action: PayloadAction<{ menu: Menu; size: MenuSize | null }>,
    ) => {
      const { menu, size } = action.payload;
      const unitPrice = getUnitPrice(menu, size);
      if (!unitPrice) return;

      const key = makeCartKey(menu.id, menu.many_sizes ? size : null);
      const found = state.items.find((i) => i.key === key);
      if (found) {
        if (found.quantity < MAX_QTY) found.quantity += 1;
      } else {
        state.items.push({
          key,
          menuId: menu.id,
          name: menu.name,
          image: menu.image,
          size: menu.many_sizes ? size : null,
          unitPrice,
          quantity: 1,
        });
      }
    },
    changeQuantity: (
      state,
      action: PayloadAction<{ key: string; delta: number }>,
    ) => {
      const item = state.items.find((i) => i.key === action.payload.key);
      if (!item) return;
      item.quantity = Math.min(MAX_QTY, item.quantity + action.payload.delta);
      if (item.quantity <= 0) {
        state.items = state.items.filter((i) => i.key !== action.payload.key);
      }
    },
    removeItem: (state, action: PayloadAction<string>) => {
      state.items = state.items.filter((i) => i.key !== action.payload);
    },
    clearCart: (state) => {
      state.items = [];
    },
    // Gọi mỗi khi tải lại menu: bỏ món đã bị xóa, cập nhật tên/giá nếu đổi
    syncCartWithMenu: (state, action: PayloadAction<Menu[]>) => {
      const byId = new Map(action.payload.map((m) => [m.id, m]));
      state.items = state.items.flatMap((item) => {
        const menu = byId.get(item.menuId);
        if (!menu) return [];
        const unitPrice = getUnitPrice(menu, item.size);
        if (!unitPrice) return [];
        return [{ ...item, name: menu.name, image: menu.image, unitPrice }];
      });
    },
  },
});

export const {
  addItem,
  changeQuantity,
  removeItem,
  clearCart,
  syncCartWithMenu,
} = cartSlice.actions;

type WithCart = { cart: CartState };
export const selectCartItems = (state: WithCart) => state.cart.items;
export const selectCartCount = (state: WithCart) =>
  state.cart.items.reduce((sum, i) => sum + i.quantity, 0);
export const selectCartTotal = (state: WithCart) =>
  state.cart.items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);

export default cartSlice.reducer;
