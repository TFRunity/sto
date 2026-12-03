import { useCallback, useEffect, useState } from "react";
import { BackHandler, Keyboard, StatusBar, StyleSheet, View } from "react-native";
import { BottomNavigation, type Tab } from "./common/navigation/view";
import { styles } from "./common/styles";
import { AssignedOrders } from "./features/assigned-orders/view";
import { EngineerLogin } from "./features/auth/view";
import { ChatConversation, ChatList } from "./features/chat/view";
import { IntakeScreen } from "./features/intake/view";
import { OrderScreen } from "./features/orders/view";
import { BookingPool } from "./features/pool/view";
import { loadProfile } from "./features/profile/controller";
import { EngineerProfile } from "./features/profile/view";
import { type PushTarget, usePushDevice, usePushTarget } from "./features/push/controller";
import { VehicleScreen } from "./features/vehicles/view";

type Screen =
  | PushTarget
  | { kind: "order"; id: string; historyAnchorId?: string }
  | { kind: "vehicle"; id: string; orderId?: string; historyOrderId?: string };

export default function App() {
  const [session, setSession] = useState<{ token: string; phone: string } | null>(null);
  const [tab, setTab] = useState<Tab>("pool");
  const [screens, setScreens] = useState<Screen[]>([]);
  const [claimedBookings, setClaimedBookings] = useState<ReadonlySet<string>>(() => new Set());
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [sessionMessage, setSessionMessage] = useState("");
  const [preferenceRevision, setPreferenceRevision] = useState(0);
  const revokePushDevice = usePushDevice(session?.token, preferenceRevision, notificationsEnabled);

  const endSession = useCallback((message = "") => {
    Keyboard.dismiss();
    revokePushDevice();
    setTab("pool");
    setScreens([]);
    setClaimedBookings(new Set());
    setSession(null);
    setSessionMessage(message);
  }, [revokePushDevice]);

  const openPushTarget = useCallback((target: PushTarget) => {
    Keyboard.dismiss();
    setTab(target.kind === "conversation" ? "chat" : "pool");
    setScreens([target]);
  }, []);
  usePushTarget(Boolean(session), openPushTarget);

  const goBack = useCallback(() => {
    Keyboard.dismiss();
    setScreens((history) => history.slice(0, -1));
  }, []);

  const nested = screens.length > 0;
  useEffect(() => {
    if (!nested && tab === "pool") return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      if (nested) goBack();
      else setTab("pool");
      return true;
    });
    return () => subscription.remove();
  }, [goBack, nested, tab]);

  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", () => setKeyboardOpen(true));
    const hide = Keyboard.addListener("keyboardDidHide", () => setKeyboardOpen(false));
    return () => { show.remove(); hide.remove(); };
  }, []);

  function open(next: Screen) {
    Keyboard.dismiss();
    setScreens((history) => [...history, next]);
  }

  function openOrder(id: string) {
    open({ kind: "order", id });
  }

  function openClaimedOrder(id: string) {
    setClaimedBookings((current) => new Set([...current, id]));
    setScreens([{ kind: "order", id }]);
  }

  function openPoolVehicle(id: string) {
    open({ kind: "vehicle", id });
  }

  function renderTab(token: string, phone: string) {
    switch (tab) {
      case "assigned":
        return <AssignedOrders token={token} active={!nested} onOrderOpened={openOrder} onSessionEnd={endSession} />;
      case "intake":
        return <IntakeScreen token={token} engineerPhone={phone} onOrderOpened={openOrder} onSessionEnd={endSession} />;
      case "profile":
        return <EngineerProfile token={token} onSessionEnd={endSession}
          onNotificationsChanged={() => setPreferenceRevision((revision) => revision + 1)} />;
      case "chat":
        return <ChatList token={token} onSessionEnd={endSession} onOpen={(id) => open({ kind: "conversation", id })} />;
      case "pool":
        return <BookingPool token={token} removedIds={claimedBookings} onOrderOpened={openClaimedOrder} onSessionEnd={endSession}
          onVehicleOpened={openPoolVehicle} />;
    }
  }

  function renderScreen(screen: Screen, token: string) {
    switch (screen.kind) {
      case "vehicle":
        return <VehicleScreen token={token} id={screen.id} orderId={screen.orderId}
          historyOrderId={screen.historyOrderId} onBack={goBack} onSessionEnd={endSession}
          onHistoryOrderOpened={(id) => open({ kind: "order", id, historyAnchorId: screen.historyOrderId })} />;
      case "order":
        return <OrderScreen token={token} id={screen.id} historyAnchorId={screen.historyAnchorId}
          onBack={goBack} onSessionEnd={endSession} onVehicleOpened={(id, withHistory, canEdit) => open({
            kind: "vehicle", id,
            orderId: canEdit ? screen.id : undefined,
            historyOrderId: withHistory ? screen.id : undefined,
          })} />;
      case "conversation":
        return <ChatConversation token={token} id={screen.id} onBack={goBack} onSessionEnd={endSession} />;
      case "booking":
        return <BookingPool token={token} selection={{ id: screen.id, onBack: goBack }}
          onOrderOpened={openClaimedOrder} onSessionEnd={endSession}
          onVehicleOpened={openPoolVehicle} />;
    }
  }

  return (
    <View style={styles.screen}>
      <StatusBar barStyle="dark-content" />
      {session ? (
        <>
          <View style={styles.screen} pointerEvents={nested ? "none" : "auto"}
            importantForAccessibility={nested ? "no-hide-descendants" : "auto"}>
            {/* The source tab keeps its layout and scroll position beneath a full-screen layer. */}
            <View key={tab} style={styles.screen}>{renderTab(session.token, session.phone)}</View>
            {!keyboardOpen && <BottomNavigation active={tab} onSelect={setTab} />}
          </View>
          {screens.map((screen, index) => (
            <ScreenLayer key={`${index}:${screen.kind}:${screen.id}`} active={index === screens.length - 1}>
              {renderScreen(screen, session.token)}
            </ScreenLayer>
          ))}
        </>
      ) : <EngineerLogin sessionMessage={sessionMessage} onSignIn={(token, phone) => setSession({ token, phone })} />}
    </View>
  );
}

function ScreenLayer({ active, children }: { active: boolean; children: React.ReactNode }) {
  return (
    <View style={[StyleSheet.absoluteFill, styles.screen]} pointerEvents={active ? "auto" : "none"}
      importantForAccessibility={active ? "auto" : "no-hide-descendants"}>
      {children}
    </View>
  );
}

async function notificationsEnabled(token: string, signal: AbortSignal) {
  return (await loadProfile(token, signal)).notifications_enabled;
}
