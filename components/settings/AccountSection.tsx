import React from "react";
import { View, StyleSheet, Alert, Platform } from "react-native";
import { ThemedText } from "@/components/ThemedText";
import { StyledButton } from "@/components/StyledButton";
import { SettingsSection } from "./SettingsSection";
import useAuthStore from "@/stores/authStore";
import Toast from "react-native-toast-message";

/**
 * 账号设置区块：显示当前登录状态，并提供「退出登录」。
 *
 * 之前退出登录只在首页角落有一个图标按钮，设置页里没有，
 * 导致会话失效时用户无法主动清掉坏 cookie，只能反复失败重登。
 *
 * UI 严格沿用原 app 的设置页风格：
 * - SettingsSection 容器（borderWidth:1 / borderColor:#333 / borderRadius:12）
 * - 标题 16px bold，副标题 12px #888 italic
 * - 按钮用 StyledButton 的 ghost variant（不引入原 app 没有的红色按钮）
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

    // TV 端没有系统确认框，直接执行；手机端弹确认
    if (Platform.OS === "web" || Platform.isTV) {
      await doLogout();
      return;
    }

    Alert.alert("退出登录", "确定要退出当前账号吗？", [
      { text: "取消", style: "cancel" },
      { text: "退出", style: "destructive", onPress: doLogout },
    ]);
  };

  return (
    <SettingsSection>
      <View style={styles.titleContainer}>
        <ThemedText style={styles.sectionTitle}>账号</ThemedText>
        <ThemedText style={styles.subtitle}>
          {isLoggedIn ? "已登录" : "未登录"}
        </ThemedText>
      </View>

      <StyledButton
        onPress={handleLogout}
        disabled={loggingOut}
        variant="ghost"
        style={[styles.button, loggingOut && styles.buttonDisabled]}
      >
        <ThemedText style={styles.buttonText}>
          {loggingOut ? "退出中..." : "退出登录"}
        </ThemedText>
      </StyledButton>

      <ThemedText style={styles.hint}>
        退出后会清除本机保存的账号密码与登录状态，可重新登录其它账号。
      </ThemedText>
    </SettingsSection>
  );
}

const styles = StyleSheet.create({
  titleContainer: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "bold",
    marginRight: 12,
  },
  subtitle: {
    fontSize: 12,
    color: "#888",
    fontStyle: "italic",
  },
  button: {
    marginTop: 4,
    marginBottom: 8,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  buttonText: {
    fontSize: 15,
    fontWeight: "500",
  },
  hint: {
    fontSize: 12,
    color: "#888",
    fontStyle: "italic",
  },
});
