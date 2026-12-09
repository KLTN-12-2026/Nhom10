// Thay cho các interface Ticket / StaffData / ScheduleData / TimeSlot bị lặp ở 5 file.

export type MenuSize = "S" | "M" | "L";

export interface MenuCategory {
  keyMap: string;
  valueEn: string;
  valueVi: string;
}

// Một món trong menu (trả về từ API menu)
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

// Một dòng trong giỏ món (Redux)
export interface CartItem {
  key: string; // `${menuId}_${size}`
  menuId: number;
  name: string;
  image: string;
  size: MenuSize | null;
  unitPrice: number;
  quantity: number;
}

// Một món trong vé đã đặt (trả về từ backend: bảng TicketDishes)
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
  // Chỉ còn dùng cho vé buffet cũ (bookingType === "BUFFET")
  numberAdult: number;
  numberKid: number;
  numberAdultBest: number;
  numberKidBest: number;
  idStaff: number;
  bill: number; // tổng tiền món đặt lúc booking
  dishOrder: string | null; // dữ liệu cũ (chuỗi), vé mới dùng `dishes`
  priceOrder: number; // tổng tiền món gọi thêm tại quán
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
