import React from "react";
import { Modal, View, ActivityIndicator, Text, StyleSheet } from "react-native";

interface LoadingOverlayProps {
  visible: boolean;
  message?: string;
}

const LoadingOverlay = ({
  visible,
  message = "Loading...",
}: LoadingOverlayProps) => {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
    >
      <View style={styles.overlay}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#1b7f63" />

          <Text style={styles.loadingText}>{message}</Text>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.65)",
    justifyContent: "center",
    alignItems: "center",
  },
  loadingContainer: {
    backgroundColor: "#23252c",
    paddingVertical: 25,
    paddingHorizontal: 35,
    borderRadius: 16,
    alignItems: "center",
    gap: 15,
  },
  loadingText: {
    color: "white",
    fontSize: 15,
  },
});

export default LoadingOverlay;
