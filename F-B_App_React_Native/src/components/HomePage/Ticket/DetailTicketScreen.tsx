import {
  Dimensions,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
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
import { Ticket } from "../../../store/types/ticket";
import DishListCard from "./DishListCard";

const { width, height } = Dimensions.get("window");

interface DetailTicketProps {
  closeModal: () => void;
  valueTicket: Ticket;
}

export default function DetailTicketScreen({
  closeModal,
  valueTicket,
}: DetailTicketProps) {
  const svgBarCode = barcodeToSvg({
    value: `${valueTicket.id}`,
  });

  return (
    <View style={styles.centeredView}>
      <View style={styles.modalView}>
        <View style={styles.header}>
          <Pressable style={[styles.buttonClose]} onPress={closeModal}>
            <AntDesign name="left" size={24} color="white" />
          </Pressable>
          <Text style={styles.textStyle}>
            {valueTicket.emailCustomer ? "E-Ticket" : "T-Ticket"}
          </Text>
        </View>
        <ScrollView
          style={styles.body}
          contentContainerStyle={{ alignItems: "center", paddingBottom: 170 }}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.viewTicket}>
            <View style={styles.headerTicket}>
              <Text
                style={{
                  fontSize: 22,
                  fontWeight: "bold",
                }}
              >
                FuFu's Space Restaurant
              </Text>
              <View style={styles.rowTicket}>
                <View style={styles.itemInfo}>
                  <Text style={styles.label}>Ngày</Text>
                  <Text>
                    {new Date(
                      valueTicket.scheduleData.date,
                    ).toLocaleDateString()}
                  </Text>
                </View>
                <View style={styles.itemInfo}>
                  <Text style={styles.label}>Khung giờ</Text>
                  <Text>{valueTicket.timeSlot.valueEn}</Text>
                </View>
              </View>
              <View style={styles.rowTicket}>
                <View style={styles.itemInfo}>
                  <Text style={styles.label}>Bàn</Text>
                  <Text>{valueTicket.tableString}</Text>
                </View>
                <View style={styles.itemInfo}>
                  <Text style={styles.label}>
                    {valueTicket.bookingType === "A_LA_CARTE"
                      ? "Số lượng"
                      : "Loại"}
                  </Text>
                  <Text>
                    {valueTicket.bookingType === "A_LA_CARTE"
                      ? valueTicket.numberPeople
                      : valueTicket.ticketType}
                  </Text>
                </View>
              </View>
              {/* <View style={styles.rowTicket}>
                                <View style={styles.itemInfo}>
                                    <Text style={styles.label}>Name</Text>
                                    <Text>{valueTicket.nameCustomer}</Text>
                                </View>
                                <View style={styles.itemInfo}>
                                    <Text style={styles.label}>Phone</Text>
                                    <Text>{valueTicket.phoneCustomer}</Text>
                                </View>
                            </View> */}
              <View style={styles.rowTicket}>
                <View style={styles.itemInfo}>
                  <Text style={styles.label}>Địa chỉ</Text>
                  <Text>114 Ngô Quyền, Đà Nẵng, Việt Nam</Text>
                </View>
                <View style={styles.itemInfo}>
                  <Text style={styles.label}>Tổng cộng</Text>
                  <Text>{formatCurrency(valueTicket.bill)}</Text>
                </View>
              </View>
            </View>
            <View style={styles.footerTicket}>
              <Text style={{ fontWeight: "bold" }}>Code: {valueTicket.id}</Text>
              <View style={styles.topTicket}></View>
              <View style={styles.leftTicket}></View>
              <View style={styles.rightTicket}></View>
              <SvgXml xml={svgBarCode} width="80%" />
            </View>
          </View>
          <DishListCard
            dishes={valueTicket.dishes}
            legacyDishOrder={valueTicket.dishOrder}
            bill={valueTicket.bill}
            priceOrder={valueTicket.priceOrder}
          />
        </ScrollView>
      </View>
      <View style={styles.box}>
        <View
          style={{
            flexDirection: "row",
            justifyContent: "flex-start",
            alignItems: "center",
            gap: 10,
          }}
        >
          <Octicons
            name="dot-fill"
            size={24}
            color={valueTicket.payToken ? "#FFC107" : "#4CAF50"}
          />
          <Text
            style={[
              styles.status,
              { color: valueTicket.payToken ? "#FFC107" : "#4CAF50" },
            ]}
          >
            {valueTicket.payToken ? "Chờ xác nhận" : "Đã xác nhận"}
          </Text>
        </View>
        <View
          style={{
            flexDirection: "row",
            justifyContent: "flex-start",
            alignItems: "center",
            gap: 10,
          }}
        >
          <Octicons
            name="dot-fill"
            size={24}
            color={valueTicket.payStatus ? "#2196F3" : "#F44336"}
          />
          <Text
            style={[
              styles.status,
              { color: valueTicket.payStatus ? "#2196F3" : "#F44336" },
            ]}
          >
            {valueTicket.payStatus ? "Đã thanh toán" : "Chưa thanh toán"}
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  centeredView: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  modalView: {
    paddingTop: 60,
    paddingHorizontal: 20,
    height: height,
    width: width,
    backgroundColor: "#1b7f63",
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 5,
  },
  header: {
    flexDirection: "row",
    gap: 10,
    justifyContent: "space-between",
    alignItems: "center",
    width: "100%",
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
  },
  viewTicket: {
    marginTop: 30,
    borderRadius: 24,
    backgroundColor: "white",
    height: 500,
    width: 300,
  },
  headerTicket: {
    height: "70%",
    width: "100%",
    paddingLeft: 20,
    paddingTop: 20,
    gap: 25,
  },
  rowTicket: {
    flexDirection: "row",
    width: "100%",
    gap: 15,
  },
  itemInfo: {
    flex: 1,
    gap: 5,
  },
  label: {
    fontSize: 17,
    fontWeight: "bold",
  },
  footerTicket: {
    height: "30%",
    width: "100%",
    borderRadius: 24,
    justifyContent: "center",
    alignItems: "center",
    gap: 1,
  },
  topTicket: {
    position: "absolute",
    top: 0,
    width: "100%",
    borderColor: "grey",
    borderWidth: 1.5,
    borderStyle: "dashed",
  },
  leftTicket: {
    backgroundColor: "#1b7f63",
    height: 70,
    width: 70,
    borderRadius: 35,
    position: "absolute",
    left: -35,
    top: -35,
  },
  rightTicket: {
    backgroundColor: "#1b7f63",
    height: 70,
    width: 70,
    borderRadius: 35,
    position: "absolute",
    right: -35,
    top: -35,
  },
  box: {
    position: "absolute",
    bottom: 0,
    width: width,
    height: 150,
    backgroundColor: "#181a20",
    // backgroundColor: '#23252c',
    borderTopStartRadius: 20,
    borderTopEndRadius: 20,
    padding: 20,
    gap: 10,
    // justifyContent: 'space-between'
  },
  status: {
    fontSize: 17,
  },
});
