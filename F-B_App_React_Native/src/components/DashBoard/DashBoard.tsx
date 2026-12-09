import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useDispatch, useSelector } from "react-redux";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import FontAwesome5 from "@expo/vector-icons/FontAwesome5";
import RNPickerSelect from "react-native-picker-select";
import { RootState } from "../../store/store";
import avatarDefault from "../../store/avatar/avatarUser";
import RevenueChart from "./RevenueChart";
import { ChartMode, deriveChart, MONTHS, SERIES_META } from "./chartUtils";
import { useDashboardData, WorkScheduleUser } from "./hooks/useDashboardData";
import axios from "axios";
import { REACT_APP_BACKEND_URL } from "@env";
import { setArrNotification, setAuth } from "../../store/slices/appSlice";
import saveToken from "../../store/token/savetoken";
import { useNavigation } from "@react-navigation/native";
import { RootDrawParamList } from "../../navigation/routes";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";

const ROLE_LABEL: Record<string, string> = {
  R0: "Boss",
  R1: "Manager",
  R2: "Staff",
};

const SHIFTS = [
  { timeType: "SS1", title: "6h - 12h", color: "#64B5F6" },
  { timeType: "SS2", title: "12h - 17h", color: "#FFF176" },
  { timeType: "SS3", title: "17h - 22h", color: "#5E35B1" },
];

const FILTER_ITEMS = [
  { label: "Year", value: "year" },
  { label: "Month", value: "month" },
];

/* ============================== Component con ============================== */

function UserHeader({
  name,
  roleId,
  image,
}: {
  name: string;
  roleId: string;
  image: string;
}) {
  const dispatch = useDispatch();
  type NavigationProp = NativeStackNavigationProp<RootDrawParamList>;

  const navigation = useNavigation<NavigationProp>();
  const inforUser = useSelector((state: RootState) => state.app.inforUser);
  const token = useSelector((state: RootState) => state.app.token);
  const amountNotification = useSelector(
    (state: RootState) => state.app.amountNotification,
  );

  const getAllNotification = async () => {
    await axios
      .post(
        `${REACT_APP_BACKEND_URL}/api/get-notification`,
        {
          userId: inforUser.idUser,
        },
        {
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
        },
      )
      .then(function (response) {
        if (response.data.errCode === 0) {
          dispatch(setArrNotification(response.data.arrNotifi));
        } else {
          alert(response.data.errMessage);
        }
      })
      .catch(async function (error) {
        if (error.response && [401, 403].includes(error.response.status)) {
          await saveToken("token", "");
          dispatch(setAuth(false));
        } else {
          console.log(error);
        }
      })
      .finally(function () {});
  };

  useEffect(() => {
    getAllNotification();
  }, []);

  return (
    <View style={styles.header}>
      <Pressable
        style={styles.bell}
        onPress={() => {
          navigation.navigate("notifications");
        }}
      >
        <FontAwesome5 name="bell" size={25} color="#1b7f63" />
        <View
          style={{
            height: 20,
            width: 20,
            backgroundColor: amountNotification > 0 ? "red" : "transparent",
            borderRadius: 10,
            position: "absolute",
            right: 10,
            top: 10,
            justifyContent: "center",
            alignItems: "center",
          }}
        >
          <Text style={{ color: "white" }}>
            {amountNotification > 0 && amountNotification}
          </Text>
        </View>
      </Pressable>

      <View style={{ flexDirection: "row", gap: 5 }}>
        <View
          style={{ justifyContent: "center", alignItems: "flex-end", gap: 5 }}
        >
          <Text style={styles.userName}>{name}</Text>
          <Text style={styles.userRole}>{ROLE_LABEL[roleId]}</Text>
        </View>
        <Image
          style={styles.avatar}
          source={{ uri: image ? image : avatarDefault }}
        />
      </View>
    </View>
  );
}

function StatCard({
  label,
  value,
  unit,
  onPress,
}: {
  label: string;
  value?: number;
  unit: string;
  onPress?: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={[styles.viewStatistical, { flex: 1 }]}>
      <Text style={styles.textItem}>{label}</Text>
      <View style={{ flexDirection: "row", alignItems: "flex-end" }}>
        <Text style={styles.valueItem}>{value} </Text>
        <Text style={styles.unit}> {unit}</Text>
      </View>
    </Pressable>
  );
}

