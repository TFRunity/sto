import { useRef, useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { formatRussianPhoneInput, russianPhonePlaceholder } from "../../../common/phone/utils";
import { EngineerApiError } from "../../common/api/controller";
import { colors, radius, spacing, styles } from "../../common/styles";
import { Button, Field, ScreenTitle } from "../../common/ui";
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
    <ScrollView style={styles.page} contentContainerStyle={loginStyles.content} keyboardShouldPersistTaps="handled">
      <View style={loginStyles.header}>
        <Text style={loginStyles.brand}>СТО</Text>
        <ScreenTitle>Вход инженера</ScreenTitle>
      </View>
      <Text style={styles.meta}>Телефон</Text>
      <Field accessibilityLabel="Телефон" autoComplete="tel"
        keyboardType="phone-pad" placeholder={russianPhonePlaceholder} value={phone}
        onChangeText={(value) => setPhone(formatRussianPhoneInput(value))} editable={!busy} />
      <Text style={styles.meta}>Пароль</Text>
      <View style={loginStyles.passwordRow}>
        <Field style={loginStyles.passwordInput} accessibilityLabel="Пароль"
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
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      <Button title={busy ? "Входим…" : "Войти"} disabled={!canSignIn} busy={busy} onPress={signIn} />
    </ScrollView>
  );
}

const loginStyles = StyleSheet.create({
  content: { gap: spacing.medium, paddingTop: 48, paddingBottom: spacing.page },
  header: { alignItems: "center", gap: spacing.medium, marginBottom: spacing.small },
  brand: {
    backgroundColor: colors.ink,
    color: colors.surface,
    fontSize: 24,
    fontWeight: "700",
    borderRadius: radius.control,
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
  eyeIcon: { width: 20, height: 20, tintColor: colors.ink },
});
