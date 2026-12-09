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
import SearchScreen from "./SearchScreen";
import MyHeader from "../CustomTabBar/CustomHeader";
import { useDispatch, useSelector } from "react-redux";
import { RootState } from "../../../store/store";
import { setAuth, setToken } from "../../../store/slices/appSlice";
import { REACT_APP_JWT_SECRET, REACT_APP_BACKEND_URL } from "@env";
import * as SecureStore from "expo-secure-store";
import RNDateTimePicker from "@react-native-community/datetimepicker";
import DateTimePicker from "@react-native-community/datetimepicker";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { Picker } from "@react-native-picker/picker";
import RNPickerSelect from "react-native-picker-select";
import { LinearGradient } from "expo-linear-gradient";
import ImageFuFu from "./ImageFuFu";
import DetailTicketScreen from "../Ticket/DetailTicketScreen";
import { StatusBar } from "expo-status-bar";
import NewTicketScreen from "./NewTicketScreen";
import SelectDishScreen from "./SelectDishScreen";
import TableMap from "../../components/TableMap";
import { Ticket } from "../../../store/types/ticket";
import {
  clearCart,
  selectCartCount,
  selectCartItems,
  selectCartTotal,
} from "../../../store/slices/cartSlice";
import { toUTCMidnight } from "../../../utils/date";

const SubStack = createStackNavigator();
const { width, height } = Dimensions.get("window");

