import { LinearGradient } from "expo-linear-gradient";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";

export default function AuthScreen({ navigation }: any) {
    const background_App = 'https://i.pinimg.com/originals/ef/2c/59/ef2c59764c7f3f59e53e0ba0129c7f87.jpg';

    const moveLoginScreen = () => {
        navigation.navigate('login');
    }

    const moveRegisterScreen = () => {
        navigation.navigate('signup');
    }

    const moveMainScreen = () => {
        navigation.navigate('main');
    }

    return (
      <View style={{ flex: 1 }}>
        <Image
          source={{ uri: background_App }}
          resizeMode="cover"
          style={{
            position: "absolute",
            width: "100%",
            height: "100%",
          }}
        />
        <LinearGradient
          colors={["transparent", "black"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 0.8 }}
          style={styles.inner}
        >
          <View
            style={{
              height: 500,
              width: "100%",
              gap: 15,
            }}
          >
            <Text
              style={{
                color: "white",
                fontSize: 45,
                fontWeight: "bold",
                width: "90%",
              }}
            >
              Đặt món dễ dàng, thưởng thức trọn vị!
            </Text>
            <Text
              style={{
                color: "#9f9f9f",
                fontSize: 20,
                fontWeight: "300",
                width: "70%",
              }}
            >
              Khám phá thực đơn và thưởng thức món ngon mỗi ngày!
            </Text>
            <Pressable
              onPress={moveLoginScreen}
              style={{
                marginTop: 25,
              }}
            >
              <LinearGradient
                colors={["#1b7f63", "#29d297"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={{
                  width: "100%",
                  height: 70,
                  justifyContent: "center",
                  alignItems: "center",
                  borderRadius: 30,
                }}
              >
                <Text
                  style={{
                    color: "white",
                    fontWeight: "500",
                    fontSize: 20,
                  }}
                >
                  Đăng nhập
                </Text>
              </LinearGradient>
            </Pressable>
            <Pressable
              onPress={moveRegisterScreen}
              style={{
                width: "100%",
                height: 70,
                backgroundColor: "black",
                justifyContent: "center",
                alignItems: "center",
                borderRadius: 30,
                borderWidth: 1.5,
                borderColor: "#1b7f63",
              }}
            >
              <Text
                style={{
                  color: "white",
                  fontWeight: "500",
                  fontSize: 20,
                }}
              >
                Đăng ký
              </Text>
            </Pressable>
          </View>
        </LinearGradient>
      </View>
    );
}


const styles = StyleSheet.create({
    inner: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'flex-end',
        paddingHorizontal: 10
    },
})