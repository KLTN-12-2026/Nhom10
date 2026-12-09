// src/store/slices/counterSlice.ts
import { createSlice, PayloadAction } from "@reduxjs/toolkit";
import { Platform } from "react-native";
import { Ticket } from "../types/ticket";

interface InfoUser {
  idUser: number;
  fullName: string;
  phoneNumber: string;
  email: string;
  roleId: string;
  image: string;
}

interface WorkSchedule {
  date: string;
  timeType: string;
  userData: InfoUser[];
  allCodeData: string;
}

interface Notification {
  title: string;
  body: string;
  data: Ticket;
  isRead: boolean;
}

// Định nghĩa kiểu cho state
interface CounterState {
  isAuthenticated: boolean;
  route: string;
  token: string;
  inforUser: InfoUser;
  arrTicket: Ticket[];
  arrWorkSchedule: WorkSchedule[];
  pushToken: string;
  arrNotification: Notification[];
  amountNotification: number;
}

// Khởi tạo state
const initialState: CounterState = {
  isAuthenticated: false,
  route: "home",
  token: "",
  inforUser: {
    idUser: 0,
    fullName: "",
    phoneNumber: "",
    email: "",
    roleId: "",
    image: "",
  },
  arrTicket: [],
  arrWorkSchedule: [],
  pushToken: "",
  arrNotification: [],
  amountNotification: 0,
};

const appSlice = createSlice({
  name: "app",
  initialState,
  reducers: {
    setRoute: (state, action: PayloadAction<string>) => {
      state.route = action.payload;
    },
    setAuth: (state, action: PayloadAction<boolean>) => {
      state.isAuthenticated = action.payload;
    },
    setToken: (state, action: PayloadAction<string>) => {
      state.token = action.payload;
    },
    setInfoUser: (state, action: PayloadAction<InfoUser>) => {
      state.inforUser = action.payload;
    },
    setArrTicket: (state, action: PayloadAction<Ticket[]>) => {
      state.arrTicket = action.payload;
    },
    setArrWorkScheduleStore: (state, action: PayloadAction<WorkSchedule[]>) => {
      state.arrWorkSchedule = action.payload;
    },
    setPushToken: (state, action: PayloadAction<string>) => {
      state.pushToken = action.payload;
    },
    setArrNotification: (state, action: PayloadAction<Notification[]>) => {
      state.arrNotification = action.payload;
      state.amountNotification = getNumberNotification(action.payload);
    },
  },
});

const getNumberNotification = (arrNotification: any) => {
  let result = 0;
  arrNotification.filter((item: any) => {
    if (!item.isRead) {
      result++;
    }
  });

  return result;
};

 const getNumberTicketNew = (arrTicket: any) => {
   let result = 0;
   arrTicket.filter((item: any) => {
     if (item.payToken !== null) {
       result++;
     }
   });

   return result;
 };

export const {
  setRoute,
  setAuth,
  setToken,
  setInfoUser,
  setArrTicket,
  setArrWorkScheduleStore,
  setPushToken,
  setArrNotification,
} = appSlice.actions;
export default appSlice.reducer;