function ShiftColumn({
  title,
  color,
  staffs,
  myEmail,
}: {
  title: string;
  color: string;
  staffs: WorkScheduleUser[];
  myEmail: string;
}) {
  return (
    <View style={[styles.viewColumn, { backgroundColor: color }]}>
      <View style={styles.viewTextTitle}>
        <Text style={styles.textTitle}>{title}</Text>
      </View>

      {staffs.length > 0 && (
        <View style={styles.viewItemStaff}>
          {staffs.map((staff, index) => (
            <View
              key={`${staff.idUser}-${index}`}
              style={[
                styles.itemStaff,
                { borderWidth: staff.email === myEmail ? 2 : 0 },
              ]}
            >
              <Image
                style={styles.imageStaff}
                source={{ uri: staff.image ? staff.image : avatarDefault }}
              />
              <Text style={styles.nameStaff}>{staff.fullName}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

/* ============================== Màn hình ============================== */

export default function DashBoard({ navigation }: any) {
  const inforUser = useSelector((state: RootState) => state.app.inforUser);

  const [filter, setFilter] = useState<ChartMode>("year");
  const [isRefreshing, setIsRefreshing] = useState(false);
  const pickerRef = useRef<any>(null);
  const openPicker = useCallback(() => pickerRef.current?.togglePicker(), []);

  const { chart, home, schedule, refresh } = useDashboardData(filter);

  const isManager = ["R1", "R0"].includes(inforUser?.roleId);

  // Tính 1 lần khi dữ liệu đổi; mảng ổn định để RevenueChart (memo) không vẽ lại thừa
  const { labels, xTicks, yMax, split, total } = useMemo(
    () => deriveChart(chart),
    [chart],
  );
  const tooltipTitle = useCallback(
    (label: string) => (chart.mode === "month" ? `Day ${label}` : label),
    [chart.mode],
  );

  const onRefresh = useCallback(async () => {
    setIsRefreshing(true);
    try {
      await refresh();
    } finally {
      setIsRefreshing(false);
    }
  }, [refresh]);

  const now = new Date();
  const periodLabel =
    filter === "month"
      ? `${MONTHS[now.getMonth()]} ${now.getFullYear()}`
      : String(now.getFullYear());

  const stats = [
    { label: "Nhân viên", value: home?.numberStaffs, unit: "người", to: "staff" },
    { label: "Quản lý", value: home?.numberManager, unit: "người", to: "staff" },
    {
      label: "Khách hàng",
      value: home?.numberCustomers,
      unit: "người",
      to: undefined,
    },
    { label: "Món ăn", value: home?.numberDishs, unit: "món", to: "menu" },
  ];

  return (
    <SafeAreaProvider style={styles.container}>
      <SafeAreaView edges={["top"]} style={{ flex: 1 }}>
        <ScrollView
          style={styles.body}
          contentContainerStyle={{ paddingBottom: 20 }}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              colors={["black"]}
              tintColor={"white"}
              refreshing={isRefreshing}
              onRefresh={onRefresh}
            />
          }
        >
          <UserHeader
            name={inforUser.fullName}
            roleId={inforUser.roleId}
            image={inforUser.image}
          />

          <View style={styles.viewDash}>
            {isManager && (
              <>
                {/* ---------- Revenue ---------- */}
                <View style={styles.viewInChart}>
                  <View style={styles.chartTitleRow}>
                    <Text style={styles.chartTitle}>Doanh thu</Text>

                    <Pressable onPress={openPicker} style={styles.filterButton}>
                      <FontAwesome5
                        name="chevron-down"
                        size={20}
                        color="grey"
                      />
                      <RNPickerSelect
                        ref={pickerRef}
                        onValueChange={(value) => {
                          if (value) setFilter(value as ChartMode);
                        }}
                        value={filter}
                        placeholder={{
                          label: "Thời gian...",
                          value: null,
                          color: "grey",
                        }}
                        style={pickerSelectStyles}
                        useNativeAndroidPickerStyle={false}
                        items={FILTER_ITEMS}
                      />
                    </Pressable>
                  </View>

                  <View style={styles.legendRow}>
                    <View style={styles.legend}>
                      {Object.entries(SERIES_META).map(([key, meta]) => (
                        <View key={key} style={styles.legendItem}>
                          <View
                            style={[
                              styles.legendDot,
                              { backgroundColor: meta.color },
                            ]}
                          />
                          <Text style={{ color: "white" }}>{meta.label}</Text>
                        </View>
                      ))}
                    </View>
                    <Pressable onPress={openPicker}>
                      <Text style={styles.periodLabel}>{periodLabel}</Text>
                    </Pressable>
                  </View>

                  <Text style={styles.currency}>VND</Text>

                  {/* Chart 1: Customers + Staff */}
                  <RevenueChart
                    series={split}
                    labels={labels}
                    xTicks={xTicks}
                    yMax={yMax}
                    mode={chart.mode}
                    tooltipTitle={tooltipTitle}
                  />

                  {/* Chart 2: Total (cùng thang đo Y với chart 1) */}
                  <RevenueChart
                    series={total}
                    labels={labels}
                    xTicks={xTicks}
                    yMax={yMax}
                    mode={chart.mode}
                    tooltipTitle={tooltipTitle}
                  />
                </View>

                {/* ---------- Statistical ---------- */}
                <Text style={styles.titleItem}>Thống kê</Text>
                {[stats.slice(0, 2), stats.slice(2)].map((row, i) => (
                  <View key={i} style={{ flexDirection: "row", gap: 20 }}>
                    {row.map((item) => (
                      <StatCard
                        key={item.label}
                        label={item.label}
                        value={item.value}
                        unit={item.unit}
                        onPress={
                          item.to
                            ? () => navigation.navigate(item.to)
                            : undefined
                        }
                      />
                    ))}
                  </View>
                ))}
              </>
            )}

            {/* ---------- Work schedule ---------- */}
            <Text style={styles.titleItem}>Lịch làm việc hôm nay</Text>
            <View style={styles.viewWorkSchedule}>
              {SHIFTS.map((shift) => (
                <ShiftColumn
                  key={shift.timeType}
                  title={shift.title}
                  color={shift.color}
                  myEmail={inforUser.email}
                  staffs={schedule
                    .filter((w) => w.timeType === shift.timeType)
                    .flatMap((w) => w.userData)}
                />
              ))}
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

/* ============================== Styles ============================== */

const styles = StyleSheet.create({
  container: { flex: 1 },
  body: { flex: 1, paddingHorizontal: 10 },
  header: {
    backgroundColor: "#23252c",
    height: 70,
    width: "100%",
    borderRadius: 35,
    justifyContent: "space-between",
    padding: 5,
    flexDirection: "row",
  },
  bell: {
    height: 60,
    width: 60,
    borderRadius: 30,
    backgroundColor: "white",
    justifyContent: "center",
    alignItems: "center",
  },
  userName: {
    fontSize: 20,
    fontWeight: "500",
    color: "white",
    letterSpacing: 2,
  },
  userRole: {
    fontSize: 15,
    fontWeight: "400",
    color: "#1b7f63",
    letterSpacing: 1,
  },
  avatar: { height: 60, width: 60, borderRadius: 30, backgroundColor: "white" },
  viewDash: {
    marginTop: 20,
    width: "100%",
    justifyContent: "flex-start",
    gap: 20,
  },
  viewInChart: {
    width: "100%",
    backgroundColor: "#23252c",
    borderRadius: 24,
    padding: 20,
  },
  chartTitleRow: {
    width: "100%",
    justifyContent: "space-between",
    flexDirection: "row",
    height: 30,
  },
  chartTitle: { color: "white", fontSize: 25, fontWeight: "500" },
  filterButton: { gap: 10, flexDirection: "row", alignItems: "center" },
  legendRow: {
    width: "100%",
    justifyContent: "space-between",
    flexDirection: "row",
    marginTop: 4,
  },
  legend: {
    flex: 1,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    columnGap: 10,
    rowGap: 4,
  },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  legendDot: { height: 10, width: 10, borderRadius: 5 },
  periodLabel: { color: "white", fontSize: 17, fontWeight: "400" },
  currency: {
    color: "#1b7f63",
    fontSize: 17,
    fontWeight: "500",
    marginTop: 20,
  },
  titleItem: { color: "white", fontSize: 25, fontWeight: "500", marginTop: 20 },
  viewStatistical: {
    width: "100%",
    backgroundColor: "#23252c",
    borderRadius: 24,
    padding: 20,
    gap: 5,
  },
  textItem: { color: "grey", fontSize: 15, fontWeight: "500" },
  valueItem: { color: "white", fontSize: 25, fontWeight: "700" },
  unit: { color: "grey", fontSize: 15, fontWeight: "500", marginLeft: -5 },
  viewWorkSchedule: {
    width: "100%",
    minHeight: 400,
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 20,
  },
  viewColumn: {
    height: "100%",
    width: "31%",
    alignItems: "center",
    borderRadius: 24,
    padding: 10,
    gap: 20,
  },
  viewTextTitle: {
    backgroundColor: "rgba(0,0,0,0.5)",
    borderRadius: 10,
    width: "100%",
    height: 40,
    justifyContent: "center",
  },
  textTitle: { color: "white", fontSize: 20, textAlign: "center" },
  viewItemStaff: { rowGap: 20, width: "100%" },
  itemStaff: {
    gap: 2,
    alignItems: "center",
    width: "100%",
    padding: 2,
    borderRadius: 12,
    borderWidth: 0,
    borderColor: "#1b7f63",
    borderStyle: "dashed",
  },
  imageStaff: {
    height: 60,
    width: 60,
    borderRadius: 30,
    backgroundColor: "white",
    borderColor: "#1b7f63",
  },
  nameStaff: { fontSize: 17, textAlign: "center" },
});

const pickerSelectStyles = StyleSheet.create({
  inputIOS: {
    color: "grey",
    fontSize: 17,
    fontWeight: "400",
    height: "100%",
    width: 60,
  },
  inputAndroid: {
    color: "grey",
    fontSize: 17,
    fontWeight: "400",
    width: 60,
    padding: 0,
  },
});
