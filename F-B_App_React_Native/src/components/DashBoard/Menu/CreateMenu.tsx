import React, { useCallback, useEffect, useRef, useState } from "react";

import {
  ActivityIndicator,
  Alert,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableWithoutFeedback,
  View,
} from "react-native";

import { SafeAreaView } from "react-native-safe-area-context";
import { TextInput } from "react-native-gesture-handler";

import Ionicons from "@expo/vector-icons/Ionicons";
import AntDesign from "@expo/vector-icons/AntDesign";
import ImageView from "react-native-image-viewing";
import RNPickerSelect from "react-native-picker-select";

import axios from "axios";
import { useDispatch, useSelector } from "react-redux";
import * as ImagePicker from "expo-image-picker";

import { RootState } from "../../../store/store";
import { setAuth } from "../../../store/slices/appSlice";
import saveToken from "../../../store/token/savetoken";

import { REACT_APP_BACKEND_URL } from "@env";

import MenuPriceFields, {
  PriceState,
  emptyPrice,
  validatePrice,
  appendPrice,
} from "./MenuPriceFields";

// =====================================================
// TYPES
// =====================================================

interface CategoryOption {
  label: string;
  value: string;
}

interface CreateMenuProps {
  navigation: any;
}

interface ValidationErrors {
  name: boolean;
  category: boolean;
  image: boolean;
  description: boolean;
}

type InputName = "name" | "description";

// =====================================================
// CONSTANTS
// =====================================================

const API_URL = REACT_APP_BACKEND_URL;

const INITIAL_ERRORS: ValidationErrors = {
  name: false,
  category: false,
  image: false,
  description: false,
};

// =====================================================
// COMPONENT
// =====================================================

