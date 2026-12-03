import { useCallback, useEffect, useRef, useState } from "react";
import { FlatList, RefreshControl, Text, View } from "react-native";
import { useLoad } from "../../common/hooks/use-load";
import { HistoryRow } from "../../common/order-history/view";
import { colors, styles } from "../../common/styles";
import { Button, ScreenTitle } from "../../common/ui";
import { loadAssignedOrders, type OrderScope } from "./controller";

export function AssignedOrders({ token, active, onOrderOpened, onSessionEnd }: {
  token: string;
  active: boolean;
  onOrderOpened: (id: string) => void;
  onSessionEnd: (message: string) => void;
}) {
  const [scope, setScope] = useState<OrderScope>("active");
  const load = useCallback((signal: AbortSignal) => loadAssignedOrders(token, scope, signal), [token, scope]);
  const { state, reload, refresh } = useLoad(load, onSessionEnd);

  const wasActive = useRef(active);
  useEffect(() => {
    if (active && !wasActive.current) refresh();
    wasActive.current = active;
  }, [active, refresh]);

  function changeScope(nextScope: OrderScope) {
    if (nextScope === scope) return;
    reload();
    setScope(nextScope);
  }

  return (
    <View style={styles.page}>
      <ScreenTitle>Мои заказы</ScreenTitle>
      <View style={styles.header}>
        <Button title="Активные" variant="secondary" selected={scope === "active"} onPress={() => changeScope("active")} />
        <Button title="Завершённые" variant="secondary" selected={scope === "completed"} onPress={() => changeScope("completed")} />
      </View>
      {state.status === "loading" && <Text style={styles.meta} accessibilityLiveRegion="polite">Загружаем заказы…</Text>}
      {state.status === "error" && (
        <>
          <Text accessibilityRole="alert" style={styles.error}>Не удалось загрузить заказы.</Text>
          <Button title="Повторить загрузку" variant="secondary" onPress={reload} />
        </>
      )}
      {state.status === "ready" && (
        <FlatList contentContainerStyle={styles.list} data={state.data} keyExtractor={(item) => item.id}
          renderItem={({ item }) => <HistoryRow order={item} onOpen={onOrderOpened} />}
          ListEmptyComponent={<Text style={styles.body}>Заказов пока нет.</Text>}
          ListHeaderComponent={state.refreshFailed ? <Text style={styles.error} accessibilityRole="alert">
            Не удалось обновить заказы. Потяните список вниз, чтобы повторить.
          </Text> : undefined}
          refreshControl={<RefreshControl onRefresh={refresh} refreshing={Boolean(state.refreshing)}
            progressBackgroundColor={colors.surface} colors={[colors.ink]} />} />
      )}
    </View>
  );
}
