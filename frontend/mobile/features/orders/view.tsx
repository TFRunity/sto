import { useCallback, useEffect, useRef, useState } from "react";
import { Keyboard, Modal, ScrollView, StyleSheet, Text, View } from "react-native";
import { formatRubles } from "../../../common/money/utils";
import { certificateStatusLabels } from "../../../common/orders/certificate";
import { orderStageLabels, orderStatusLabels } from "../../../common/orders/labels";
import { isPaymentPending } from "../../../common/orders/payment";
import { EngineerApiError, sessionErrorMessage } from "../../common/api/controller";
import { useLoad } from "../../common/hooks/use-load";
import { colors, radius, spacing, styles } from "../../common/styles";
import { Button, Card, LinkRow, SectionTitle, TopBar } from "../../common/ui";
import { loadVehicle } from "../../common/vehicles/controller";
import { loadOrder, updateOrder, type Order, type OrderWrite } from "./controller";
import { canCancelOrder, orderStageActions, stageActions } from "./form";
import { PositionEditor, type PositionDraft } from "./position-editor";

export function OrderScreen({ token, id, historyAnchorId, onBack, onSessionEnd, onVehicleOpened }: {
  token: string;
  id: string;
  historyAnchorId?: string;
  onBack: () => void;
  onVehicleOpened: (vehicleId: string, withHistory: boolean, canEdit: boolean) => void;
  onSessionEnd: (message?: string) => void;
}) {
  const load = useCallback((signal: AbortSignal) => loadOrder(token, id, signal, historyAnchorId), [historyAnchorId, id, token]);
  const { state, reload } = useLoad(load, onSessionEnd);
  const order = state.status === "ready" ? state.data : undefined;
  const canEdit = !historyAnchorId && order?.can_edit === true && order.status !== "cancelled";
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [menu, setMenu] = useState(false);
  const [draft, setDraft] = useState<PositionDraft>();
  const writeRequest = useRef<AbortController | null>(null);

  useEffect(() => () => writeRequest.current?.abort(), []);

  function save(write: OrderWrite) {
    if (writeRequest.current || !canEdit) return;
    const controller = new AbortController();
    writeRequest.current = controller;
    Keyboard.dismiss();
    setSaving(true);
    setNotice("");
    setMenu(false);

    void updateOrder(token, id, write, controller.signal).then(() => {
      if (controller.signal.aborted) return;
      if (write.action === "items" || write.action === "services") setDraft(undefined);
      reload();
    }).catch((cause: unknown) => {
      if (controller.signal.aborted) return;
      const sessionError = sessionErrorMessage(cause);
      if (sessionError) return onSessionEnd(sessionError);

      // A conflict or missing response can leave the server ahead of this screen.
      // Reload the order while retaining the position draft until a write is confirmed.
      if (cause instanceof EngineerApiError && cause.status === 409) {
        setNotice("Изменение отклонено из-за состояния заказа. Перечитываем данные.");
        reload();
        return;
      }
      if (!(cause instanceof EngineerApiError) || cause.status >= 500) {
        setNotice("Не удалось подтвердить изменение. Перед повтором проверьте позиции и состояние заказа.");
        reload();
        return;
      }
      setNotice("Не удалось изменить заказ. Проверьте данные и попробуйте ещё раз.");
    }).finally(() => {
      writeRequest.current = null;
      if (!controller.signal.aborted) setSaving(false);
    });
  }

  function refresh() {
    setMenu(false);
    setNotice("");
    reload();
  }

  const number = id.slice(0, 8);
  const stages = order && canEdit ? orderStageActions(order) : { primary: undefined, others: [] };
  const editingPosition = canEdit && order?.status === "active" && draft !== undefined;
  const primaryStage = editingPosition ? undefined : stages.primary;
  const menuStages = editingPosition && stages.primary ? [stages.primary, ...stages.others] : stages.others;
  const retryStock = Boolean(canEdit && order?.stock_status === "rejected");

  return (
    <View style={styles.page}>
      <TopBar title={`Заказ ${number}`} onBack={onBack}
        action={order && <Button title="Действия" variant="text"
          disabled={saving} onPress={() => { Keyboard.dismiss(); setMenu(true); }} />} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        {notice ? <Text accessibilityRole="alert" style={styles.error}>{notice}</Text> : null}
        {state.status === "error" ? (
          <>
            <Text accessibilityRole="alert" style={styles.error}>
              {state.error instanceof EngineerApiError && state.error.status === 404
                ? "Заказ больше недоступен."
                : "Не удалось загрузить заказ."}
            </Text>
            <Button title="Повторить загрузку" variant="secondary" onPress={reload} />
          </>
        ) : order ? (
          <>
            <OrderStatus order={order} />
            <Card>
              <SectionTitle>Автомобиль</SectionTitle>
              <OrderVehicle token={token} id={order.vehicle_id} disabled={saving}
                onOpen={() => onVehicleOpened(order.vehicle_id, canEdit && (
                  order.status === "active" || (order.status === "paid" && order.stage !== "выдан")
                ), canEdit)} />
            </Card>
            <OrderEngineers order={order} />
            <Card>
              <SectionTitle>Позиции заказа</SectionTitle>
              <OrderPositions order={order} />
              {canEdit && order.status === "active" && <PositionEditor token={token} draft={draft} saving={saving}
                onChange={setDraft} onSave={save} onSessionEnd={onSessionEnd} />}
            </Card>
            <Card style={orderStyles.total}>
              <SectionTitle>Итого</SectionTitle>
              <Text style={orderStyles.totalAmount}>{formatRubles(order.total)}</Text>
            </Card>
            {saving && <Text style={styles.meta} accessibilityLiveRegion="polite">Сохраняем изменения…</Text>}
          </>
        ) : <Text style={styles.meta} accessibilityLiveRegion="polite">Загружаем заказ…</Text>}
      </ScrollView>
      {!editingPosition && (primaryStage || retryStock) && (
        <View style={orderStyles.footer}>
          {primaryStage ? <Button title={stageActions[primaryStage]} disabled={saving}
            onPress={() => save({ action: "stage", body: { stage: primaryStage } })} /> : (
            <Button title="Повторить списание" disabled={saving} onPress={() => save({ action: "stock/retry" })} />
          )}
        </View>
      )}
      {menu && order && <OrderActions number={number} stages={menuStages} canCancel={canEdit && canCancelOrder(order)}
        retryStock={retryStock && Boolean(primaryStage || editingPosition)} onSave={save}
        onRefresh={refresh} onClose={() => setMenu(false)} />}
    </View>
  );
}

