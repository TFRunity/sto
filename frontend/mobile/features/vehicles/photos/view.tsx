import { useCallback, useState } from "react";
import { Image, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useLoad } from "../../../common/hooks/use-load";
import { colors, radius, spacing, styles } from "../../../common/styles";
import { Button, TopBar } from "../../../common/ui";
import { loadVehiclePhoto, type VehiclePhoto } from "./controller";

export function PhotoPreview({ token, vehicleId, photo, label, onClose, onSessionEnd }: {
  token: string;
  vehicleId: string;
  photo: VehiclePhoto;
  label: string;
  onClose: () => void;
  onSessionEnd: (message: string) => void;
}) {
  const load = useCallback((signal: AbortSignal) => (
    loadVehiclePhoto(token, vehicleId, photo, signal)
  ), [photo, token, vehicleId]);
  const { state, reload } = useLoad(load, onSessionEnd);
  const [decodeFailed, setDecodeFailed] = useState(false);

  return (
    <Modal visible onRequestClose={onClose}>
      <View style={[styles.screen, styles.page]}>
        <TopBar title={label} onBack={onClose} close />
        {state.status === "error" || decodeFailed ? (
          <>
            <Text accessibilityRole="alert" style={styles.error}>Не удалось открыть фотографию.</Text>
            <Button title="Повторить загрузку" variant="secondary" onPress={() => {
              setDecodeFailed(false);
              reload();
            }} />
          </>
        ) : state.status === "ready" ? (
          <Image accessibilityLabel={label} source={{ uri: state.data }}
            style={photoStyles.image} resizeMode="contain" onError={() => setDecodeFailed(true)} />
        ) : <Text style={styles.meta} accessibilityLiveRegion="polite">Загружаем фотографию…</Text>}
      </View>
    </Modal>
  );
}

export function PhotoThumbnail({ token, vehicleId, photoId, label, onSessionEnd, onOpen }: {
  token: string;
  vehicleId: string;
  photoId: string;
  label: string;
  onSessionEnd: (message: string) => void;
  onOpen: () => void;
}) {
  const load = useCallback((signal: AbortSignal) => (
    loadVehiclePhoto(token, vehicleId, { kind: "gallery", id: photoId }, signal)
  ), [photoId, token, vehicleId]);
  const { state } = useLoad(load, onSessionEnd);
  const [decodeFailed, setDecodeFailed] = useState(false);
  const failed = state.status === "error" || decodeFailed;

  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Открыть фото: ${label}`} onPress={onOpen}
      style={({ pressed }) => [photoStyles.tile, pressed && photoStyles.pressed]}>
      <View style={photoStyles.thumbnail}>
        {state.status === "ready" && !decodeFailed ? (
          <Image accessible={false} source={{ uri: state.data }} style={photoStyles.image}
            resizeMethod="resize" resizeMode="cover" onError={() => setDecodeFailed(true)} />
        ) : <Text style={photoStyles.placeholder}>{failed ? "Превью недоступно" : "Загружаем…"}</Text>}
      </View>
      <Text style={photoStyles.caption}>{label}</Text>
    </Pressable>
  );
}

const photoStyles = StyleSheet.create({
  image: { flex: 1, width: "100%" },
  tile: { flexBasis: 0, flexGrow: 1, maxWidth: "50%", borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.control, backgroundColor: colors.surface, overflow: "hidden" },
  pressed: { opacity: 0.7 },
  thumbnail: { minHeight: 72, aspectRatio: 1.35, backgroundColor: colors.subtle, justifyContent: "center" },
  placeholder: { ...styles.meta, textAlign: "center", padding: spacing.small },
  caption: { ...styles.meta, padding: spacing.small },
});
