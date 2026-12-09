import { useCallback, useMemo, useReducer } from "react";
import { CartItem, Menu, MenuSize } from "./TicketTypes";

export const MAX_QTY = 99; // trùng giới hạn ở backend (buildOrderItems)

export const makeCartKey = (menuId: number, size: MenuSize | null) =>
  `${menuId}_${size ?? ""}`;

// Giá để HIỂN THỊ. Backend luôn tính lại giá từ DB khi tạo vé.
export const getUnitPrice = (
  menu: Menu,
  size: MenuSize | null,
): number | null => {
  if (!menu.many_sizes) return menu.price_L ?? null;
  if (!size) return null;
  const map = { S: menu.price_S, M: menu.price_M, L: menu.price_L };
  return map[size] ?? null;
};

type Action =
  | { type: "add"; menu: Menu; size: MenuSize | null }
  | { type: "change"; key: string; delta: number }
  | { type: "remove"; key: string }
  | { type: "clear" }
  | { type: "sync"; menus: Menu[] };

function reducer(state: CartItem[], action: Action): CartItem[] {
  switch (action.type) {
    case "add": {
      const { menu, size } = action;
      const unitPrice = getUnitPrice(menu, size);
      if (!unitPrice) return state;
      const key = makeCartKey(menu.id, menu.many_sizes ? size : null);
      if (state.some((i) => i.key === key)) {
        return state.map((i) =>
          i.key === key
            ? { ...i, quantity: Math.min(MAX_QTY, i.quantity + 1) }
            : i,
        );
      }
      return [
        ...state,
        {
          key,
          menuId: menu.id,
          name: menu.name,
          image: menu.image,
          size: menu.many_sizes ? size : null,
          unitPrice,
          quantity: 1,
        },
      ];
    }
    case "change":
      return state
        .map((i) =>
          i.key === action.key
            ? {
                ...i,
                quantity: Math.min(MAX_QTY, i.quantity + action.delta),
              }
            : i,
        )
        .filter((i) => i.quantity > 0);
    case "remove":
      return state.filter((i) => i.key !== action.key);
    case "clear":
      return [];
    case "sync": {
      // Tải lại menu: bỏ món đã bị xóa, cập nhật tên/giá nếu đổi
      const byId = new Map(action.menus.map((m) => [m.id, m]));
      return state.flatMap((item) => {
        const menu = byId.get(item.menuId);
        if (!menu) return [];
        const unitPrice = getUnitPrice(menu, item.size);
        if (!unitPrice) return [];
        return [{ ...item, name: menu.name, image: menu.image, unitPrice }];
      });
    }
    default:
      return state;
  }
}

export function useCart() {
  const [items, dispatch] = useReducer(reducer, [] as CartItem[]);

  const count = useMemo(
    () => items.reduce((sum, i) => sum + i.quantity, 0),
    [items],
  );
  const total = useMemo(
    () => items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0),
    [items],
  );

  const add = useCallback(
    (menu: Menu, size: MenuSize | null) =>
      dispatch({ type: "add", menu, size }),
    [],
  );
  const changeQty = useCallback(
    (key: string, delta: number) => dispatch({ type: "change", key, delta }),
    [],
  );
  const remove = useCallback(
    (key: string) => dispatch({ type: "remove", key }),
    [],
  );
  const clear = useCallback(() => dispatch({ type: "clear" }), []);
  const sync = useCallback(
    (menus: Menu[]) => dispatch({ type: "sync", menus }),
    [],
  );

  return { items, count, total, add, changeQty, remove, clear, sync };
}

export type Cart = ReturnType<typeof useCart>;
