import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  Button,
  Platform,
  StyleSheet,
  FlatList,
  Dimensions,
  Pressable,
  Animated,
  TouchableWithoutFeedback,
  Keyboard,
  ActivityIndicator,
  KeyboardAvoidingView,
  Image,
} from "react-native";
import * as Notifications from "expo-notifications";
import * as Device from "expo-device";
import Constants from "expo-constants";
import axios from "axios";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import MyHeader from "../CustomTabBar/CustomHeader";
import Search from "./Search";
import { useDispatch, useSelector } from "react-redux";
import { RootState } from "../../../store/store";
import * as SecureStore from "expo-secure-store";
import { setAuth } from "../../../store/slices/appSlice";
import { Menu } from "../../../store/types/ticket";
import {
  getPriceLabel,
  selectCartCount,
  selectCartTotal,
  clearCart,
} from "../../../store/slices/cartSlice";
import formatCurrency from "../../../store/format/formatPrice";
import { Feather } from "@expo/vector-icons";
import { BlurView } from "expo-blur";
import DetailDish from "./DetailDish";
import { REACT_APP_JWT_SECRET, REACT_APP_BACKEND_URL } from "@env";

const { width, height } = Dimensions.get("window");
interface objectCategory {
  keyMap: string;
  valueVi: string;
  valueEn: string;
  image: string;
  countDish: number;
}

async function saveToken(key: string, value: string) {
  await SecureStore.setItemAsync(key, value);
}