const MAX_GUESTS = 66; // số chỗ tối đa của nhà hàng
// true  = bắt buộc chọn ít nhất 1 món mới được đặt bàn
// false = cho phép đặt bàn không kèm món (gọi tại quán)
const REQUIRE_DISHES = true;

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
  const [menuRefreshKey, setMenuRefreshKey] = useState(0);
  const cartItems = useSelector(selectCartItems);
  const cartCount = useSelector(selectCartCount);
  const cartTotal = useSelector(selectCartTotal);
  const [timeStamp, setTimeStamp] = useState(toUTCMidnight(new Date()));
  const [timeType, setTimeType] = useState(null);
  const [arrSchedule, setArrSchedule] = useState<objectFilter[]>([]);
  const [arrTable, setArrTable] = useState<objectTable[]>([]);
  // idGroup -> tên tầng/khu vực, lấy từ lịch (schedule.groupData.nameGroup)
  const [groupLabels, setGroupLabels] = useState<Record<string, string>>({});
  const [isBooking, setIsBooking] = useState(false);
  const [loadingBooking, setLoadingBooking] = useState(false);

  const [loadingSchedule, setLoadingSchedule] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [valueTicket, setValueTicket] = useState<Ticket>();
  const [currentStep, setCurrentStep] = useState<"time" | "table" | "dish">(
    "time",
  );
  const [dishStep, setDishStep] = useState<"select" | "review">("select");

  const canContinue = !REQUIRE_DISHES || cartCount > 0;
  const canSubmitBooking = isBooking && canContinue && !loadingBooking;
  const pickerRef = useRef<any>(null);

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
          `${REACT_APP_BACKEND_URL}/api/user/get-schedule2`,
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

  const showMode = () => {
    setShow(true);
  };

  const nextStep = () => {
    if (!timeStamp || !timeType) {
      Alert.alert("Warning", "Time can't be empty");
      return;
    }

    if (numberPeople <= 0) {
      Alert.alert("Warning", "Number of people must be greater than 0");
      return;
    }

    if (numberPeople > MAX_GUESTS) {
      Alert.alert(
        "Warning",
        "The number of people is too large. The restaurant only has enough seating for 66 people.",
      );
      return;
    }

    Keyboard.dismiss();
    setCurrentStep("table");

    Animated.timing(topAnim, {
      toValue: 100,
      duration: 500,
      useNativeDriver: false,
    }).start();

    getArrTable();
  };

  const backStep = () => {
    setCurrentStep("time");

    Animated.parallel([
      Animated.timing(botttomAnim, {
        toValue: -150,
        duration: 300,
        useNativeDriver: false,
      }),
      Animated.timing(topAnim, {
        toValue: 0,
        duration: 500,
        useNativeDriver: false,
      }),
    ]).start();
  };

  const showDishStep = () => {
    Keyboard.dismiss();
    setCurrentStep("dish");
    setDishStep("select");

    Animated.parallel([
      Animated.timing(topAnim, {
        toValue: 200,
        duration: 500,
        useNativeDriver: false,
      }),
      Animated.timing(botttomAnim, {
        toValue: 0,
        duration: 300,
        useNativeDriver: false,
      }),
    ]).start();
  };

  const backToTableStep = () => {
    setCurrentStep("table");

    Animated.timing(topAnim, {
      toValue: 100,
      duration: 500,
      useNativeDriver: false,
    }).start();
  };

  const getArrTable = async () => {
    await axios
      .post(
        `${REACT_APP_BACKEND_URL}/api/user/get-table-empty`,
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
      .finally(function () {});
  };

  // const handleNumberChange = async (value: any, type: string) => {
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

  const handleChooseTable = async (item: objectTable) => {
    if (item.isEmpty) {
      if (!item.isChooose) {
        // Tính tổng số chỗ đã được chọn trước khi cập nhật
        const totalChosenSeats = seatsOf(arrTable);

        // Tính tổng số người (trẻ em và người lớn)
        const totalPeople = numberPeople;

        // Kiểm tra nếu vượt quá số người
        if (totalChosenSeats >= totalPeople) {
          Alert.alert(
            "Warning",
            "No more choose",
            [
              {
                text: "Ok",
              },
            ],
            { cancelable: true }, // Có thể hủy bằng cách nhấn ra ngoài Alert
          );
          return;
        }
      }
      // Cập nhật bàn đã chọn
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
  }, [arrTable]);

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
          `${REACT_APP_BACKEND_URL}/api/user/create-ticket`,
          {
            timeType: timeType,
            date: timeStamp,
            phoneCustomer: infoUser.phoneNumber,
            nameCustomer: infoUser.fullName,
            email: infoUser.email,
            numberPeople: numberPeople,
            arrIdTable: arrTableChoose,
            // Chỉ gửi menuId + size + số lượng. Giá do backend tự tính từ DB.
            items: cartItems.map((i) => ({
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
            setTimeType(null);
            setNumberPeople(0);
            dispatch(clearCart());
            // setDate(new Date());
            // setTimeStamp(new Date().setUTCHours(0, 0, 0, 0));
            backStep();
            setValueTicket(response.data.ticketNew);
            setModalVisible(true);
          } else if (response.data.errCode === 4) {
            // bàn vừa bị người khác đặt: quay lại chọn bàn
            alert(response.data.errMessage);
            nextStep();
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

  const closeModal = () => {
    setModalVisible(false);
  };

  return (
    <SafeAreaProvider style={styles.container}>
      <SafeAreaView style={styles.safeAre}>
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
        <MyHeader title={"Đặt bàn"} />
        <View style={styles.body}>
          <Animated.View
            style={{
              width: width,
              flex: 1,
              paddingHorizontal: 10,
              top: topAnim.interpolate({
                inputRange: [0, 100, 200],
                outputRange: ["0%", "-100%", "-200%"],
              }),
            }}
          >
            {/* SELECT TIME */}
            <Pressable onPress={Keyboard.dismiss} style={{ height: "100%" }}>
              <Text
                style={{
                  fontSize: 20,
                  fontWeight: "500",
                  marginBottom: 10,
                  color: "#c4c1c1",
                  letterSpacing: 1,
                }}
              >
                Thông tin đặt bàn
              </Text>

              <TouchableWithoutFeedback
                onPress={Keyboard.dismiss}
                accessible={true}
              >
                <View>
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
                        <AntDesign
                          name="clock-circle"
                          size={30}
                          color="white"
                        />
                      </View>
                      <Pressable
                        style={styles.valueInput}
                        onPress={() => pickerRef.current.togglePicker()}
                      >
                        {!loadingSchedule ? (
                          <RNPickerSelect
                            value={timeType}
                            ref={pickerRef}
                            onValueChange={(itemValue) =>
                              setTimeType(itemValue)
                            }
                            style={pickerSelectStyles}
                            placeholder={{
                              label: "Khung giờ...",
                              value: null,
                              color: "gray",
                            }}
                            useNativeAndroidPickerStyle={false}
                            // activeItemStyle={Platform.OS === 'android' ? styles.picker : Platform.OS === 'ios' && styles.pickerIOS}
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
                      <View
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 10,
                        }}
                      >
                        <Pressable onPress={() => changePeople(-1)}>
                          <AntDesign
                            name="minus-circle"
                            size={30}
                            color="#b62525"
                          />
                        </Pressable>
                        <Pressable onPress={() => changePeople(1)}>
                          <AntDesign
                            name="plus-circle"
                            size={30}
                            color="#1b7f63"
                          />
                        </Pressable>
                      </View>
                      <Text
                        style={{ color: "white", fontSize: 17, width: 120 }}
                      >
                        Số người: {numberPeople}
                      </Text>
                    </View>
                    {/* <View style={{ flex: 1, flexDirection: 'row', gap: 5 }}>
                                            <View style={styles.input}>
                                                <View style={styles.iconInput}>
                                                    <Feather name="user" size={30} color="white" />
                                                </View>
                                                <View style={styles.valueInput}>
                                                    <Text style={{ color: 'white', fontSize: 17 }}>Adult</Text>
                                                    <TextInput
                                                        value={numberAdult}
                                                        onSubmitEditing={nextStep}
                                                        onChangeText={(value) => { handleNumberChange(value, 'adult') }}
                                                        style={{ paddingRight: 55, textAlign: 'right', width: '100%', height: '100%', position: 'absolute', color: 'white', fontSize: 17 }}
                                                        keyboardType="numeric"
                                                    />
                                                </View>
                                            </View>
                                            <View style={styles.input}>
                                                <View style={styles.iconInput}>
                                                    <Feather name="user" size={30} color="white" />
                                                </View>
                                                <View style={styles.valueInput}>
                                                    <Text style={{ color: 'white', fontSize: 17 }}>Kid</Text>
                                                    <TextInput
                                                        onSubmitEditing={nextStep}
                                                        value={numberKid}
                                                        onChangeText={(value) => { handleNumberChange(value, 'kid') }}
                                                        style={{ paddingRight: 40, textAlign: 'right', width: '100%', height: '100%', position: 'absolute', color: 'white', fontSize: 17 }}
                                                        keyboardType="numeric"
                                                    />
                                                </View>
                                            </View>
                                        </View> */}
                  </View>
                  <Pressable onPress={nextStep}>
                    <LinearGradient
                      colors={["#1b7f63", "#29d297"]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={{
                        width: "100%",
                        height: 60,
                        justifyContent: "center",
                        alignItems: "center",
                        borderRadius: 15,
                        gap: 2,
                      }}
                    >
                      <Text
                        style={{
                          color: "white",
                          fontWeight: "500",
                          fontSize: 18,
                        }}
                      >
                        Chọn bàn
                      </Text>
                    </LinearGradient>
                  </Pressable>
                </View>
              </TouchableWithoutFeedback>

              <Text
                style={{
                  marginTop: 10,
                  fontSize: 20,
                  fontWeight: "500",
                  color: "#c4c1c1",
                }}
              >
                Bookings
              </Text>

              <View
                style={{
                  marginVertical: 10,
                  flex: 1,
                  width: "100%",
                  borderStyle: "dashed",
                  borderWidth: 1,
                  padding: 5,
                  borderColor: "white",
                }}
              >
                <Image
                  style={{
                    width: "100%",
                    height: "100%",
                    borderRadius: 10,
                  }}
                  resizeMode="cover"
                  source={{
                    uri: "https://res.cloudinary.com/dtjdfh2ly/image/upload/v1726895720/F_and_B_Pro_App/ticketImage_4_xc9rmz.jpg",
                  }}
                />
              </View>

              <View
                style={{
                  marginVertical: 10,
                  flex: 1,
                  width: "100%",
                  borderStyle: "dashed",
                  borderWidth: 1,
                  padding: 5,
                  borderColor: "white",
                }}
              >
                <Image
                  style={{
                    width: "100%",
                    height: "100%",
                    borderRadius: 10,
                  }}
                  resizeMode="cover"
                  source={{
                    uri: "https://res.cloudinary.com/dtjdfh2ly/image/upload/v1728018431/F_and_B_Pro_App/ba6f00f7-97ee-40bd-9c2e-288962daf2a2.png",
                  }}
                />
              </View>
            </Pressable>

            {/* SELECT TABLE */}
            <View style={{ height: "100%" }}>
              <Text
                style={{
                  fontSize: 20,
                  fontWeight: "500",
                  marginBottom: 10,
                  color: "#c4c1c1",
                  letterSpacing: 1,
                }}
              >
                Chọn bàn cho "{numberPeople}" người
              </Text>

              <View style={{ flex: 1 }}>
                {arrTable.length > 0 ? (
                  <TableMap
                    tables={arrTable}
                    onChoose={handleChooseTable}
                    groupLabels={groupLabels}
                  />
                ) : (
                  <View style={{ height: "100%", justifyContent: "center" }}>
                    <Text style={{ fontSize: 17, color: "#c4c1c1" }}>
                      Hiện tại nhà hàng chúng tôi không còn bàn trống cho khung
                      giờ này. Quý khách thông cảm.
                    </Text>
                  </View>
                )}
              </View>

              <View
                style={{
                  flexDirection: "row",
                  gap: 20,
                  alignItems: "center",
                }}
              >
                <Pressable onPress={backStep} style={{ flex: 1 }}>
                  <LinearGradient
                    colors={["#1b7f63", "#29d297"]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={{
                      width: "100%",
                      height: 60,
                      justifyContent: "center",
                      alignItems: "center",
                      borderRadius: 15,
                      gap: 2,
                    }}
                  >
                    <Text
                      style={{
                        color: "white",
                        fontWeight: "500",
                        fontSize: 18,
                      }}
                    >
                      Quay lại
                    </Text>
                  </LinearGradient>
                </Pressable>
                {/* <View
                  style={{
                    flex: 2,
                    flexDirection: "row",
                    flexWrap: "wrap",
                    gap: 10,
                    backgroundColor: "#F5F4F4",
                    borderRadius: 10,
                    padding: 5,
                    height: 70,
                  }}
                >
                  <View style={styles.typeSeat}>
                    <View
                      style={[styles.textSeat, { backgroundColor: "#adb1b8" }]}
                    ></View>
                    <Text style={{ fontWeight: "500" }}>Available</Text>
                  </View>
                  <View style={styles.typeSeat}>
                    <View
                      style={[styles.textSeat, { backgroundColor: "#343434" }]}
                    ></View>
                    <Text style={{ fontWeight: "500" }}>Unavailable</Text>
                  </View>
                  <View style={styles.typeSeat}>
                    <View
                      style={[styles.textSeat, { backgroundColor: "#1b7f63" }]}
                    ></View>
                    <Text style={{ fontWeight: "500" }}>Chosen</Text>
                  </View>
                </View> */}
              </View>
            </View>

            {/* SELECT DISHES */}
            <View style={{ height: "100%", width: "100%" }}>
              <SelectDishScreen
                numberPeople={numberPeople}
                refreshKey={menuRefreshKey}
                step={dishStep}
                onStepChange={setDishStep}
                onBack={backToTableStep}
              />
            </View>
          </Animated.View>

          {/* BOX BOOKING - SHARED FOOTER */}
          <Animated.View
            style={{
              position: "absolute",
              bottom: botttomAnim,
              left: 0,
              height: 150,
              width: width,
              backgroundColor: "#e7fff8",
              borderTopLeftRadius: 20,
              borderTopRightRadius: 20,
              borderTopWidth: 1,
              borderLeftWidth: 1,
              borderRightWidth: 1,
              borderColor: "green",
              padding: 20,
              justifyContent: "center",
              zIndex: 10,
            }}
          >
            {currentStep === "table" ? (
              // FOOTER CHỌN BÀN
              <>
                <View
                  style={{
                    flex: 1,
                    flexDirection: "row",
                    justifyContent: "space-around",
                    width: "100%",
                    gap: 10,
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: "grey", fontWeight: "500" }}>
                      Chổ ngồi
                    </Text>
                    <Text style={{ fontWeight: "500", fontSize: 17 }}>
                      {seatsOf(arrTable)}/{numberPeople}
                    </Text>
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text style={{ color: "grey", fontWeight: "500" }}>
                      Món ăn
                    </Text>
                    <Text style={{ fontWeight: "500", fontSize: 17 }}>
                      {cartCount} {cartCount === 1 ? "item" : "items"}
                    </Text>
                  </View>

                  <View style={{ flex: 1.5 }}>
                    <Text style={{ color: "grey", fontWeight: "500" }}>
                      Chi phí
                    </Text>
                    <Text
                      style={{ fontWeight: "500", fontSize: 17 }}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                    >
                      {formatCurrency(cartTotal)}
                    </Text>
                  </View>
                </View>

                <Pressable
                  disabled={!isBooking || loadingBooking}
                  onPress={showDishStep}
                  style={{ width: "100%", flex: 1 }}
                >
                  <LinearGradient
                    colors={
                      isBooking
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
                  </LinearGradient>
                </Pressable>
              </>
            ) : currentStep === "dish" ? (
              // FOOTER CHỌN MÓN / XEM LẠI ĐƠN
              <>
                <View
                  style={{
                    flex: 1,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    width: "100%",
                    gap: 10,
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: "grey", fontWeight: "500" }}>
                      {cartCount} món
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
                      {formatCurrency(cartTotal)}
                    </Text>
                  </View>

                  <Text style={{ color: "grey", fontSize: 13 }}>
                    {dishStep === "select" ? "Món đã chọn" : "Tổng cộng"}
                  </Text>
                </View>
                <View style={{ flex: 1, flexDirection: "row", gap: 10 }}>
                  <Pressable
                    onPress={() =>
                      dishStep === "review"
                        ? setDishStep("select")
                        : backToTableStep()
                    }
                  >
                    <LinearGradient
                      colors={["#1b7f63", "#29d297"]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={{
                        height: 60,
                        justifyContent: "center",
                        alignItems: "center",
                        borderRadius: 12,
                        flexDirection: "row",
                        paddingHorizontal: 20,
                      }}
                    >
                      <Ionicons name="chevron-back" size={32} color="white" />
                    </LinearGradient>
                  </Pressable>

                  <Pressable
                    disabled={!canSubmitBooking}
                    onPress={() => {
                      if (dishStep === "select") {
                        setDishStep("review");
                      } else {
                        handleBooking();
                      }
                    }}
                    style={{ flex: 1 }}
                  >
                    <LinearGradient
                      colors={
                        canSubmitBooking
                          ? ["#1b7f63", "#29d297"]
                          : ["#747373", "#cdcdcd"]
                      }
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={{
                        height: 60,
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
                            Đang đặt...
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
                            {dishStep === "select"
                              ? "Xem lại đơn"
                              : "Xác nhận đặt bàn"}
                          </Text>
                          <AntDesign
                            name={
                              dishStep === "select" ? "arrow-right" : "check"
                            }
                            size={24}
                            color="white"
                          />
                        </>
                      )}
                    </LinearGradient>
                  </Pressable>
                </View>
              </>
            ) : null}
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
  },
  dishOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "#181a20",
    zIndex: 10,
  },
  formInput: {
    height: 210,
    gap: 10,
    marginBottom: 10,
  },
  input: {
    flex: 1,
    borderRadius: 15,
    backgroundColor: "#343434",
    paddingHorizontal: 10,
    alignItems: "center",
    justifyContent: "space-between",
    flexDirection: "row",
    gap: 5,
    overflow: "hidden",
  },
  valueInput: {
    backgroundColor: "rgba(0, 0, 0, 0.05)",
    height: 60,
    borderRadius: 10,
    paddingHorizontal: 10,
    justifyContent: "center",
    flex: 1,
    alignItems: "flex-end",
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
    marginVertical: 20,
    justifyContent: "center",
    minHeight: 300,
    // marginTop: 30
  },
  itemTable: {
    width: 50,
    height: 50,
    borderRadius: 10,
    justifyContent: "center",
    alignItems: "center",
  },

  typeSeat: {
    flexDirection: "row",
    gap: 5,
    alignItems: "center",
  },
  textSeat: { height: 25, width: 25, borderRadius: 5 },
});

export default BookingScreen;
