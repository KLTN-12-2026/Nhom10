import axios from "axios";
import { BlurView } from "expo-blur";
import { useEffect, useRef, useState } from "react";
import {
  StyleSheet,
  Dimensions,
  View,
  Keyboard,
  TouchableWithoutFeedback,
  ScrollView,
  TextInput,
  FlatList,
  Text,
  Image,
  Pressable,
  Animated,
  Button,
  Platform,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
} from "react-native";
import Fontisto from "@expo/vector-icons/Fontisto";
import Feather from "@expo/vector-icons/Feather";
import AntDesign from "@expo/vector-icons/AntDesign";
import Ionicons from "@expo/vector-icons/Ionicons";
import FontAwesome from "@expo/vector-icons/FontAwesome";
import { createStackNavigator } from "@react-navigation/stack";
import { useDispatch, useSelector } from "react-redux";
import { RootState } from "../../../store/store";
import {
  setArrTicket,
  setAuth,
  setToken,
} from "../../../store/slices/appSlice";
import { REACT_APP_JWT_SECRET, REACT_APP_BACKEND_URL } from "@env";
import * as SecureStore from "expo-secure-store";
import RNDateTimePicker from "@react-native-community/datetimepicker";
import DateTimePicker from "@react-native-community/datetimepicker";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { Picker } from "@react-native-picker/picker";
import RNPickerSelect from "react-native-picker-select";
import { LinearGradient } from "expo-linear-gradient";
import { FontAwesome5 } from "@expo/vector-icons";
import SelectDish from "./SelectDish";
import { useCart } from "./StaffCart";
import NewTicketScreen from "../../HomePage/Booking/NewTicketScreen";
import { Ticket } from "./TicketTypes";
import TableMap from "../../components/TableMap";
import { toUTCMidnight } from "../../../utils/date";

const SubStack = createStackNavigator();
const { width, height } = Dimensions.get("window");

const MAX_GUESTS = 66; // số chỗ tối đa của nhà hàng
// true  = bắt buộc chọn ít nhất 1 món mới tạo được vé
// false = cho phép tạo vé không kèm món (khách gọi sau tại bàn)
const REQUIRE_DISHES = true;
// Khách vãng lai: app chưa có ô nhập tên / số điện thoại
const WALK_IN_NAME = "Khachle";
const WALK_IN_PHONE = "0963872727";

interface objectUser {
  id: number;
  username: string;
  email: string;
  address: string;
  phone: string;
}

interface objectSchedule {
  timeType: string;
  allCodeData: {
    valueEn: string;
    valueVi: string;
  };
  groupData: {
    id: string;
    nameGroup: string;
  };
  value: string;
  label: string;
}

interface objectTable {
  id: number;
  tableNumber: number;
  maxPeople: number;
  isEmpty: boolean;
  status: boolean;
  idGroup: number;
  isChooose: boolean;
}

interface objectFilter {
  label: string;
  value: string;
}

async function saveToken(key: string, value: string) {
  await SecureStore.setItemAsync(key, value);
}

const formatCurrency = (amount: number) => {
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
  }).format(amount);
};

