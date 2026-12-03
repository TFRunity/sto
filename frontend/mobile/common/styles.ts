import { StyleSheet } from "react-native";

export const colors = {
  background: "#F5F5F5",
  surface: "#FFFFFF",
  ink: "#171717",
  muted: "#595959",
  border: "#DEDEDE",
  fieldBorder: "#858585",
  subtle: "#EBEBEB",
  disabled: "#E2E2E2",
  selection: "#C4C4C4",
};

export const spacing = { small: 8, medium: 12, page: 16, section: 24 };
export const radius = { control: 12, card: 16 };

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  page: { flex: 1, gap: spacing.medium, paddingHorizontal: spacing.page, paddingTop: spacing.page },
  content: { gap: spacing.section, paddingBottom: spacing.section },
  list: { gap: spacing.medium, paddingBottom: spacing.page },
  header: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.small },
  heading: { fontSize: 24, lineHeight: 30, fontWeight: "700", color: colors.ink },
  section: { fontSize: 18, lineHeight: 24, fontWeight: "600", color: colors.ink },
  body: { fontSize: 16, lineHeight: 22, color: colors.ink },
  meta: { fontSize: 14, lineHeight: 20, color: colors.muted },
  input: {
    minHeight: 48, paddingVertical: 10, paddingHorizontal: spacing.medium, borderColor: colors.fieldBorder,
    borderWidth: 1, borderRadius: radius.control, backgroundColor: colors.surface, color: colors.ink, fontSize: 16,
  },
  error: { fontSize: 14, lineHeight: 20, fontWeight: "600", color: colors.ink },
});
