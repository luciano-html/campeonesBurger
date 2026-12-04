"use client";

import { DeveloperCredit } from "@/components/DeveloperCredit";
import { ReportProblemDialog } from "@/components/ReportProblemDialog";
import { setCardsExpanded, useExpandedCards } from "@/lib/card-expansion";
import { ErrorReportsPanel } from "@/components/admin/ErrorReportsPanel";
import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  Bell,
  BellOff,
  Check,
  ChefHat,
  Clock,
  ExternalLink,
  FolderPlus,
  Lock,
  ChevronDown,
  ChevronsDownUp,
  ChevronsUpDown,
  LifeBuoy,
  MessageSquareWarning,
  LogOut,
  Flag,
  MapPin,
  MessageCircle,
  Pencil,
  Plus,
  Printer,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Store,
  Trash2,
  TrendingUp,
  Truck,
  Undo2,
  UtensilsCrossed,
  Wallet,
  X,
} from "lucide-react";
import { CampeonesEmblem } from "@/components/CampeonesEmblem";
import { UndoBanner } from "@/components/UndoBanner";
import { CancelledOrdersPanel } from "@/components/admin/CancelledOrdersPanel";
import { EarningsPanel } from "@/components/admin/EarningsPanel";
import { EditOrderDialog } from "@/components/admin/EditOrderDialog";
import { EditProductDialog } from "@/components/admin/EditProductDialog";
import { NewComboDialog } from "@/components/admin/NewComboDialog";
import { NewDishDialog } from "@/components/admin/NewDishDialog";
import { PosOrderDialog } from "@/components/admin/PosOrderDialog";
import { ThermalTicketDialog } from "@/components/admin/ThermalTicketDialog";
import { useAppState } from "@/hooks/useAppState";
import {
  DEFAULT_DELIVERY_ZONES,
  doesProductIncludeFries,
  getEffectiveProductModules,
} from "@/lib/burger-modules";
import { formatComboSummary, hasDistinctComboDescription } from "@/lib/combos";
import { formatARS, formatTimeAR, minutesAgo } from "@/lib/format";
import {
  DAY_NAMES,
  normalizeWeeklySchedule,
  overrideUntilForToggle,
  suggestScheduleLabel,
  type WeeklySchedule,
} from "@/lib/store-schedule";
import { useStoreOpen } from "@/lib/use-store-open";
import { SectionIndex } from "@/components/admin/SectionIndex";
import {
  buildItemsSummaryFromOrders,
  calculateSuppliesSummary,
  getOrderTotalPatties,
} from "@/lib/supplies";
import { buildCustomerWhatsappUrl, buildOnTheWayWhatsappUrl, normalizeArgentinePhone } from "@/lib/whatsapp";
import { sendWsp, wspClick } from "@/lib/wsp-send";
import { WspFeedbackToast, WspModeMenu } from "@/components/admin/WspSendControls";
import type {
  AppStateSnapshot,
  CategoryConfig,
  CategoryPricingMode,
  DeliveryZone,
  Order,
  OrderStatus,
  Product,
  ProductVariant,
} from "@/types/domain";

interface AdminClientProps {
  initialState: AppStateSnapshot;
}

interface DraftDeliveryZone {
  id: string;
  name: string;
  priceInput: string;
}

function playNewOrderChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    [587.33, 880].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.26);
    });
  } catch {
    // El navegador bloquea audio si aún no hubo interacción del usuario
  }
}

function sortOrdersOldestFirst(list: Order[]): Order[] {
  return [...list].sort((a, b) => {
    const diff = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
    if (diff !== 0) return diff;
    return a.code.localeCompare(b.code, undefined, { numeric: true });
  });
}

function toDraftZones(zones?: DeliveryZone[] | null): DraftDeliveryZone[] {
  const source = zones?.length ? zones : DEFAULT_DELIVERY_ZONES;
  return source.map((z) => ({
    id: z.id,
    name: z.name,
    priceInput: String(z.price),
  }));
}

