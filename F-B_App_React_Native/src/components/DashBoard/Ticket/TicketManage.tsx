import { createNativeStackNavigator } from "@react-navigation/native-stack";
import SubHeaderDashBoard from "../Header/SubHeaderDashBoard2";
import ListTicket from "./ListTicket";
import CreateTicket from "./CreateTicket";
import ScannerTicket from "./ScannerTicket";

const Stack = createNativeStackNavigator();

export default function TicketManage() {
  return (
    <Stack.Navigator
      initialRouteName="listticket"
      screenOptions={{
        headerShown: true,
        animation: "slide_from_right",
        header: (props) => <SubHeaderDashBoard {...props} />,
      }}
    >
      <Stack.Screen
        name="listticket"
        component={ListTicket}
        options={{
          gestureEnabled: false,
          title: "Đơn đặt",
        }}
      />

      <Stack.Screen
        name="createticket"
        component={CreateTicket}
        options={{
          gestureEnabled: true,
          title: "Tạo đơn",
        }}
      />

      <Stack.Screen
        name="scannerticket"
        component={ScannerTicket}
        options={{
          gestureEnabled: true,
          title: "Quét mã đơn",
        }}
      />
    </Stack.Navigator>
  );
}
