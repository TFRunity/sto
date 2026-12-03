import { useState } from "react";
import { Text, View } from "react-native";
import { styles } from "../../common/styles";
import { Button, Field } from "../../common/ui";
import type { OrderWrite } from "./controller";
import { readPositionForm } from "./form";
import type { PositionKind } from "./search/form";
import { PositionSearch } from "./search/view";

export type PositionDraft =
  | { step: "type" }
  | { step: "search"; kind: PositionKind; quantity: string }
  | { step: "edit"; kind: PositionKind; quantity: string; selected: { id: string; name: string } };

export function PositionEditor({ token, draft, saving, onChange, onSave, onSessionEnd }: {
  token: string;
  draft?: PositionDraft;
  saving: boolean;
  onChange: (draft: PositionDraft | undefined) => void;
  onSave: (write: OrderWrite) => void;
  onSessionEnd: (message?: string) => void;
}) {
  const [error, setError] = useState("");

  function submit() {
    if (draft?.step !== "edit") return;
    const write = readPositionForm(draft.kind, draft.selected.id, draft.quantity);
    if (!write) {
      setError("Укажите целое количество от 1 до 2 147 483 647.");
      return;
    }
    setError("");
    onSave(write);
  }

  if (!draft) return <Button title="Добавить позицию" variant="secondary" disabled={saving}
    onPress={() => onChange({ step: "type" })} />;

  if (draft.step === "type") return (
    <View style={styles.list}>
      <Text style={styles.body}>Выберите тип позиции</Text>
      <View style={styles.header}>
        <Button title="Товар" variant="secondary" onPress={() => onChange({ step: "search", kind: "item", quantity: "1" })} />
        <Button title="Услуга" variant="secondary" onPress={() => onChange({ step: "search", kind: "service", quantity: "1" })} />
        <Button title="Закрыть выбор" variant="text" onPress={() => onChange(undefined)} />
      </View>
    </View>
  );

  if (draft.step === "search") return (
    <View style={styles.list}>
      <PositionSearch key={draft.kind} token={token} kind={draft.kind}
        onSelect={(selected) => onChange({ ...draft, step: "edit", selected })} onSessionEnd={onSessionEnd} />
      <Button title="Изменить тип позиции" variant="text" onPress={() => onChange({ step: "type" })} />
    </View>
  );

  return (
    <View style={styles.list}>
      <Text style={styles.section}>{draft.selected.name}</Text>
      <Text style={styles.meta}>Количество</Text>
      <Field accessibilityLabel="Количество" keyboardType="number-pad" value={draft.quantity} editable={!saving}
        onChangeText={(quantity) => {
          onChange({ ...draft, quantity });
          setError("");
        }} />
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      <Button title={saving ? "Сохраняем…" : "Добавить позицию"} onPress={submit} disabled={saving} busy={saving} />
      <Button title="Изменить выбор" variant="text" disabled={saving} onPress={() => {
        setError("");
        onChange({ step: "search", kind: draft.kind, quantity: draft.quantity });
      }} />
    </View>
  );
}
