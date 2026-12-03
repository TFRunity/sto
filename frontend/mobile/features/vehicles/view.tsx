import { useCallback, useState } from "react";
import { FlatList, StyleSheet, Text, View } from "react-native";
import { EngineerApiError } from "../../common/api/controller";
import { useLoad } from "../../common/hooks/use-load";
import { HistoryRow } from "../../common/order-history/view";
import { spacing, styles } from "../../common/styles";
import { Button, Card, LinkRow, SectionTitle, TopBar } from "../../common/ui";
import { loadVehicle, type Vehicle } from "../../common/vehicles/controller";
import { InspectionCamera } from "./camera/view";
import { loadVehicleHistory } from "./controller";
import type { VehiclePhoto } from "./photos/controller";
import { PhotoPreview, PhotoThumbnail } from "./photos/view";

type SelectedPhoto = { photo: VehiclePhoto; label: string };

export function VehicleScreen({ token, id, orderId, historyOrderId, onBack, onHistoryOrderOpened, onSessionEnd }: {
  token: string;
  id: string;
  orderId?: string;
  historyOrderId?: string;
  onBack: () => void;
  onHistoryOrderOpened: (id: string) => void;
  onSessionEnd: (message: string) => void;
}) {
  const load = useCallback((signal: AbortSignal) => loadVehicle(token, id, signal), [id, token]);
  const { state, reload } = useLoad(load, onSessionEnd);
  const [selected, setSelected] = useState<SelectedPhoto>();
  const [cameraOpen, setCameraOpen] = useState(false);

  function openCover() {
    setSelected({ photo: { kind: "cover" }, label: "Обложка автомобиля" });
  }

  return (
    <View style={styles.page}>
      <TopBar title="Карточка ТС" onBack={onBack} />
      {state.status === "loading" && <Text style={styles.meta} accessibilityLiveRegion="polite">Загружаем карточку ТС…</Text>}
      {state.status === "error" && (
        <>
          <Text accessibilityRole="alert" style={styles.error}>
            {state.error instanceof EngineerApiError && state.error.status === 404
              ? "Автомобиль не найден."
              : "Не удалось загрузить карточку ТС."}
          </Text>
          <Button title="Повторить загрузку" variant="secondary" onPress={reload} />
        </>
      )}
      {state.status === "ready" && (
        <FlatList data={state.data.photos} keyExtractor={(photo) => photo.photo_id} numColumns={2}
          columnWrapperStyle={vehicleStyles.photoRow} contentContainerStyle={styles.list}
          initialNumToRender={4} maxToRenderPerBatch={4}
          ListHeaderComponent={(
            <View style={vehicleStyles.details}>
              <VehicleDetails vehicle={state.data} onCover={openCover} />
              <View style={vehicleStyles.inspection}>
                <SectionTitle>Фотофиксация</SectionTitle>
                {orderId && <Button title="Добавить фото" onPress={() => setCameraOpen(true)} />}
              </View>
            </View>
          )}
          renderItem={({ item, index }) => (
            <PhotoThumbnail token={token} vehicleId={id} photoId={item.photo_id} label={`Снимок ${index + 1}`}
              onSessionEnd={onSessionEnd} onOpen={() => setSelected({
                photo: { kind: "gallery", id: item.photo_id }, label: `Снимок ${index + 1}`,
              })} />
          )}
          ListEmptyComponent={<Text style={styles.meta}>Снимков пока нет.</Text>}
          ListFooterComponent={historyOrderId ? <VehicleHistory token={token} orderId={historyOrderId}
            onOpen={onHistoryOrderOpened} onSessionEnd={onSessionEnd} /> : undefined} />
      )}
      {selected && <PhotoPreview token={token} vehicleId={id} photo={selected.photo} label={selected.label}
        onClose={() => setSelected(undefined)} onSessionEnd={onSessionEnd} />}
      {cameraOpen && orderId && <InspectionCamera token={token} vehicleId={id} orderId={orderId}
        onClose={() => setCameraOpen(false)} onSessionEnd={onSessionEnd} onSaved={() => {
          setCameraOpen(false);
          reload();
        }} />}
    </View>
  );
}

function VehicleDetails({ vehicle, onCover }: { vehicle: Vehicle; onCover: () => void }) {
  return (
    <Card>
      <SectionTitle>{vehicle.brand}</SectionTitle>
      <View style={styles.header}>
        <Text style={styles.meta}>Госномер</Text>
        <Text style={styles.body}>{vehicle.number}</Text>
      </View>
      <View style={styles.header}>
        <Text style={styles.meta}>VIN</Text>
        <Text style={vehicleStyles.vin}>{vehicle.vin}</Text>
      </View>
      {vehicle.cover_photo_url ? <LinkRow title="Обложка автомобиля" onPress={onCover} />
        : <Text style={styles.meta}>Обложки пока нет.</Text>}
    </Card>
  );
}

function VehicleHistory({ token, orderId, onOpen, onSessionEnd }: {
  token: string;
  orderId: string;
  onOpen: (id: string) => void;
  onSessionEnd: (message: string) => void;
}) {
  const load = useCallback((signal: AbortSignal) => loadVehicleHistory(token, orderId, signal), [token, orderId]);
  const { state, reload } = useLoad(load, onSessionEnd);

  return (
    <View style={vehicleStyles.history}>
      <SectionTitle>История работ</SectionTitle>
      {state.status === "loading" && <Text style={styles.meta} accessibilityLiveRegion="polite">Загружаем историю…</Text>}
      {state.status === "error" && (
        <>
          <Text accessibilityRole="alert" style={styles.error}>
            {state.error instanceof EngineerApiError && state.error.status === 404
              ? "История доступна ответственному по текущему заказу."
              : "Не удалось загрузить историю работ."}
          </Text>
          <Button title="Обновить историю" variant="secondary" onPress={reload} />
        </>
      )}
      {state.status === "ready" && (state.data.length
        ? state.data.map((order) => <HistoryRow key={order.id} order={order} onOpen={onOpen} />)
        : <Text style={styles.meta}>Других заказов по этому ТС пока нет.</Text>)}
    </View>
  );
}

const vehicleStyles = StyleSheet.create({
  details: { gap: spacing.section },
  inspection: { gap: spacing.medium },
  photoRow: { gap: spacing.medium },
  history: { gap: spacing.medium, paddingTop: spacing.medium },
  vin: { ...styles.body, flexShrink: 1 },
});
