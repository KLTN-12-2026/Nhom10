import { useCallback, useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Image,
  Keyboard,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableWithoutFeedback,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AntDesign from "@expo/vector-icons/AntDesign";
import Ionicons from "@expo/vector-icons/Ionicons";
import ImageView from "react-native-image-viewing";
import RNPickerSelect from "react-native-picker-select";
import axios from "axios";
import { useDispatch, useSelector } from "react-redux";
import * as ImagePicker from "expo-image-picker";
import { TextInput } from "react-native-gesture-handler";

import { RootState } from "../../../store/store";
import { setAuth } from "../../../store/slices/appSlice";
import saveToken from "../../../store/token/savetoken";
import { REACT_APP_BACKEND_URL } from "@env";
import MenuPriceFields, {
  PriceState,
  emptyPrice,
  validatePrice,
  appendPrice,
  isSamePrice,
  priceFromDish,
} from "./MenuPriceFields";

const { width: SCREEN_WIDTH } = Dimensions.get("window");

interface CategoryOption {
  label: string;
  value: string;
}

interface DetailMenuProps {
  navigation: any;
  route: any;
}

interface DishForm {
  name: string;
  description: string;
  category: string;
  imageDish: string;
}

const API_URL = REACT_APP_BACKEND_URL;

export default function DetailMenu({ navigation, route }: DetailMenuProps) {
  const valueDish = route.params?.valueDish ?? {};

  const dispatch = useDispatch();
  const token = useSelector((state: RootState) => state.app.token);
  const inforUser = useSelector((state: RootState) => state.app.inforUser);

  const canEdit = ["R1", "R0"].includes(inforUser?.roleId);

  const [imageDish, setImageDish] = useState<string | null>(
    valueDish.image ?? null,
  );
  const [name, setName] = useState<string>(valueDish.name ?? "");
  const [description, setDescription] = useState<string>(
    valueDish.description ?? "",
  );
  const [category, setCategory] = useState<string | null>(
    valueDish.category ?? null,
  );
  const [arrCategory, setArrCategory] = useState<CategoryOption[]>([]);
  const [visibleImage, setVisibleImage] = useState(false);

  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const isBusy = isSaving || isDeleting;

  const [price, setPrice] = useState<PriceState>(() =>
    priceFromDish(valueDish),
  );

  const [focusedInput, setFocusedInput] = useState({
    name: false,
    description: false,
  });

  const nameInputRef = useRef<any>(null);
  const descriptionInputRef = useRef<any>(null);
  const [validationErrors, setValidationErrors] = useState({
    name: false,
    category: false,
    image: false,
    description: false,
  });

  // Đồng bộ dữ liệu khi màn hình nhận một món ăn khác.
  useEffect(() => {
    setName(valueDish.name ?? "");
    setDescription(valueDish.description ?? "");
    setImageDish(valueDish.image ?? null);
    setCategory(valueDish.category ?? null);
    setPrice(priceFromDish(valueDish));
  }, [valueDish]);

  const handleUnauthorized = useCallback(async () => {
    await saveToken("token", "");
    dispatch(setAuth(false));
  }, [dispatch]);

  const handleApiError = useCallback(
    async (error: any) => {
      console.error("DetailMenu API error:", error);

      if ([401, 403].includes(error?.response?.status)) {
        await handleUnauthorized();
        return;
      }

      const message =
        error?.response?.data?.errMessage ||
        error?.message ||
        "Something went wrong. Please try again.";

      Alert.alert("Error", message);
    },
    [handleUnauthorized],
  );

  // Lấy danh sách danh mục.
  useEffect(() => {
    let isMounted = true;

    const getCategories = async () => {
      try {
        const response = await axios.get(
          `${API_URL}/api/get-all-code?type=DISHES_CATEGORY`,
          {
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
          },
        );

        if (!isMounted) return;

        if (response.data.errCode !== 0) {
          Alert.alert("Warning", response.data.errMessage);
          return;
        }

        const options: CategoryOption[] = (response.data.data ?? []).map(
          (item: any) => ({
            value: item.keyMap,
            label: item.valueEn,
          }),
        );

        setArrCategory(options);
      } catch (error) {
        if (isMounted) {
          await handleApiError(error);
        }
      }
    };

    if (token) {
      getCategories();
    }

    return () => {
      isMounted = false;
    };
  }, [token, handleApiError]);

  const handleFocus = useCallback((inputName: "name" | "description") => {
    setFocusedInput((previous) => ({
      ...previous,
      [inputName]: true,
    }));
  }, []);

  const handleBlur = useCallback((inputName: "name" | "description") => {
    setFocusedInput((previous) => ({
      ...previous,
      [inputName]: false,
    }));
  }, []);

  const pickImage = useCallback(async () => {
    if (isBusy) return;

    Keyboard.dismiss();

    try {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        Alert.alert(
          "Permission required",
          "Please allow access to your photo library to select a dish image.",
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.85,
      });

      // Không thay đổi ảnh hiện tại nếu người dùng hủy chọn ảnh.
      if (!result.canceled && result.assets?.[0]?.uri) {
        setImageDish(result.assets[0].uri);
      }
    } catch (error) {
      console.error("Pick image error:", error);
      Alert.alert("Error", "Unable to select the image.");
    }
  }, [isBusy]);

  const validateForm = useCallback((): boolean => {
    const errors = {
      name: !name.trim(),
      category: !category,
      image: !imageDish,
      description: !description.trim(),
    };

    setValidationErrors(errors);

    const missingFields = Object.entries(errors)
      .filter(([_, hasError]) => hasError)
      .map(([field]) => field);

    if (missingFields.length > 0) {
      if (errors.name) {
        nameInputRef.current?.focus();
      } else if (errors.description) {
        descriptionInputRef.current?.focus();
      }

      Alert.alert(
        "Missing information",
        `Please enter/select: ${missingFields.join(", ")}`,
      );

      return false;
    }

    return true;
  }, [name, category, imageDish, description]);

  const hasFormChanged = useCallback((): boolean => {
    const originalName = valueDish.name ?? "";
    const originalDescription = valueDish.description ?? "";
    const originalCategory = valueDish.category ?? null;
    const originalImage = valueDish.image ?? null;

    const hasBasicInfoChanged =
      name.trim() !== originalName ||
      description.trim() !== originalDescription ||
      category !== originalCategory ||
      imageDish !== originalImage;

    return hasBasicInfoChanged || !isSamePrice(valueDish, price);
  }, [valueDish, name, description, category, imageDish, price]);

  const upload = useCallback(
    async (formData: FormData) => {
      setIsSaving(true);
      Keyboard.dismiss();

      try {
        const response = await axios.put(`${API_URL}/api/edit-dish`, formData, {
          headers: {
            "Content-Type": "multipart/form-data",
            Authorization: `Bearer ${token}`,
          },
        });

        const success = response.data.errCode === 0;

        Alert.alert(
          success ? "Notification" : "Warning",
          response.data.errMessage,
          [
            {
              text: "OK",
              onPress: () => {
                if (success) {
                  navigation.navigate("listmenu", {
                    isGetProps: true,
                  });
                } else {
                  descriptionInputRef.current?.focus();
                }
              },
            },
          ],
          { cancelable: true },
        );
      } catch (error) {
        await handleApiError(error);
      } finally {
        setIsSaving(false);
      }
    },
    [token, navigation, handleApiError],
  );

  const updateMenu = useCallback(async () => {
    if (isBusy) return;

    const priceError = validatePrice(price);

    if (priceError) {
      Alert.alert("Invalid price", priceError);
      return;
    }

    if (!validateForm()) return;

    if (!hasFormChanged()) {
      Alert.alert("Notification", "There are no changes to save.", [
        {
          text: "OK",
          onPress: () => {},
        },
      ]);
      return;
    }

    const formData = new FormData();

    if (imageDish && imageDish !== valueDish.image) {
      const extension = imageDish.split(".").pop()?.split("?")[0] ?? "jpg";
      const mimeType =
        extension.toLowerCase() === "jpg"
          ? "image/jpeg"
          : `image/${extension.toLowerCase()}`;

      formData.append("image", {
        uri: imageDish,
        type: mimeType,
        name: `image-${Date.now()}.${extension}`,
      } as any);
    }

    formData.append("id", String(valueDish.id ?? ""));
    formData.append("name", name.trim());
    formData.append("description", description.trim());
    formData.append("category", category ?? "");
    appendPrice(formData, price);

    await upload(formData);
  }, [
    isBusy,
    price,
    validateForm,
    hasFormChanged,
    navigation,
    imageDish,
    valueDish,
    name,
    description,
    category,
    upload,
  ]);

  const deleteMenu = useCallback(
    async (idDish: number) => {
      if (isBusy) return;

      setIsDeleting(true);

      try {
        const response = await axios.delete(`${API_URL}/api/delete-dish`, {
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          data: {
            id: idDish,
          },
        });

        const success = response.data.errCode === 0;

        Alert.alert(
          success ? "Notification" : "Warning",
          response.data.errMessage,
          [
            {
              text: "OK",
              onPress: () => {
                if (success) {
                  navigation.navigate("listmenu", {
                    isGetProps: true,
                  });
                }
              },
            },
          ],
          { cancelable: true },
        );
      } catch (error) {
        await handleApiError(error);
      } finally {
        setIsDeleting(false);
      }
    },
    [isBusy, token, navigation, handleApiError],
  );

  const confirmDeleteMenu = useCallback(() => {
    if (isBusy) return;

    Alert.alert(
      "Xác nhận xóa món ăn",
      `Bạn có chắc chắn muốn xóa "${
        name || valueDish.name || "món ăn này"
      }" không? Hành động này không thể hoàn tác.`,
      [
        {
          text: "Hủy",
          style: "cancel",
        },
        {
          text: "Xóa",
          style: "destructive",
          onPress: () => deleteMenu(valueDish.id),
        },
      ],
      { cancelable: true },
    );
  }, [isBusy, name, valueDish, deleteMenu]);

  return (
    <View style={styles.container}>
        <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false} style={{backgroundColor:'blue'}}>
          <View style={styles.body}>
            <View style={styles.formCard}>
              <View>
                <Text
                  style={[
                    styles.label,
                    validationErrors.name && styles.labelError,
                  ]}
                >
                  Name
                </Text>

                <TextInput
                  ref={nameInputRef}
                  style={[
                    styles.textInput,
                    focusedInput.name && styles.inputFocused,
                  ]}
                  value={name}
                  onChangeText={setName}
                  onSubmitEditing={updateMenu}
                  returnKeyType="next"
                  placeholder="Enter name"
                  placeholderTextColor="#AFAFAF"
                  onFocus={() => handleFocus("name")}
                  onBlur={() => handleBlur("name")}
                  editable={!isBusy}
                />
              </View>

              <View style={styles.categoryRow}>
                <View style={styles.categoryContainer}>
                  <Text
                    style={[
                      styles.label,
                      validationErrors.category && styles.labelError,
                    ]}
                  >
                    Category
                  </Text>

                  <RNPickerSelect
                    value={category}
                    onValueChange={setCategory}
                    style={pickerSelectStyles}
                    placeholder={{
                      label: "Select category...",
                      value: null,
                      color: "gray",
                    }}
                    useNativeAndroidPickerStyle={false}
                    items={arrCategory}
                    disabled={isBusy}
                  />
                </View>

                {canEdit && (
                  <View style={styles.imagePickerContainer}>
                    <Text
                      style={[
                        styles.label,
                        validationErrors.image && styles.labelError,
                      ]}
                    >
                      Image
                    </Text>

                    <Pressable
                      onPress={pickImage}
                      disabled={isBusy}
                      style={styles.imageInput}
                    >
                      <Ionicons
                        name="image-outline"
                        size={30}
                        color="#AFAFAF"
                      />
                    </Pressable>
                  </View>
                )}
              </View>

              <View>
                <Text
                  style={[
                    styles.label,
                    validationErrors.description && styles.labelError,
                  ]}
                >
                  Description
                </Text>

                <TextInput
                  ref={descriptionInputRef}
                  style={[
                    styles.textInput,
                    styles.descriptionInput,
                    focusedInput.description && styles.inputFocused,
                  ]}
                  value={description}
                  multiline
                  numberOfLines={4}
                  textAlignVertical="top"
                  onChangeText={setDescription}
                  placeholder="Enter description"
                  placeholderTextColor="#AFAFAF"
                  onFocus={() => handleFocus("description")}
                  onBlur={() => handleBlur("description")}
                  editable={!isBusy}
                />
              </View>

              <MenuPriceFields value={price} onChange={setPrice} />

              {canEdit && (
                <View style={styles.actionRow}>
                  <Pressable
                    onPress={updateMenu}
                    disabled={isBusy}
                    style={[
                      styles.buttonUpdate,
                      isBusy && styles.buttonDisabled,
                    ]}
                  >
                    <View style={styles.buttonContent}>
                      <Text style={styles.buttonUpdateText}>Save</Text>
                      <Ionicons name="create-outline" size={24} color="white" />
                    </View>
                  </Pressable>

                  <Pressable
                    onPress={confirmDeleteMenu}
                    disabled={isBusy}
                    style={[
                      styles.buttonDelete,
                      isBusy && styles.buttonDisabled,
                    ]}
                  >
                    <Text style={styles.buttonDeleteText}>Delete</Text>
                  </Pressable>
                </View>
              )}

              {imageDish && (
                <View style={styles.imagePreviewContainer}>
                  <Pressable
                    onPress={() => setVisibleImage(true)}
                    disabled={isBusy}
                    style={styles.imagePreviewPressable}
                  >
                    <Image
                      resizeMode="contain"
                      source={{ uri: imageDish }}
                      style={styles.image}
                    />
                  </Pressable>

                  {canEdit && (
                    <Pressable
                      onPress={() => setImageDish(null)}
                      disabled={isBusy}
                      style={styles.removeImageButton}
                    >
                      <AntDesign name="close" size={24} color="white" />
                    </Pressable>
                  )}
                </View>
              )}
            </View>
          </View>
        </TouchableWithoutFeedback>
      {/*
        Modal được render trên cùng UI, kể cả khi nội dung màn hình
        có ScrollView, View hoặc các thành phần có zIndex cao.
      */}
      <Modal
        visible={isBusy}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => {
          // Không cho đóng loading khi request đang chạy.
        }}
      >
        <View style={styles.loadingOverlay}>
          <View style={styles.loadingCard}>
            <ActivityIndicator size="large" color="#02dfa0" />
            <Text style={styles.loadingText}>
              {isSaving ? "Saving dish..." : "Deleting dish..."}
            </Text>
            <Text style={styles.loadingSubText}>
              Please wait, do not close the app.
            </Text>
          </View>
        </View>
      </Modal>

      {imageDish && (
        <ImageView
          images={[{ uri: imageDish }]}
          imageIndex={0}
          visible={visibleImage}
          onRequestClose={() => setVisibleImage(false)}
        />
      )}
    </View>
  );
}

