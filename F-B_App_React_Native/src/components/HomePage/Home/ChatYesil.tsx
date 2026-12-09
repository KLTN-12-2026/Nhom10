import {
  Animated,
  Dimensions,
  Easing,
  FlatList,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  AntDesign,
  Entypo,
  Feather,
  FontAwesome,
  Octicons,
} from "@expo/vector-icons";
import { barcodeToSvg } from "@adrianso/react-native-barcode-builder";
import Svg, { SvgXml } from "react-native-svg";
import formatCurrency from "../../../store/format/formatPrice";
import { LinearGradient } from "expo-linear-gradient";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { useEffect, useRef, useState } from "react";
import axios from "axios";
import { useDispatch, useSelector } from "react-redux";
import { RootState } from "../../../store/store";
import { REACT_APP_JWT_SECRET, REACT_APP_BACKEND_URL } from "@env";
import {
  selectCartCount,
  selectCartItems,
  selectCartTotal,
  clearCart,
} from "../../../store/slices/cartSlice";
// Đổi đường dẫn cho đúng vị trí thư mục Booking trong project của bạn
import SelectDishScreen from "../Booking/SelectDishScreen";
import ChatTablePicker from "./ChatTablePicker";
const { width, height } = Dimensions.get("window");

interface ChatYesilProps {
  closeModal: () => void;
}

interface mess {
  id: string;
  text: string;
  own: string;
  data: any;
  step?: string | null; // bước hiện tại của bot (vd: choose_dishes)
}

