import { useCallback, useEffect, useRef, useState } from "react";
import { ScrollView, Switch, Text, View } from "react-native";
import { formatProfileDate, profileRoleLabels } from "../../../common/profile/labels";
import { sessionErrorMessage } from "../../common/api/controller";
import { useLoad } from "../../common/hooks/use-load";
import { colors, styles } from "../../common/styles";
import { Button, Card, ScreenTitle, SectionTitle } from "../../common/ui";
import { loadProfile, updateNotifications } from "./controller";

export function EngineerProfile({ token, onSessionEnd, onNotificationsChanged }: {
  token: string;
  onSessionEnd: (message?: string) => void;
  onNotificationsChanged: () => void;
}) {
  const load = useCallback((signal: AbortSignal) => loadProfile(token, signal), [token]);
  const { state, reload } = useLoad(load, onSessionEnd);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const request = useRef<AbortController | null>(null);

  useEffect(() => () => request.current?.abort(), []);

  async function save(enabled: boolean) {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setSaving(true);
    setMessage("");
    try {
      await updateNotifications(token, enabled, controller.signal);
    } catch (cause: unknown) {
      if (controller.signal.aborted) return;
      const sessionError = sessionErrorMessage(cause);
      if (sessionError) {
        onSessionEnd(sessionError);
        return;
      }
      setMessage("Не удалось подтвердить сохранение настройки.");
    } finally {
      request.current = null;
      if (!controller.signal.aborted) {
        // Даже после потери ответа сервер мог сохранить настройку. Перечитываем профиль.
        reload();
        onNotificationsChanged();
        setSaving(false);
      }
    }
  }

  return (
    <View style={styles.page}>
      <ScreenTitle>Профиль</ScreenTitle>
      <ScrollView contentContainerStyle={styles.content}>
        {state.status === "loading" && <Text style={styles.meta} accessibilityLiveRegion="polite">Загружаем профиль…</Text>}
        {state.status === "error" && <>
          <Text accessibilityRole="alert" style={styles.error}>Не удалось загрузить профиль.</Text>
          <Button title="Повторить загрузку" variant="secondary" onPress={reload} />
        </>}
        {state.status === "ready" && <>
          <Card>
            <SectionTitle>{state.data.name}</SectionTitle>
            <Text style={styles.meta}>{profileRoleLabels[state.data.role]}</Text>
            <Text style={styles.body}>{state.data.phone}</Text>
            <Text style={styles.meta}>Дата начала работы: {formatProfileDate(state.data.work_started_at)}</Text>
          </Card>
          <Card>
            <SectionTitle>Уведомления</SectionTitle>
            <View style={styles.header}>
              <Text style={styles.body}>Получать уведомления</Text>
              <Switch accessibilityLabel="Получать уведомления" value={state.data.notifications_enabled}
                trackColor={{ true: colors.ink, false: colors.fieldBorder }} thumbColor={colors.surface}
                style={{ minHeight: 48, minWidth: 48 }} disabled={saving} onValueChange={(enabled) => void save(enabled)} />
            </View>
          </Card>
        </>}
        {saving && <Text style={styles.meta} accessibilityLiveRegion="polite">Сохраняем настройку…</Text>}
        {message ? <Text accessibilityRole="alert" style={styles.error}>{message}</Text> : null}
        <Button title="Выйти" variant="secondary" onPress={() => onSessionEnd()} />
      </ScrollView>
    </View>
  );
}
