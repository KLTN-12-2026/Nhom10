import { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";
import { useDispatch, useSelector } from "react-redux";
import { REACT_APP_BACKEND_URL } from "@env";
import { RootState } from "../../../store/store";
import { setAuth } from "../../../store/slices/appSlice";
import saveToken from "../../../store/token/savetoken";
import {
  buildChartData,
  ChartData,
  ChartMode,
  ChartRow,
  emptyChartData,
} from "../chartUtils";
import { toUTCMidnight } from "../../../utils/date";

export interface DataHome {
  numberCustomers: number;
  numberDishs: number;
  numberManager: number;
  numberStaffs: number;
  sales: number;
}

export interface WorkScheduleUser {
  idUser: number;
  fullName: string;
  phoneNumber: string;
  email: string;
  roleId: string;
  image: string;
}

export interface WorkSchedule {
  date: string;
  timeType: string;
  userData: WorkScheduleUser[];
  allCodeData: string;
}

export function useDashboardData(mode: ChartMode) {
  const dispatch = useDispatch();
  const token = useSelector((state: RootState) => state.app.token);

  const [chart, setChart] = useState<ChartData>(emptyChartData("year"));
  const [home, setHome] = useState<DataHome>();
  const [schedule, setSchedule] = useState<WorkSchedule[]>([]);

  // Mỗi lần tải chart có 1 số thứ tự: đổi filter liên tục thì bỏ kết quả trả về trễ của lần cũ
  const chartRequestId = useRef(0);

  // Một nơi duy nhất gọi API + xử lý hết hạn đăng nhập (trước đây lặp lại ở 3 hàm)
  const get = useCallback(
    async (path: string): Promise<any | null> => {
      try {
        const response = await axios.get(`${REACT_APP_BACKEND_URL}${path}`, {
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
        });
        return response.data;
      } catch (error: any) {
        if (error.response && [401, 403].includes(error.response.status)) {
          await saveToken("token", "");
          dispatch(setAuth(false));
        } else {
          console.log(error);
        }
        return null;
      }
    },
    [token, dispatch],
  );

  const loadChart = useCallback(
    async (chartMode: ChartMode) => {
      const now = new Date();
      const year = now.getFullYear();
      const month = now.getMonth() + 1;
      const id = ++chartRequestId.current;

      const query = `?year=${year}${chartMode === "month" ? `&month=${month}` : ""}`;
      const data = await get(`/api/get-data-chart${query}`);

      if (id !== chartRequestId.current || data === null) return;
      const rows: ChartRow[] = data.errCode === 0 ? data.dataChart || [] : [];
      setChart(buildChartData(rows, chartMode, year, month));
    },
    [get],
  );

  const loadHome = useCallback(async () => {
    const data = await get("/api/get-data-home");
    if (data) setHome(data.data);
  }, [get]);

  const loadSchedule = useCallback(async () => {
    const data = await get(
      `/api/get-work-schedule?date=${toUTCMidnight(new Date())}`,
    );
    if (data) setSchedule(data.workSchedule || []);
  }, [get]);

  // Chart tải lại mỗi khi đổi Year <-> Month; hai phần còn lại chỉ phụ thuộc token
  useEffect(() => {
    loadChart(mode);
  }, [mode, loadChart]);

  useEffect(() => {
    loadHome();
    loadSchedule();
  }, [loadHome, loadSchedule]);

  const refresh = useCallback(
    () => Promise.all([loadChart(mode), loadHome(), loadSchedule()]),
    [mode, loadChart, loadHome, loadSchedule],
  );

  return { chart, home, schedule, refresh };
}
