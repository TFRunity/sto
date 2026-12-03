import { useCallback, useState } from "react";
import { Text, View } from "react-native";
import { formatRubles } from "../../../../common/money/utils";
import { useLoad } from "../../../common/hooks/use-load";
import { spacing, styles } from "../../../common/styles";
import { Button, Field, LinkRow } from "../../../common/ui";
import { filterPositions, type PositionKind } from "./form";
import { loadInventory } from "./inventory/controller";
import { loadServices } from "./services/controller";

type CatalogEntry = { id: string; name: string; price: string; quantity?: number };

export function PositionSearch({ token, kind, onSelect, onSessionEnd }: {
  token: string;
  kind: PositionKind;
  onSelect: (entry: CatalogEntry) => void;
  onSessionEnd: (message?: string) => void;
}) {
  const [input, setInput] = useState("");
  const load = useCallback((signal: AbortSignal) => (
    kind === "item" ? loadInventory(token, signal) : loadServices(token, signal)
  ), [kind, token]);
  const { state, reload } = useLoad<CatalogEntry[]>(load, onSessionEnd);

  if (state.status === "error") return (
    <View style={{ gap: spacing.small }}>
      <Text accessibilityRole="alert" style={styles.error}>Не удалось загрузить каталог.</Text>
      <Button title="Повторить загрузку каталога" variant="secondary" onPress={reload} />
    </View>
  );

  if (state.status === "loading") return <Text style={styles.meta} accessibilityLiveRegion="polite">Загружаем каталог…</Text>;

  const matches = filterPositions(state.data, input);
  const searchLabel = kind === "item" ? "Поиск товара" : "Поиск услуги";

  return (
    <View style={{ gap: spacing.small }}>
      <Field accessibilityLabel={searchLabel}
        placeholder={searchLabel} value={input} onChangeText={setInput} />
      {matches.length === 0 && <Text style={styles.meta}>Подходящих позиций нет.</Text>}
      {matches.slice(0, 20).map((entry) => (
        <LinkRow key={entry.id} title={entry.name}
          detail={entry.quantity === undefined ? formatRubles(entry.price) : `${formatRubles(entry.price)} · В наличии: ${entry.quantity}`}
          onPress={() => onSelect(entry)} />
      ))}
      {matches.length > 20 && <Text style={styles.meta}>Уточните поиск, чтобы увидеть остальные позиции.</Text>}
    </View>
  );
}