export default function MenuScreen({ route }: any) {
  const categoryProps =
    route.params && route.params.categoryProps
      ? route.params.categoryProps
      : "";
  const botttomAnim = useRef(new Animated.Value(0)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;
  const zIndexAnim = useRef(new Animated.Value(-1)).current;

  const dispatch = useDispatch();
  const [category, setCategory] = useState<objectCategory[]>([]);
  const token = useSelector((state: RootState) => state.app.token);
  const [arrMenu, setArrMenu] = useState<Menu[]>([]);
  const [arrMenu2, setArrMenu2] = useState<Menu[]>([]);
  const infoUser = useSelector((state: RootState) => state.app.inforUser);
  const cartCount = useSelector(selectCartCount);
  const cartTotal = useSelector(selectCartTotal);
  const [valueDishChoose, setalueDishChoose] = useState<Menu>();
  const [isShowDetail, setIsShowDetail] = useState(false);
  const [inputSearch, setInputSearch] = useState("");
  const [categoryChoose, setCategoryChoose] = useState<objectCategory>();
  const [loadingMenu, setLoadingMenu] = useState(true);

  useEffect(() => {
    const getCategory = async () => {
      await axios
        .get(`${REACT_APP_BACKEND_URL}/api/get-all-code?type=DISHES_CATEGORY`, {
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
        })
        .then(function (response) {
          setCategory(response.data.data);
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
    getCategory();
  }, [token]);

  useEffect(() => {
    const getMenu = async () => {
      setLoadingMenu(true);
      await axios
        .get(`${REACT_APP_BACKEND_URL}/api/user/get-all-menu?category=ALL`, {
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
        })
        .then(function (response) {
          setArrMenu(response.data.menus);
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
          setLoadingMenu(false);
        });
    };
    getMenu();
  }, [token]);

  useEffect(() => {
    setCategoryChoose(categoryProps);
  }, [categoryProps]);

  const handleChooseDish = (dish: Menu) => {
    Keyboard.dismiss();
    setalueDishChoose(dish);
    Animated.timing(botttomAnim, {
      toValue: 100,
      duration: 500,
      useNativeDriver: false, // Không dùng native driver vì chúng ta đang thay đổi width
    }).start();
    Animated.timing(opacityAnim, {
      toValue: 1,
      duration: 300,
      useNativeDriver: true,
    }).start();
    Animated.timing(zIndexAnim, {
      toValue: 1,
      duration: 300,
      useNativeDriver: true,
    }).start();
    setIsShowDetail(true);
  };

  const handleCloseDetail = () => {
    Animated.timing(botttomAnim, {
      toValue: 0,
      duration: 500,
      useNativeDriver: false, // Không dùng native driver vì chúng ta đang thay đổi width
    }).start();
    Animated.timing(opacityAnim, {
      toValue: 0,
      duration: 300,
      useNativeDriver: true,
    }).start();
    Animated.timing(zIndexAnim, {
      toValue: -1,
      duration: 300,
      useNativeDriver: true,
    }).start();
    setIsShowDetail(false);
  };
  const searchByName = (value: string) => {
    setInputSearch(value);
  };

  useEffect(() => {
    let result = arrMenu.filter(
      (item) =>
        item.name.toLowerCase().includes(inputSearch.toLowerCase()) &&
        (categoryChoose ? item.category === categoryChoose.keyMap : true),
    );
    if (result.length > 0) {
      setArrMenu2(result);
    } else {
      setArrMenu2([]);
    }
  }, [inputSearch, categoryChoose, arrMenu]);

  const scrollFlat = () => {
    Keyboard.dismiss();
  };

  const selectCategory = (value: objectCategory) => {
    setCategoryChoose(value);
  };

  return (
    <SafeAreaProvider style={styles.container}>
      <SafeAreaView style={styles.safeAre}>
        <MyHeader title={"Menu"} />
        <View style={styles.body}>
          <View>
            <Search
              searchByName={searchByName}
              categoryChoose={categoryChoose}
            />
            <View
              style={{
                position: "absolute",
                width: 120,
                height: 50,
                borderRadius: 25,
                backgroundColor: "#343434",
                flexDirection: "row",
                justifyContent: "space-around",
                alignItems: "center",
                borderColor: "grey",
                borderWidth: 1,
                display: categoryChoose ? "flex" : "none",
              }}
            >
              <Text
                style={{
                  fontSize: 15,
                  fontWeight: "400",
                  color: "white",
                }}
              >
                {categoryChoose?.valueEn}
              </Text>
              <Pressable onPress={() => setCategoryChoose(undefined)}>
                <Feather name="x" size={24} color="white" />
              </Pressable>
            </View>
          </View>
          <View
            style={{
              width: "100%",
              height: 70,
              paddingVertical: 15,
            }}
          >
            <FlatList
              horizontal
              data={category}
              keyExtractor={(item, index) => index.toString()} // Ensure each item has a unique key
              showsVerticalScrollIndicator={false}
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => selectCategory(item)}
                  style={{
                    width: 100,
                    justifyContent: "center",
                    alignItems: "center",
                    marginRight: 20,
                    borderRadius: 10,
                    backgroundColor: "#1b7f63",
                  }}
                >
                  <Text style={{ color: "white" }}>{item.valueEn}</Text>
                </Pressable>
              )}
            />
          </View>

          {loadingMenu ? (
            <View
              style={{
                width: "100%",
                height: 500,
                gap: 10,
                flexDirection: "row",
                justifyContent: "center",
                alignItems: "center",
              }}
            >
              <ActivityIndicator size="large" color="#343434" />
              <Text
                style={{ fontSize: 20, fontWeight: "500", color: "#343434" }}
              >
                Loading...
              </Text>
            </View>
          ) : (
            <FlatList
              data={category}
              keyExtractor={(item, index) => index.toString()} // Ensure each item has a unique key
              showsVerticalScrollIndicator={false}
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              onScroll={scrollFlat}
              renderItem={({ item }) => <View></View>}
              ListFooterComponent={() => (
                <View
                  style={{
                    marginVertical: 10,
                    flexDirection: "row",
                    flexWrap: "wrap",
                    rowGap: 20,
                  }}
                >
                  {(arrMenu.length > 0 && !inputSearch && !categoryChoose
                    ? arrMenu
                    : arrMenu2
                  ).map((item, index) => (
                    <View style={styles.itemDishFake} key={item.id}>
                      <Pressable
                        style={styles.itemDish}
                        onPress={() => handleChooseDish(item)}
                      >
                        <View
                          style={[
                            StyleSheet.absoluteFill,
                            {
                              borderRadius: 12,
                              justifyContent: "flex-end",
                            },
                          ]}
                        >
                          <Image
                            source={{ uri: item.image }}
                            resizeMode="cover"
                            style={{
                              width: "100%",
                              position: "absolute",
                              height: "100%",
                            }}
                          />

                          <BlurView
                            intensity={20}
                            style={{
                              width: "100%",
                              borderRadius: 12,
                              minHeight: 80,
                              padding: 5,
                              backgroundColor: "rgba(0,0,0,0.8)",
                              overflow: "hidden",
                              justifyContent: "space-between",
                            }}
                          >
                            <View>
                              <Text
                                numberOfLines={2}
                                ellipsizeMode="tail"
                                style={{
                                  color: "white",
                                  fontSize: 17,
                                  fontWeight: "600",
                                  marginBottom: 4,
                                }}
                              >
                                {item.name}
                              </Text>
                              {getPriceLabel(item) && (
                                <Text
                                  style={{
                                    color: "#29d297",
                                    fontSize: 14,
                                    fontWeight: "600",
                                    marginBottom: 6,
                                  }}
                                >
                                  {getPriceLabel(item)}
                                </Text>
                              )}
                            </View>
                            <View
                              style={{
                                gap: 3,
                                alignItems: "flex-start",
                                justifyContent: "flex-end",
                                flexDirection: "row",
                              }}
                            >
                              <Feather
                                name="star"
                                size={15}
                                color={"#219778"}
                              />
                              <Feather
                                name="star"
                                size={15}
                                color={"#219778"}
                              />
                              <Feather
                                name="star"
                                size={15}
                                color={"#219778"}
                              />
                              <Feather
                                name="star"
                                size={15}
                                color={"#219778"}
                              />
                              <Feather
                                name="star"
                                size={15}
                                color={"#219778"}
                              />
                            </View>
                          </BlurView>
                        </View>
                      </Pressable>
                    </View>
                  ))}
                </View>
              )}
            />
          )}

          {cartCount > 0 && (
            <View style={styles.cartPill}>
              <View style={{ flex: 1 }}>
                <Text style={styles.cartPillTitle}>
                  Pre-order: {cartCount} {cartCount === 1 ? "dish" : "dishes"} ·{" "}
                  {formatCurrency(cartTotal)}
                </Text>
                <Text style={styles.cartPillSub}>
                  Continue in Booking to reserve a table
                </Text>
              </View>
              <Pressable hitSlop={10} onPress={() => dispatch(clearCart())}>
                <Feather name="trash-2" size={22} color="white" />
              </Pressable>
            </View>
          )}
        </View>

        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            {
              flex: 1,
              backgroundColor: "rgba(0,0,0,0.6)",
              opacity: opacityAnim,
              zIndex: zIndexAnim,
            },
          ]}
        >
          <Pressable
            onPress={handleCloseDetail}
            style={{
              display: isShowDetail ? "flex" : "none",
              flex: 1,
            }}
          />
        </Animated.View>
        <Animated.View
          style={{
            width: width,
            flex: 1,
            position: "absolute",
            zIndex: 2,
            bottom: botttomAnim.interpolate({
              inputRange: [0, 100],
              outputRange: ["-100%", "0%"],
            }),
          }}
        >
          <DetailDish valueDish={valueDishChoose} />
        </Animated.View>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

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
    padding: 10,
    overflow: "hidden",
  },
  cartPill: {
    position: "absolute",
    left: 10,
    right: 10,
    bottom: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#1b7f63",
    borderRadius: 14,
    padding: 12,
  },
  cartPillTitle: { color: "white", fontSize: 16, fontWeight: "600" },
  cartPillSub: { color: "#d8f3ea", fontSize: 13 },
  itemDishFake: {
    height: 200,
    width: (width - 20) / 2,
    alignItems: "center",
  },
  itemDish: {
    height: "100%",
    width: "90%",
    backgroundColor: "grey",
    borderRadius: 12,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "white",
  },
});
