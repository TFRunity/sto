import { useRef, useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { formatRussianPhoneInput, russianPhonePlaceholder } from "../../../common/phone/utils";
import { EngineerApiError } from "../../common/api/controller";
import { styles } from "../../common/styles";
import { loginEngineer } from "./controller";
import { readLoginForm } from "./form";

export function EngineerLogin({ sessionMessage, onSignIn }: {
  sessionMessage: string;
  onSignIn: (token: string, phone: string) => void;
}) {
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(sessionMessage);
  const submitting = useRef(false);
  const canSignIn = !busy && Boolean(phone.trim() && password);

  function signIn() {
    if (submitting.current) return;

    const form = readLoginForm(phone, password);
    const body = form.body;
    if (!body) {
      setError(form.error);
      return;
    }

    submitting.current = true;
    setBusy(true);
    setError("");

    void loginEngineer(body).then((token) => {
      setPassword("");
      onSignIn(token, body.phone);
    }).catch((cause: unknown) => {
      setError(cause instanceof EngineerApiError && cause.status === 401
        ? "Проверьте телефон и пароль."
        : "Не удалось выполнить вход. Повторите попытку.");
    }).finally(() => {
      submitting.current = false;
      setBusy(false);
    });
  }

  return (
    <ScrollView contentContainerStyle={loginStyles.content} keyboardShouldPersistTaps="handled">
      <View style={loginStyles.header}>
        <Text style={loginStyles.brand}>СТО</Text>
        <Text accessibilityRole="header" style={styles.heading}>Вход инженера</Text>
      </View>
      <Text>Телефон</Text>
      <TextInput style={styles.input} accessibilityLabel="Телефон" autoComplete="tel"
        keyboardType="phone-pad" placeholder={russianPhonePlaceholder} value={phone}
        onChangeText={(value) => setPhone(formatRussianPhoneInput(value))} editable={!busy} />
      <Text>Пароль</Text>
      <View style={loginStyles.passwordRow}>
        <TextInput style={[styles.input, loginStyles.passwordInput]} accessibilityLabel="Пароль"
          autoComplete="current-password" autoCapitalize="none" autoCorrect={false}
          secureTextEntry={!showPassword} value={password} onChangeText={setPassword} editable={!busy} />
        <Pressable accessibilityRole="button"
          accessibilityLabel={showPassword ? "Скрыть пароль" : "Показать пароль"}
          style={loginStyles.passwordToggle}
          onPress={() => setShowPassword((visible) => !visible)}>
          <Image
            source={showPassword ? require("./icons/eye-off.png") : require("./icons/eye.png")}
            style={loginStyles.eyeIcon}
            accessible={false}
          />
        </Pressable>
      </View>
      <Text style={[loginStyles.action, loginStyles.forgot]}>Забыли пароль?</Text>
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: !canSignIn, busy }}
        disabled={!canSignIn}
        onPress={signIn}
        style={({ pressed }) => [
          loginStyles.signIn,
          !canSignIn && loginStyles.signInDisabled,
          pressed && loginStyles.signInPressed,
        ]}
      >
        <Text style={loginStyles.signInLabel}>{busy ? "Входим…" : "Войти"}</Text>
      </Pressable>
    </ScrollView>
  );
}

const loginStyles = StyleSheet.create({
  content: { gap: 12, paddingTop: 48, paddingBottom: 16 },
  header: { alignItems: "center", gap: 12, marginBottom: 8 },
  brand: {
    backgroundColor: "#172b38",
    color: "#fff",
    fontSize: 24,
    fontWeight: "700",
    borderRadius: 12,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  passwordRow: { position: "relative" },
  passwordInput: { paddingRight: 52 },
  passwordToggle: {
    position: "absolute",
    top: 0,
    bottom: 0,
    right: 0,
    width: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  eyeIcon: { width: 20, height: 20, tintColor: "#172b38" },
  signIn: {
    alignItems: "center",
    justifyContent: "center",
    minHeight: 52,
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: 8,
    backgroundColor: "#172b38",
  },
  signInDisabled: { backgroundColor: "#56646d" },
  signInPressed: { backgroundColor: "#254354" },
  signInLabel: {
    fontFamily: "sans-serif",
    fontSize: 16,
    fontWeight: "600",
    color: "#fff",
  },
  action: { color: "#245577" },
  forgot: { alignSelf: "flex-end" },
});
