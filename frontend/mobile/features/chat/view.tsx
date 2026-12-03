import { useCallback, useEffect, useRef, useState } from "react";
import { FlatList, StyleSheet, Text, View } from "react-native";
import { canSendMessage, dialogTitle, lastUnreadMessage } from "../../../common/chat/dialog";
import { colors, radius, spacing, styles } from "../../common/styles";
import { Button, Field, LinkRow, ScreenTitle, TopBar } from "../../common/ui";
import { chatSessionExpired, loadConversation, loadDialogs, markRead, sendMessage, useChatData } from "./controller";
import { messageField } from "./form";

type ScreenProps = {
  token: string;
  onBack: () => void;
  onSessionEnd: (message: string) => void;
};

export function ChatList({ token, onSessionEnd, onOpen }: Omit<ScreenProps, "onBack"> & { onOpen: (id: string) => void }) {
  const load = useCallback((signal: AbortSignal) => loadDialogs(token, signal), [token]);
  const { data, error, refresh } = useChatData(token, undefined, load, onSessionEnd);
  return (
    <View style={styles.page}>
      <ScreenTitle>Чат</ScreenTitle>
      {!data && !error && <Text style={styles.meta}>Загружаем диалоги…</Text>}
      {!!error && <LoadError message="Не удалось загрузить диалоги." onRetry={refresh} />}
      {data && (
        <FlatList contentContainerStyle={styles.list} data={data} keyExtractor={(dialog) => dialog.id}
          ListEmptyComponent={<Text style={styles.meta}>Диалогов пока нет.</Text>}
          renderItem={({ item }) => (
            <LinkRow title={dialogTitle(item, "engineer")}
              detail={item.unread_count ? `Непрочитано: ${item.unread_count}` : undefined}
              onPress={() => onOpen(item.id)} />
          )} />
      )}
    </View>
  );
}

export function ChatConversation({ token, id, onBack, onSessionEnd }: ScreenProps & { id: string }) {
  const load = useCallback((signal: AbortSignal) => loadConversation(token, id, signal), [id, token]);
  const { data, error, active, refresh } = useChatData(token, id, load, onSessionEnd);
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [sendFailed, setSendFailed] = useState(false);
  const [readFailed, setReadFailed] = useState(false);
  const attemptedRead = useRef<string | undefined>(undefined);
  const unreadId = data ? lastUnreadMessage(data.messages, data.dialog.peer_id)?.id : undefined;

  const acknowledge = useCallback((messageId: string) => {
    attemptedRead.current = messageId;
    setReadFailed(false);
    void markRead(token, id, messageId).then(refresh).catch((failure: unknown) => {
      if (!chatSessionExpired(failure, onSessionEnd)) setReadFailed(true);
    });
  }, [id, onSessionEnd, refresh, token]);

  useEffect(() => {
    if (!active || !data?.dialog.can_write || !unreadId || attemptedRead.current === unreadId) return;
    acknowledge(unreadId);
  }, [acknowledge, active, data?.dialog.can_write, unreadId]);

  function submit() {
    if (!data?.dialog.can_write || sending || !canSendMessage(body)) return;
    setSending(true);
    setSendFailed(false);
    void sendMessage(token, id, body.trim()).then(() => setBody("")).catch((failure: unknown) => {
      if (!chatSessionExpired(failure, onSessionEnd)) setSendFailed(true);
    }).finally(() => {
      setSending(false);
      refresh();
    });
  }

  return (
    <View style={[styles.page, chatStyles.conversation]}>
      <TopBar title={data ? dialogTitle(data.dialog, "engineer") : "Диалог"} onBack={onBack} />
      {data === undefined && !error && <Text style={styles.meta}>Загружаем историю…</Text>}
      {!!error && <LoadError message="Не удалось загрузить историю." onRetry={refresh} />}
      {data === null && <Text style={styles.meta}>Диалог недоступен.</Text>}
      {data && (
        <>
          <FlatList inverted={data.messages.length > 0} data={[...data.messages].reverse()} keyExtractor={(message) => message.id}
            ListEmptyComponent={<Text style={styles.meta}>Сообщений пока нет.</Text>}
            renderItem={({ item }) => {
              const own = item.sender_id !== data.dialog.peer_id;
              return (
                <View style={[chatStyles.message, own && chatStyles.ownMessage]}>
                  <Text style={styles.body}>{item.body}</Text>
                  {own && <Text style={chatStyles.receipt}>{item.is_read ? "Прочитано" : "Отправлено"}</Text>}
                </View>
              );
            }} />
          {data.dialog.can_write ? (
            <>
              <Field accessibilityLabel={messageField.label} placeholder={messageField.placeholder} value={body}
                multiline editable={!sending} onChangeText={setBody} style={chatStyles.input} />
              {sendFailed && <Text accessibilityRole="alert" style={styles.error}>Не удалось отправить сообщение.</Text>}
              <Button title="Отправить" disabled={sending || !canSendMessage(body)} onPress={submit} />
              {readFailed && unreadId && <Button title="Повторить отметку прочтения" variant="secondary" onPress={() => acknowledge(unreadId)} />}
            </>
          ) : <Text style={styles.meta}>Диалог доступен для чтения.</Text>}
        </>
      )}
    </View>
  );
}

function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <>
      <Text accessibilityRole="alert" style={styles.error}>{message}</Text>
      <Button title="Повторить" variant="secondary" onPress={onRetry} />
    </>
  );
}

const chatStyles = StyleSheet.create({
  conversation: { paddingBottom: spacing.medium },
  message: { alignSelf: "flex-start", backgroundColor: colors.surface, borderRadius: radius.control,
    marginVertical: 4, maxWidth: "90%", padding: spacing.medium, borderWidth: 1, borderColor: colors.border },
  ownMessage: { alignSelf: "flex-end", backgroundColor: colors.subtle },
  receipt: styles.meta,
  input: { maxHeight: 120 },
});