export function AdminClient({ initialState }: AdminClientProps) {
  const [unlocked, setUnlocked] = useState(false);
  const { state, setState, refresh } = useAppState(initialState, unlocked);
  const { settings, products, orders, cash_closures, mode } = state;
  const categories = settings.categories ?? [];

  const [checkingSession, setCheckingSession] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState(false);
  const [pinLocked, setPinLocked] = useState(false);

  const [reportDialog, setReportDialog] = useState<{ open: boolean; orderCode?: string }>({
    open: false,
  });
  const [activeTab, setActiveTab] = useState<"orders" | "menu" | "earnings" | "cancelled" | "settings">(
    "orders"
  );
  const [mobileColumn, setMobileColumn] = useState<
    "pending_wsp" | "preparing" | "delivering" | "completed"
  >("pending_wsp");
  const [searchQuery, setSearchQuery] = useState("");
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [ticketOrder, setTicketOrder] = useState<Order | null>(null);
  const [editingOrder, setEditingOrder] = useState<Order | null>(null);
  const [deletingOrder, setDeletingOrder] = useState<Order | null>(null);
  const [deletedOrderUndo, setDeletedOrderUndo] = useState<Order | null>(null);
  const [busyOrderCode, setBusyOrderCode] = useState<string | null>(null);
  const [closeCashOpen, setCloseCashOpen] = useState(false);
  const [posOpen, setPosOpen] = useState(false);

  const seenOrderIdsRef = useRef<Set<string>>(new Set(initialState.orders.map((o) => o.id)));
  const primedOrdersRef = useRef(false);

  // Estado local del formulario de configuración
  const settingsDirtyRef = useRef(false);
  const [whatsappInput, setWhatsappInput] = useState(settings.whatsapp_number);
  const [aliasInput, setAliasInput] = useState(settings.transfer_alias);
  const [pickupInput, setPickupInput] = useState(settings.pickup_address);
  const [burgersTitleInput, setBurgersTitleInput] = useState(settings.burgers_section_title);
  const [scheduleInput, setScheduleInput] = useState(settings.schedule_label);
  const [closedMessageInput, setClosedMessageInput] = useState(settings.closed_message);
  const [autoScheduleInput, setAutoScheduleInput] = useState(settings.auto_schedule);
  const [weeklyInput, setWeeklyInput] = useState<WeeklySchedule>(
    normalizeWeeklySchedule(settings.weekly_schedule)
  );
  const storeOpen = useStoreOpen(settings);
  const [pinConfigInput, setPinConfigInput] = useState("");
  const [securityPinInput, setSecurityPinInput] = useState("");
  const [settingsSaved, setSettingsSaved] = useState(false);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  // Estado para gestor de Zonas de Envío
  const zonesDirtyRef = useRef(false);
  const [zonesDraft, setZonesDraft] = useState<DraftDeliveryZone[]>(() =>
    toDraftZones(settings.delivery_zones)
  );
  const [newZoneName, setNewZoneName] = useState("");
  const [newZonePrice, setNewZonePrice] = useState("");
  const [zonesBusy, setZonesBusy] = useState(false);
  const [zonesSaved, setZonesSaved] = useState(false);
  const [zonesError, setZonesError] = useState<string | null>(null);
  const [deletedZoneUndo, setDeletedZoneUndo] = useState<{
    zone: DraftDeliveryZone;
    index: number;
  } | null>(null);

  // Estado para gestor de Categorías
  const [newCatName, setNewCatName] = useState("");
  const [newCatMode, setNewCatMode] = useState<CategoryPricingMode>("single");
  const [catBusy, setCatBusy] = useState(false);
  const [catError, setCatError] = useState<string | null>(null);
  const [confirmDeleteCatId, setConfirmDeleteCatId] = useState<string | null>(null);
  const [deletedCatUndo, setDeletedCatUndo] = useState<{
    name: string;
    snapshot: CategoryConfig[];
  } | null>(null);

  const handleUnauthorized = () => {
    setUnlocked(false);
  };

  const handleLogout = async () => {
    try {
      await fetch("/api/admin/auth", { method: "DELETE" });
    } catch {
      // Igual cierra el panel en pantalla
    }
    setUnlocked(false);
  };

  // Restaura la sesión al recargar: la cookie httpOnly viaja sola, el navegador no guarda el PIN.
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 4000);
    setCheckingSession(true);

    const checkSession = async () => {
      try {
        const res = await fetch("/api/admin/auth", { signal: controller.signal });
        if (res.ok && active) setUnlocked(true);
      } catch {
        // Ignora timeout o error de red al restaurar sesión
      } finally {
        window.clearTimeout(timeoutId);
        if (active) setCheckingSession(false);
      }
    };
    void checkSession();
    return () => {
      active = false;
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, []);

  useEffect(() => {
    // Los pedidos solo llegan con scope "admin" (PIN válido). La primera carga no hace sonar la alerta.
    if (state.scope !== "admin") return;
    const wasPrimed = primedOrdersRef.current;
    primedOrdersRef.current = true;
    let hasNewCustomerOrder = false;
    for (const order of orders) {
      if (!seenOrderIdsRef.current.has(order.id)) {
        seenOrderIdsRef.current.add(order.id);
        if (
          order.status === "pending_wsp" &&
          !order.wsp_confirmed &&
          order.source !== "pos"
        ) {
          hasNewCustomerOrder = true;
        }
      }
    }
    if (wasPrimed && unlocked && soundEnabled && hasNewCustomerOrder) {
      playNewOrderChime();
    }
  }, [orders, soundEnabled, unlocked, state.scope]);

  useEffect(() => {
    if (activeTab !== "settings") {
      settingsDirtyRef.current = false;
      zonesDirtyRef.current = false;
    }
  }, [activeTab]);

  useEffect(() => {
    if (settingsDirtyRef.current) return;
    setWhatsappInput(settings.whatsapp_number);
    setAliasInput(settings.transfer_alias);
    setPickupInput(settings.pickup_address);
    setBurgersTitleInput(settings.burgers_section_title);
    setScheduleInput(settings.schedule_label);
    setClosedMessageInput(settings.closed_message);
    setAutoScheduleInput(settings.auto_schedule);
    setWeeklyInput(normalizeWeeklySchedule(settings.weekly_schedule));
  }, [
    settings.auto_schedule,
    settings.weekly_schedule,
    settings.whatsapp_number,
    settings.transfer_alias,
    settings.pickup_address,
    settings.burgers_section_title,
    settings.schedule_label,
    settings.closed_message,
  ]);

  useEffect(() => {
    if (zonesDirtyRef.current) return;
    setZonesDraft(toDraftZones(settings.delivery_zones));
  }, [settings.delivery_zones]);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    const candidate = pinInput.trim();
    if (!candidate) {
      setPinError(true);
      return;
    }
    try {
      const res = await fetch("/api/admin/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin: candidate }),
      });
      if (res.ok) {
        setUnlocked(true);
        setPinError(false);
        setPinInput("");
      } else if (res.status === 429) {
        setPinLocked(true);
        setPinError(false);
      } else {
        setPinLocked(false);
        setPinError(true);
      }
    } catch {
      setPinError(true);
    }
  };

  const handleToggleStoreOpen = async () => {
    const nextOpen = !storeOpen.open;
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        is_open: nextOpen,
        manual_override_until: overrideUntilForToggle(prev.settings, nextOpen),
      },
    }));
    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ is_open: nextOpen }),
    });
    if (res.status === 401) {
      handleUnauthorized();
      return;
    }
    void refresh();
  };

  // Vuelve al horario automático: borra el pisado manual vigente
  const handleBackToSchedule = async () => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, manual_override_until: null },
    }));
    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ auto_schedule: true }),
    });
    if (res.status === 401) {
      handleUnauthorized();
      return;
    }
    void refresh();
  };

  const handleOrderStatus = async (code: string, status: OrderStatus) => {
    setBusyOrderCode(code);
    try {
      const res = await fetch(`/api/orders/${code}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ status }),
      });
      if (res.status === 401) {
        handleUnauthorized();
        return;
      }
      if (res.ok) {
        await refresh();
      }
    } finally {
      setBusyOrderCode(null);
    }
  };

  const handleConfirmSaleAndSendLink = (order: Order) => {
    // Se manda primero (dentro del toque del usuario) para que el navegador no bloquee la apertura.
    if (order.customer_phone.trim()) {
      sendWsp(buildCustomerWhatsappUrl(order, { confirmed: true, trackingOnly: true }), order.customer_name);
    }
    void handleToggleWspConfirmed(order.code, true);
  };

  const handleSetShipping = async (
    code: string,
    shipping: { zoneId: string } | { manualFee: number }
  ) => {
    setBusyOrderCode(code);
    try {
      const res = await fetch(`/api/orders/${code}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          "zoneId" in shipping
            ? { delivery_zone_id: shipping.zoneId }
            : { delivery_zone_id: "manual", delivery_fee: shipping.manualFee }
        ),
      });
      if (res.status === 401) {
        handleUnauthorized();
        return;
      }
      if (res.ok) await refresh();
    } finally {
      setBusyOrderCode(null);
    }
  };

  const handleToggleWspConfirmed = async (code: string, nextConfirmed: boolean) => {
    setBusyOrderCode(code);
    try {
      const res = await fetch(`/api/orders/${code}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ wsp_confirmed: nextConfirmed }),
      });
      if (res.status === 401) {
        handleUnauthorized();
        return;
      }
      if (res.ok) {
        await refresh();
      }
    } finally {
      setBusyOrderCode(null);
    }
  };

  const handleUndoDeleteOrder = async () => {
    if (!deletedOrderUndo) return;
    const toRestore = deletedOrderUndo;
    setDeletedOrderUndo(null);
    const res = await fetch("/api/orders/restore", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ order: toRestore }),
    });
    if (res.status === 401) {
      handleUnauthorized();
      return;
    }
    if (res.ok) {
      await refresh();
    }
  };

  const persistZonesList = async (draftList: DraftDeliveryZone[]) => {
    const cleanZones: DeliveryZone[] = draftList
      .map((z) => ({
        id: z.id,
        name: z.name.trim(),
        price: Math.max(0, Math.round(Number(z.priceInput) || 0)),
      }))
      .filter((z) => z.name.length > 0);

    if (cleanZones.length === 0) {
      setZonesError("Dejá al menos una zona de envío activa.");
      return false;
    }

    setZonesBusy(true);
    setZonesError(null);
    setZonesSaved(false);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          delivery_zones: cleanZones,
          delivery_fee: cleanZones[0].price,
        }),
      });
      if (res.status === 401) {
        handleUnauthorized();
        return false;
      }
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "No se pudieron guardar las zonas.");
      }
      zonesDirtyRef.current = false;
      setZonesSaved(true);
      await refresh();
      window.setTimeout(() => setZonesSaved(false), 2500);
      return true;
    } catch (err) {
      setZonesError(err instanceof Error ? err.message : "Error guardando zonas.");
      return false;
    } finally {
      setZonesBusy(false);
    }
  };

  const handleUpdateZoneField = (
    idx: number,
    field: "name" | "priceInput",
    value: string
  ) => {
    zonesDirtyRef.current = true;
    setZonesDraft((prev) =>
      prev.map((z, i) => (i === idx ? { ...z, [field]: value } : z))
    );
  };

  const handleMoveZone = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= zonesDraft.length) return;
    zonesDirtyRef.current = true;
    setZonesDraft((prev) => {
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const handleRemoveZone = (idx: number) => {
    if (zonesDraft.length <= 1) return;
    const removed = zonesDraft[idx];
    zonesDirtyRef.current = true;
    setDeletedZoneUndo({ zone: removed, index: idx });
    setZonesDraft((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleUndoDeleteZone = () => {
    if (!deletedZoneUndo) return;
    zonesDirtyRef.current = true;
    const { zone, index } = deletedZoneUndo;
    setZonesDraft((prev) => {
      const next = [...prev];
      next.splice(Math.min(next.length, index), 0, zone);
      return next;
    });
    setDeletedZoneUndo(null);
  };

  const handleAddZone = () => {
    const cleanName = newZoneName.trim();
    if (!cleanName) return;
    const price = Math.max(0, Math.round(Number(newZonePrice) || 0));
    const slug =
      cleanName
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "") || "zona";
    const id = `${slug}-${Date.now().toString().slice(-3)}`;

    zonesDirtyRef.current = true;
    const nextList = [...zonesDraft, { id, name: cleanName, priceInput: String(price) }];
    setZonesDraft(nextList);
    setNewZoneName("");
    setNewZonePrice("");
    void persistZonesList(nextList);
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsError(null);
    setSettingsSaved(false);
    const trimmedNewPin = pinConfigInput.trim();
    const cleanZones: DeliveryZone[] = zonesDraft
      .map((z) => ({
        id: z.id,
        name: z.name.trim(),
        price: Math.max(0, Math.round(Number(z.priceInput) || 0)),
      }))
      .filter((z) => z.name.length > 0);

    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        ...(cleanZones.length > 0
          ? { delivery_zones: cleanZones, delivery_fee: cleanZones[0].price }
          : {}),
        whatsapp_number: whatsappInput,
        transfer_alias: aliasInput,
        pickup_address: pickupInput,
        burgers_section_title: burgersTitleInput,
        schedule_label: scheduleInput,
        closed_message: closedMessageInput,
        auto_schedule: autoScheduleInput,
        weekly_schedule: weeklyInput,
        admin_pin: trimmedNewPin || undefined,
        security_pin: trimmedNewPin ? securityPinInput : undefined,
      }),
    });
    if (res.status === 401) {
      handleUnauthorized();
      return;
    }
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      setSettingsError(data.error || "No se pudo guardar la configuración.");
      return;
    }
    if (trimmedNewPin.length >= 6) {
      // El servidor renueva la cookie de esta sesión; las otras sesiones quedan cerradas.
      setPinConfigInput("");
    }
    if (trimmedNewPin.length >= 6) setSecurityPinInput("");
    settingsDirtyRef.current = false;
    zonesDirtyRef.current = false;
    setSettingsSaved(true);
    void refresh();
    window.setTimeout(() => setSettingsSaved(false), 2500);
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    setCatBusy(true);
    setCatError(null);
    try {
      const res = await fetch("/api/categories", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: newCatName.trim(),
          pricing_mode: newCatMode,
        }),
      });
      if (res.status === 401) {
        handleUnauthorized();
        return;
      }
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "No se pudo crear la categoría.");
      }
      setNewCatName("");
      setNewCatMode("single");
      await refresh();
    } catch (err) {
      setCatError(err instanceof Error ? err.message : "Error creando categoría.");
    } finally {
      setCatBusy(false);
    }
  };

  const handleMoveCategory = async (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= categories.length) return;

    const reordered = [...categories];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);

    setCatBusy(true);
    setCatError(null);
    try {
      const res = await fetch("/api/categories", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ orderedIds: reordered.map((c) => c.id) }),
      });
      if (res.status === 401) {
        handleUnauthorized();
        return;
      }
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "No se pudo cambiar el orden.");
      }
      await refresh();
    } catch (err) {
      setCatError(err instanceof Error ? err.message : "Error ordenando categorías.");
    } finally {
      setCatBusy(false);
    }
  };

  const handleDeleteCategory = async (catId: string) => {
    const targetCat = categories.find((c) => c.id === catId);
    const snapshot = categories.map((c) => ({ ...c }));
    setCatBusy(true);
    setCatError(null);
    try {
      const res = await fetch(`/api/categories/${catId}`, {
        method: "DELETE",
        headers: {
        },
      });
      if (res.status === 401) {
        handleUnauthorized();
        return;
      }
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "No se pudo eliminar la categoría.");
      }
      setConfirmDeleteCatId(null);
      if (targetCat) {
        setDeletedCatUndo({ name: targetCat.name, snapshot });
      }
      await refresh();
    } catch (err) {
      setCatError(err instanceof Error ? err.message : "Error eliminando categoría.");
    } finally {
      setCatBusy(false);
    }
  };

  const handleUndoDeleteCategory = async () => {
    if (!deletedCatUndo) return;
    const { snapshot } = deletedCatUndo;
    setDeletedCatUndo(null);
    setCatBusy(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ categories: snapshot }),
      });
      if (res.status === 401) {
        handleUnauthorized();
        return;
      }
      if (res.ok) {
        await refresh();
      }
    } finally {
      setCatBusy(false);
    }
  };

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return orders;
    return orders.filter(
      (o) =>
        o.code.toLowerCase().includes(q) ||
        o.customer_name.toLowerCase().includes(q) ||
        o.customer_phone.toLowerCase().includes(q) ||
        (o.address && o.address.toLowerCase().includes(q)) ||
        (o.delivery_zone_name && o.delivery_zone_name.toLowerCase().includes(q))
    );
  }, [orders, searchQuery]);

  const activeOrdersCount = useMemo(
    () => orders.filter((o) => o.status !== "cancelled" && !o.closure_id).length,
    [orders]
  );

  // Numeración FIFO real (#1, #2, #3...) sobre todas las órdenes en Pendiente
  const pendingQueueMap = useMemo(() => {
    const allPendingSorted = sortOrdersOldestFirst(
      orders.filter((o) => o.status === "pending_wsp")
    );
    return new Map(allPendingSorted.map((o, idx) => [o.id, idx + 1]));
  }, [orders]);

  const pendingOrders = useMemo(
    () => sortOrdersOldestFirst(filteredOrders.filter((o) => o.status === "pending_wsp")),
    [filteredOrders]
  );
  const preparingOrders = useMemo(
    () => sortOrdersOldestFirst(filteredOrders.filter((o) => o.status === "preparing")),
    [filteredOrders]
  );
  const preparingPatties = useMemo(
    () => preparingOrders.reduce((sum, o) => sum + getOrderTotalPatties(o), 0),
    [preparingOrders]
  );
  const deliveringOrders = useMemo(
    () =>
      sortOrdersOldestFirst(
        filteredOrders.filter(
          (o) =>
            (o.status === "delivering" || o.status === "ready_pickup") &&
            o.fulfillment_type === "delivery"
        )
      ),
    [filteredOrders]
  );
  const readyPickupOrders = useMemo(
    () =>
      sortOrdersOldestFirst(
        filteredOrders.filter(
          (o) =>
            (o.status === "ready_pickup" || o.status === "delivering") &&
            o.fulfillment_type === "pickup"
        )
      ),
    [filteredOrders]
  );
  const completedOrders = filteredOrders.filter((o) => o.status === "completed" && !o.closure_id);
  const unclosedDeliveredOrders = orders.filter(
    (o) => o.status === "completed" && !o.closure_id
  );
  const unclosedTotal = unclosedDeliveredOrders.reduce((sum, o) => sum + o.total, 0);
  const inFlightForClosure = useMemo(
    () => ({
      preparing: orders.filter((o) => o.status === "preparing").length,
      delivering: orders.filter(
        (o) =>
          (o.status === "delivering" || o.status === "ready_pickup") &&
          o.fulfillment_type === "delivery"
      ).length,
      readyPickup: orders.filter(
        (o) =>
          (o.status === "ready_pickup" || o.status === "delivering") &&
          o.fulfillment_type === "pickup"
      ).length,
    }),
    [orders]
  );

  const minZonePrice = useMemo(() => {
    if (settings.delivery_zones?.length) {
      return Math.min(...settings.delivery_zones.map((z) => z.price));
    }
    return settings.delivery_fee;
  }, [settings.delivery_zones, settings.delivery_fee]);

  if (checkingSession) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#071426] px-4 text-[#F8FAFC]">
        <p className="text-sm font-semibold text-celeste-soft">Verificando sesión...</p>
      </main>
    );
  }

  if (!unlocked) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#071426] px-4 text-[#F8FAFC]">
        <form
          onSubmit={handleUnlock}
          className="w-full max-w-sm rounded-2xl border border-navy-border bg-[#0E213B] p-6 shadow-2xl"
        >
          <div className="flex items-center gap-3">
            <CampeonesEmblem className="h-11 w-11 shrink-0" />
            <div>
              <h1 className="text-lg font-extrabold text-[#F8FAFC]">Sistema de Gestión</h1>
              <p className="text-xs text-celeste-soft">Campeones Burger · Santo Tomé</p>
            </div>
          </div>

          <div className="mt-6 space-y-2">
            <label htmlFor="admin-pin-input" className="block text-xs font-bold text-celeste-soft">
              PIN de acceso empleado
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-celeste" />
              <input
                id="admin-pin-input"
                type="password"
                inputMode="numeric"
                autoComplete="off"
                value={pinInput}
                onChange={(e) => {
                  setPinInput(e.target.value);
                  setPinError(false);
                }}
                placeholder="Ingresá el PIN"
                className="w-full rounded-xl border border-navy-border bg-[#071426] py-2.5 pl-10 pr-3.5 font-mono text-base tracking-widest text-[#F8FAFC] focus:border-celeste focus:outline-none"
              />
            </div>
            {pinError && (
              <p className="text-xs font-semibold text-red-300">PIN incorrecto. Probá de nuevo.</p>
            )}
            {pinLocked && (
              <p className="text-xs font-semibold text-red-300">
                Demasiados intentos fallidos. Esperá unos minutos y volvé a probar.
              </p>
            )}
          </div>

          <button
            type="submit"
            className="mt-5 w-full rounded-xl bg-gold py-3 text-sm font-extrabold text-navy-deep transition hover:bg-gold-hover"
          >
            Entrar al panel
          </button>

          <Link
            href="/"
            className="mt-3 block text-center text-xs font-semibold text-celeste-soft hover:text-[#F8FAFC]"
          >
            Volver a la tienda del cliente
          </Link>
        </form>
        <button
          type="button"
          onClick={() => setReportDialog({ open: true })}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-celeste-soft underline-offset-2 hover:text-[#F8FAFC] hover:underline"
        >
          <LifeBuoy className="h-3.5 w-3.5" />
          ¿No podés entrar? Reportar un problema
        </button>
        <DeveloperCredit className="text-center" />
        <ReportProblemDialog
          open={reportDialog.open}
          onClose={() => setReportDialog({ open: false })}
          surface="panel"
          section="Pantalla de PIN"
        />
      </main>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#071426] text-[#F8FAFC]">
      {/* Barra superior operativa */}
      <header className="sticky top-0 z-30 border-b border-navy-border bg-[#0A192F]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1520px] flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <CampeonesEmblem className="h-9 w-9 shrink-0" />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-extrabold tracking-tight text-[#F8FAFC] sm:text-lg">
                  Campeones Burger · Gestión
                </h1>
                <span className="rounded-md border border-navy-border bg-[#0E213B] px-2 py-0.5 text-[11px] font-semibold text-celeste-soft">
                  {mode === "supabase" ? "En línea" : "Local"}
                </span>
              </div>
              <p className="text-xs text-celeste-soft tabular-nums">
                Envíos por zona desde {formatARS(minZonePrice)} · {settings.pickup_address}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleToggleStoreOpen}
              className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-extrabold transition ${
                storeOpen.open
                  ? "border-emerald-400/50 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25"
                  : "border-red-400/50 bg-red-500/15 text-red-200 hover:bg-red-500/25"
              }`}
            >
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  storeOpen.open ? "bg-emerald-400" : "bg-red-400"
                }`}
              />
              {storeOpen.open ? "Local Abierto" : "Local Cerrado"}
            </button>

            {settings.auto_schedule &&
              (storeOpen.source === "override" ? (
                <button
                  type="button"
                  onClick={handleBackToSchedule}
                  title="Volver a abrir y cerrar según el horario"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-500/10 px-3 py-2 text-xs font-bold text-amber-200 transition hover:bg-amber-500/20"
                >
                  <Clock className="h-3.5 w-3.5" />
                  Manual hasta {storeOpen.nextChangeAt ? formatTimeAR(storeOpen.nextChangeAt) : "…"} · Volver a automático
                </button>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-xl border border-celeste/35 bg-celeste/10 px-3 py-2 text-xs font-bold text-celeste">
                  <Clock className="h-3.5 w-3.5" />
                  Automático
                  {storeOpen.nextChangeAt
                    ? ` · ${storeOpen.open ? "cierra" : "abre"} ${formatTimeAR(storeOpen.nextChangeAt)}`
                    : ""}
                </span>
              ))}

            <WspModeMenu />

            <button
              type="button"
              onClick={() => setSoundEnabled((s) => !s)}
              aria-label={soundEnabled ? "Silenciar alertas" : "Activar sonido de alertas"}
              className="inline-flex items-center gap-1.5 rounded-xl border border-navy-border bg-[#0E213B] px-3 py-2 text-xs font-bold text-celeste-soft hover:border-celeste hover:text-[#F8FAFC]"
            >
              {soundEnabled ? (
                <Bell className="h-4 w-4 text-gold" />
              ) : (
                <BellOff className="h-4 w-4 text-celeste-soft" />
              )}
              <span className="hidden sm:inline">{soundEnabled ? "Sonido ON" : "Silencio"}</span>
            </button>

            <button
              type="button"
              onClick={() => setReportDialog({ open: true })}
              aria-label="Reportar un problema"
              title="Reportar un problema"
              className="inline-flex items-center gap-1.5 rounded-xl border border-navy-border bg-[#0E213B] p-2 text-xs font-bold text-celeste-soft hover:border-celeste hover:text-[#F8FAFC]"
            >
              <LifeBuoy className="h-4 w-4" />
              <span className="hidden md:inline">Reportar problema</span>
            </button>

            <button
              type="button"
              onClick={() => void handleLogout()}
              aria-label="Cerrar sesión"
              title="Cerrar sesión"
              className="inline-flex items-center justify-center rounded-xl border border-navy-border bg-[#0E213B] p-2 text-celeste-soft hover:border-celeste hover:text-[#F8FAFC]"
            >
              <LogOut className="h-4 w-4" />
            </button>

            <Link
              href="/"
              target="_blank"
              className="inline-flex items-center gap-1.5 rounded-xl border border-celeste/40 bg-celeste/15 px-3 py-2 text-xs font-extrabold text-[#F8FAFC] hover:bg-celeste/25"
            >
              <ExternalLink className="h-3.5 w-3.5 text-celeste" />
              <span>Abrir Tienda</span>
            </Link>
          </div>
        </div>

        {/* Navegación por secciones: Ganancias y Configuración alineadas a la derecha */}
        <div className="mx-auto max-w-[1520px] border-t border-navy-border/60 px-4">
          <nav
            aria-label="Secciones de gestión"
            className="flex w-full flex-wrap items-center gap-1"
          >
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => setActiveTab("orders")}
                className={`inline-flex items-center gap-2 border-b-2 px-3 py-2.5 text-xs font-bold transition tabular-nums ${
                  activeTab === "orders"
                    ? "border-gold text-[#F8FAFC]"
                    : "border-transparent text-celeste-soft hover:text-[#F8FAFC]"
                }`}
              >
                <ChefHat className="h-3.5 w-3.5" />
                Pedidos ({activeOrdersCount})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("menu")}
                className={`inline-flex items-center gap-2 border-b-2 px-3 py-2.5 text-xs font-bold transition ${
                  activeTab === "menu"
                    ? "border-gold text-[#F8FAFC]"
                    : "border-transparent text-celeste-soft hover:text-[#F8FAFC]"
                }`}
              >
                <UtensilsCrossed className="h-3.5 w-3.5" />
                Carta y Precios
              </button>
            </div>

            <div className="ml-auto flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => setActiveTab("earnings")}
                className={`inline-flex items-center gap-2 border-b-2 px-3 py-2.5 text-xs font-bold transition ${
                  activeTab === "earnings"
                    ? "border-gold text-[#F8FAFC]"
                    : "border-transparent text-celeste-soft hover:text-[#F8FAFC]"
                }`}
              >
                <TrendingUp className="h-3.5 w-3.5" />
                Ganancias
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("cancelled")}
                className={`inline-flex items-center gap-2 border-b-2 px-3 py-2.5 text-xs font-bold transition tabular-nums ${
                  activeTab === "cancelled"
                    ? "border-gold text-[#F8FAFC]"
                    : "border-transparent text-celeste-soft hover:text-[#F8FAFC]"
                }`}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Canceladas ({orders.filter((o) => o.status === "cancelled").length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("settings")}
                className={`inline-flex items-center gap-2 border-b-2 px-3 py-2.5 text-xs font-bold transition ${
                  activeTab === "settings"
                    ? "border-gold text-[#F8FAFC]"
                    : "border-transparent text-celeste-soft hover:text-[#F8FAFC]"
                }`}
              >
                <Settings className="h-3.5 w-3.5" />
                Configuración
              </button>
            </div>
          </nav>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-[1520px] flex-1 flex-col px-4 py-5">
        {activeTab === "orders" && (
          <div className="space-y-4">
            {/* Barra operativa de Pedidos (buscador + pedido mostrador) */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-celeste-soft" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar #CB, cliente, zona o calle..."
                  className="w-full rounded-xl border border-navy-border bg-[#0E213B] py-2 pl-9 pr-3 text-xs text-[#F8FAFC] placeholder:text-celeste-soft/60 focus:border-celeste focus:outline-none"
                />
              </div>

              <button
                type="button"
                onClick={() => setPosOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gold px-4 py-2 text-xs font-extrabold text-navy-deep transition hover:bg-gold-hover"
              >
                <Plus className="h-4 w-4" />
                Pedido mostrador
              </button>
            </div>

            <UndoBanner
              message={
                deletedOrderUndo
                  ? `Eliminaste la comanda #${deletedOrderUndo.code} (${deletedOrderUndo.customer_name}).`
                  : null
              }
              onUndo={() => void handleUndoDeleteOrder()}
              onDismiss={() => setDeletedOrderUndo(null)}
            />

            {/* Selector mobile de columna */}
            <div className="grid grid-cols-4 gap-1 rounded-xl border border-navy-border bg-[#0E213B] p-1 lg:hidden">
              <button
                type="button"
                onClick={() => setMobileColumn("pending_wsp")}
                className={`rounded-lg py-2 text-[11px] font-bold tabular-nums ${
                  mobileColumn === "pending_wsp"
                    ? "bg-amber-400 text-navy-deep"
                    : "text-celeste-soft"
                }`}
              >
                Pend. ({pendingOrders.length})
              </button>
              <button
                type="button"
                onClick={() => setMobileColumn("preparing")}
                className={`rounded-lg py-2 text-[11px] font-bold tabular-nums ${
                  mobileColumn === "preparing"
                    ? "bg-celeste text-navy-deep"
                    : "text-celeste-soft"
                }`}
              >
                Cocina ({preparingOrders.length})
              </button>
              <button
                type="button"
                onClick={() => setMobileColumn("delivering")}
                className={`rounded-lg py-2 text-[11px] font-bold tabular-nums ${
                  mobileColumn === "delivering"
                    ? "bg-sky-300 text-navy-deep"
                    : "text-celeste-soft"
                }`}
              >
                Reparto ({deliveringOrders.length})
              </button>
              <button
                type="button"
                onClick={() => setMobileColumn("completed")}
                className={`rounded-lg py-2 text-[11px] font-bold tabular-nums ${
                  mobileColumn === "completed"
                    ? "bg-emerald-400 text-navy-deep"
                    : "text-celeste-soft"
                }`}
              >
                Entreg. ({readyPickupOrders.length + completedOrders.length})
              </button>
            </div>

            {/* Tablero 4 columnas */}
            <div className="grid gap-3.5 lg:grid-cols-4">
              {/* Columna 1: Pendiente WSP/MOSTRADOR (FIFO #1..#N) */}
              <section
                className={`rounded-lg border border-navy-border bg-[#071426] p-3 ${
                  mobileColumn !== "pending_wsp" ? "hidden lg:block" : ""
                }`}
              >
                <div className="mb-3 flex items-center justify-between gap-2 border-b border-navy-border pb-2">
                  <h2 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#F8FAFC]">
                    <span className="h-2 w-2 rounded-full bg-amber-400" />
                    Pendiente WSP/MOSTRADOR
                  </h2>
                  <div className="flex items-center gap-1.5">
                    <ExpandAllToggle ids={pendingOrders.map((o) => o.id)} />
                    <span className="text-xs font-bold text-celeste-soft tabular-nums">
                      {pendingOrders.length}
                    </span>
                  </div>
                </div>

                <div className="space-y-2.5 lg:max-h-[65vh] lg:overflow-y-auto lg:pr-1">
                  {pendingOrders.length === 0 ? (
                    <EmptyColumn text="Sin pedidos pendientes." />
                  ) : (
                    pendingOrders.map((order) => (
                      <OrderCard
                        key={order.id}
                        order={order}
                        transferAlias={settings.transfer_alias}
                        queuePosition={pendingQueueMap.get(order.id)}
                        busy={busyOrderCode === order.code}
                        onToggleWsp={() =>
                          handleToggleWspConfirmed(order.code, !order.wsp_confirmed)
                        }
                        onConfirmSale={() => handleConfirmSaleAndSendLink(order)}
                        zones={settings.delivery_zones}
                        onSetShipping={(shipping) => void handleSetShipping(order.code, shipping)}
                        onAdvance={() => handleOrderStatus(order.code, "preparing")}
                        advanceLabel="Confirmar a cocina"
                        advanceDisabledReason={
                          order.wsp_confirmed ? undefined : "Primero confirmá la venta con el cliente"
                        }
                        onEdit={() => setEditingOrder(order)}
                        onReport={() => setReportDialog({ open: true, orderCode: order.code })}
                        onDelete={() => setDeletingOrder(order)}
                        onPrint={() => setTicketOrder(order)}
                      />
                    ))
                  )}
                </div>
              </section>

              {/* Columna 2: En preparación */}
              <section
                className={`rounded-lg border border-navy-border bg-[#071426] p-3 ${
                  mobileColumn !== "preparing" ? "hidden lg:block" : ""
                }`}
              >
                <div className="mb-3 flex items-center justify-between gap-2 border-b border-navy-border pb-2">
                  <h2 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#F8FAFC]">
                    <span className="h-2 w-2 rounded-full bg-celeste" />
                    En preparación
                  </h2>
                  <div className="flex items-center gap-1.5">
                    <ExpandAllToggle ids={preparingOrders.map((o) => o.id)} />
                    {preparingPatties > 0 && (
                      <span className="rounded border border-celeste/40 bg-celeste/15 px-2 py-0.5 text-[11px] font-extrabold text-celeste tabular-nums">
                        {preparingPatties} med. en plancha
                      </span>
                    )}
                    <span className="text-xs font-bold text-celeste-soft tabular-nums">
                      {preparingOrders.length}
                    </span>
                  </div>
                </div>

                <div className="space-y-2.5 lg:max-h-[65vh] lg:overflow-y-auto lg:pr-1">
                  {preparingOrders.length === 0 ? (
                    <EmptyColumn text="La plancha está libre." />
                  ) : (
                    preparingOrders.map((order) => (
                      <OrderCard
                        key={order.id}
                        order={order}
                        transferAlias={settings.transfer_alias}
                        busy={busyOrderCode === order.code}
                        onRevert={() => handleOrderStatus(order.code, "pending_wsp")}
                        revertLabel="Volver a Pendiente WSP/MOSTRADOR"
                        onAdvance={() =>
                          handleOrderStatus(
                            order.code,
                            order.fulfillment_type === "delivery" ? "delivering" : "ready_pickup"
                          )
                        }
                        advanceLabel={
                          order.fulfillment_type === "delivery"
                            ? "Enviar a reparto"
                            : "Por entregar"
                        }
                        onQuickAdvance={
                          order.fulfillment_type === "pickup"
                            ? () => handleOrderStatus(order.code, "completed")
                            : undefined
                        }
                        quickAdvanceLabel={
                          order.fulfillment_type === "pickup" ? "Ya entregado" : undefined
                        }
                        onEdit={() => setEditingOrder(order)}
                        onReport={() => setReportDialog({ open: true, orderCode: order.code })}
                        onDelete={() => setDeletingOrder(order)}
                        onPrint={() => setTicketOrder(order)}
                      />
                    ))
                  )}
                </div>
              </section>

              {/* Columna 3: En reparto (exclusiva Delivery) */}
              <section
                className={`rounded-lg border border-navy-border bg-[#071426] p-3 ${
                  mobileColumn !== "delivering" ? "hidden lg:block" : ""
                }`}
              >
                <div className="mb-3 flex items-center justify-between border-b border-navy-border pb-2">
                  <h2 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#F8FAFC]">
                    <span className="h-2 w-2 rounded-full bg-sky-300" />
                    En reparto
                  </h2>
                  <div className="flex items-center gap-1.5">
                    <ExpandAllToggle ids={deliveringOrders.map((o) => o.id)} />
                    <span className="text-xs font-bold text-celeste-soft tabular-nums">
                      {deliveringOrders.length}
                    </span>
                  </div>
                </div>

                <div className="space-y-2.5 lg:max-h-[65vh] lg:overflow-y-auto lg:pr-1">
                  {deliveringOrders.length === 0 ? (
                    <EmptyColumn text="Sin deliveries en viaje." />
                  ) : (
                    deliveringOrders.map((order) => (
                      <OrderCard
                        key={order.id}
                        order={order}
                        transferAlias={settings.transfer_alias}
                        busy={busyOrderCode === order.code}
                        onRevert={() => handleOrderStatus(order.code, "preparing")}
                        revertLabel="Volver a En preparación"
                        onAdvance={() => handleOrderStatus(order.code, "completed")}
                        advanceLabel="Marcar Entregado"
                        onEdit={() => setEditingOrder(order)}
                        onReport={() => setReportDialog({ open: true, orderCode: order.code })}
                        onDelete={() => setDeletingOrder(order)}
                        onPrint={() => setTicketOrder(order)}
                      />
                    ))
                  )}
                </div>
              </section>

              {/* Columna 4: Por entregar en local + Entregado */}
              <section
                className={`rounded-lg border border-navy-border bg-[#071426] p-3 ${
                  mobileColumn !== "completed" ? "hidden lg:block" : ""
                }`}
              >
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-navy-border pb-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#F8FAFC]">
                      <span className="h-2 w-2 rounded-full bg-emerald-400" />
                      Entregado
                    </h2>
                    <span className="text-xs font-bold text-celeste-soft tabular-nums">
                      {completedOrders.length}
                    </span>
                    <ExpandAllToggle ids={[...readyPickupOrders, ...completedOrders].map((o) => o.id)} />
                    {readyPickupOrders.length > 0 && (
                      <span className="rounded border border-amber-400/45 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-200 tabular-nums">
                        {readyPickupOrders.length} por entregar
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={unclosedDeliveredOrders.length === 0}
                    onClick={() => setCloseCashOpen(true)}
                    title="Cerrar caja con los pedidos entregados acumulados"
                    className="inline-flex items-center gap-1.5 rounded-md bg-gold px-2.5 py-1 text-[11px] font-extrabold text-navy-deep transition hover:bg-gold-hover disabled:cursor-not-allowed disabled:opacity-45 tabular-nums"
                  >
                    <Wallet className="h-3.5 w-3.5" />
                    Cerrar caja · {formatARS(unclosedTotal)}
                  </button>
                </div>

                <div className="space-y-3 lg:max-h-[65vh] lg:overflow-y-auto lg:pr-1">
                  {readyPickupOrders.length > 0 && (
                    <div className="space-y-2 rounded-lg border-[3px] border-amber-400/45 bg-amber-500/10 p-2.5">
                      <div className="flex items-center justify-between gap-2 border-b border-amber-400/25 pb-1.5">
                        <span className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-amber-200">
                          <Store className="h-3.5 w-3.5 text-amber-300" />
                          Por entregar en local
                        </span>
                        <span className="rounded bg-amber-400 px-1.5 py-0.5 font-mono text-[11px] font-extrabold text-navy-deep tabular-nums">
                          {readyPickupOrders.length}
                        </span>
                      </div>

                      <div className="space-y-2.5">
                        {readyPickupOrders.map((order) => (
                          <OrderCard
                            key={order.id}
                            order={order}
                            transferAlias={settings.transfer_alias}
                            busy={busyOrderCode === order.code}
                            onRevert={() => handleOrderStatus(order.code, "preparing")}
                            revertLabel="Volver a En preparación"
                            onAdvance={() => handleOrderStatus(order.code, "completed")}
                            advanceLabel="Marcar Entregado"
                            onEdit={() => setEditingOrder(order)}
                            onReport={() => setReportDialog({ open: true, orderCode: order.code })}
                            onDelete={() => setDeletingOrder(order)}
                            onPrint={() => setTicketOrder(order)}
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  {readyPickupOrders.length > 0 && (
                    <div className="flex items-center justify-between border-t border-navy-border pt-2">
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-300">
                        Entregados
                      </span>
                      <span className="text-[11px] font-bold text-celeste-soft tabular-nums">
                        {completedOrders.length}
                      </span>
                    </div>
                  )}

                  {completedOrders.length === 0 ? (
                    <EmptyColumn
                      text={
                        readyPickupOrders.length > 0
                          ? "Todavía no hay pedidos entregados para cerrar caja."
                          : "Sin pedidos entregados pendientes de cierre."
                      }
                    />
                  ) : (
                    <div className="space-y-2.5">
                      {completedOrders.map((order) => (
                        <OrderCard
                          key={order.id}
                          order={order}
                          transferAlias={settings.transfer_alias}
                          busy={busyOrderCode === order.code}
                          onRevert={() =>
                            handleOrderStatus(
                              order.code,
                              order.fulfillment_type === "pickup" ? "ready_pickup" : "delivering"
                            )
                          }
                          revertLabel={
                            order.fulfillment_type === "pickup"
                              ? "Volver a Por entregar en local"
                              : "Volver a En reparto"
                          }
                          onEdit={() => setEditingOrder(order)}
                          onReport={() => setReportDialog({ open: true, orderCode: order.code })}
                          onDelete={() => setDeletingOrder(order)}
                          onPrint={() => setTicketOrder(order)}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </section>
            </div>
          </div>
        )}

        {activeTab === "menu" && (
          <MenuEditor
            products={products}
            categories={categories}
            onSaved={() => void refresh()}
            onUnauthorized={handleUnauthorized}
          />
        )}

        {activeTab === "earnings" && (
          <EarningsPanel
            orders={orders}
            products={products}
            closures={cash_closures}
            onRequestCloseCash={() => setCloseCashOpen(true)}
            onPrintOrder={(ord) => setTicketOrder(ord)}
          />
        )}

        {activeTab === "cancelled" && (
          <CancelledOrdersPanel
            orders={orders}
            onChanged={() => void refresh()}
            onUnauthorized={handleUnauthorized}
          />
        )}

        {activeTab === "settings" && (
          <div className="mx-auto max-w-2xl space-y-5">
            <SectionIndex
              ariaLabel="Secciones de configuración"
              items={[
                { id: "cfg-reportes", label: "Reportes de problemas" },
                { id: "cfg-zonas", label: "Zonas y valores de envío" },
                { id: "cfg-local", label: "Configuración del local" },
                { id: "cfg-categorias", label: "Categorías de la carta" },
              ]}
            />
            <div id="cfg-reportes">
              <ErrorReportsPanel onUnauthorized={handleUnauthorized} />
            </div>
            {/* Gestor editable de Zonas y Valores de Envío */}
            <section id="cfg-zonas" className="rounded-2xl border border-navy-border bg-[#0E213B] p-5">
              <div className="flex items-center justify-between gap-2 border-b border-navy-border pb-3">
                <div className="flex items-center gap-2">
                  <Truck className="h-5 w-5 text-celeste" />
                  <div>
                    <h2 className="text-lg font-extrabold text-[#F8FAFC]">
                      Zonas y tarifas de envío
                    </h2>
                    <p className="text-xs text-celeste-soft">
                      Aparecen en el checkout del cliente y en la carga rápida del gestor.
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-4 space-y-3">
                <UndoBanner
                  message={
                    deletedZoneUndo
                      ? `Quitaste la zona "${deletedZoneUndo.zone.name}".`
                      : null
                  }
                  onUndo={handleUndoDeleteZone}
                  onDismiss={() => setDeletedZoneUndo(null)}
                />

                <div className="space-y-2">
                  {zonesDraft.map((zone, index) => (
                    <div
                      key={zone.id}
                      className="grid items-center gap-2 rounded-xl border border-navy-border bg-[#071426] p-2.5 sm:grid-cols-[auto,1fr,130px,auto]"
                    >
                      <div className="flex items-center gap-1 sm:flex-col">
                        <button
                          type="button"
                          disabled={index === 0}
                          onClick={() => handleMoveZone(index, -1)}
                          aria-label={`Subir ${zone.name}`}
                          className="flex h-6 w-6 items-center justify-center rounded border border-navy-border bg-[#0E213B] text-celeste-soft hover:border-celeste hover:text-[#F8FAFC] disabled:opacity-30"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={index === zonesDraft.length - 1}
                          onClick={() => handleMoveZone(index, 1)}
                          aria-label={`Bajar ${zone.name}`}
                          className="flex h-6 w-6 items-center justify-center rounded border border-navy-border bg-[#0E213B] text-celeste-soft hover:border-celeste hover:text-[#F8FAFC] disabled:opacity-30"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <input
                        type="text"
                        aria-label={`Nombre de zona ${index + 1}`}
                        value={zone.name}
                        onChange={(e) => handleUpdateZoneField(index, "name", e.target.value)}
                        placeholder="Nombre de la zona"
                        className="w-full rounded-lg border border-navy-border bg-[#0E213B] px-3 py-2 text-xs font-bold text-[#F8FAFC] focus:border-celeste focus:outline-none"
                      />

                      <input
                        type="number"
                        aria-label={`Precio de zona ${zone.name}`}
                        min={0}
                        step="any"
                        value={zone.priceInput}
                        onChange={(e) =>
                          handleUpdateZoneField(index, "priceInput", e.target.value)
                        }
                        placeholder="0"
                        className="w-full rounded-lg border border-navy-border bg-[#0E213B] px-3 py-2 font-mono text-xs font-extrabold text-gold focus:border-celeste focus:outline-none tabular-nums"
                      />

                      <button
                        type="button"
                        disabled={zonesDraft.length <= 1}
                        onClick={() => handleRemoveZone(index)}
                        aria-label={`Eliminar zona ${zone.name}`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-navy-border bg-[#0E213B] text-celeste-soft transition hover:border-red-400/60 hover:text-red-300 disabled:opacity-30"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                {/* Agregar nueva zona */}
                <div className="grid gap-2 border-t border-navy-border pt-3 sm:grid-cols-[1fr,130px,auto]">
                  <input
                    type="text"
                    maxLength={60}
                    value={newZoneName}
                    onChange={(e) => setNewZoneName(e.target.value)}
                    placeholder="Nueva zona (ej: Santa Fe Sur)"
                    className="rounded-xl border border-navy-border bg-[#071426] px-3 py-2 text-xs text-[#F8FAFC] placeholder:text-celeste-soft/50 focus:border-celeste focus:outline-none"
                  />
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={newZonePrice}
                    onChange={(e) => setNewZonePrice(e.target.value)}
                    placeholder="Precio ARS"
                    className="rounded-xl border border-navy-border bg-[#071426] px-3 py-2 font-mono text-xs font-bold text-gold placeholder:text-celeste-soft/50 focus:border-celeste focus:outline-none tabular-nums"
                  />
                  <button
                    type="button"
                    disabled={!newZoneName.trim() || zonesBusy}
                    onClick={handleAddZone}
                    className="inline-flex items-center justify-center gap-1 rounded-xl border border-celeste/40 bg-navy-elevated px-3.5 py-2 text-xs font-extrabold text-[#F8FAFC] hover:bg-gold hover:text-navy-deep hover:border-gold disabled:opacity-45"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Agregar zona
                  </button>
                </div>

                {zonesError && (
                  <p className="rounded-xl border border-red-400/50 bg-red-950/60 p-3 text-xs font-semibold text-red-100">
                    {zonesError}
                  </p>
                )}

                <div className="flex items-center gap-3 pt-1">
                  <button
                    type="button"
                    disabled={zonesBusy}
                    onClick={() => void persistZonesList(zonesDraft)}
                    className="rounded-xl bg-gold px-4 py-2.5 text-xs font-extrabold text-navy-deep hover:bg-gold-hover disabled:opacity-50"
                  >
                    {zonesBusy ? "Guardando zonas..." : "Guardar zonas de envío"}
                  </button>
                  {zonesSaved && (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-300">
                      <Check className="h-4 w-4" />
                      Zonas actualizadas
                    </span>
                  )}
                </div>
              </div>
            </section>

            {/* Configuración general del local */}
            <section id="cfg-local" className="rounded-2xl border border-navy-border bg-[#0E213B] p-5">
              <div className="flex items-center gap-2 border-b border-navy-border pb-3">
                <SlidersHorizontal className="h-5 w-5 text-celeste" />
                <h2 className="text-lg font-extrabold text-[#F8FAFC]">
                  Configuración del local
                </h2>
              </div>

              <form onSubmit={handleSaveSettings} className="mt-4 space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="cfg-burgers-title"
                      className="mb-1 block text-xs font-bold text-celeste-soft"
                    >
                      Título de sección Hamburguesas en tienda
                    </label>
                    <input
                      id="cfg-burgers-title"
                      type="text"
                      maxLength={60}
                      value={burgersTitleInput}
                      onChange={(e) => {
                        settingsDirtyRef.current = true;
                        setBurgersTitleInput(e.target.value);
                      }}
                      placeholder="Ej: Hamburguesas"
                      className="w-full rounded-xl border border-navy-border bg-[#071426] px-3.5 py-2.5 text-sm text-[#F8FAFC] focus:border-celeste focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="cfg-wsp"
                      className="mb-1 block text-xs font-bold text-celeste-soft"
                    >
                      Número WhatsApp receptor (sin +)
                    </label>
                    <input
                      id="cfg-wsp"
                      type="text"
                      value={whatsappInput}
                      onChange={(e) => {
                        settingsDirtyRef.current = true;
                        setWhatsappInput(e.target.value);
                      }}
                      className="w-full rounded-xl border border-navy-border bg-[#071426] px-3.5 py-2.5 font-mono text-sm text-[#F8FAFC] focus:border-celeste focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="cfg-alias"
                      className="mb-1 block text-xs font-bold text-celeste-soft"
                    >
                      Alias de Transferencia
                    </label>
                    <input
                      id="cfg-alias"
                      type="text"
                      value={aliasInput}
                      onChange={(e) => {
                        settingsDirtyRef.current = true;
                        setAliasInput(e.target.value);
                      }}
                      className="w-full rounded-xl border border-navy-border bg-[#071426] px-3.5 py-2.5 font-mono text-sm text-[#F8FAFC] focus:border-celeste focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="cfg-pickup"
                    className="mb-1 block text-xs font-bold text-celeste-soft"
                  >
                    Dirección del local (cabecera de tienda y retiro)
                  </label>
                  <input
                    id="cfg-pickup"
                    type="text"
                    value={pickupInput}
                    onChange={(e) => {
                      settingsDirtyRef.current = true;
                      setPickupInput(e.target.value);
                    }}
                    className="w-full rounded-xl border border-navy-border bg-[#071426] px-3.5 py-2.5 text-sm text-[#F8FAFC] focus:border-celeste focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="cfg-schedule"
                    className="mb-1 block text-xs font-bold text-celeste-soft"
                  >
                    Horarios de atención (mostrados al pie de la tienda)
                  </label>
                  <input
                    id="cfg-schedule"
                    type="text"
                    value={scheduleInput}
                    onChange={(e) => {
                      settingsDirtyRef.current = true;
                      setScheduleInput(e.target.value);
                    }}
                    placeholder="Ej: Miércoles a Domingos · 20:30 a 23:30 hs"
                    className="w-full rounded-xl border border-navy-border bg-[#071426] px-3.5 py-2.5 text-sm text-[#F8FAFC] focus:border-celeste focus:outline-none"
                  />
                </div>

                <div className="rounded-xl border border-navy-border bg-[#071426] p-3.5">
                  <label className="flex cursor-pointer items-start gap-3">
                    <input
                      type="checkbox"
                      checked={autoScheduleInput}
                      onChange={(e) => {
                        settingsDirtyRef.current = true;
                        setAutoScheduleInput(e.target.checked);
                      }}
                      className="mt-0.5 h-4 w-4 accent-emerald-400"
                    />
                    <span>
                      <span className="block text-sm font-extrabold text-[#F8FAFC]">
                        Abrir y cerrar el local automáticamente
                      </span>
                      <span className="block text-xs text-celeste-soft">
                        La tienda se abre y se cierra sola según estos horarios (hora de Argentina). El
                        botón &quot;Local Abierto/Cerrado&quot; del panel la pisa hasta el próximo cambio de horario.
                      </span>
                    </span>
                  </label>

                  <div className={`mt-3 space-y-1.5 ${autoScheduleInput ? "" : "opacity-50"}`}>
                    {[1, 2, 3, 4, 5, 6, 0].map((dow) => {
                      const day = weeklyInput[dow];
                      const update = (patch: Partial<typeof day>) => {
                        settingsDirtyRef.current = true;
                        setWeeklyInput((prev) =>
                          prev.map((d, i) => (i === dow ? { ...d, ...patch } : d))
                        );
                      };
                      return (
                        <div key={dow} className="flex flex-wrap items-center gap-2 text-xs">
                          <label className="flex w-28 cursor-pointer items-center gap-2 font-bold text-[#F8FAFC]">
                            <input
                              type="checkbox"
                              checked={day.enabled}
                              onChange={(e) => update({ enabled: e.target.checked })}
                              className="h-4 w-4 accent-emerald-400"
                            />
                            {DAY_NAMES[dow]}
                          </label>
                          {day.enabled ? (
                            <>
                              <input
                                type="time"
                                aria-label={`${DAY_NAMES[dow]} apertura`}
                                value={day.open}
                                onChange={(e) => update({ open: e.target.value })}
                                className="rounded-lg border border-navy-border bg-[#0E213B] px-2 py-1 font-mono text-[#F8FAFC] focus:border-celeste focus:outline-none"
                              />
                              <span className="text-celeste-soft">a</span>
                              <input
                                type="time"
                                aria-label={`${DAY_NAMES[dow]} cierre`}
                                value={day.close}
                                onChange={(e) => update({ close: e.target.value })}
                                className="rounded-lg border border-navy-border bg-[#0E213B] px-2 py-1 font-mono text-[#F8FAFC] focus:border-celeste focus:outline-none"
                              />
                              {day.close <= day.open && (
                                <span className="text-[11px] text-celeste-soft">(cierra al día siguiente)</span>
                              )}
                            </>
                          ) : (
                            <span className="text-celeste-soft">Cerrado</span>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      settingsDirtyRef.current = true;
                      setScheduleInput(suggestScheduleLabel(weeklyInput));
                    }}
                    className="mt-3 text-xs font-bold text-celeste underline underline-offset-2 hover:text-[#F8FAFC]"
                  >
                    Usar estos horarios como texto de la tienda
                  </button>
                </div>

                <div>
                  <label
                    htmlFor="cfg-closed-msg"
                    className="mb-1 block text-xs font-bold text-celeste-soft"
                  >
                    Mensaje mostrado en la tienda cuando el local está cerrado
                  </label>
                  <textarea
                    id="cfg-closed-msg"
                    rows={2}
                    value={closedMessageInput}
                    onChange={(e) => {
                      settingsDirtyRef.current = true;
                      setClosedMessageInput(e.target.value);
                    }}
                    placeholder="Ej: Abrimos Miércoles a Domingos de 20:30 a 23:30 hs. ¡Te esperamos!"
                    className="w-full resize-none rounded-xl border border-navy-border bg-[#071426] px-3.5 py-2.5 text-sm text-[#F8FAFC] focus:border-celeste focus:outline-none"
                  />
                </div>

                <div className="max-w-sm">
                  <label
                    htmlFor="cfg-pin"
                    className="mb-1 block text-xs font-bold text-celeste-soft"
                  >
                    Cambiar PIN de acceso /admin (mín. 4 dígitos)
                  </label>
                  <input
                    id="cfg-pin"
                    type="password"
                    autoComplete="new-password"
                    value={pinConfigInput}
                    onChange={(e) => {
                      settingsDirtyRef.current = true;
                      setPinConfigInput(e.target.value);
                    }}
                    placeholder="Dejar vacío para mantener el actual (mínimo 6 caracteres)"
                    className="w-full rounded-xl border border-navy-border bg-[#071426] px-3.5 py-2.5 font-mono text-sm text-[#F8FAFC] placeholder:text-celeste-soft/50 focus:border-celeste focus:outline-none"
                  />
                  {pinConfigInput.trim().length > 0 && (
                    <div className="mt-3">
                      <label
                        htmlFor="cfg-security-pin"
                        className="mb-1 block text-xs font-bold text-celeste-soft"
                      >
                        PIN de seguridad (para autorizar el cambio)
                      </label>
                      <input
                        id="cfg-security-pin"
                        type="password"
                        autoComplete="off"
                        value={securityPinInput}
                        onChange={(e) => setSecurityPinInput(e.target.value)}
                        placeholder="PIN de seguridad del dueño"
                        className="w-full rounded-xl border border-navy-border bg-[#071426] px-3.5 py-2.5 font-mono text-sm text-[#F8FAFC] placeholder:text-celeste-soft/50 focus:border-celeste focus:outline-none"
                      />
                    </div>
                  )}
                </div>

                {settingsError && (
                  <p className="rounded-xl border border-red-400/50 bg-red-950/60 p-3 text-xs font-semibold text-red-100">
                    {settingsError}
                  </p>
                )}

                <div className="flex items-center gap-3 pt-2">
                  <button
                    type="submit"
                    className="rounded-xl bg-gold px-5 py-2.5 text-sm font-extrabold text-navy-deep hover:bg-gold-hover"
                  >
                    Guardar cambios
                  </button>
                  {settingsSaved && (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-300">
                      <Check className="h-4 w-4" />
                      Guardado en vivo
                    </span>
                  )}
                </div>
              </form>
            </section>

            {/* Gestor de Categorías con Deshacer */}
            <section id="cfg-categorias" className="rounded-2xl border border-navy-border bg-[#0E213B] p-5">
              <div className="flex items-center gap-2 border-b border-navy-border pb-3">
                <FolderPlus className="h-5 w-5 text-celeste" />
                <div>
                  <h2 className="text-lg font-extrabold text-[#F8FAFC]">
                    Categorías de la carta
                  </h2>
                  <p className="text-xs text-celeste-soft">
                    Ordená las secciones con las flechas. Al quitar una categoría sus platos se conservan.
                  </p>
                </div>
              </div>

              <div className="mt-4 space-y-2.5">
                <UndoBanner
                  message={
                    deletedCatUndo
                      ? `Quitaste la categoría "${deletedCatUndo.name}".`
                      : null
                  }
                  onUndo={() => void handleUndoDeleteCategory()}
                  onDismiss={() => setDeletedCatUndo(null)}
                />

                {categories.map((cat, index) => {
                  const dishCount = products.filter((p) => p.category === cat.id).length;
                  const confirming = confirmDeleteCatId === cat.id;

                  return (
                    <div
                      key={cat.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-navy-border bg-[#071426] px-3.5 py-2.5"
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="flex flex-col gap-1">
                          <button
                            type="button"
                            disabled={catBusy || index === 0}
                            onClick={() => void handleMoveCategory(index, -1)}
                            aria-label={`Subir ${cat.name}`}
                            title="Subir posición"
                            className="flex h-6 w-6 items-center justify-center rounded border border-navy-border bg-[#0E213B] text-celeste-soft hover:border-celeste hover:text-[#F8FAFC] disabled:opacity-35"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={catBusy || index === categories.length - 1}
                            onClick={() => void handleMoveCategory(index, 1)}
                            aria-label={`Bajar ${cat.name}`}
                            title="Bajar posición"
                            className="flex h-6 w-6 items-center justify-center rounded border border-navy-border bg-[#0E213B] text-celeste-soft hover:border-celeste hover:text-[#F8FAFC] disabled:opacity-35"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-extrabold text-[#F8FAFC]">
                              {cat.name}
                            </span>
                            {cat.is_system ? (
                              <span className="rounded-md border border-celeste/40 bg-celeste/15 px-2 py-0.5 text-[10px] font-bold uppercase text-celeste">
                                Fija
                              </span>
                            ) : null}
                            <span className="rounded-md border border-navy-border bg-[#0E213B] px-2 py-0.5 text-[11px] font-semibold text-celeste-soft">
                              {cat.pricing_mode === "single" ? "Precio único" : "Simple a Cuádruple"}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] text-celeste-soft tabular-nums">
                            {dishCount} {dishCount === 1 ? "plato cargado" : "platos cargados"}
                          </p>
                        </div>
                      </div>

                      {!cat.is_system && (
                        <div className="flex items-center gap-1.5">
                          {confirming ? (
                            <>
                              <button
                                type="button"
                                disabled={catBusy}
                                onClick={() => void handleDeleteCategory(cat.id)}
                                className="rounded-lg border border-red-400/60 bg-red-500/20 px-2.5 py-1.5 text-[11px] font-extrabold text-red-100 hover:bg-red-500/30 disabled:opacity-50"
                              >
                                Quitar categoría (conserva platos)
                              </button>
                              <button
                                type="button"
                                disabled={catBusy}
                                onClick={() => setConfirmDeleteCatId(null)}
                                className="rounded-lg border border-navy-border bg-[#0E213B] px-2.5 py-1.5 text-[11px] font-bold text-celeste-soft hover:text-[#F8FAFC]"
                              >
                                Cancelar
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteCatId(cat.id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-navy-border bg-[#0E213B] px-2.5 py-1.5 text-xs font-bold text-celeste-soft transition hover:border-red-400/60 hover:text-red-200"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Eliminar
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <form
                onSubmit={handleCreateCategory}
                className="mt-4 space-y-3 border-t border-navy-border pt-4"
              >
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="new-cat-name"
                      className="mb-1 block text-xs font-bold text-celeste-soft"
                    >
                      Nombre nueva categoría
                    </label>
                    <input
                      id="new-cat-name"
                      type="text"
                      maxLength={40}
                      value={newCatName}
                      onChange={(e) => setNewCatName(e.target.value)}
                      placeholder="Ej: Bebidas o Sánguches de Milanesa"
                      className="w-full rounded-xl border border-navy-border bg-[#071426] px-3 py-2 text-sm text-[#F8FAFC] placeholder:text-celeste-soft/50 focus:border-celeste focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="new-cat-mode"
                      className="mb-1 block text-xs font-bold text-celeste-soft"
                    >
                      Formato de precios
                    </label>
                    <select
                      id="new-cat-mode"
                      value={newCatMode}
                      onChange={(e) => setNewCatMode(e.target.value as CategoryPricingMode)}
                      className="w-full rounded-xl border border-navy-border bg-[#071426] px-3 py-2 text-sm text-[#F8FAFC] focus:border-celeste focus:outline-none"
                    >
                      <option value="single">Precio único (Bebidas, Sánguches, Papas)</option>
                      <option value="burgers">Por medallones: Simple a Cuádruple</option>
                    </select>
                  </div>
                </div>

                {catError && (
                  <p className="rounded-xl border border-red-400/50 bg-red-950/60 p-3 text-xs font-semibold text-red-100">
                    {catError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={catBusy || !newCatName.trim()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-navy-elevated px-4 py-2.5 text-xs font-extrabold text-[#F8FAFC] ring-1 ring-celeste/40 transition hover:bg-gold hover:text-navy-deep hover:ring-gold disabled:opacity-50"
                >
                  <Plus className="h-4 w-4" />
                  {catBusy ? "Guardando..." : "Crear categoría"}
                </button>
              </form>
            </section>
          </div>
        )}

        <footer className="mt-auto pt-10">
          <div className="border-t border-navy-border pt-4 text-center">
            <DeveloperCredit />
          </div>
        </footer>
      </main>

      <ThermalTicketDialog order={ticketOrder} onClose={() => setTicketOrder(null)} />

      <WspFeedbackToast />

      <ReportProblemDialog
        open={reportDialog.open}
        onClose={() => setReportDialog({ open: false })}
        surface="panel"
        section={
          { orders: "Pedidos", menu: "Carta y Precios", earnings: "Ganancias", cancelled: "Canceladas", settings: "Configuración" }[
            activeTab
          ]
        }
        defaultOrderCode={reportDialog.orderCode}
      />

      <PosOrderDialog
        open={posOpen}
        onClose={() => setPosOpen(false)}
        products={products}
        categories={categories}
        settings={settings}
        onOrderCreated={() => void refresh()}
        onUnauthorized={handleUnauthorized}
      />

      <EditOrderDialog
        order={editingOrder}
        products={products}
        categories={categories}
        settings={settings}
        onClose={() => setEditingOrder(null)}
        onSaved={() => void refresh()}
        onUnauthorized={handleUnauthorized}
      />

      <ConfirmDeleteOrderDialog
        order={deletingOrder}
        onClose={() => setDeletingOrder(null)}
        onDeleted={(deletedSnapshot) => {
          setDeletingOrder(null);
          setDeletedOrderUndo(deletedSnapshot);
          void refresh();
        }}
        onUnauthorized={handleUnauthorized}
      />

      <CloseCashDialog
        open={closeCashOpen}
        orders={unclosedDeliveredOrders}
        inFlight={inFlightForClosure}
        products={products}
        onClose={() => setCloseCashOpen(false)}
        onClosed={() => {
          setCloseCashOpen(false);
          setActiveTab("earnings");
          void refresh();
        }}
        onUnauthorized={handleUnauthorized}
      />
    </div>
  );
}

function EmptyColumn({ text }: { text: string }) {
  return (
    <div className="rounded-xl border border-dashed border-navy-border bg-[#071426]/60 p-5 text-center text-xs leading-relaxed text-celeste-soft">
      {text}
    </div>
  );
}

/** "Expandir todas / Contraer todas" en el título de cada columna del tablero. */
function ExpandAllToggle({ ids }: { ids: string[] }) {
  const expandedCards = useExpandedCards();
  if (ids.length === 0) return null;
  const allExpanded = ids.every((id) => expandedCards.has(id));
  return (
    <button
      type="button"
      onClick={() => setCardsExpanded(ids, !allExpanded)}
      title={allExpanded ? "Contraer todas las tarjetas" : "Expandir todas las tarjetas"}
      aria-label={allExpanded ? "Contraer todas las tarjetas de la columna" : "Expandir todas las tarjetas de la columna"}
      className="inline-flex items-center gap-1 rounded-md border border-navy-border px-1.5 py-0.5 text-[10px] font-bold text-celeste-soft transition hover:border-celeste hover:text-[#F8FAFC]"
    >
      {allExpanded ? <ChevronsDownUp className="h-3 w-3" /> : <ChevronsUpDown className="h-3 w-3" />}
      {allExpanded ? "Contraer" : "Expandir"}
    </button>
  );
}

function OrderCard({
  order,
  transferAlias,
  queuePosition,
  busy,
  onToggleWsp,
  onConfirmSale,
  zones,
  onSetShipping,
  advanceDisabledReason,
  onRevert,
  revertLabel,
  onAdvance,
  advanceLabel,
  onQuickAdvance,
  quickAdvanceLabel,
  onEdit,
  onDelete,
  onPrint,
  onReport,
}: {
  order: Order;
  /** Alias de transferencia: se agrega a los mensajes de WhatsApp si el cliente paga por transferencia. */
  transferAlias?: string;
  queuePosition?: number;
  busy: boolean;
  onToggleWsp?: () => void;
  onConfirmSale?: () => void;
  /** Zonas de envío del local: el empleado fija el envío antes de pedir la confirmación. */
  zones?: DeliveryZone[];
  onSetShipping?: (shipping: { zoneId: string } | { manualFee: number }) => void;
  advanceDisabledReason?: string;
  onRevert?: () => void;
  revertLabel?: string;
  onAdvance?: () => void;
  advanceLabel?: string;
  onQuickAdvance?: () => void;
  quickAdvanceLabel?: string;
  onEdit: () => void;
  onDelete: () => void;
  onPrint: () => void;
  onReport?: () => void;
}) {
  const hasPhone = Boolean(order.customer_phone.trim());
  // Botón WSP chico: solo abre el chat con el cliente, sin mensaje precargado.
  const chatOnlyUrl = `https://wa.me/${normalizeArgentinePhone(order.customer_phone)}?text=`;
  const isWspFlow = Boolean(onToggleWsp);
  const [manualShipping, setManualShipping] = useState("");
  // Aviso "salió el cadete": solo marca visual en esta pantalla (no se guarda).
  const [onTheWaySent, setOnTheWaySent] = useState(false);
  // Aviso del seguimiento desde la tarjeta contraída (pedido ya confirmado): marca visual, no se guarda.
  const [trackingSent, setTrackingSent] = useState(false);
  const canNotifyOnTheWay =
    hasPhone && order.status === "delivering" && order.fulfillment_type === "delivery";
  // Delivery sin envío fijado (pedido web "a confirmar"): hay que elegir zona o monto antes de pedir confirmación.
  const shippingPending =
    order.fulfillment_type === "delivery" && !order.delivery_zone_id && !(order.delivery_fee > 0);
  const needsShippingStep = isWspFlow && !order.wsp_confirmed && shippingPending && Boolean(onSetShipping);
  const waitMinutes = Math.max(0, Math.floor((Date.now() - new Date(order.created_at).getTime()) / 60000));
  const waitTone =
    isWspFlow && !order.wsp_confirmed
      ? waitMinutes >= 10
        ? "font-bold text-red-300"
        : waitMinutes >= 5
          ? "font-bold text-amber-300"
          : "text-celeste-soft/80"
      : "text-celeste-soft/80";
  const orderPatties = getOrderTotalPatties(order);
  const cashChange =
    order.payment_method === "cash" && order.cash_tendered && order.cash_tendered > order.total
      ? order.cash_tendered - order.total
      : 0;

  const expandedCards = useExpandedCards();
  const expanded = expandedCards.has(order.id);
  const toggleExpanded = () => setCardsExpanded([order.id], !expanded);
  const bodyId = `order-body-${order.id}`;
  // Pedido recién llegado: el borde titila unos segundos (solo si entró hace menos de 1 minuto)
  const [fresh, setFresh] = useState(false);
  useEffect(() => {
    if (Date.now() - new Date(order.created_at).getTime() > 60_000) return;
    setFresh(true);
    const t = window.setTimeout(() => setFresh(false), 6500);
    return () => window.clearTimeout(t);
  }, [order.created_at]);

  const hasComments = order.items.some(
    (item) => item.comment.trim() || (item.removed_ingredients?.length ?? 0) > 0
  );
  const itemsSummary = order.items
    .map(
      (item) =>
        `${item.quantity}x ${item.name}${!item.combo_items?.length && item.patties > 0 ? ` (${item.variantLabel})` : ""}`
    )
    .join(" + ");
  const paymentLabel = order.payment_method === "transfer" ? "Transferencia" : "Efectivo";

  const confirmLabel = hasPhone ? "Enviar seguimiento al cliente" : "Marcar venta confirmada";

  /** Próximo paso, visible con la tarjeta contraída: la operación sigue siendo de un toque. */
  const renderPrimaryAction = () => {
    if (isWspFlow && !order.wsp_confirmed) {
      if (needsShippingStep) {
        return (
          <button
            type="button"
            onClick={() => setCardsExpanded([order.id], true)}
            className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-gold/60 bg-gold/10 px-3 py-2 text-xs font-extrabold text-gold transition hover:bg-gold/20"
          >
            <MapPin className="h-4 w-4" />
            Elegir zona de envío
          </button>
        );
      }
      if (hasPhone) {
        // Con la tarjeta contraída, los mensajes de WhatsApp van como hipervínculo verde (igual que "Avisar al cliente").
        return (
          <button
            type="button"
            disabled={busy}
            onClick={onConfirmSale ?? onToggleWsp}
            className="inline-flex items-center gap-1.5 py-1 text-xs font-bold text-[#25D366] underline underline-offset-2 hover:text-[#4ADE80] disabled:opacity-50"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            {confirmLabel}
          </button>
        );
      }
      return (
        <button
          type="button"
          disabled={busy}
          onClick={onConfirmSale ?? onToggleWsp}
          className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-red-400/50 bg-red-500/15 px-3 py-2 text-xs font-extrabold text-red-100 transition hover:bg-red-500/25 disabled:opacity-50"
        >
          <Check className="h-4 w-4" />
          {confirmLabel}
        </button>
      );
    }
    if ((onAdvance && advanceLabel && !advanceDisabledReason) || (onQuickAdvance && quickAdvanceLabel)) {
      return (
        <div className="flex gap-2">
          {onAdvance && advanceLabel && !advanceDisabledReason && (
            <button
              type="button"
              disabled={busy}
              onClick={onAdvance}
              className="min-h-[44px] flex-1 rounded-xl bg-gold px-3 py-2 text-xs font-extrabold text-navy-deep transition hover:bg-gold-hover disabled:opacity-60"
            >
              {advanceLabel}
            </button>
          )}
          {onQuickAdvance && quickAdvanceLabel && (
            <button
              type="button"
              disabled={busy}
              onClick={onQuickAdvance}
              className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-xl border border-emerald-400/50 bg-emerald-500/15 px-3 py-2 text-xs font-extrabold text-emerald-200 transition hover:bg-emerald-500/25 disabled:opacity-50"
            >
              <Check className="h-3.5 w-3.5" />
              {quickAdvanceLabel}
            </button>
          )}
        </div>
      );
    }
    return null;
  };

  return (
    <article
      className={`rounded-lg bg-[#0E213B] p-3 ${fresh ? "cb-fresh" : ""} ${
        isWspFlow
          ? order.wsp_confirmed
            ? "border-[3px] border-emerald-400/50"
            : "border-[3px] border-red-400/50"
          : "border border-navy-border"
      }`}
    >
      {/* Resumen (siempre visible): tocarlo despliega u oculta el detalle */}
      <button
        type="button"
        onClick={toggleExpanded}
        aria-expanded={expanded}
        aria-controls={bodyId}
        className="block w-full rounded-md text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-celeste"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            {queuePosition !== undefined && (
              <span
                title={`Llegada #${queuePosition} en fila`}
                className="inline-flex items-center rounded bg-amber-400 px-1.5 py-0.5 font-mono text-xs font-extrabold text-navy-deep tabular-nums"
              >
                #{queuePosition}
              </span>
            )}
            <span className="font-mono text-sm font-extrabold text-gold tabular-nums">#{order.code}</span>
            <span className="min-w-0 truncate text-sm font-bold text-[#F8FAFC]">{order.customer_name}</span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <span className={`text-[11px] tabular-nums ${waitTone}`}>{minutesAgo(order.created_at)}</span>
            <ChevronDown
              className={`h-4 w-4 text-celeste transition-transform ${expanded ? "rotate-180" : ""}`}
              aria-hidden="true"
            />
          </div>
        </div>

        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="inline-flex items-center gap-1 rounded border border-navy-border bg-[#071426] px-1.5 py-0.5 font-semibold text-celeste-soft">
            {order.fulfillment_type === "delivery" ? (
              <>
                <Truck className="h-3 w-3 text-celeste" />
                Delivery
              </>
            ) : (
              <>
                <Store className="h-3 w-3 text-celeste" />
                Retiro
              </>
            )}
          </span>
          {order.fulfillment_type === "delivery" &&
            (shippingPending ? (
              <span className="font-bold text-gold">Envío a confirmar</span>
            ) : (
              <span className="font-semibold text-celeste">
                {order.delivery_zone_name ?? "Envío"} · {formatARS(order.delivery_fee)}
              </span>
            ))}
          {orderPatties > 0 && (
            <span className="rounded border border-navy-border bg-[#071426] px-1.5 py-0.5 font-bold text-celeste tabular-nums">
              {orderPatties} med.
            </span>
          )}
          {!hasPhone && (
            <span className="rounded border border-celeste/35 bg-celeste/10 px-1.5 py-0.5 text-[10px] font-bold uppercase text-celeste">
              Local
            </span>
          )}
        </div>

        <p className="mt-1 line-clamp-1 text-xs text-[#F8FAFC]">{itemsSummary}</p>

        <div className="mt-1 flex items-center justify-between gap-2 text-xs tabular-nums">
          {hasComments ? (
            <span className="inline-flex items-center gap-1 font-bold text-amber-200">
              <MessageSquareWarning className="h-3.5 w-3.5" />
              Tiene comentarios
            </span>
          ) : (
            <span />
          )}
          <span className="shrink-0">
            <span className="font-semibold text-celeste-soft">{paymentLabel} · </span>
            <span className="font-extrabold text-gold">{formatARS(order.total)}</span>
          </span>
        </div>
      </button>

      {!expanded && isWspFlow && order.wsp_confirmed && order.source === "pos" && hasPhone && (() => {
        // Mostrador: nunca recibió el pedido por la web, así que se le manda la confirmación completa.
        // En pedidos web el cliente ya fue avisado al enviar el seguimiento, por eso no hay link acá.
        const url = buildCustomerWhatsappUrl(order, { confirmed: true, transferAlias });
        return (
          <div className="mt-2 flex">
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => {
                wspClick(e, url, order.customer_name);
                setTrackingSent(true);
              }}
              className="inline-flex items-center gap-1.5 py-1 text-xs font-bold text-[#25D366] underline underline-offset-2 hover:text-[#4ADE80]"
            >
              {trackingSent ? <Check className="h-3.5 w-3.5" /> : <MessageCircle className="h-3.5 w-3.5" />}
              {trackingSent ? "Cliente avisado · avisar de nuevo" : "Avisar al cliente"}
            </a>
          </div>
        );
      })()}

      {!expanded && canNotifyOnTheWay && (
        <div className="mt-2 flex">
          <a
            href={buildOnTheWayWhatsappUrl(order)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => {
              wspClick(e, buildOnTheWayWhatsappUrl(order), order.customer_name);
              setOnTheWaySent(true);
            }}
            className="inline-flex items-center gap-1.5 py-1 text-xs font-bold text-[#25D366] underline underline-offset-2 hover:text-[#4ADE80]"
          >
            {onTheWaySent ? <Check className="h-3.5 w-3.5" /> : <MessageCircle className="h-3.5 w-3.5" />}
            {onTheWaySent ? "Cliente avisado · avisar de nuevo" : "Avisar al cliente"}
          </a>
        </div>
      )}

      {!expanded && <div className="mt-2.5">{renderPrimaryAction()}</div>}

      {expanded && (
        <div id={bodyId}>
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-navy-border/70 pt-2.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-celeste-soft tabular-nums">
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3 w-3" />
                {formatTimeAR(order.created_at)}
              </span>
              {hasPhone && <span>{order.customer_phone}</span>}
              {hasPhone && !isWspFlow && (
                <a
                  href={chatOnlyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => wspClick(e, chatOnlyUrl, order.customer_name)}
                  title={`Abrir chat de WhatsApp con ${order.customer_name} (sin mensaje)`}
                  aria-label={`Abrir chat de WhatsApp con ${order.customer_name}`}
                  className="inline-flex items-center gap-1 rounded border border-emerald-400/45 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-200 transition hover:bg-emerald-500/25"
                >
                  <MessageCircle className="h-3 w-3" />
                  WSP
                </a>
              )}
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={busy}
                onClick={onEdit}
                title={`Editar pedido ${order.code}`}
                aria-label={`Editar pedido ${order.code}`}
                className="inline-flex items-center gap-1 rounded-md border border-navy-border bg-[#071426] px-2 py-1 text-[11px] font-bold text-celeste-soft transition hover:border-celeste hover:text-[#F8FAFC] disabled:opacity-50"
              >
                <Pencil className="h-3 w-3 text-celeste" />
                Editar
              </button>
              {onReport && (
                <button
                  type="button"
                  onClick={onReport}
                  title={`Reportar un problema con el pedido ${order.code}`}
                  aria-label={`Reportar un problema con el pedido ${order.code}`}
                  className="inline-flex items-center justify-center rounded-md border border-navy-border bg-[#071426] p-1 text-celeste-soft transition hover:border-celeste hover:text-[#F8FAFC]"
                >
                  <Flag className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={onDelete}
                title={`Eliminar pedido ${order.code}`}
                aria-label={`Eliminar pedido ${order.code}`}
                className="inline-flex items-center justify-center rounded-md border border-navy-border bg-[#071426] p-1 text-celeste-soft transition hover:border-red-400/60 hover:text-red-300 disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

        {/* Dirección y Zona de envío visibles en todos los estados */}
        {order.scheduled_time && (
          <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg border border-gold/60 bg-gold/15 px-2.5 py-1.5 text-xs font-extrabold text-gold">
            <Clock className="h-3.5 w-3.5 shrink-0" />
            {order.fulfillment_type === "delivery" ? "Entregar" : "Retira"} a las{" "}
            <span className="tabular-nums">{order.scheduled_time} hs</span>
          </div>
        )}
        {order.fulfillment_type === "delivery" ? (
          <div className="mt-2.5 flex items-start gap-2 rounded-lg border border-celeste/45 bg-celeste/10 px-2.5 py-2 text-xs">
            <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-celeste" />
            <div className="min-w-0">
              {order.delivery_zone_name && (
                <p className="text-[11px] font-extrabold text-celeste">
                  Zona: {order.delivery_zone_name} ({formatARS(order.delivery_fee)})
                </p>
              )}
              <p className="font-bold text-[#F8FAFC]">
                {order.address?.trim() || "Sin dirección cargada — tocá Editar"}
              </p>
              {order.address_notes?.trim() ? (
                <p className="mt-0.5 text-[11px] text-celeste-soft">
                  Ref: {order.address_notes.trim()}
                </p>
              ) : null}
            </div>
          </div>
        ) : (
          <div className="mt-2.5 flex items-center gap-1.5 rounded-lg border border-navy-border bg-[#071426] px-2.5 py-1.5 text-xs text-celeste-soft">
            <Store className="h-3.5 w-3.5 shrink-0 text-celeste" />
            <span>Retira en local / mostrador</span>
          </div>
        )}

        {/* Ítems y comentarios destacados */}
        <ul className="mt-2.5 space-y-2 border-t border-navy-border/70 pt-2.5">
          {order.items.map((item, idx) => (
            <li key={`${item.productId}-${idx}`} className="text-xs">
              <div className="flex items-baseline justify-between gap-2 font-bold text-[#F8FAFC] tabular-nums">
                <span>
                  {item.quantity}x {item.name}{" "}
                  {!item.combo_items?.length && item.patties > 0 && (
                    <span className="text-celeste">({item.variantLabel})</span>
                  )}
                </span>
                <span className="tabular-nums text-celeste-soft">
                  {formatARS(item.unitPrice * item.quantity)}
                </span>
              </div>
              {item.combo_items?.length ? (
                <p className="mt-0.5 text-[11px] text-celeste-soft tabular-nums">
                  {item.combo_items
                    .map(
                      (sub) =>
                        `${sub.quantity * item.quantity}x ${sub.name}${sub.patties > 0 ? ` (${sub.variantLabel})` : ""}`
                    )
                    .join(" + ")}
                </p>
              ) : null}
              {item.comment.trim() && (
                <p className="mt-1 rounded-lg border border-amber-400/50 bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold text-amber-200">
                  Comentario: {item.comment.trim()}
                </p>
              )}
            </li>
          ))}
        </ul>

        <div className="mt-3 flex items-center justify-between gap-2 border-t border-navy-border/70 pt-2.5 text-xs tabular-nums">
          <span className="font-semibold text-celeste-soft">
            {order.payment_method === "transfer"
              ? "Transferencia"
              : cashChange > 0 && order.cash_tendered
                ? `Efectivo (paga ${formatARS(order.cash_tendered)} · Vuelto ${formatARS(cashChange)})`
                : "Efectivo"}
          </span>
          <span className="shrink-0 text-sm font-extrabold text-gold">{formatARS(order.total)}</span>
        </div>

        {isWspFlow && (
          <div
            className={`mt-3 rounded-lg border p-2.5 ${
              order.wsp_confirmed
                ? "border-emerald-400/40 bg-emerald-500/10"
                : "border-red-400/40 bg-red-500/10"
            }`}
          >
            <p className="mb-2 flex items-center justify-between gap-2 text-[11px] font-extrabold uppercase tracking-wide">
              {order.wsp_confirmed ? (
                <>
                  <span className="inline-flex items-center gap-1 text-emerald-200">
                    <Check className="h-3.5 w-3.5" />
                    Venta concretada · Seguimiento enviado
                  </span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={onToggleWsp}
                    className="text-[11px] font-bold normal-case text-celeste-soft underline-offset-2 hover:text-[#F8FAFC] hover:underline disabled:opacity-50"
                  >
                    Desmarcar
                  </button>
                </>
              ) : (
                <span className="text-red-200">Esperando confirmación y comprobante del cliente</span>
              )}
            </p>

            <div className="space-y-2">
              {needsShippingStep && (
                <div className="rounded-lg border border-gold/40 bg-gold/10 p-2">
                  <p className="mb-1.5 text-[11px] font-extrabold uppercase tracking-wide text-gold">
                    Elegir zona de envío
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <select
                      value=""
                      disabled={busy}
                      onChange={(e) => {
                        if (e.target.value) onSetShipping?.({ zoneId: e.target.value });
                      }}
                      aria-label="Zona de envío"
                      className="min-w-0 flex-1 basis-40 rounded-lg border border-navy-border bg-[#071426] px-2 py-1.5 text-xs font-bold text-[#F8FAFC] focus:border-gold focus:outline-none disabled:opacity-50"
                    >
                      <option value="">Elegir zona…</option>
                      {(zones ?? []).map((zone) => (
                        <option key={zone.id} value={zone.id}>
                          {zone.name} · {formatARS(zone.price)}
                        </option>
                      ))}
                    </select>
                    <form
                      className="flex flex-1 basis-40 items-center gap-1.5"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const amount = Number(manualShipping.replace(/\D/g, ""));
                        if (manualShipping.trim() === "" || !Number.isFinite(amount)) return;
                        onSetShipping?.({ manualFee: amount });
                        setManualShipping("");
                      }}
                    >
                      <input
                        value={manualShipping}
                        onChange={(e) => setManualShipping(e.target.value)}
                        inputMode="numeric"
                        placeholder="Otro monto ($)"
                        aria-label="Monto de envío manual"
                        className="min-w-0 flex-1 rounded-lg border border-navy-border bg-[#071426] px-2 py-1.5 text-xs text-[#F8FAFC] placeholder:text-celeste-soft/60"
                      />
                      <button
                        type="submit"
                        disabled={busy || manualShipping.trim() === ""}
                        className="rounded-lg border border-gold/60 px-2.5 py-1.5 text-xs font-extrabold text-gold disabled:opacity-40"
                      >
                        Fijar
                      </button>
                    </form>
                  </div>
                </div>
              )}
              {hasPhone && order.wsp_confirmed ? (
                <a
                  href={buildCustomerWhatsappUrl(order, { confirmed: true, trackingOnly: true })}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) =>
                    wspClick(e, buildCustomerWhatsappUrl(order, { confirmed: true, trackingOnly: true }), order.customer_name)
                  }
                  className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-400/60 bg-emerald-500 px-3 py-2 text-xs font-extrabold text-navy-deep transition hover:bg-emerald-400"
                >
                  <Check className="h-4 w-4" />
                  Reenviar link de seguimiento
                </a>
              ) : (
                <button
                  type="button"
                  disabled={busy || needsShippingStep}
                  onClick={order.wsp_confirmed ? undefined : (onConfirmSale ?? onToggleWsp)}
                  className={`flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-extrabold transition disabled:opacity-50 ${
                    order.wsp_confirmed
                      ? "border-emerald-400/60 bg-emerald-500 text-navy-deep"
                      : "border-red-400/50 bg-red-500/15 text-red-100 hover:bg-red-500/25"
                  }`}
                >
                  <Check className="h-4 w-4" />
                  {order.wsp_confirmed ? "Venta confirmada" : confirmLabel}
                </button>
              )}
            </div>
          </div>
        )}

        {canNotifyOnTheWay && (
          <a
            href={buildOnTheWayWhatsappUrl(order)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => {
              wspClick(e, buildOnTheWayWhatsappUrl(order), order.customer_name);
              setOnTheWaySent(true);
            }}
            className={`mt-3 flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-extrabold transition ${
              onTheWaySent
                ? "border-emerald-400/50 bg-emerald-500/20 text-emerald-100 hover:bg-emerald-500/30"
                : "border-emerald-400/60 bg-transparent text-emerald-200 hover:bg-emerald-500/15"
            }`}
          >
            {onTheWaySent ? <Check className="h-4 w-4" /> : <Truck className="h-4 w-4" />}
            {onTheWaySent ? "Aviso enviado · reenviar" : "Avisar por WSP que salió el cadete"}
          </a>
        )}

        <div className="mt-3 flex flex-wrap gap-2">
          {onRevert && revertLabel && (
            <button
              type="button"
              disabled={busy}
              onClick={onRevert}
              title={revertLabel}
              aria-label={revertLabel}
              className="inline-flex items-center justify-center gap-1 rounded-xl border border-navy-border bg-[#071426] px-2.5 py-2 text-xs font-bold text-celeste-soft transition hover:border-celeste hover:text-[#F8FAFC] disabled:opacity-50"
            >
              <Undo2 className="h-3.5 w-3.5" />
              <span>Atrás</span>
            </button>
          )}

          {onAdvance && advanceLabel && (
            <button
              type="button"
              disabled={busy || Boolean(advanceDisabledReason)}
              onClick={onAdvance}
              title={advanceDisabledReason}
              className="min-h-[44px] flex-1 rounded-xl bg-gold px-3 py-2 text-xs font-extrabold text-navy-deep transition hover:bg-gold-hover disabled:cursor-not-allowed disabled:bg-navy-elevated disabled:text-celeste-soft disabled:opacity-70"
            >
              {advanceLabel}
            </button>
          )}

          {onQuickAdvance && quickAdvanceLabel && (
            <button
              type="button"
              disabled={busy}
              onClick={onQuickAdvance}
              className="inline-flex items-center justify-center gap-1 rounded-xl border border-emerald-400/50 bg-emerald-500/15 px-3 py-2 text-xs font-extrabold text-emerald-200 transition hover:bg-emerald-500/25 disabled:opacity-50"
            >
              <Check className="h-3.5 w-3.5" />
              {quickAdvanceLabel}
            </button>
          )}

          <button
            type="button"
            onClick={onPrint}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-celeste/45 bg-celeste/15 px-3 py-2 text-xs font-bold text-[#F8FAFC] transition hover:bg-celeste/25"
          >
            <Printer className="h-3.5 w-3.5 text-celeste" />
            Comanda
          </button>
        </div>
        {advanceDisabledReason && (
          <p className="mt-1.5 text-[11px] font-semibold text-celeste-soft">
            {advanceDisabledReason}.
          </p>
        )}
        </div>
      )}
    </article>
  );
}

function ConfirmDeleteOrderDialog({
  order,
  onClose,
  onDeleted,
  onUnauthorized,
}: {
  order: Order | null;
  onClose: () => void;
  onDeleted: (deletedSnapshot: Order) => void;
  onUnauthorized: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [deleting, setDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (order) {
      setErrorMsg(null);
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [order]);

  // Fallback obligatorio (modern-web-guidance: light-dismiss-a-dialog)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if ("closedBy" in HTMLDialogElement.prototype) return;

    const handleBackdropClick = (event: MouseEvent) => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const isDialogContent =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width;
      if (isDialogContent) return;
      dialog.close();
    };

    dialog.addEventListener("click", handleBackdropClick);
    return () => dialog.removeEventListener("click", handleBackdropClick);
  }, []);

  const handleConfirm = async () => {
    if (!order) return;
    const snapshot: Order = { ...order, items: order.items.map((it) => ({ ...it })) };
    setDeleting(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/orders/${order.code}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "cancelled" }),
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "No se pudo eliminar la comanda.");
      }
      onDeleted(snapshot);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Error al eliminar.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby={titleId}
      onClose={onClose}
      className="m-auto w-full max-w-md rounded-2xl border border-navy-border bg-[#0E213B] p-0 text-[#F8FAFC] shadow-2xl"
    >
      {order && (
        <div className="flex flex-col">
          <div className="flex items-center justify-between border-b border-navy-border px-5 py-4">
            <h2 id={titleId} className="text-base font-extrabold text-[#F8FAFC]">
              Eliminar comanda <span className="font-mono text-gold">#{order.code}</span>
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar confirmación de borrado"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-navy-border bg-[#071426] text-[#F8FAFC] hover:border-celeste"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="space-y-3 px-5 py-4 text-xs text-celeste-soft">
            <p>
              ¿Seguro que querés eliminar el pedido de{" "}
              <strong className="text-[#F8FAFC]">{order.customer_name}</strong> por{" "}
              <strong className="text-gold tabular-nums">{formatARS(order.total)}</strong>?
            </p>
            <p>
              La comanda queda guardada en la pestaña <strong className="text-[#F8FAFC]">Canceladas</strong>{" "}
              (se borra para siempre solo desde ahí, con PIN). Si fue un toque accidental, tenés el botón{" "}
              <strong className="text-[#F8FAFC]">Deshacer</strong> arriba del tablero.
            </p>

            {errorMsg && (
              <p className="rounded-xl border border-red-400/50 bg-red-950/60 p-3 font-semibold text-red-100">
                {errorMsg}
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-navy-border px-5 py-3.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-navy-border bg-[#071426] px-4 py-2.5 text-xs font-bold text-celeste-soft hover:text-[#F8FAFC]"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={() => void handleConfirm()}
              className="rounded-xl border border-red-400/60 bg-red-500/25 px-4 py-2.5 text-xs font-extrabold text-red-100 hover:bg-red-500/35 disabled:opacity-50"
            >
              {deleting ? "Cancelando..." : "Sí, cancelar comanda"}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}

function MenuEditor({
  products,
  categories,
  onSaved,
  onUnauthorized,
}: {
  products: Product[];
  categories: CategoryConfig[];
  onSaved: () => void;
  onUnauthorized: () => void;
}) {
  const [drafts, setDrafts] = useState<Record<string, ProductVariant[]>>({});
  const [savedId, setSavedId] = useState<string | null>(null);
  const [newDishOpen, setNewDishOpen] = useState(false);
  const [newComboOpen, setNewComboOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deletedProductUndo, setDeletedProductUndo] = useState<Product | null>(null);

  const categoryIdSet = useMemo(() => new Set(categories.map((c) => c.id)), [categories]);

  const comboProducts = useMemo(
    () => products.filter((p) => p.category === "combos"),
    [products]
  );

  const uncategorizedProducts = useMemo(
    () =>
      products.filter(
        (p) => p.category !== "combos" && !categoryIdSet.has(p.category)
      ),
    [products, categoryIdSet]
  );

  const visibleProducts = useMemo(() => {
    if (categoryFilter === "all") return products;
    if (categoryFilter === "__uncategorized__") return uncategorizedProducts;
    return products.filter((p) => p.category === categoryFilter);
  }, [products, categoryFilter, uncategorizedProducts]);

  const getVariants = (product: Product) => drafts[product.id] ?? product.variants;

  const handlePriceChange = (product: Product, variantId: string, newPrice: number) => {
    const current = getVariants(product);
    const updated = current.map((v) =>
      v.id === variantId ? { ...v, price: Math.max(0, newPrice) } : v
    );
    setDrafts((prev) => ({ ...prev, [product.id]: updated }));
  };

  const handleToggleAvailable = async (product: Product) => {
    const res = await fetch(`/api/products/${product.id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ is_available: !product.is_available }),
    });
    if (res.status === 401) {
      onUnauthorized();
      return;
    }
    onSaved();
  };

  const handleChangeCategory = async (product: Product, nextCatId: string) => {
    if (!nextCatId || nextCatId === product.category) return;
    const res = await fetch(`/api/products/${product.id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ category: nextCatId }),
    });
    if (res.status === 401) {
      onUnauthorized();
      return;
    }
    if (res.ok) {
      onSaved();
    }
  };

  const handleSavePrices = async (product: Product) => {
    const variants = getVariants(product);
    const res = await fetch(`/api/products/${product.id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ variants }),
    });
    if (res.status === 401) {
      onUnauthorized();
      return;
    }
    if (res.ok) {
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[product.id];
        return next;
      });
      setSavedId(product.id);
      onSaved();
      window.setTimeout(() => setSavedId(null), 2000);
    }
  };

  const handleDeleteDish = async (product: Product) => {
    const snapshot: Product = { ...product, variants: product.variants.map((v) => ({ ...v })) };
    setDeletingId(product.id);
    try {
      const res = await fetch(`/api/products/${product.id}`, {
        method: "DELETE",
        headers: {
        },
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      if (res.ok) {
        setConfirmDeleteId(null);
        setDeletedProductUndo(snapshot);
        onSaved();
      }
    } finally {
      setDeletingId(null);
    }
  };

  const handleUndoDeleteProduct = async () => {
    if (!deletedProductUndo) return;
    const toRestore = deletedProductUndo;
    setDeletedProductUndo(null);
    const res = await fetch("/api/products/restore", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ product: toRestore }),
    });
    if (res.status === 401) {
      onUnauthorized();
      return;
    }
    if (res.ok) {
      onSaved();
    }
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-[#F8FAFC] tabular-nums">
            Control rápido de stock, receta modular y combos ({products.length} ítems)
          </h2>
          <p className="text-xs text-celeste-soft">
            Los combos aparecen primeros en la tienda. Todos los cambios impactan en vivo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setNewComboOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl border border-gold/55 bg-gold/15 px-4 py-2.5 text-xs font-extrabold text-gold transition hover:bg-gold hover:text-navy-deep"
          >
            <Sparkles className="h-4 w-4" />
            Crear combo
          </button>

          <button
            type="button"
            onClick={() => setNewDishOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-gold px-4 py-2.5 text-xs font-extrabold text-navy-deep transition hover:bg-gold-hover"
          >
            <Plus className="h-4 w-4" />
            Cargar plato
          </button>
        </div>
      </div>

      <UndoBanner
        message={
          deletedProductUndo
            ? `Borraste "${deletedProductUndo.name}" de la carta.`
            : null
        }
        onUndo={() => void handleUndoDeleteProduct()}
        onDismiss={() => setDeletedProductUndo(null)}
      />

      {/* Filtro rápido por categoría */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setCategoryFilter("all")}
          className={`rounded-full border px-3 py-1.5 text-xs font-bold transition tabular-nums ${
            categoryFilter === "all"
              ? "border-celeste bg-celeste/20 text-[#F8FAFC]"
              : "border-navy-border bg-[#0E213B] text-celeste-soft hover:border-celeste/50"
          }`}
        >
          Todas ({products.length})
        </button>

        {comboProducts.length > 0 && (
          <button
            type="button"
            onClick={() => setCategoryFilter("combos")}
            className={`rounded-full border px-3 py-1.5 text-xs font-bold transition tabular-nums ${
              categoryFilter === "combos"
                ? "border-gold bg-gold/20 text-[#F8FAFC]"
                : "border-navy-border bg-[#0E213B] text-gold hover:border-gold/50"
            }`}
          >
            Combos ({comboProducts.length})
          </button>
        )}

        {categories.map((cat) => {
          const count = products.filter((p) => p.category === cat.id).length;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategoryFilter(cat.id)}
              className={`rounded-full border px-3 py-1.5 text-xs font-bold transition tabular-nums ${
                categoryFilter === cat.id
                  ? "border-celeste bg-celeste/20 text-[#F8FAFC]"
                  : "border-navy-border bg-[#0E213B] text-celeste-soft hover:border-celeste/50"
              }`}
            >
              {cat.name} ({count})
            </button>
          );
        })}

        {uncategorizedProducts.length > 0 && (
          <button
            type="button"
            onClick={() => setCategoryFilter("__uncategorized__")}
            className={`rounded-full border px-3 py-1.5 text-xs font-bold transition tabular-nums ${
              categoryFilter === "__uncategorized__"
                ? "border-amber-400 bg-amber-500/20 text-amber-100"
                : "border-amber-400/45 bg-amber-500/10 text-amber-200"
            }`}
          >
            Sin categoría ({uncategorizedProducts.length})
          </button>
        )}
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {visibleProducts.map((product) => {
          const variants = getVariants(product);
          const isCombo = product.category === "combos";
          const isOrphan = !isCombo && !categoryIdSet.has(product.category);
          const confirmingDelete = confirmDeleteId === product.id;
          const productModules = getEffectiveProductModules(product, categories);
          const cheddarMod = productModules.find(
            (m) => m.isCheddarSlices || m.id === "cheddar"
          );
          const includesFries = doesProductIncludeFries(product, categories);

          return (
            <div
              key={product.id}
              className="rounded-2xl border border-navy-border bg-[#0E213B] p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <img
                    src={product.image_url}
                    alt={product.name}
                    className="h-12 w-12 rounded-xl object-cover"
                  />
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="text-sm font-extrabold text-[#F8FAFC]">{product.name}</h3>
                      {isCombo && (
                        <span className="rounded border border-gold/45 bg-gold/15 px-1.5 py-0.5 text-[10px] font-extrabold uppercase text-gold">
                          Combo
                        </span>
                      )}
                    </div>
                    {isCombo ? (
                      <div className="mt-0.5 space-y-0.5 text-xs">
                        {product.combo_items?.length ? (
                          <p className="font-semibold text-celeste tabular-nums">
                            Incluye: {formatComboSummary(product.combo_items, 1, products)}
                          </p>
                        ) : null}
                        {hasDistinctComboDescription(
                          product.description,
                          product.combo_items,
                          products
                        ) && <p className="text-celeste-soft">{product.description}</p>}
                      </div>
                    ) : (
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <select
                          aria-label={`Categoría de ${product.name}`}
                          value={isOrphan ? "" : product.category}
                          onChange={(e) => void handleChangeCategory(product, e.target.value)}
                          className="rounded-lg border border-navy-border bg-[#071426] px-2 py-1 text-[11px] font-bold text-celeste-soft focus:border-celeste focus:outline-none"
                        >
                          {isOrphan && (
                            <option value="" disabled>
                              Sin categoría — asignar...
                            </option>
                          )}
                          {categories.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                        <span className="text-[11px] text-celeste-soft tabular-nums">
                          {product.bread ? `· ${product.bread}` : "· Sin pan"}
                          {cheddarMod ? ` · ${cheddarMod.quantity} cheddar/med.` : ""}
                          {includesFries ? " · Con papas" : ""}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setEditingProduct(product)}
                    className="inline-flex items-center gap-1 rounded-lg border border-celeste/40 bg-[#071426] px-2.5 py-1.5 text-xs font-bold text-[#F8FAFC] transition hover:border-celeste"
                  >
                    <Pencil className="h-3.5 w-3.5 text-celeste" />
                    Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleToggleAvailable(product)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                      product.is_available
                        ? "border-emerald-400/45 bg-emerald-500/15 text-emerald-200"
                        : "border-red-400/45 bg-red-500/15 text-red-200"
                    }`}
                  >
                    {product.is_available ? "Disponible" : "Pausado"}
                  </button>
                </div>
              </div>

              {!isCombo && productModules.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-1">
                  {productModules.map((modItem) => (
                    <span
                      key={modItem.id}
                      className="rounded-md border border-navy-border bg-[#071426] px-2 py-0.5 text-[10px] font-semibold text-celeste-soft tabular-nums"
                    >
                      {modItem.isCheddarSlices
                        ? `${modItem.quantity}x Cheddar/med.`
                        : modItem.name}
                    </span>
                  ))}
                </div>
              )}

              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {variants.map((v) => (
                  <label
                    key={v.id}
                    className="flex flex-col gap-1 rounded-xl border border-navy-border bg-[#071426] p-2.5 text-xs"
                  >
                    <span className="font-bold text-celeste-soft">{v.label}</span>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={v.price === 0 ? "" : v.price}
                      placeholder="0"
                      onChange={(e) => handlePriceChange(product, v.id, Number(e.target.value))}
                      className="w-full rounded-lg border border-navy-border bg-[#0E213B] px-2.5 py-1.5 font-mono text-sm font-bold text-[#F8FAFC] focus:border-celeste focus:outline-none tabular-nums"
                    />
                  </label>
                ))}
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {confirmingDelete ? (
                    <>
                      <button
                        type="button"
                        disabled={deletingId === product.id}
                        onClick={() => void handleDeleteDish(product)}
                        className="rounded-lg border border-red-400/60 bg-red-500/20 px-2.5 py-1.5 text-[11px] font-extrabold text-red-100 hover:bg-red-500/30 disabled:opacity-50"
                      >
                        {deletingId === product.id ? "Borrando..." : "Confirmar borrado"}
                      </button>
                      <button
                        type="button"
                        disabled={deletingId === product.id}
                        onClick={() => setConfirmDeleteId(null)}
                        className="rounded-lg border border-navy-border bg-[#071426] px-2.5 py-1.5 text-[11px] font-bold text-celeste-soft hover:text-[#F8FAFC]"
                      >
                        Cancelar
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(product.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-navy-border bg-[#071426] px-2.5 py-1.5 text-xs font-bold text-celeste-soft transition hover:border-red-400/60 hover:text-red-200"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {isCombo ? "Borrar combo" : "Borrar plato"}
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  {savedId === product.id && (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-300">
                      <Check className="h-3.5 w-3.5" />
                      Precio actualizado
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleSavePrices(product)}
                    className="rounded-xl bg-navy-elevated px-3.5 py-2 text-xs font-bold text-[#F8FAFC] ring-1 ring-celeste/35 transition hover:bg-gold hover:text-navy-deep hover:ring-gold"
                  >
                    Guardar precios
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <NewDishDialog
        open={newDishOpen}
        categories={categories}
        onClose={() => setNewDishOpen(false)}
        onCreated={onSaved}
        onUnauthorized={onUnauthorized}
      />

      <NewComboDialog
        open={newComboOpen}
        products={products}
        onClose={() => setNewComboOpen(false)}
        onCreated={onSaved}
        onUnauthorized={onUnauthorized}
      />

      <EditProductDialog
        product={editingProduct}
        allProducts={products}
        categories={categories}
        onClose={() => setEditingProduct(null)}
        onSaved={() => {
          if (editingProduct) {
            setDrafts((prev) => {
              const next = { ...prev };
              delete next[editingProduct.id];
              return next;
            });
          }
          onSaved();
        }}
        onUnauthorized={onUnauthorized}
      />
    </section>
  );
}

function CloseCashDialog({
  open,
  orders,
  inFlight,
  products,
  onClose,
  onClosed,
  onUnauthorized,
}: {
  open: boolean;
  orders: Order[];
  inFlight: { preparing: number; delivering: number; readyPickup: number };
  products: Product[];
  onClose: () => void;
  onClosed: () => void;
  onUnauthorized: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      setErrorMsg(null);
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Fallback obligatorio (modern-web-guidance: light-dismiss-a-dialog)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if ("closedBy" in HTMLDialogElement.prototype) return;

    const handleBackdropClick = (event: MouseEvent) => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const isDialogContent =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width;
      if (isDialogContent) return;
      dialog.close();
    };

    dialog.addEventListener("click", handleBackdropClick);
    return () => dialog.removeEventListener("click", handleBackdropClick);
  }, []);

  const total = orders.reduce((s, o) => s + o.total, 0);
  const deliveryFeesTotal = orders.reduce((s, o) => s + (o.delivery_fee || 0), 0);
  const cashTotal = orders
    .filter((o) => o.payment_method === "cash")
    .reduce((s, o) => s + o.total, 0);
  const transferTotal = orders
    .filter((o) => o.payment_method === "transfer")
    .reduce((s, o) => s + o.total, 0);
  const supplies = useMemo(
    () => calculateSuppliesSummary(orders, products),
    [orders, products]
  );
  const itemsSummary = useMemo(() => buildItemsSummaryFromOrders(orders), [orders]);

  const handleConfirm = async () => {
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/cash-closures", {
        method: "POST",
        headers: {
        },
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "No se pudo cerrar la caja.");
      }
      onClosed();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Error al cerrar la caja.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby={titleId}
      onClose={onClose}
      className="m-auto w-full max-w-lg rounded-2xl border border-navy-border bg-[#0E213B] p-0 text-[#F8FAFC] shadow-2xl"
    >
      <div className="flex max-h-[90dvh] flex-col">
        <div className="flex items-center justify-between border-b border-navy-border px-5 py-4">
          <h2 id={titleId} className="text-base font-extrabold text-[#F8FAFC]">
            Confirmar cierre de caja
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar confirmación de caja"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-navy-border bg-[#071426] text-[#F8FAFC] hover:border-celeste"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 overflow-y-auto px-5 py-4 text-sm">
          <p className="text-xs text-celeste-soft tabular-nums">
            Se archivarán en <strong className="text-[#F8FAFC]">Ganancias</strong> todos los
            pedidos entregados acumulados hasta este momento ({orders.length}{" "}
            {orders.length === 1 ? "pedido" : "pedidos"}) y se limpiará Entregados.
          </p>

          {(inFlight.readyPickup > 0 || inFlight.delivering > 0 || inFlight.preparing > 0) && (
            <div className="rounded-xl border border-amber-400/45 bg-amber-500/10 p-3 text-xs text-amber-100 tabular-nums">
              <p className="font-extrabold text-amber-200">
                Hay pedidos todavía en curso que no ingresan en este cierre:
              </p>
              <p className="mt-1 text-amber-100/90">
                {[
                  inFlight.readyPickup > 0
                    ? `${inFlight.readyPickup} por entregar en local`
                    : null,
                  inFlight.delivering > 0 ? `${inFlight.delivering} en reparto` : null,
                  inFlight.preparing > 0 ? `${inFlight.preparing} en preparación` : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
                .
              </p>
            </div>
          )}

          {/* Resumen financiero idéntico al cierre en Ganancias */}
          <div className="space-y-2 rounded-xl border border-navy-border bg-[#071426] p-3.5 text-xs tabular-nums">
            <div className="flex justify-between">
              <span className="text-celeste-soft">Transferencia</span>
              <span className="font-bold text-celeste">{formatARS(transferTotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-celeste-soft">Efectivo</span>
              <span className="font-bold text-emerald-300">{formatARS(cashTotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-celeste-soft">Envíos incluidos</span>
              <span className="font-semibold text-[#F8FAFC]">{formatARS(deliveryFeesTotal)}</span>
            </div>
            <div className="flex justify-between border-t border-navy-border pt-2 text-base font-extrabold">
              <span>Total acumulado</span>
              <span className="text-gold">{formatARS(total)}</span>
            </div>
          </div>

          {/* Conteo exclusivo de Panes, Medallones y Fetas de Cheddar */}
          <div className="space-y-2 rounded-xl border border-navy-border bg-[#071426] p-3.5 text-xs tabular-nums">
            <p className="font-extrabold uppercase tracking-wider text-celeste">
              Panes, medallones y cheddar vendidos
            </p>
            <div className="flex justify-between">
              <span className="text-celeste-soft">Medallones smash</span>
              <span className="font-mono font-extrabold text-gold">
                {supplies.total_patties} u.
              </span>
            </div>
            {supplies.breads.map((breadItem) => (
              <div key={breadItem.name} className="flex justify-between">
                <span className="text-celeste-soft">{breadItem.name}</span>
                <span className="font-mono font-bold text-[#F8FAFC]">
                  {breadItem.quantity} u.
                </span>
              </div>
            ))}
            <div className="flex justify-between">
              <span className="text-celeste-soft">Fetas de cheddar</span>
              <span className="font-mono font-extrabold text-gold">
                {supplies.total_cheddar_slices ?? 0} u.
              </span>
            </div>
          </div>

          {/* Detalle de lo vendido (incluyendo bandejas de papas y burgers, 1:1 con Ganancias) */}
          {itemsSummary.length > 0 && (
            <div className="space-y-2 rounded-xl border border-navy-border bg-[#071426] p-3.5 text-xs tabular-nums">
              <p className="font-extrabold uppercase tracking-wider text-celeste">
                Detalle de lo vendido (burgers, combos y papas)
              </p>
              <div className="space-y-1.5">
                {itemsSummary.map((item, idx) => (
                  <div
                    key={`${item.name}-${item.variantLabel}-${idx}`}
                    className="flex items-center justify-between gap-2 border-b border-navy-border/50 pb-1 last:border-b-0 last:pb-0"
                  >
                    <span className="font-bold text-[#F8FAFC]">
                      {item.quantity}x {item.name}{" "}
                      <span className="font-semibold text-celeste">({item.variantLabel})</span>
                    </span>
                    <span className="font-bold text-gold">{formatARS(item.revenue)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {errorMsg && (
            <p className="rounded-xl border border-red-400/50 bg-red-950/60 p-3 text-xs font-semibold text-red-100">
              {errorMsg}
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-navy-border px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-navy-border bg-[#071426] px-4 py-2.5 text-xs font-bold text-celeste-soft hover:text-[#F8FAFC]"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={submitting || orders.length === 0}
            onClick={() => void handleConfirm()}
            className="rounded-xl bg-gold px-4 py-2.5 text-xs font-extrabold text-navy-deep hover:bg-gold-hover disabled:opacity-50"
          >
            {submitting ? "Cerrando..." : "Cerrar caja y guardar"}
          </button>
        </div>
      </div>
    </dialog>
  );
}
