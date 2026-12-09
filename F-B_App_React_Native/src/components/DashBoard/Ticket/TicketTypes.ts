export type MenuSize = "S" | "M" | "L";

export interface MenuCategory {
  keyMap: string;
  valueEn: string;
  valueVi: string;
}

// Một món trong menu (API get-all-menu)
export interface Menu {
  id: number;
  name: string;
  many_sizes: boolean;
  price_S: number | null;
  price_M: number | null;
  price_L: number | null;
  category: string;
  description: string;
  image: string;
  categoryData?: MenuCategory;
}

// Một dòng trong giỏ món khi nhân viên tạo vé
export interface CartItem {
  key: string; // `${menuId}_${size}`
  menuId: number;
  name: string;
  image: string;
  size: MenuSize | null;
  unitPrice: number;
  quantity: number;
}

// Một món trong vé (bảng TicketDishes)
export interface TicketDish {
  id: number;
  ticketId: number;
  menuId: number | null;
  dishName: string;
  size: MenuSize | null;
  unitPrice: number;
  quantity: number;
  note: string | null;
  source: "ONLINE" | "ONSITE";
  createdAt: string;
  updatedAt: string;
}

export interface StaffData {
  id: number | null;
  fullName: string | null;
}

export interface ScheduleData {
  id: string;
  date: string;
  timeType: string;
}

export interface TimeSlot {
  valueVi: string;
  valueEn: string;
}

export interface Ticket {
  id: number;
  idSchedule: string;
  numberPeople: number;
  phoneCustomer: string;
  nameCustomer: string;
  emailCustomer: string;
  ticketType: string;
  // Chỉ còn ý nghĩa với vé buffet cũ (bookingType === "BUFFET")
  numberAdult: number;
  numberKid: number;
  numberAdultBest: number;
  numberKidBest: number;
  idStaff: number;
  bill: number;
  dishOrder: string | null;
  priceOrder: number;
  payStatus: boolean;
  payToken: string | null;
  receiveStatus: boolean;
  createdAt: string;
  updatedAt: string;
  staffData: StaffData;
  scheduleData: ScheduleData;
  timeSlot: TimeSlot;
  tableString: string;
  // Mới
  bookingType?: "BUFFET" | "A_LA_CARTE";
  dishes?: TicketDish[];
}

// Vé đặt bàn: tổng = món đặt lúc booking + món gọi thêm. Vé buffet cũ giữ nguyên `bill`.
export const ticketTotal = (t: Ticket) =>
  t.bookingType === "A_LA_CARTE" ? t.bill + (t.priceOrder || 0) : t.bill;
