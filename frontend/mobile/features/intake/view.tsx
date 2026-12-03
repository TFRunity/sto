import { useEffect, useRef, useState } from "react";
import { Keyboard, ScrollView, Text, View } from "react-native";
import { EngineerApiError, sessionErrorMessage } from "../../common/api/controller";
import { styles } from "../../common/styles";
import { Button, Card, Field, ScreenTitle, SectionTitle } from "../../common/ui";
import { openIntakeAttempt } from "./attempt";
import { createIntakeVehicle, createOrder } from "./controller";
import { intakeRequirements, prepareVehicle, type IntakeClient, type IntakeVehicle } from "./form";
import { findVehicle, searchClients } from "./search/controller";

export function IntakeScreen({ token, engineerPhone, onOrderOpened, onSessionEnd }: {
  token: string;
  engineerPhone: string;
  onOrderOpened: (id: string) => void;
  onSessionEnd: (message: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<IntakeClient[]>();
  const [client, setClient] = useState<IntakeClient>();
  const [number, setNumber] = useState("");
  const [vehicle, setVehicle] = useState<IntakeVehicle>();
  const [missingVehicle, setMissingVehicle] = useState(false);
  const [brand, setBrand] = useState("");
  const [vin, setVin] = useState("");
  const [error, setError] = useState("");
  const [operation, setOperation] = useState<"client" | "vehicle" | "create">();
  const pending = operation !== undefined;
  const request = useRef<AbortController | null>(null);

  useEffect(() => () => request.current?.abort(), []);

  async function run(step: NonNullable<typeof operation>, action: (signal: AbortSignal) => Promise<void>, message: string) {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setError("");
    Keyboard.dismiss();
    setOperation(step);
    try {
      await action(controller.signal);
    } catch (cause: unknown) {
      if (controller.signal.aborted) return;
      const sessionError = sessionErrorMessage(cause);
      if (sessionError) onSessionEnd(sessionError);
      else setError(message);
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setOperation(undefined);
    }
  }

  function pickClient(value: IntakeClient) {
    setClient(value);
    setResults(undefined);
  }

  function lookUpClient() {
    void run("client", async (signal) => {
      setResults(undefined);
      try {
        const matches = await searchClients(token, query.trim(), signal);
        if (!signal.aborted) setResults(matches);
      } catch (cause: unknown) {
        if (cause instanceof EngineerApiError && cause.status === 422) {
          setError("Слишком много совпадений. Уточните имя или телефон.");
          return;
        }
        throw cause;
      }
    }, "Не удалось найти клиента. Попробуйте снова.");
  }

  function lookUpVehicle() {
    void run("vehicle", async (signal) => {
      try {
        const match = await findVehicle(token, number.trim(), signal);
        if (signal.aborted) return;
        setVehicle(match);
        setMissingVehicle(false);
      } catch (cause: unknown) {
        if (cause instanceof EngineerApiError && cause.status === 404) {
          setMissingVehicle(true);
          return;
        }
        throw cause;
      }
    }, "Не удалось проверить госномер. Попробуйте снова.");
  }

  async function ensureVehicle(ownerId: string, signal: AbortSignal) {
    if (vehicle) return vehicle;
    try {
      const created = await createIntakeVehicle(token, prepareVehicle(ownerId, number, brand, vin), signal);
      if (signal.aborted) return;
      // Карточка сохраняется отдельным запросом. Если создание заказа не подтвердилось, используем её при повторе.
      setVehicle(created);
      setMissingVehicle(false);
      return created;
    } catch (cause: unknown) {
      if (signal.aborted) return;
      if (cause instanceof EngineerApiError && cause.status === 409) {
        setMissingVehicle(false);
        setError("Этот госномер уже занят. Найдите ТС по номеру ещё раз.");
        return;
      }
      throw cause;
    }
  }

  function submit() {
    if (!client || !canSubmit) return;
    void run("create", async (signal) => {
      const selected = await ensureVehicle(client.id, signal);
      if (!selected || signal.aborted) return;
      const attempt = openIntakeAttempt(engineerPhone, client.id, selected.vehicle_id);
      const order = await createOrder(token, {
        client_id: client.id, vehicle_id: selected.vehicle_id, request_id: attempt.key,
      }, signal);
      if (signal.aborted) return;
      attempt.file.delete();
      resetForm();
      onOrderOpened(order.order_id);
    }, "Не удалось подтвердить создание заказа. Повторите отправку для той же машины и клиента.");
  }

  function resetForm() {
    setQuery("");
    setResults(undefined);
    setClient(undefined);
    setNumber("");
    setVehicle(undefined);
    setMissingVehicle(false);
    setBrand("");
    setVin("");
  }

  const { ownerMismatch, canSubmit, message: requirements } = intakeRequirements({
    client, vehicle, missingVehicle, brand, vin,
  });

  return (
    <View style={styles.page}>
      <ScreenTitle>Прямой приём</ScreenTitle>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <Card>
          <SectionTitle>Клиент</SectionTitle>
          {client ? (
            <>
              <Text style={styles.body}>{client.name}</Text>
              <Text style={styles.meta}>{client.phone}</Text>
              <Button title="Изменить" accessibilityLabel="Изменить клиента" variant="secondary" onPress={() => setClient(undefined)} disabled={pending} />
            </>
          ) : (
            <>
              <Field accessibilityLabel="Имя или телефон клиента" placeholder="Имя или телефон"
                value={query} maxLength={200} editable={!pending}
                onChangeText={(value) => { setQuery(value); setResults(undefined); setError(""); }} />
              <Button title={operation === "client" ? "Ищем клиента…" : "Найти клиента"} variant="secondary"
                onPress={lookUpClient} disabled={pending || query.trim().length < 2} busy={operation === "client"} />
              {results?.map((match) => (
                <Button key={match.id} title={`${match.name} · ${match.phone}`} variant="secondary"
                  disabled={pending} onPress={() => pickClient(match)} />
              ))}
              {results?.length === 0 && <Text style={styles.meta} accessibilityLiveRegion="polite">
                Клиент не найден. Попросите его зарегистрироваться в вебе.
              </Text>}
            </>
          )}
        </Card>
        <Card>
          <SectionTitle>Автомобиль</SectionTitle>
          {vehicle ? (
            <>
              <Text style={styles.body}>{vehicle.brand} · {vehicle.number}</Text>
              <Button title="Изменить" accessibilityLabel="Изменить автомобиль" variant="secondary" disabled={pending} onPress={() => setVehicle(undefined)} />
              {ownerMismatch && <Text accessibilityRole="alert" style={styles.error}>ТС принадлежит другому клиенту.</Text>}
            </>
          ) : (
            <>
              <Field accessibilityLabel="Госномер ТС" placeholder="Госномер" autoCapitalize="characters"
                value={number} maxLength={32} editable={!pending}
                onChangeText={(value) => { setNumber(value); setMissingVehicle(false); setError(""); }} />
              <Button title={operation === "vehicle" ? "Ищем автомобиль…" : "Найти ТС"} variant="secondary"
                onPress={lookUpVehicle} disabled={pending || !number.trim()} busy={operation === "vehicle"} />
              {missingVehicle && (
                <>
                  <Text style={styles.meta} accessibilityLiveRegion="polite">
                    ТС с таким номером не найдено. Заполните карточку нового ТС.
                  </Text>
                  <Field accessibilityLabel="Марка ТС" placeholder="Марка" value={brand} onChangeText={setBrand} editable={!pending} />
                  <Field accessibilityLabel="VIN" placeholder="VIN" autoCapitalize="characters"
                    value={vin} onChangeText={setVin} editable={!pending} />
                </>
              )}
            </>
          )}
        </Card>
        <View style={styles.list}>
          {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
          {requirements ? <Text style={styles.meta}>{requirements}</Text> : null}
          <Button title={operation === "create" ? "Создаём заказ…" : "Создать заказ"}
            disabled={pending || !canSubmit} busy={operation === "create"} onPress={submit} />
        </View>
      </ScrollView>
    </View>
  );
}