export default function CreateMenu({ navigation }: CreateMenuProps) {
  const dispatch = useDispatch();

  const token = useSelector((state: RootState) => state.app.token);

  // ---------------------------------------------------
  // STATES
  // ---------------------------------------------------

  const [imageDish, setImageDish] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

  const [category, setCategory] = useState<string | null>(null);
  const [arrCategory, setArrCategory] = useState<CategoryOption[]>([]);

  const [visibleImage, setVisibleImage] = useState(false);

  const [isLoading, setIsLoading] = useState(false);

  const [price, setPrice] = useState<PriceState>(emptyPrice);

  const [focusedInput, setFocusedInput] = useState({
    name: false,
    description: false,
  });

  const [validationErrors, setValidationErrors] =
    useState<ValidationErrors>(INITIAL_ERRORS);

  // ---------------------------------------------------
  // REFS
  // ---------------------------------------------------

  const nameInputRef = useRef<any>(null);
  const descriptionInputRef = useRef<any>(null);

  // ---------------------------------------------------
  // API ERROR HANDLING
  // ---------------------------------------------------

  const handleUnauthorized = useCallback(async () => {
    await saveToken("token", "");
    dispatch(setAuth(false));
  }, [dispatch]);

  const handleApiError = useCallback(
    async (error: any) => {
      console.error("CreateMenu API error:", error);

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

  // ---------------------------------------------------
  // GET CATEGORIES
  // ---------------------------------------------------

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

  // ---------------------------------------------------
  // INPUT FOCUS
  // ---------------------------------------------------

  const handleFocus = useCallback((inputName: InputName) => {
    setFocusedInput((previous) => ({
      ...previous,
      [inputName]: true,
    }));

    setValidationErrors((previous) => ({
      ...previous,
      [inputName]: false,
    }));
  }, []);

  const handleBlur = useCallback((inputName: InputName) => {
    setFocusedInput((previous) => ({
      ...previous,
      [inputName]: false,
    }));
  }, []);

  // ---------------------------------------------------
  // IMAGE PICKER
  // ---------------------------------------------------

  const pickImage = useCallback(async () => {
    if (isLoading) return;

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

      // Không thay đổi ảnh nếu người dùng hủy chọn.
      if (!result.canceled && result.assets?.[0]?.uri) {
        setImageDish(result.assets[0].uri);

        setValidationErrors((previous) => ({
          ...previous,
          image: false,
        }));
      }
    } catch (error) {
      console.error("Pick image error:", error);

      Alert.alert("Error", "Unable to select the image.");
    }
  }, [isLoading]);

  // ---------------------------------------------------
  // VALIDATION
  // ---------------------------------------------------

  const validateForm = useCallback((): boolean => {
    const errors: ValidationErrors = {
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

  // ---------------------------------------------------
  // CLEAR FORM
  // ---------------------------------------------------

  const clearState = useCallback(() => {
    setImageDish(null);
    setName("");
    setDescription("");
    setCategory(null);
    setPrice(emptyPrice);

    setFocusedInput({
      name: false,
      description: false,
    });

    setValidationErrors(INITIAL_ERRORS);

    setVisibleImage(false);

    Keyboard.dismiss();
  }, []);

  // ---------------------------------------------------
  // UPLOAD
  // ---------------------------------------------------

  const upload = useCallback(
    async (formData: FormData) => {
      if (isLoading) return;

      setIsLoading(true);
      Keyboard.dismiss();

      try {
        const response = await axios.post(
          `${API_URL}/api/create-new-dish`,
          formData,
          {
            headers: {
              "Content-Type": "multipart/form-data",
              Authorization: `Bearer ${token}`,
            },
          },
        );

        const success = response.data.errCode === 0;

        Alert.alert(
          success ? "Notification" : "Warning",
          response.data.errMessage,
          [
            {
              text: "OK",
              onPress: () => {
                if (success) {
                  clearState();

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
        setIsLoading(false);
      }
    },
    [isLoading, token, navigation, clearState, handleApiError],
  );

  // ---------------------------------------------------
  // CREATE MENU
  // ---------------------------------------------------

  const createMenu = useCallback(async () => {
    if (isLoading) return;

    Keyboard.dismiss();

    // Validate price.
    const priceError = validatePrice(price);

    if (priceError) {
      Alert.alert("Invalid price", priceError);
      return;
    }

    // Validate basic information.
    if (!validateForm()) return;

    const formData = new FormData();

    // Append image.
    if (imageDish) {
      const extension = imageDish.split(".").pop()?.split("?")[0] || "jpg";

      const normalizedExtension = extension.toLowerCase();

      const mimeType =
        normalizedExtension === "jpg" || normalizedExtension === "jpeg"
          ? "image/jpeg"
          : `image/${normalizedExtension}`;

      formData.append("image", {
        uri: imageDish,
        type: mimeType,
        name: `image-${Date.now()}.${normalizedExtension}`,
      } as any);
    }

    // Append dish information.
    formData.append("name", name.trim());
    formData.append("description", description.trim());
    formData.append("category", category ?? "");

    // Append price information.
    appendPrice(formData, price);

    await upload(formData);
  }, [
    isLoading,
    price,
    validateForm,
    imageDish,
    name,
    description,
    category,
    upload,
  ]);

  // =====================================================
  // UI
  // =====================================================

  return (
    <View style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={["bottom"]}>
        <KeyboardAvoidingView
          style={styles.keyboardContainer}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <TouchableWithoutFeedback
            onPress={Keyboard.dismiss}
            accessible={false}
          >
            <ScrollView
              style={styles.body}
              contentContainerStyle={styles.scrollContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.formCard}>
                {/* NAME */}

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
                    onChangeText={(value) => {
                      setName(value);

                      if (value.trim()) {
                        setValidationErrors((previous) => ({
                          ...previous,
                          name: false,
                        }));
                      }
                    }}
                    onSubmitEditing={() => descriptionInputRef.current?.focus()}
                    returnKeyType="next"
                    placeholder="Enter name"
                    placeholderTextColor="#AFAFAF"
                    onFocus={() => handleFocus("name")}
                    onBlur={() => handleBlur("name")}
                    editable={!isLoading}
                  />
                </View>

                {/* CATEGORY + IMAGE PICKER */}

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
                      onValueChange={(value) => {
                        setCategory(value);

                        if (value) {
                          setValidationErrors((previous) => ({
                            ...previous,
                            category: false,
                          }));
                        }
                      }}
                      style={pickerSelectStyles}
                      placeholder={{
                        label: "Select category...",
                        value: null,
                        color: "gray",
                      }}
                      useNativeAndroidPickerStyle={false}
                      items={arrCategory}
                      disabled={isLoading}
                    />
                  </View>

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
                      disabled={isLoading}
                      style={[
                        styles.imageInput,
                        validationErrors.image && styles.imageInputError,
                      ]}
                    >
                      <Ionicons
                        name="image-outline"
                        size={30}
                        color="#AFAFAF"
                      />
                    </Pressable>
                  </View>
                </View>

                {/* DESCRIPTION */}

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
                    onChangeText={(value) => {
                      setDescription(value);

                      if (value.trim()) {
                        setValidationErrors((previous) => ({
                          ...previous,
                          description: false,
                        }));
                      }
                    }}
                    placeholder="Enter description"
                    placeholderTextColor="#AFAFAF"
                    onFocus={() => handleFocus("description")}
                    onBlur={() => handleBlur("description")}
                    editable={!isLoading}
                  />
                </View>

                {/* PRICE */}

                <MenuPriceFields value={price} onChange={setPrice} />

                {/* IMAGE PREVIEW */}

                {imageDish && (
                  <View style={styles.imagePreviewContainer}>
                    <Pressable
                      onPress={() => setVisibleImage(true)}
                      disabled={isLoading}
                      style={styles.imagePreviewPressable}
                    >
                      <Image
                        resizeMode="contain"
                        source={{ uri: imageDish }}
                        style={styles.image}
                      />
                    </Pressable>

                    <Pressable
                      onPress={() => setImageDish(null)}
                      disabled={isLoading}
                      style={styles.removeImageButton}
                    >
                      <AntDesign name="close" size={22} color="white" />
                    </Pressable>
                  </View>
                )}

                {/* CREATE BUTTON */}

                <Pressable
                  onPress={createMenu}
                  disabled={isLoading}
                  style={[
                    styles.buttonCreate,
                    isLoading && styles.buttonDisabled,
                  ]}
                >
                  <View style={styles.buttonContent}>
                    {isLoading ? (
                      <>
                        <ActivityIndicator size="small" color="white" />

                        <Text style={styles.buttonCreateText}>Creating...</Text>
                      </>
                    ) : (
                      <>
                        <Text style={styles.buttonCreateText}>Add Dish</Text>

                        <Ionicons
                          name="create-outline"
                          size={23}
                          color="white"
                        />
                      </>
                    )}
                  </View>
                </Pressable>
              </View>
            </ScrollView>
          </TouchableWithoutFeedback>
        </KeyboardAvoidingView>
      </SafeAreaView>

      {/* FULL SCREEN LOADING */}

      <Modal
        visible={isLoading}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => {}}
      >
        <View style={styles.loadingOverlay}>
          <View style={styles.loadingCard}>
            <ActivityIndicator size="large" color="#02dfa0" />

            <Text style={styles.loadingText}>Creating dish...</Text>

            <Text style={styles.loadingSubText}>
              Please wait, do not close the app.
            </Text>
          </View>
        </View>
      </Modal>

      {/* IMAGE VIEWER */}

      <ImageView
        images={imageDish ? [{ uri: imageDish }] : []}
        imageIndex={0}
        visible={visibleImage}
        onRequestClose={() => setVisibleImage(false)}
      />
    </View>
  );
}

// =====================================================
// PICKER STYLES
// =====================================================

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

// =====================================================
// MAIN STYLES
// =====================================================

const styles = StyleSheet.create({
  container: {
    flex: 1,
    width: "100%",
    backgroundColor: "#181a20",
  },

  safeArea: {
    flex: 1,
  },

  keyboardContainer: {
    flex: 1,
  },

  body: {
    flex: 1,
    width: "100%",
  },

  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 10,
    paddingVertical: 12,
  },

  formCard: {
    flexGrow: 1,
    gap: 14,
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

  labelError: {
    color: "#e23636",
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
    borderWidth: 1,
    borderColor: "transparent",
  },

  imageInputError: {
    borderColor: "#e23636",
  },

  imagePreviewContainer: {
    minHeight: 180,
    height: 200,
    marginTop: 4,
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
    backgroundColor: "rgba(0, 0, 0, 0.65)",
    borderRadius: 20,
    padding: 6,
  },

  buttonCreate: {
    marginTop: 6,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#1b7f63",
    borderRadius: 12,
    height: 52,
  },

  buttonContent: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },

  buttonCreateText: {
    color: "white",
    fontSize: 17,
    fontWeight: "600",
  },

  buttonDisabled: {
    opacity: 0.5,
  },

  // Loading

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
});