const pickerSelectStyles = StyleSheet.create({
  inputIOS: {
    color: "white",
    backgroundColor: "#40404a",
    width: "100%",
    minHeight: 55,
    borderRadius: 12,
    padding: 10,
    borderWidth: 0,
  },
  inputAndroid: {
    color: "white",
    backgroundColor: "#40404a",
    width: "100%",
    minHeight: 55,
    borderRadius: 12,
    padding: 10,
    borderWidth: 0,
  },
});

const styles = StyleSheet.create({
  container: {
    flex: 1,
    width: "100%",
    backgroundColor: "#181a20",
  },
  safeArea: {
    flex: 1,
  },
  body: {
    flex: 1,
    width: "100%",
    paddingHorizontal: 10,
  },
  formCard: {
    flex: 1,
    gap: 10,
    backgroundColor: "#23252c",
    borderRadius: 24,
    padding: 20,
  },
  label: {
    color: "#AFAFAF",
    fontSize: 15,
    fontWeight: "400",
    marginBottom: 5,
  },
  textInput: {
    width: "100%",
    minHeight: 55,
    backgroundColor: "#40404a",
    borderRadius: 12,
    padding: 10,
    paddingRight: 40,
    color: "white",
    borderWidth: 2,
    borderColor: "transparent",
  },
  inputFocused: {
    borderColor: "#02dfa0d3",
  },
  descriptionInput: {
    height: 100,
    minHeight: 100,
  },
  categoryRow: {
    flexDirection: "row",
    gap: 10,
  },
  categoryContainer: {
    flex: 2,
  },
  imagePickerContainer: {
    flex: 1,
  },
  imageInput: {
    width: "100%",
    minHeight: 55,
    backgroundColor: "#40404a",
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  actionRow: {
    flexDirection: "row",
    gap: 10,
  },
  buttonUpdate: {
    flex: 1,
    marginTop: 10,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#1b7f63",
    borderRadius: 12,
    height: 50,
  },
  buttonContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  buttonUpdateText: {
    color: "white",
    fontSize: 17,
    fontWeight: "500",
  },
  buttonDelete: {
    marginTop: 10,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "transparent",
    paddingHorizontal: 20,
    height: 50,
  },
  buttonDeleteText: {
    color: "#e23636",
    fontSize: 17,
    fontWeight: "500",
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  imagePreviewContainer: {
    flex: 1,
    minHeight: 160,
    marginTop: 10,
    position: "relative",
  },
  imagePreviewPressable: {
    flex: 1,
  },
  image: {
    width: "100%",
    height: "100%",
    borderRadius: 10,
    backgroundColor: "#181a20",
  },
  removeImageButton: {
    position: "absolute",
    top: 8,
    right: 8,
    backgroundColor: "rgba(0, 0, 0, 0.6)",
    borderRadius: 20,
    padding: 5,
  },
  loadingOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.65)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  loadingCard: {
    width: "80%",
    maxWidth: 300,
    backgroundColor: "#23252c",
    borderRadius: 18,
    paddingVertical: 28,
    paddingHorizontal: 20,
    alignItems: "center",
    gap: 12,
  },
  loadingText: {
    color: "white",
    fontSize: 17,
    fontWeight: "600",
  },
  loadingSubText: {
    color: "#AFAFAF",
    fontSize: 13,
    textAlign: "center",
  },
  labelError: {
    color: "#901a1a",
  },
});