const BookingScreen = ({ navigation }: any) => {
  const topAnim = useRef(new Animated.Value(0)).current;
  const botttomAnim = useRef(new Animated.Value(-150)).current;

  const dispatch = useDispatch();
  const [date, setDate] = useState(new Date());
  const token = useSelector((state: RootState) => state.app.token);
  const infoUser = useSelector((state: RootState) => state.app.inforUser);
  const [show, setShow] = useState(false);
  const [numberPeople, setNumberPeople] = useState<number>(0);
  const [showDishes, setShowDishes] = useState(false);
  const [dishStep, setDishStep] = useState<"select" | "review">("select");
  const [menuRefreshKey, setMenuRefreshKey] = useState(0);
  const cart = useCart();
  const [timeStamp, setTimeStamp] = useState(toUTCMidnight(new Date()));
  const [timeType, setTimeType] = useState<string | null>(null);
  const [arrSchedule, setArrSchedule] = useState<objectFilter[]>([]);
  const [arrTable, setArrTable] = useState<objectTable[]>([]);
  // idGroup -> tên tầng/khu vực, lấy từ lịch (schedule.groupData.nameGroup)
  const [groupLabels, setGroupLabels] = useState<Record<string, string>>({});
  const [isBooking, setIsBooking] = useState(false);
  const [loadingBooking, setLoadingBooking] = useState(false);
  const [loadingTable, setLoadingTable] = useState(false);
  const [loadingSchedule, setLoadingSchedule] = useState(false);
  const [valueTicket, setValueTicket] = useState<Ticket>();
  const [modalVisible, setModalVisible] = useState(false);
  const [countDown, setcountDown] = useState<string | null>(null);
  const pickerRef = useRef<any>(null);
  const canContinue = !REQUIRE_DISHES || cart.count > 0;
  const canSubmitBooking = isBooking && canContinue && !loadingBooking;

  // useEffect(() => {
  //     const targetTime = new Date();
  //     targetTime.setHours(20);
  //     targetTime.setMinutes(30);
  //     targetTime.setSeconds(0);

  //     const updateCountdown = () => {
  //         const now = new Date();
  //         const distance = targetTime.getTime() - now.getTime();

  //         if (distance <= 0) {
  //             setcountDown('Countdown Finished');
  //             clearInterval(timer);
  //             return;
  //         }

  //         const hours = Math.floor((distance % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
  //         const minutes = Math.floor((distance % (1000 * 60 * 60)) / (1000 * 60));
  //         const seconds = Math.floor((distance % (1000 * 60)) / 1000);

  //         setcountDown(`${hours}:${minutes}:${seconds}`);
  //     };

  //     const timer = setInterval(updateCountdown, 1000);

  //     return () => clearInterval(timer);
  // }, []);

  const buildArraySchedule = (arrSchedule: [objectSchedule]) => {
    const filter = arrSchedule.map((item) => ({
      value: item.timeType,
      label: item.allCodeData.valueEn,
      color: "black",
    }));

    return filter;
  };

  const buildArrayTable = (arrTable: [objectTable]) => {
    arrTable.map((item) => {
      item.isChooose = false;
      return item;
    });

    return arrTable;
  };

  const onChangeDate = async (event: any, selectedDate: any) => {
    setShow(false);
    if (event.type === "change") {
      const picked: Date = selectedDate || date;
      setDate(picked);
      setTimeStamp(toUTCMidnight(picked));
      setTimeType(null);
    }
  };

  useEffect(() => {
    setLoadingSchedule(true);
    const getSchedule = async () => {
      await axios
        .post(
          `${REACT_APP_BACKEND_URL}/api/get-schedule2`,
          {
            date: timeStamp,
          },
          {
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
          },
        )
        .then(async function (response) {
          const labels: Record<string, string> = {};
          (response.data.dataSchedule || []).forEach((s: any) => {
            if (s.groupData)
              labels[String(s.groupData.id)] = s.groupData.nameGroup;
          });
          setGroupLabels(labels);
          await setArrSchedule(buildArraySchedule(response.data.dataSchedule));
        })
        .catch(async function (error) {
          if (error.response && [401, 403].includes(error.response.status)) {
            await saveToken("token", "");
            dispatch(setAuth(false));
          } else {
            console.log(error);
          }
        })
        .finally(function () {
          setLoadingSchedule(false);
        });
    };

    getSchedule();
  }, [timeStamp]);

  const getArrTable = async () => {
    setLoadingTable(true);
    await axios
      .post(
        `${REACT_APP_BACKEND_URL}/api/get-table-empty`,
        {
          date: timeStamp,
          timeType: timeType,
        },
        {
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
        },
      )
      .then(function (response) {
        setArrTable(buildArrayTable(response.data.dataTable));
      })
      .catch(async function (error) {
        if (error.response && [401, 403].includes(error.response.status)) {
          await saveToken("token", "");
          dispatch(setAuth(false));
        } else {
          console.log(error);
        }
      })
      .finally(function () {
        setLoadingTable(false);
      });
  };

  const showMode = () => {
    setShow(true);
  };

  useEffect(() => {
    if (timeType !== null) {
      getArrTable();
    }
  }, [timeType]);

  // const handleNumberChange = async (value: any, type: string) => {
  //     // Chỉ cho phép nhập số
  //     if (/^\d*$/.test(value) && Number(value) <= 66) {
  //         if (type === 'adult') {
  //             await setNumberAdult(value);
  //         } else if (type === 'kid') {
  //             await setNumberKid(value);
  //         }
  //     }
  // };
  const changePeople = (delta: number) => {
    setNumberPeople((prev) => Math.min(MAX_GUESTS, Math.max(0, prev + delta)));
  };

  // Tổng số chỗ của các bàn đã chọn (fallback 2 chỗ nếu API không trả maxPeople)
  const seatsOf = (tables: objectTable[]) =>
    tables.reduce(
      (sum, t) => (t.isChooose ? sum + (t.maxPeople || 2) : sum),
      0,
    );

  const chooseSeat = () => {
    if (checkParameter()) {
      Keyboard.dismiss();
      getArrTable();
    }
  };

  const checkParameter = () => {
    if (!timeStamp || !timeType) {
      Alert.alert(
        "Warning",
        "Time can't be empty",
        [
          {
            text: "Ok",
          },
        ],
        { cancelable: true },
      );
      return false;
    }
    if (numberPeople <= 0) {
      Alert.alert(
        "Warning",
        "Number of people must be greater than 0",
        [
          {
            text: "Ok",
          },
        ],
        { cancelable: true },
      );
      return false;
    }
    if (numberPeople > MAX_GUESTS) {
      Alert.alert(
        "Warning",
        "The number of people is too large. The restaurant only has enough seating for 66 people.",
        [
          {
            text: "Ok",
          },
        ],
        { cancelable: true },
      );
      return false;
    }
    return true;
  };

  const handleChooseTable = async (item: objectTable) => {
    if (item.isEmpty && checkParameter()) {
      if (!item.isChooose) {
        const totalChosenSeats = seatsOf(arrTable);

        const totalPeople = numberPeople;

        if (totalChosenSeats >= totalPeople) {
          Alert.alert(
            "Warning",
            "No more choose",
            [
              {
                text: "Ok",
              },
            ],
            { cancelable: true },
          );
          return;
        }
      }
      // Cập nhật bàn đã press
      await setArrTable((prevArr) =>
        prevArr.map((table) =>
          table.id === item.id
            ? { ...table, isChooose: !table.isChooose }
            : table,
        ),
      );
    } else {
      return;
    }
  };

  useEffect(() => {
    const updatedChosenSeats = seatsOf(arrTable);

    if (updatedChosenSeats >= numberPeople) {
      setIsBooking(true);
    } else {
      setIsBooking(false);
    }

    if (numberPeople > 0) {
      Animated.timing(botttomAnim, {
        toValue: updatedChosenSeats > 0 ? 0 : -150,
        duration: 300,
        useNativeDriver: false,
      }).start();
    }
  }, [arrTable, numberPeople]);

  const clearState = () => {
    setNumberPeople(0);
    setArrTable([]);
    cart.clear();

    setShow(false);
    setShowDishes(false);
    setDishStep("select");
    setIsBooking(false);
    Animated.timing(botttomAnim, {
      toValue: -150,
      duration: 300,
      useNativeDriver: false,
    }).start();
  };

  const handleBooking = async () => {
    setLoadingBooking(true);
    const arrTableChoose: number[] = [];
    await Promise.all(
      arrTable.map(async (item) => {
        if (item.isChooose) {
          arrTableChoose.push(item.id);
        }
      }),
    );
    if (arrTableChoose.length > 0) {
      await axios
        .post(
          `${REACT_APP_BACKEND_URL}/api/create-ticket`,
          {
            timeType: timeType,
            date: timeStamp,
            phoneCustomer: WALK_IN_PHONE,
            nameCustomer: WALK_IN_NAME,
            idStaff: infoUser.idUser,
            numberPeople: numberPeople,
            arrIdTable: arrTableChoose,
            // Chỉ gửi menuId + size + số lượng. Giá do backend tự tính từ DB.
            items: cart.items.map((i) => ({
              menuId: i.menuId,
              size: i.size,
              quantity: i.quantity,
            })),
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
            // Alert.alert(
            //   "Success",
            //   `Ticket #${response.data.ticketNew.ticketId} created`,
            // );
            setValueTicket(response.data.ticketNew);
            clearState();
            setModalVisible(true);
          } else if (response.data.errCode === 4) {
            // bàn vừa bị người khác đặt: quay lại chọn bàn
            alert(response.data.errMessage);
            setShowDishes(false);
            chooseSeat();
          } else if (response.data.errCode === 5) {
            // món không hợp lệ / không còn: tải lại menu để đồng bộ giỏ
            alert(response.data.errMessage);
            setMenuRefreshKey((k) => k + 1);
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
        .finally(function () {
          setLoadingBooking(false);
        });
    } else {
      alert("Chưa chọn bàn");
      setLoadingBooking(false);
    }
  };

  // const refreshTicketStore = async () => {
  //   try {
  //     const response = await axios.post(
  //       `${REACT_APP_BACKEND_URL}/api/get-all-ticket`,
  //       {
  //         date: timeStamp,
  //         dataSearch: "",
  //       },
  //       {
  //         headers: {
  //           "Content-Type": "application/json",
  //           Authorization: `Bearer ${token}`,
  //         },
  //       },
  //     );

  //     if (response.data.errCode === 0) {
  //       dispatch(setArrTicket(response.data.dataTicket));
  //     }
  //   } catch (error) {
  //     console.log(error);
  //   }
  // };

  const closeModal = () => {
    setModalVisible(false);
    navigation.goBack();
  };

  return (
    <SafeAreaProvider style={styles.container}>
      <SafeAreaView style={styles.safeAre} edges={["top"]}>
        <Modal
          animationType="fade"
          transparent={true}
          visible={modalVisible}
          onRequestClose={() => {
            Alert.alert("Modal has been closed.");
            setModalVisible(!modalVisible);
          }}
        >
          <NewTicketScreen
            closeModal={closeModal}
            valueTicket={valueTicket as Ticket}
          />
        </Modal>
        <View style={styles.body}>
          {/* <TouchableWithoutFeedback
                        onPress={Keyboard.dismiss} accessible={true}> */}

          <ScrollView>
            {/* SELECT TIME */}
            <View>
              <View style={{ width: "100%", padding: 10 }}>
                <Text
                  style={{ color: "white", fontSize: 20, letterSpacing: 1 }}
                >
                  Thông tin đơn đặt
                </Text>
              </View>
              <View style={styles.formInput}>
                <View style={styles.input}>
                  <View style={styles.iconInput}>
                    <Fontisto name="date" size={30} color="white" />
                  </View>
                  {Platform.OS === "android" && (
                    <View style={styles.valueInput}>
                      <Pressable onPress={showMode}>
                        <Text
                          style={{
                            fontSize: 17,
                            fontWeight: "400",
                            color: "white",
                          }}
                        >
                          {" "}
                          {date.toLocaleDateString()}
                        </Text>
                      </Pressable>
                      {show && (
                        <DateTimePicker
                          testID="dateTimePicker"
                          value={date}
                          mode={"date"}
                          //is24Hour={true}
                          display="default"
                          onValueChange={onChangeDate}
                          minimumDate={new Date()}
                        />
                      )}
                    </View>
                  )}
                  {Platform.OS === "ios" && (
                    <View style={styles.valueInput}>
                      <RNDateTimePicker
                        testID="dateTimePicker"
                        value={date}
                        mode={"date"}
                        //is24Hour={true}
                        display="default"
                        onValueChange={onChangeDate}
                        minimumDate={new Date()}
                        themeVariant="dark"
                      />
                    </View>
                  )}
                </View>
                <View style={styles.input}>
                  <View style={styles.iconInput}>
                    <AntDesign name="clock-circle" size={30} color="white" />
                  </View>
                  <Pressable
                    onPress={() => pickerRef.current.togglePicker()}
                    style={styles.valueInput}
                  >
                    {!loadingSchedule ? (
                      <RNPickerSelect
                        ref={pickerRef}
                        value={timeType}
                        onValueChange={(itemValue) => {
                          setTimeType(itemValue);
                        }}
                        style={pickerSelectStyles}
                        placeholder={{
                          label: "Select time...",
                          value: null,
                          color: "gray",
                        }}
                        useNativeAndroidPickerStyle={false}
                        items={arrSchedule.length > 0 ? arrSchedule : []}
                      />
                    ) : (
                      <Text style={{ color: "grey", fontSize: 17 }}>
                        Loading...
                      </Text>
                    )}
                  </Pressable>
                </View>
                <View style={styles.input}>
                  <Pressable onPress={() => changePeople(-1)}>
                    <AntDesign name="minus-circle" size={30} color="#b62525" />
                  </Pressable>
                  <View>
                    <Text style={{ color: "white", fontSize: 17 }}>
                      Số lượng người
                    </Text>
                  </View>
                  <Text style={{ color: "white", fontSize: 20 }}>
                    {numberPeople}
                  </Text>
                  <Pressable onPress={() => changePeople(1)}>
                    <AntDesign name="plus-circle" size={30} color="#1b7f63" />
                  </Pressable>
                </View>
              </View>
            </View>
            {/* SELECT TABLE  */}
            <View style={{ alignItems: "center", paddingBottom: 120 }}>
              {!loadingTable ? (
                arrTable.length > 0 && timeType !== null ? (
                  <View>
                    <TableMap
                      tables={arrTable}
                      onChoose={handleChooseTable}
                      groupLabels={groupLabels}
                      // bàn đã có người: hiện đếm ngược dưới số bàn (như trước đây)
                      caption={(t) =>
                        !t.isEmpty && countDown ? countDown : null
                      }
                      scrollable={false}
                      width={width - 20}
                    />
                  </View>
                ) : (
                  <View style={{ marginTop: 40 }}>
                    <Text
                      style={{
                        fontSize: 17,
                        color: "#c4c1c1",
                        textAlign: "center",
                      }}
                    >
                      Chọn khung giờ và số lượng người để xem bàn trống
                    </Text>
                  </View>
                )
              ) : (
                <View>
                  <ActivityIndicator size="large" color="white" />
                  <Text
                    style={{
                      color: "white",
                      fontWeight: "500",
                      fontSize: 20,
                    }}
                  >
                    Loading..
                  </Text>
                </View>
              )}
            </View>
          </ScrollView>

          {/* </TouchableWithoutFeedback> */}

          {/* SELECT DISHES (phủ lên danh sách bàn) */}
          {showDishes && (
            <View style={styles.dishOverlay}>
              <SelectDish
                cart={cart}
                numberPeople={numberPeople}
                refreshKey={menuRefreshKey}
                step={dishStep}
                onStepChange={setDishStep}
                onBack={() => setShowDishes(false)}
              />
            </View>
          )}

          {/* BOX BOOKING - dùng chung cho bước chọn bàn và chọn món */}
          <Animated.View
            style={{
              position: "absolute",
              backgroundColor: "#e7fff8",
              bottom: botttomAnim,
              height: 150,
              width: width,
              borderTopLeftRadius: 20,
              borderTopRightRadius: 20,
              justifyContent: "center",
              alignItems: "center",
              padding: 20,
              borderTopWidth: 1,
              borderLeftWidth: 1,
              borderRightWidth: 1,
              borderColor: "green",
              zIndex: 10,
            }}
          >
            <View
              style={{
                flex: 1,
                gap: 10,
                width: "100%",
                flexDirection: "row",
                justifyContent: "space-around",
              }}
            >
              {!showDishes ? (
                <>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: "grey", fontWeight: "500" }}>
                      Số lượng
                    </Text>
                    <Text style={{ fontWeight: "500", fontSize: 17 }}>
                      {seatsOf(arrTable)}/{numberPeople}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: "grey", fontWeight: "500" }}>
                      Món
                    </Text>
                    <Text style={{ fontWeight: "500", fontSize: 17 }}>
                      {cart.count} món
                    </Text>
                  </View>
                  <View style={{ flex: 1.5 }}>
                    <Text style={{ color: "grey", fontWeight: "500" }}>
                      Tổng tiền
                    </Text>
                    <Text
                      style={{ fontWeight: "500", fontSize: 17 }}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                    >
                      {formatCurrency(cart.total)}
                    </Text>
                  </View>
                </>
              ) : (
                <>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: "grey", fontWeight: "500" }}>
                      {cart.count} món
                    </Text>
                    <Text
                      style={{
                        color: "#181a20",
                        fontWeight: "bold",
                        fontSize: 20,
                      }}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                    >
                      {formatCurrency(cart.total)}
                    </Text>
                  </View>
                  <Text style={{ color: "grey", fontSize: 13 }}>
                    {dishStep === "select" ? "Chọn món" : "Tổng đơn"}
                  </Text>
                </>
              )}
            </View>

            <View style={{ flex: 1, flexDirection: "row", gap: 10 }}>
              {showDishes && (
                <Pressable
                  onPress={() =>
                    dishStep === "review"
                      ? setDishStep("select")
                      : setShowDishes(false)
                  }
                >
                  <LinearGradient
                    colors={["transparent", "transparent"]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={{
                      height: "100%",
                      justifyContent: "center",
                    }}
                  >
                    <Text
                      style={{ color: "grey", fontWeight: "400", fontSize: 20 }}
                    >
                      Quay lại
                    </Text>
                  </LinearGradient>
                </Pressable>
              )}

              <Pressable
                disabled={
                  showDishes ? !canSubmitBooking : !isBooking || loadingBooking
                }
                onPress={() => {
                  if (!showDishes) {
                    Keyboard.dismiss();
                    setDishStep("select");
                    setShowDishes(true);
                  } else if (dishStep === "select") {
                    setDishStep("review");
                  } else {
                    handleBooking();
                  }
                }}
                style={{ flex: 1, width: "100%" }}
              >
                <LinearGradient
                  colors={
                    (showDishes ? canSubmitBooking : isBooking)
                      ? ["#1b7f63", "#29d297"]
                      : ["#747373", "#cdcdcd"]
                  }
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={{
                    height: "100%",
                    justifyContent: "center",
                    alignItems: "center",
                    borderRadius: 12,
                    flexDirection: "row",
                    gap: 10,
                  }}
                >
                  {loadingBooking ? (
                    <>
                      <ActivityIndicator color="white" />
                      <Text style={{ color: "white", fontSize: 18 }}>
                        Booking...
                      </Text>
                    </>
                  ) : !showDishes ? (
                    <>
                      <FontAwesome name="cutlery" size={26} color="white" />
                      <Text
                        style={{
                          color: "white",
                          fontSize: 20,
                          fontWeight: "500",
                        }}
                      >
                        Chọn món
                      </Text>
                    </>
                  ) : (
                    <>
                      <Text
                        style={{
                          color: "white",
                          fontSize: 20,
                          fontWeight: "500",
                        }}
                      >
                        {dishStep === "select" ? "Xem đơn" : "Xác nhận"}
                      </Text>
                      <AntDesign
                        name={dishStep === "select" ? "arrow-right" : "check"}
                        size={24}
                        color="white"
                      />
                    </>
                  )}
                </LinearGradient>
              </Pressable>
            </View>
          </Animated.View>
        </View>
      </SafeAreaView>
    </SafeAreaProvider>
  );
};

