import React from "react";
import { View, StyleSheet, Alert, Platform } from "react-native";
import { ThemedText } from "../ThemedText";
import { StyledButton } from "../StyledButton";
import useAuthStore from "@/stores/authStore";
import Toast from "react-native-toast-message";

/**
 * 账号设置区块：显示当前登录用户，并提供「退出登录」。
 *
 * 之前退出登录只在首页角落有一个图标按钮，设置页里没有，
 * 导致会话失效时用户无法主动清掉坏 cookie，只能反复失败重登。
 */
export function AccountSection() {
  const { isLoggedIn, logout } = useAuthStore();
  const [loggingOut, setLoggingOut] = React.useState(false);

  const handleLogout = async () => {
    const doLogout = async () => {
      setLoggingOut(true);
      try {
        await logout();
        Toast.show({
          type: "success",
          text1: "已退出登录",
        });
      } catch (error) {
        Toast.show({
          type: "error",
          text1: "退出失败",
          text2: error instanceof Error ? error.message : "请重试",
        });
      } finally {
        setLoggingOut(false);
      }
    };

    if (Platform.OS === "web") {
      await doLogout();
      return;
    }

    Alert.alert("退出登录", "确定要退出当前账号吗？", [
      { text: "取消", style: "cancel" },
      { text: "退出", style: "destructive", onPress: doLogout },
    ]);
  };

  return (
    <View style={styles.sectionContainer}>
      <ThemedText style={styles.sectionTitle}>账号</ThemedText>

      <View style={styles.row}>
        <ThemedText style={styles.label}>登录状态</ThemedText>
        <ThemedText style={styles.value}>{isLoggedIn ? "已登录" : "未登录"}</ThemedText>
      </View>

      <View style={styles.buttonContainer}>
        <StyledButton
          onPress={handleLogout}
          disabled={loggingOut}
          style={[styles.button, styles.logoutButton]}
        >
          <ThemedText style={styles.buttonText}>
            {loggingOut ? "退出中..." : "退出登录"}
          </ThemedText>
        </StyledButton>
      </View>

      <ThemedText style={styles.hint}>
        退出后会清除本机保存的账号密码与登录状态，可重新登录其它账号。
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  sectionContainer: {
    marginHorizontal: 16,
    marginVertical: 8,
    padding: 16,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.05)",
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "600",
    marginBottom: 12,
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  label: {
    fontSize: 15,
    opacity: 0.7,
  },
  value: {
    fontSize: 15,
    fontWeight: "500",
  },
  buttonContainer: {
    marginTop: 4,
  },
  button: {
    paddingVertical: 12,
  },
  logoutButton: {
    backgroundColor: "#c62828",
  },
  buttonText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "600",
    textAlign: "center",
  },
  hint: {
    fontSize: 12,
    opacity: 0.5,
    marginTop: 10,
  },
});
