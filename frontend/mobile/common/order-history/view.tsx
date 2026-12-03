import { Pressable, StyleSheet, Text, View } from "react-native";
import type { components } from "../../../common/api/schema";
import { orderStageLabels, orderStatusLabels } from "../../../common/orders/labels";
import { colors, radius, spacing, styles } from "../styles";

export type HistoryOrder = components["schemas"]["OrderHistoryItem"];

export function HistoryRow({ order, onOpen }: { order: HistoryOrder; onOpen: (id: string) => void }) {
  const date = new Date(order.created_at).toLocaleDateString("ru-RU");
  const vehicle = [order.vehicle_brand, order.vehicle_number].filter(Boolean).join(" · ");
  const status = order.status === "cancelled" ? "Отменён" : orderStatusLabels[order.status];

  return (
    <Pressable accessibilityRole="button" onPress={() => onOpen(order.id)}
      style={({ pressed }) => [row.card, pressed && row.pressed]}>
      <View style={row.content}>
        <Text style={styles.section}>Заказ {order.id.slice(0, 8)}</Text>
        {vehicle ? <Text style={styles.body}>{vehicle}</Text> : null}
        <Text style={styles.meta}>{date} · {status} · {orderStageLabels[order.stage]}</Text>
      </View>
      <Text accessible={false} style={styles.section}>›</Text>
    </Pressable>
  );
}

const row = StyleSheet.create({
  card: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: spacing.medium, backgroundColor: colors.surface,
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.card, padding: spacing.page },
  content: { flex: 1, gap: 4 },
  pressed: { backgroundColor: colors.subtle },
});
