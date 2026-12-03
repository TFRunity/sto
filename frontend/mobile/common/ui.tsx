import { useState, type ReactNode } from "react";
import {
  Pressable, StyleSheet, Text, TextInput, View,
  type StyleProp, type TextInputProps, type ViewStyle,
} from "react-native";
import { colors, radius, spacing, styles } from "./styles";

type ButtonProps = {
  title: string;
  accessibilityLabel?: string;
  onPress: () => void;
  variant?: "primary" | "secondary" | "text" | "danger";
  disabled?: boolean;
  busy?: boolean;
  selected?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function Button({ title, accessibilityLabel, onPress, variant = "primary", disabled, busy, selected, style }: ButtonProps) {
  const [focused, setFocused] = useState(false);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} accessibilityState={{ disabled, busy, selected }}
      disabled={disabled} onPress={onPress} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
      style={({ pressed }) => [ui.button, ui[variant], selected && ui.selected, pressed && ui.pressed,
        disabled && ui.disabled, focused && (variant === "primary" ? ui.primaryFocus : ui.buttonFocus), style]}>
      <Text style={[ui.label, variant === "primary" && ui.inverse, variant === "danger" && ui.dangerLabel,
        disabled && ui.disabledLabel]}>{title}</Text>
    </Pressable>
  );
}

export function LinkRow({ title, detail, onPress, disabled }: {
  title: string; detail?: string; onPress: () => void; disabled?: boolean;
}) {
  const [focused, setFocused] = useState(false);

  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled}
      onPress={onPress} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
      style={({ pressed }) => [ui.linkRow, focused && ui.buttonFocus, pressed && ui.pressed, disabled && ui.disabled]}>
      <View style={ui.linkContent}>
        <Text style={styles.body}>{title}</Text>
        {detail ? <Text style={styles.meta}>{detail}</Text> : null}
      </View>
      <Text accessible={false} style={styles.section}>›</Text>
    </Pressable>
  );
}

export function Field({ style, onFocus, onBlur, ...props }: TextInputProps) {
  const [focused, setFocused] = useState(false);
  return (
    <TextInput {...props} placeholderTextColor={colors.muted} cursorColor={colors.ink}
      selectionColor={colors.selection} selectionHandleColor={colors.ink}
      onFocus={(event) => { setFocused(true); onFocus?.(event); }}
      onBlur={(event) => { setFocused(false); onBlur?.(event); }}
      style={[styles.input, style, focused && ui.focused]} />
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[ui.card, style]}>{children}</View>;
}

export function ScreenTitle({ children }: { children: ReactNode }) {
  return <Text accessibilityRole="header" style={styles.heading}>{children}</Text>;
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <Text accessibilityRole="header" style={styles.section}>{children}</Text>;
}

export function TopBar({ title, onBack, close, disabled, action }: {
  title: string; onBack: () => void; close?: boolean; disabled?: boolean; action?: ReactNode;
}) {
  return (
    <View style={ui.topBar}>
      <Button title={close ? "Закрыть" : "‹ Назад"} variant="text" accessibilityLabel={close ? "Закрыть" : "Назад"} style={ui.back}
        onPress={onBack} disabled={disabled} />
      <Text accessibilityRole="header" style={ui.topTitle}>{title}</Text>
      {action}
    </View>
  );
}

const ui = StyleSheet.create({
  button: {
    minHeight: 48, minWidth: 48, borderRadius: radius.control, borderWidth: 1, alignItems: "center",
    justifyContent: "center", paddingVertical: 8, paddingHorizontal: spacing.medium,
  },
  linkRow: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: spacing.small,
    padding: spacing.medium, backgroundColor: colors.surface, borderRadius: radius.control,
    borderWidth: 1, borderColor: colors.border },
  linkContent: { flex: 1, gap: 2 },
  primary: { backgroundColor: colors.ink, borderColor: colors.ink },
  secondary: { backgroundColor: colors.surface, borderColor: colors.fieldBorder },
  text: { borderColor: "transparent" },
  danger: { borderColor: colors.fieldBorder, backgroundColor: colors.surface },
  selected: { backgroundColor: colors.subtle, borderColor: colors.ink },
  pressed: { opacity: 0.72 },
  disabled: { backgroundColor: colors.disabled, borderColor: colors.disabled },
  label: { ...styles.body, fontWeight: "600", textAlign: "center" },
  inverse: { color: colors.surface },
  dangerLabel: { fontWeight: "700" },
  buttonFocus: { borderColor: colors.ink, backgroundColor: colors.subtle },
  primaryFocus: { borderColor: colors.fieldBorder, backgroundColor: colors.muted },
  disabledLabel: { color: colors.muted },
  focused: { borderColor: colors.ink, borderWidth: 2, paddingHorizontal: spacing.medium - 1, paddingVertical: 9 },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.card, padding: spacing.page, gap: spacing.small },
  topBar: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.small,
    paddingBottom: 4, borderBottomWidth: 1, borderBottomColor: colors.border },
  topTitle: { ...styles.section, flexGrow: 1, flexShrink: 1 },
  back: { paddingHorizontal: 6 },
});