export default function ChatYesil({ closeModal }: ChatYesilProps) {
  const token = useSelector((state: RootState) => state.app.token);
  const infoUser = useSelector((state: RootState) => state.app.inforUser);
  const dispatch = useDispatch();
  const cartItems = useSelector(selectCartItems);
  const cartCount = useSelector(selectCartCount);
  const cartTotal = useSelector(selectCartTotal);
  const [showDishes, setShowDishes] = useState(false);
  const [dishStep, setDishStep] = useState<"select" | "review">("select");
  const [numberPeople, setNumberPeople] = useState(0);
  const [showTables, setShowTables] = useState(false);
  // ngày + khung giờ khách đã chọn (bot trả về) để màn chọn bàn lấy đúng danh sách bàn trống
  const [bookingInfo, setBookingInfo] = useState<{
    date: string | null;
    timeType: string | null;
  }>({ date: null, timeType: null });
  const [textChat, setTextChat] = useState<string>("");
  const [messages, setMessages] = useState<mess[]>([
    { id: "", text: "", own: "", data: null },
  ]);
  const [loadingMess, setLoadingMess] = useState(false);
  const [dots, setDots] = useState("");
  const circleChatBot = useRef(new Animated.Value(0)).current;
  const spin = circleChatBot.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "360deg"],
  });

  const flatListRef = useRef<FlatList<mess>>(null);
  const scrollViewRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const textInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  // const handleLayout = (event: any) => {
  //     const { width, height } = event.nativeEvent.layout;
  // };

  useEffect(() => {
    Animated.loop(
      Animated.timing(circleChatBot, {
        toValue: 1,
        duration: 1500,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    ).start();
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      setDots((prevDots) => (prevDots.length < 3 ? prevDots + "." : ""));
    }, 500); // Thay đổi dấu chấm mỗi 500ms

    return () => clearInterval(interval);
  }, [loadingMess]);

  useEffect(() => {
    sendMess(`Chào`);
  }, []);

  useEffect(() => {
    flatListRef.current?.scrollToEnd({ animated: true });
  }, [messages]);

  useEffect(() => {
    scrollViewRef.current?.scrollToEnd({ animated: false });
  }, [textChat]);

  const changeTextChat = (value: string) => {
    // if (value.split('\n').length <= 4) {
    //     setTextChat(value);
    // }
    setTextChat(value);
  };

  const addMessage = () => {
    if (textChat) {
      const newMessage = {
        id: (messages.length + 1).toString(),
        text: textChat,
        own: "me",
        data: null,
      };
      setMessages((prevMessages) => [...prevMessages, newMessage]);
      setTextChat("");
      sendMess(textChat);
    }
  };

  // extra: { event: "DISHES_SELECTED", items } khi khách chọn món bằng giao diện
  const sendMess = async (textChat: string, extra?: Record<string, any>) => {
    setLoadingMess(true);
    await axios
      .post(
        `${REACT_APP_BACKEND_URL}/chat-with-yesil`,
        {
          textChat,
          ...extra,
        },
        {
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
        },
      )
      .then(function (response) {
        const data = response.data || {};
        if (typeof data.numberPeople === "number") {
          setNumberPeople(data.numberPeople);
        }
        if (data.timeType) {
          setBookingInfo({ date: data.date || null, timeType: data.timeType });
        }
        // Đặt vé thành công: xóa giỏ món để lần đặt sau bắt đầu lại từ đầu
        if (data.ticketId) {
          dispatch(clearCart());
        }
        const newMessage = {
          id: (messages.length + 1).toString(),
          text: data.textOfYesil,
          own: "yesil",
          data: data.param || null,
          step: data.step || null,
        };
        setMessages((prevMessages) => [...prevMessages, newMessage]);
      })
      .catch(async function (error) {
        console.log(error);
      })
      .finally(function () {
        setLoadingMess(false);
      });
  };

  const cancleInput = () => {
    if (textInputRef.current) {
      textInputRef.current.blur();
    }
  };

  const handleBooking = () => {
    const newMessage = {
      id: (messages.length + 1).toString(),
      text: "Xác nhận",
      own: "me",
      data: null,
    };
    setMessages((prevMessages) => [...prevMessages, newMessage]);
    sendMess("Xác nhận");
  };

  const handleCancleBooking = () => {
    const newMessage = {
      id: (messages.length + 1).toString(),
      text: "Hủy",
      own: "me",
      data: null,
    };
    setMessages((prevMessages) => [...prevMessages, newMessage]);
    sendMess("Hủy");
  };

  const openTablePicker = () => {
    cancleInput();
    setShowTables(true);
  };

  // Gửi bàn đã chọn cho bot. Chỉ gửi id bàn, bot sẽ kiểm tra lại với DB.
  const sendTables = (tableIds: number[], tableNumbers: number[]) => {
    const newMessage = {
      id: (messages.length + 1).toString(),
      text: `${tableNumbers.map((n) => `B${n}`).join(", ")}`,
      own: "me",
      data: null,
    };
    setMessages((prevMessages) => [...prevMessages, newMessage]);
    setShowTables(false);
    sendMess("", { event: "TABLES_SELECTED", tableIds });
  };

  const openDishPicker = () => {
    cancleInput();
    setDishStep("select");
    setShowDishes(true);
  };

  // Gửi món đã chọn cho bot. Chỉ gửi menuId + size + số lượng, giá do backend tính.
  const sendDishes = () => {
    if (cartItems.length === 0) return;
    const items = cartItems.map((i) => ({
      menuId: i.menuId,
      size: i.size,
      quantity: i.quantity,
    }));
    const newMessage = {
      id: (messages.length + 1).toString(),
      text: `Mình đã chọn ${cartCount} món`,
      own: "me",
      data: null,
    };
    setMessages((prevMessages) => [...prevMessages, newMessage]);
    setShowDishes(false);
    sendMess("", { event: "DISHES_SELECTED", items });
  };

  return (
    <SafeAreaProvider style={styles.container}>
      <SafeAreaView style={styles.safeAre}>
        <View style={styles.centeredView}>
          <View style={[styles.modalView]}>
            <View style={styles.header}>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 10,
                }}
              >
                <Animated.View
                  style={{
                    transform: [{ rotate: spin }],
                  }}
                >
                  <View style={styles.circle_out}>
                    <LinearGradient
                      colors={["#ff0000", "#00ff00", "#0000ff", "#ffff00"]}
                      style={styles.circle}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                    >
                      <LinearGradient
                        colors={["#343434", "#343434"]}
                        style={styles.circle_in}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                      />
                    </LinearGradient>
                  </View>
                </Animated.View>
                <View>
                  <Text
                    style={{
                      color: "white",
                      fontSize: 17,
                      fontWeight: "bold",
                    }}
                  >
                    Yesil AI
                  </Text>
                  <Text
                    style={{
                      color: "grey",
                      fontSize: 13,
                      fontWeight: 400,
                    }}
                  >
                    Chat bot
                  </Text>
                </View>
              </View>
              <Pressable style={[styles.buttonClose]} onPress={closeModal}>
                <Feather name="x" size={30} color="white" />
              </Pressable>
            </View>
            <View style={styles.body}>
              <FlatList
                ref={flatListRef}
                style={{ paddingHorizontal: 10 }}
                keyExtractor={(item, index) => index.toString()}
                data={messages}
                keyboardShouldPersistTaps="handled"
                renderItem={({ item, index }) => {
                  return (
                    item?.id && (
                      <View
                        style={{
                          alignItems:
                            item.own === "me" ? "flex-end" : "flex-start",
                        }}
                      >
                        <View
                          style={
                            item.own === "me" ? styles.messMe : styles.messAI
                          }
                        >
                          <Text
                            style={
                              item.own === "me" ? styles.textMe : styles.textAI
                            }
                          >
                            {item.text}
                          </Text>
                          {item.step === "choose_table" &&
                            item.own === "yesil" &&
                            index === messages.length - 1 && (
                              <Pressable
                                onPress={openTablePicker}
                                style={{
                                  marginTop: 20,
                                  backgroundColor: "#1b7f63",
                                  padding: 10,
                                  flexDirection: "row",
                                  gap: 10,
                                  justifyContent: "center",
                                  alignItems: "center",
                                  borderRadius: 25,
                                }}
                              >
                                <FontAwesome
                                  name="th-large"
                                  size={18}
                                  color="white"
                                />
                                <Text style={{ color: "white", fontSize: 17 }}>
                                  Chọn bàn
                                </Text>
                              </Pressable>
                            )}
                          {item.step === "choose_dishes" &&
                            item.own === "yesil" &&
                            index === messages.length - 1 && (
                              <Pressable
                                onPress={openDishPicker}
                                style={{
                                  marginTop: 20,
                                  backgroundColor: "#1b7f63",
                                  padding: 10,
                                  flexDirection: "row",
                                  gap: 10,
                                  justifyContent: "center",
                                  alignItems: "center",
                                  borderRadius: 25,
                                }}
                              >
                                <FontAwesome
                                  name="cutlery"
                                  size={18}
                                  color="white"
                                />
                                <Text style={{ color: "white", fontSize: 17 }}>
                                  Chọn món
                                </Text>
                              </Pressable>
                            )}
                          {item.data && item.own === "yesil" && (
                            <View>
                              <Text style={styles.textAI}>
                                {"\n"}- Tên khách hàng:{" "}
                                {infoUser.fullName + "\n \n"}- Email:{" "}
                                {infoUser.email + "\n \n"}- Số điện thoại:{" "}
                                {infoUser.phoneNumber ||
                                  "chưa cập nhật" + "\n \n"}
                              </Text>
                              <Pressable
                                onPress={() => {
                                  handleBooking();
                                  cancleInput();
                                }}
                                style={{
                                  marginTop: 20,
                                  backgroundColor: "#1b7f63",
                                  padding: 10,
                                  justifyContent: "center",
                                  alignItems: "center",
                                  borderRadius: 25,
                                }}
                              >
                                <Text
                                  style={{
                                    color: "white",
                                    fontSize: 17,
                                  }}
                                >
                                  Xác nhận
                                </Text>
                              </Pressable>
                              <Pressable
                                onPress={openTablePicker}
                                style={{
                                  marginTop: 20,
                                  borderColor: "#1b7f63",
                                  borderWidth: 1,
                                  padding: 10,
                                  justifyContent: "center",
                                  alignItems: "center",
                                  borderRadius: 25,
                                }}
                              >
                                <Text
                                  style={{ color: "#1b7f63", fontSize: 17 }}
                                >
                                  Đổi bàn
                                </Text>
                              </Pressable>
                              <Pressable
                                onPress={openDishPicker}
                                style={{
                                  marginTop: 20,
                                  borderColor: "#1b7f63",
                                  borderWidth: 1,
                                  padding: 10,
                                  justifyContent: "center",
                                  alignItems: "center",
                                  borderRadius: 25,
                                }}
                              >
                                <Text
                                  style={{ color: "#1b7f63", fontSize: 17 }}
                                >
                                  Đổi món
                                </Text>
                              </Pressable>
                              <Pressable
                                onPress={() => {
                                  handleCancleBooking();
                                  cancleInput();
                                }}
                                style={{
                                  marginTop: 20,
                                  backgroundColor: "grey",
                                  padding: 10,
                                  justifyContent: "center",
                                  alignItems: "center",
                                  borderRadius: 25,
                                }}
                              >
                                <Text
                                  style={{
                                    color: "white",
                                    fontSize: 17,
                                  }}
                                >
                                  Hủy
                                </Text>
                              </Pressable>
                            </View>
                          )}
                        </View>
                      </View>
                    )
                  );
                }}
                onContentSizeChange={() => {
                  // Đảm bảo cuộn đến cuối mỗi khi nội dung thay đổi
                  flatListRef.current?.scrollToEnd({ animated: true });
                }}
              />
              {loadingMess && (
                <View
                  style={{
                    marginHorizontal: 10,
                    alignItems: "flex-start",
                  }}
                >
                  <View style={styles.messAI}>
                    <Text
                      style={{
                        color: "white",
                        fontSize: 25,
                      }}
                    >
                      {dots}
                    </Text>
                  </View>
                </View>
              )}
            </View>
            <KeyboardAvoidingView
              style={{
                width: "100%",
                justifyContent: "center",
                minHeight: 50,
                paddingHorizontal: 10,
                marginBottom: Platform.OS === "android" ? 10 : 0,
              }}
              keyboardVerticalOffset={50}
              behavior={Platform.OS === "ios" ? "padding" : "height"}
            >
              {Platform.OS === "android" && (
                <View>
                  <TextInput
                    ref={textInputRef}
                    style={styles.inputChatAndroid}
                    value={textChat}
                    // onFocus={focusInput}
                    // onBlur={cancleInput}
                    onChangeText={(event) => {
                      changeTextChat(event);
                    }}
                    // onSubmitEditing={addMessage}
                    multiline
                    numberOfLines={4}
                    placeholder="Nhập tin nhắn..."
                    placeholderTextColor={"#d3d0d0"}
                    textAlignVertical="bottom"
                  />
                  <Pressable
                    onPress={addMessage}
                    disabled={loadingMess}
                    style={{
                      position: "absolute",
                      right: 0,
                      backgroundColor: !loadingMess ? "#1b7f63" : "grey",
                      height: 50,
                      width: 50,
                      justifyContent: "center",
                      alignItems: "center",
                      borderRadius: 25,
                    }}
                  >
                    <Feather name="send" size={24} color="white" />
                  </Pressable>
                </View>
              )}
              {Platform.OS === "ios" && (
                <View
                  style={{
                    justifyContent: "center",
                    height: "auto",
                  }}
                >
                  <ScrollView
                    style={styles.scrollContainer}
                    ref={scrollViewRef}
                    keyboardShouldPersistTaps="handled"
                  >
                    <View
                      style={{
                        minHeight: 50,
                        justifyContent: "center",
                      }}
                    >
                      <TextInput
                        ref={textInputRef}
                        style={styles.inputChatIOS}
                        value={textChat}
                        onChangeText={(value) => changeTextChat(value)}
                        multiline={true}
                        numberOfLines={4}
                        placeholder="Nhập tin nhắn..."
                        placeholderTextColor="#999"
                      />
                    </View>
                  </ScrollView>

                  <Pressable
                    onPress={addMessage}
                    disabled={loadingMess}
                    style={{
                      position: "absolute",
                      right: 0,
                      backgroundColor: !loadingMess ? "#1b7f63" : "grey",
                      height: 50,
                      width: 50,
                      justifyContent: "center",
                      alignItems: "center",
                      borderRadius: 25,
                    }}
                  >
                    <Feather name="send" size={24} color="white" />
                  </Pressable>
                </View>
              )}
            </KeyboardAvoidingView>

            {/* CHỌN BÀN (phủ lên khung chat) */}
            {showTables && (
              <View style={styles.dishOverlay}>
                <ChatTablePicker
                  date={bookingInfo.date}
                  timeType={bookingInfo.timeType}
                  numberPeople={numberPeople}
                  submitting={loadingMess}
                  onBack={() => setShowTables(false)}
                  onConfirm={sendTables}
                />
              </View>
            )}

            {/* CHỌN MÓN (phủ lên khung chat) */}
            {showDishes && (
              <View style={styles.dishOverlay}>
                <SelectDishScreen
                  numberPeople={numberPeople}
                  refreshKey={0}
                  step={dishStep}
                  isChatYesil
                  onStepChange={setDishStep}
                  onBack={() => setShowDishes(false)}
                />
                <View style={styles.dishFooter}>
                  <View>
                    <Text style={{ color: "grey", fontWeight: "500" }}>
                      {cartCount} {cartCount === 1 ? "item" : "items"}
                    </Text>
                    <Text
                      style={{
                        color: "#181a20",
                        fontWeight: "bold",
                        fontSize: 20,
                      }}
                    >
                      {formatCurrency(cartTotal)}
                    </Text>
                  </View>
                  <Pressable
                    disabled={cartCount === 0 || loadingMess}
                    onPress={() =>
                      dishStep === "select"
                        ? setDishStep("review")
                        : sendDishes()
                    }
                    style={{ flex: 1, marginLeft: 16 }}
                  >
                    <LinearGradient
                      colors={
                        cartCount > 0 && !loadingMess
                          ? ["#1b7f63", "#29d297"]
                          : ["#747373", "#cdcdcd"]
                      }
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={{
                        height: 54,
                        borderRadius: 12,
                        justifyContent: "center",
                        alignItems: "center",
                        flexDirection: "row",
                        gap: 10,
                      }}
                    >
                      <Text
                        style={{
                          color: "white",
                          fontSize: 20,
                          fontWeight: "500",
                        }}
                      >
                        {dishStep === "select"
                          ? "Review booking"
                          : "Send to Yesil"}
                      </Text>
                      <AntDesign
                        name={dishStep === "select" ? "arrow-right" : "check"}
                        size={24}
                        color="white"
                      />
                    </LinearGradient>
                  </Pressable>
                </View>
              </View>
            )}
          </View>
        </View>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#343434",
  },
  safeAre: {
    flex: 1,
    width: "100%",
  },
  centeredView: {},
  dishOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "#181a20",
    zIndex: 20,
  },
  dishFooter: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: 110,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#e7fff8",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 20,
  },
  modalView: {
    height: "100%",
    width: "100%",
    backgroundColor: "#343434",
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    width: "100%",
    paddingVertical: 20,
    paddingHorizontal: 20,
  },
  circle_out: {
    width: 35,
    height: 35,
    borderRadius: 35 / 2,
    justifyContent: "center",
    alignItems: "center",
    borderColor: "#505050",
    borderWidth: 0.5,
  },
  circle: {
    width: 25,
    height: 25,
    borderRadius: 25 / 2,
    justifyContent: "center",
    alignItems: "center",
  },
  circle_in: {
    width: 20,
    height: 20,
    borderRadius: 10,
    justifyContent: "center",
    alignItems: "center",
  },
  buttonClose: {
    borderRadius: 20,
    height: 40,
    width: 40,
    justifyContent: "center",
    alignItems: "center",
  },
  textStyle: {
    color: "white",
    fontWeight: "bold",
    fontSize: 20,
  },
  body: {
    flex: 1,
    width: "100%",
    // paddingHorizontal: 20,
  },
  messAI: {
    backgroundColor: "#1b1b1b",
    borderRadius: 12,
    width: "80%",
    marginVertical: 10,
    padding: 12,
  },
  textAI: {
    color: "white",
    fontSize: 17,
  },
  messMe: {
    backgroundColor: "#eeecec",
    borderRadius: 12,
    width: "80%",
    marginVertical: 10,
    padding: 12,
  },
  textMe: {
    color: "black",
    fontSize: 17,
  },
  scrollContainer: {
    maxHeight: 80,
    width: "100%",
    backgroundColor: "#262626",
    borderRadius: 25,
    color: "#d3d0d0",
    fontSize: 17,
  },
  inputChatIOS: {
    color: "#d3d0d0",
    fontSize: 17,
    padding: 0,
    paddingLeft: 15,
    paddingRight: 60,
  },
  inputChatAndroid: {
    minHeight: 50,
    backgroundColor: "#262626",
    borderRadius: 25,
    color: "#d3d0d0",
    fontSize: 17,
    paddingLeft: 15,
    paddingRight: 60,
  },
});
