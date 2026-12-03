import { Image, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { colors, radius, spacing } from "../styles";

const tabs = [
  { id: "pool", label: "Заявки", icon: require("./icons/pool.png") },
  { id: "assigned", label: "Мои заказы", icon: require("./icons/assigned.png") },
  { id: "intake", label: "Приём", icon: require("./icons/intake.png") },
  { id: "chat", label: "Чат", icon: require("./icons/chat.png") },
  { id: "profile", label: "Профиль", icon: require("./icons/profile.png") },
] as const;

export type Tab = typeof tabs[number]["id"];

export function BottomNavigation({ active, onSelect }: { active: Tab; onSelect: (tab: Tab) => void }) {
  const { width, fontScale } = useWindowDimensions();
  const minTabWidth = Math.max(48, 56 * fontScale);
  const fit = Math.floor((width - 4) / minTabWidth);
  const columns = fit >= 5 ? 5 : Math.max(1, Math.min(3, fit));
  const tabWidth = `${100 / columns}%` as const;

  return (
    <View style={navigation.bar}>
      {tabs.map(({ id, label, icon }) => {
        const selected = id === active;
        return (
          <Pressable key={id} accessibilityRole="tab" accessibilityLabel={label}
            accessibilityState={{ selected }} onPress={() => onSelect(id)}
            style={({ pressed }) => [navigation.tab, { width: tabWidth }, pressed && navigation.pressed]}>
            <View style={[navigation.iconBox, selected && navigation.active]}>
              <Image accessible={false} source={icon} style={[navigation.icon, selected && navigation.activeInk]} />
            </View>
            <Text style={[navigation.label, selected && navigation.activeLabel]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const navigation = StyleSheet.create({
  bar: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", rowGap: spacing.small, backgroundColor: colors.surface, borderTopColor: colors.border,
    borderTopWidth: 1, paddingVertical: spacing.small, paddingHorizontal: 2 },
  tab: { minHeight: 48, justifyContent: "center", alignItems: "center", gap: 2, paddingHorizontal: 1 },
  pressed: { opacity: 0.65 },
  iconBox: { minWidth: 42, borderRadius: radius.control, alignItems: "center", paddingVertical: 3 },
  icon: { width: 24, height: 24, tintColor: colors.muted },
  active: { backgroundColor: colors.subtle },
  activeInk: { tintColor: colors.ink },
  label: { fontSize: 11, lineHeight: 14, color: colors.muted, textAlign: "center" },
  activeLabel: { fontWeight: "700", color: colors.ink },
});