function OrderActions({ number, stages, canCancel, retryStock, onSave, onRefresh, onClose }: {
  number: string;
  stages: Order["stage"][];
  canCancel: boolean;
  retryStock: boolean;
  onSave: (write: OrderWrite) => void;
  onRefresh: () => void;
  onClose: () => void;
}) {
  const [confirmCancel, setConfirmCancel] = useState(false);

  function back() {
    if (confirmCancel) setConfirmCancel(false);
    else onClose();
  }

  return (
    <Modal visible transparent onRequestClose={back}>
      <View style={orderStyles.modalBackdrop}>
        <View style={orderStyles.modal} accessibilityViewIsModal>
          <TopBar title={confirmCancel ? "Подтверждение" : "Действия с заказом"} onBack={back} close={!confirmCancel} />
          <ScrollView style={orderStyles.menuScroll} contentContainerStyle={styles.list} bounces={false}
            keyboardShouldPersistTaps="handled">
            {confirmCancel ? (
              <>
                <SectionTitle>Отменить заказ {number}?</SectionTitle>
                <Text style={styles.body}>Заказ перейдёт в статус «Отменён».</Text>
                <Button title="Подтвердить отмену заказа" variant="danger" onPress={() => onSave({ action: "cancel" })} />
                <Button title="Оставить заказ" variant="secondary" onPress={onClose} />
              </>
            ) : (
              <>
                {stages.map((stage) => <Button key={stage} title={stageActions[stage]} variant="secondary"
                  onPress={() => onSave({ action: "stage", body: { stage } })} />)}
                {retryStock && <Button title="Повторить списание" variant="secondary"
                  onPress={() => onSave({ action: "stock/retry" })} />}
                <Button title="Обновить заказ" variant="secondary" onPress={onRefresh} />
                {canCancel && <Button title="Отменить заказ" variant="danger" onPress={() => setConfirmCancel(true)} />}
              </>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function OrderStatus({ order }: { order: Order }) {
  const cancelled = order.status === "cancelled";
  const status = isPaymentPending(order) ? "Оплата подтверждается" : orderStatusLabels[order.status];

  return (
    <Card>
      <View style={orderStyles.statusFields}>
        <View style={orderStyles.statusField}>
          <Text style={styles.meta}>Статус</Text>
          <Text style={[styles.section, cancelled && orderStyles.cancelled]} accessibilityLiveRegion="polite">{status}</Text>
        </View>
        <View style={orderStyles.statusField}>
          <Text style={styles.meta}>{cancelled ? "Последний этап" : "Этап"}</Text>
          <Text style={styles.body}>{orderStageLabels[order.stage]}</Text>
        </View>
      </View>
      {order.certificate_status && <Text style={styles.meta}>Справка: {certificateStatusLabels[order.certificate_status]}</Text>}
      {order.stock_status === "pending" && <Text style={styles.meta} accessibilityLiveRegion="polite">Ожидаем списание товара со склада.</Text>}
      {order.stock_status === "rejected" && <Text style={styles.error} accessibilityRole="alert">
        На складе не хватило товара. Проверьте остатки перед повтором.
      </Text>}
    </Card>
  );
}

function OrderVehicle({ token, id, disabled, onOpen }: {
  token: string; id: string; disabled: boolean; onOpen: () => void;
}) {
  const [label, setLabel] = useState("");

  useEffect(() => {
    const request = new AbortController();
    // The vehicle label is supplementary. The card provides its own loading and error recovery.
    void loadVehicle(token, id, request.signal).then((vehicle) => {
      if (!request.signal.aborted) setLabel(`${vehicle.brand} · ${vehicle.number}`);
    }).catch(() => undefined);
    return () => request.abort();
  }, [id, token]);

  return <LinkRow title={label || "Карточка ТС"} onPress={onOpen} disabled={disabled} />;
}

function OrderEngineers({ order }: { order: Order }) {
  return (
    <Card>
      <SectionTitle>Исполнители</SectionTitle>
      {order.engineers?.length ? order.engineers.map((engineer) => (
        <View key={engineer.id}>
          <Text style={styles.body}>{engineer.name || engineer.id}</Text>
          {engineer.id === order.engineer_id && <Text style={styles.meta}>Ответственный</Text>}
        </View>
      )) : <Text style={styles.meta}>Исполнители не указаны.</Text>}
    </Card>
  );
}

function OrderPositions({ order }: { order: Order }) {
  if (!order.items.length && !order.services.length) return <Text style={styles.meta}>Позиций пока нет.</Text>;

  return (
    <>
      {order.items.map((item) => <PositionRow key={item.id} name={item.name || `Товар ${item.item_id.slice(0, 8)}`}
        quantity={item.quantity} price={item.price} />)}
      {order.services.map((service) => <PositionRow key={service.id} name={service.name}
        quantity={service.quantity} price={service.price} />)}
    </>
  );
}

function PositionRow({ name, quantity, price }: { name: string; quantity: number; price: string }) {
  return (
    <View style={orderStyles.position}>
      <View style={orderStyles.positionName}>
        <Text style={styles.body}>{name}</Text>
        <Text style={styles.meta}>{quantity} × {formatRubles(price)}</Text>
      </View>
      <Text style={orderStyles.amount}>{formatRubles((Number(price) * quantity).toString())}</Text>
    </View>
  );
}

const orderStyles = StyleSheet.create({
  footer: { paddingTop: spacing.small, paddingBottom: spacing.medium, borderTopWidth: 1, borderColor: colors.border },
  modalBackdrop: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: "rgba(0, 0, 0, 0.38)", padding: spacing.page },
  modal: { width: "100%", maxWidth: 440, maxHeight: "85%", borderRadius: radius.card, backgroundColor: colors.surface,
    padding: spacing.page, gap: spacing.medium },
  menuScroll: { flexGrow: 0 },
  statusFields: { flexDirection: "row", flexWrap: "wrap", gap: spacing.medium },
  statusField: { flexGrow: 1, flexBasis: 115, gap: 2 },
  cancelled: { alignSelf: "flex-start", borderRadius: radius.control, backgroundColor: colors.subtle,
    paddingHorizontal: spacing.small, fontWeight: "700" },
  position: { flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", alignItems: "baseline",
    columnGap: spacing.small, rowGap: 4, paddingVertical: spacing.small, borderBottomWidth: 1, borderColor: colors.border },
  positionName: { flexGrow: 1, flexBasis: 130, gap: 2 },
  amount: { ...styles.body, fontWeight: "600", textAlign: "right", flexShrink: 1 },
  total: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", justifyContent: "space-between" },
  totalAmount: { ...styles.section, flexShrink: 1, textAlign: "right" },
});