// export default function BookingScreen() {
//     return (
//         <SubStack.Navigator
//             initialRouteName='main'
//             screenOptions={{
//                 headerShown: false,
//                 header: (props) => (
//                     <MyHeader {...props} />
//                 ),
//             }}
//         >
//             <SubStack.Screen
//                 name="main"
//                 component={MainScreen}
//                 options={{ title: 'Booking' }}
//             />
//             <SubStack.Screen
//                 name="search"
//                 component={SearchScreen}
//                 options={{ title: 'Search' }}
//             />
//         </SubStack.Navigator>
//     )
// }

const pickerSelectStyles = StyleSheet.create({
  inputIOS: {
    color: "white",
    fontSize: 17,
    height: "100%",
    position: "absolute",
    right: 0,
    width: 110,
  },
  inputAndroid: {
    color: "white",
    fontSize: 17,
    width: 120,
  },
});
const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  safeAre: {
    flex: 1,
    width: "100%",
  },
  body: {
    flex: 1,
    overflow: "hidden",
    paddingHorizontal: 10,
  },
  dishOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "#181a20",
    zIndex: 5,
  },
  viewTicket: {
    backgroundColor: "#23252c",
    borderRadius: 24,
    padding: 10,
  },
  formInput: {
    height: 210,
    gap: 10,
    marginBottom: 10,
  },
  input: {
    flex: 1,
    borderRadius: 15,
    backgroundColor: "#40404a",
    paddingHorizontal: 10,
    alignItems: "center",
    justifyContent: "space-between",
    flexDirection: "row",
    gap: 5,
    overflow: "hidden",
  },
  valueInput: {
    backgroundColor: "rgba(0, 0, 0, 0.05)",
    height: "100%",
    borderRadius: 10,
    paddingHorizontal: 10,
    justifyContent: "center",
    alignItems: "flex-end",
    flex: 1,
    position: "relative",
  },
  iconInput: {
    position: "absolute",
    margin: 20,
  },
  picker: {
    width: 170,
    color: "white",
  },
  pickerIOS: {
    backgroundColor: "rgba(0, 0, 0, 0.05)",
  },
  timeType: {
    fontSize: 16,
  },

  viewArrTable: {
    width: "100%",
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    justifyContent: "center",
    minHeight: 430,
    height: 570,
    // marginTop: 30
  },
  itemTable: {
    width: 60,
    height: 60,
    borderRadius: 10,
    justifyContent: "center",
    alignItems: "center",
  },

  typeSeat: {
    flexDirection: "row",
    gap: 5,
    alignItems: "center",
  },
  textSeat: {
    height: 25,
    width: 25,
    borderRadius: 5,
  },
});

export default BookingScreen;
