import { useCallback, useEffect, useRef, useState } from "react";
import { FlatList, RefreshControl, StyleSheet, Text, View } from "react-native";
import { EngineerApiError, sessionErrorMessage } from "../../common/api/controller";
import { useLoad } from "../../common/hooks/use-load";
import { colors, spacing, styles } from "../../common/styles";
import { Button, Card, ScreenTitle, SectionTitle, TopBar } from "../../common/ui";
import { claimBooking, loadBookingPool, type Booking } from "./controller";

export function BookingPool({ token, selection, removedIds, onOrderOpened, onSessionEnd, onVehicleOpened }: {
  token: string;
  selection?: { id: string; onBack: () => void };
  removedIds?: ReadonlySet<string>;
  onOrderOpened: (id: string) => void;
  onVehicleOpened: (vehicleId: string) => void;
  onSessionEnd: (message?: string) => void;
}) {
  const bookingId = selection?.id;
  const load = useCallback(async (signal: AbortSignal) => {
    const bookings = await loadBookingPool(token, signal);
    return bookingId ? bookings.filter((booking) => booking.id === bookingId) : bookings;
  }, [bookingId, token]);
  const { state, reload, refresh } = useLoad(load, onSessionEnd);
  const [claimingId, setClaimingId] = useState<string>();
  const [message, setMessage] = useState("");
  const claim = useRef<AbortController | null>(null);

  useEffect(() => () => claim.current?.abort(), []);

  function takeBooking(id: string) {
    if (claim.current) return;
    const controller = new AbortController();
    claim.current = controller;
    setClaimingId(id);
    setMessage("");

    void claimBooking(token, id, controller.signal).then(() => {
      if (controller.signal.aborted) return;
      onOrderOpened(id);
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return;
      const sessionError = sessionErrorMessage(error);
      if (sessionError) return onSessionEnd(sessionError);

      if (error instanceof EngineerApiError && [404, 409].includes(error.status)) {
        setMessage(error.status === 409
          ? "Заявки уже нет в пуле. Её могли взять в работу или отменить."
          : "Заявка больше недоступна. Пул обновляется.");
        reload();
        return;
      }
      setMessage("Не удалось взять заявку. Попробуйте ещё раз.");
    }).finally(() => {
      claim.current = null;
      if (!controller.signal.aborted) setClaimingId(undefined);
    });
  }

  return (
    <View style={styles.page}>
      {selection
        ? <TopBar title="Заявка из пула" onBack={selection.onBack} disabled={Boolean(claimingId)} />
        : <ScreenTitle>Пул заявок</ScreenTitle>}
      {message ? <Text accessibilityRole="alert" style={styles.error}>{message}</Text> : null}
      {state.status === "loading" && <Text style={styles.meta} accessibilityLiveRegion="polite">Загружаем заявки…</Text>}
      {state.status === "error" && (
        <>
          <Text accessibilityRole="alert" style={styles.error}>Не удалось загрузить пул заявок.</Text>
          <Button title="Повторить загрузку" variant="secondary" onPress={reload} />
        </>
      )}
      {state.status === "ready" && (
        <FlatList
          data={removedIds ? state.data.filter((booking) => !removedIds.has(booking.id)) : state.data}
          keyExtractor={(booking) => booking.id}
          contentContainerStyle={styles.list}
          ListHeaderComponent={state.refreshFailed ? <Text style={styles.error} accessibilityRole="alert">
            Не удалось обновить заявки. Потяните список вниз, чтобы повторить.
          </Text> : undefined}
          refreshControl={<RefreshControl onRefresh={refresh} refreshing={Boolean(state.refreshing)}
            progressBackgroundColor={colors.surface} colors={[colors.ink]} />}
          renderItem={({ item }) => <BookingCard booking={item} claiming={claimingId === item.id}
            busy={Boolean(claimingId)} onClaim={() => takeBooking(item.id)}
            onVehicle={() => onVehicleOpened(item.vehicle_id)} />}
          ListEmptyComponent={<Text style={styles.body}>
            {selection ? "Заявка больше недоступна." : "Открытых заявок пока нет."}
          </Text>}
        />
      )}
    </View>
  );
}

function BookingCard({ booking, claiming, busy, onClaim, onVehicle }: {
  booking: Booking; claiming: boolean; busy: boolean; onClaim: () => void; onVehicle: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [truncated, setTruncated] = useState(false);
  const canExpand = truncated || (booking.comment?.length ?? 0) > 90;

  return (
    <Card>
      <SectionTitle>{booking.service || `Заявка ${booking.id.slice(0, 8)}`}</SectionTitle>
      {booking.date ? <Text style={styles.meta}>Желаемая дата: {booking.date.split("-").reverse().join(".")}</Text> : null}
      {booking.comment ? (
        <View>
          <Text style={styles.body} numberOfLines={canExpand && !expanded ? 3 : undefined}
            onTextLayout={({ nativeEvent }) => {
              if (nativeEvent.lines.length > 3) setTruncated(true);
            }}>{booking.comment}</Text>
          {canExpand && <Button variant="text" style={poolStyles.commentAction}
            title={expanded ? "Свернуть комментарий" : "Раскрыть комментарий"} onPress={() => setExpanded(!expanded)} />}
        </View>
      ) : null}
      <View style={poolStyles.actions}>
        <Button title="Карточка ТС ›" accessibilityLabel="Карточка ТС" variant="secondary" style={poolStyles.vehicle} onPress={onVehicle} disabled={busy} />
        <Button title={claiming ? "Берём в работу…" : "Взять в работу"} style={poolStyles.claim}
          disabled={busy} busy={claiming} onPress={onClaim} />
      </View>
    </Card>
  );
}

const poolStyles = StyleSheet.create({
  actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.small, marginTop: 4 },
  vehicle: { flexGrow: 1, flexBasis: 108, paddingHorizontal: spacing.small },
  claim: { flexGrow: 1.4, flexBasis: 136, paddingHorizontal: spacing.small },
  commentAction: { alignSelf: "flex-start" },
});
