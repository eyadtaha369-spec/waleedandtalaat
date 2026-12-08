import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import { Check, Download, Printer, RotateCcw, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useLanguage } from "@/hooks/useLanguage";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { matchesQuery } from "@/lib/searchNormalize";
import {
  PAYMENT_METHOD_LABELS,
  formatTripDate,
  toWhatsAppNumber,
  type AdminTourismTrip,
  type TripBookingStatus,
  type TripPackageType,
  type TripPaymentMethod,
} from "@/lib/tourismTrips";
import { useSessionState, useUrlBackedState } from "@/hooks/usePersistentState";

type TripPassengerRow = {
  id: string;
  booking_id: string;
  position: number;
  full_name: string;
  phone: string;
  boarded_at: string | null;
};

type TripBookingRow = {
  id: string;
  trip_id: string;
  package_type: TripPackageType;
  status: TripBookingStatus;
  amount: number;
  sender_phone: string;
  payment_method: TripPaymentMethod;
  receipt_path: string;
  pass_token: string;
  pickup_point: string | null;
  refund_amount: number;
  refunded_at: string | null;
  refund_reason: string | null;
  created_at: string;
  trip_booking_passengers: TripPassengerRow[];
};

type PackageFilter = "all" | TripPackageType;
type StatusFilter = "all" | TripBookingStatus;

function leadOf(b: TripBookingRow): TripPassengerRow | undefined {
  return [...b.trip_booking_passengers].sort((a, c) => a.position - c.position)[0];
}

function sanitizeSheetName(name: string): string {
  const cleaned = name.replace(/[\\/?*[\]]/g, "").trim();
  return (cleaned || "Trip").slice(0, 31);
}

export function TripBookingsPanel({
  trip,
  onTripChanged,
}: {
  trip: AdminTourismTrip;
  onTripChanged: () => void;
}) {
  const { t, lang } = useLanguage();
  const [bookings, setBookings] = useState<TripBookingRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [groupLink, setGroupLink] = useState("");
  const [includePending, setIncludePending] = useState(false);

  const urlSearch = useSearch({ from: "/admin/tourism" });
  const navigate = useNavigate({ from: "/admin/tourism" });
  const setUrlParam = (patch: { package?: string | undefined; status?: string | undefined }) =>
    void navigate({ search: (p) => ({ ...p, ...patch }), replace: true });

  const packageFilterRaw = useUrlBackedState<string>(
    "tripBookings.packageFilter",
    urlSearch.package,
    (v) => setUrlParam({ package: v }),
    "all",
    { validate: (v): v is string => typeof v === "string" },
  );
  const packageFilter: PackageFilter =
    packageFilterRaw === "standard" || packageFilterRaw === "friends" ? packageFilterRaw : "all";
  const setPackageFilter = (v: PackageFilter) => setUrlParam({ package: v });

  const statusFilterRaw = useUrlBackedState<string>(
    "tripBookings.statusFilter",
    urlSearch.status,
    (v) => setUrlParam({ status: v }),
    "all",
    { validate: (v): v is string => typeof v === "string" },
  );
  const statusFilter: StatusFilter =
    statusFilterRaw === "pending" ||
    statusFilterRaw === "approved" ||
    statusFilterRaw === "rejected" ||
    statusFilterRaw === "refunded"
      ? statusFilterRaw
      : "all";
  const setStatusFilter = (v: StatusFilter) => setUrlParam({ status: v });

  // Never in the URL — could contain a searched student name/phone.
  const [search, setSearch] = useSessionState<string>("tripBookings.search", "", {
    validate: (v): v is string => typeof v === "string",
  });
  const [grouped, setGrouped] = useState(false);

  const loadBookings = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("trip_bookings")
      .select("*, trip_booking_passengers(*)")
      .eq("trip_id", trip.id)
      .order("created_at", { ascending: false });
    setLoading(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    setBookings((data as unknown as TripBookingRow[]) ?? []);
  };

  useEffect(() => {
    void loadBookings();
    void supabase
      .from("tourism_trip_secrets")
      .select("whatsapp_group_link")
      .eq("trip_id", trip.id)
      .maybeSingle()
      .then(({ data }) => setGroupLink(data?.whatsapp_group_link ?? ""));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trip.id]);

  const viewReceipt = async (path: string) => {
    const { data, error } = await supabase.storage
      .from("trip-receipts")
      .createSignedUrl(path, 3600);
    if (error || !data) {
      toast.error(error?.message ?? "Could not open receipt");
      return;
    }
    window.open(data.signedUrl, "_blank", "noopener,noreferrer");
  };

  const buildWhatsAppMessage = (booking: TripBookingRow): string => {
    const dateLabel = formatTripDate(trip.trip_date, lang);
    const passLink = `${window.location.origin}/trip-pass/${booking.pass_token}`;
    const lines = [
      `${t("tourismAdmin.waConfirmedPrefix")} ${trip.title} ${t("tourismAdmin.waDateLabel")} ${dateLabel}.`,
      `${t("tourismAdmin.waGroupLinkLabel")} ${groupLink || t("tourismAdmin.waGroupLinkMissing")}`,
      `${t("tourismAdmin.waPassLinkLabel")} ${passLink}`,
    ];
    if (booking.package_type === "friends") {
      const names = [...booking.trip_booking_passengers]
        .sort((a, b) => a.position - b.position)
        .map((p) => p.full_name);
      lines.push(`${t("tourismAdmin.waFriendsNote")} ${names.join("، ")}`);
    }
    lines.push(t("tourismAdmin.waClosing"));
    return lines.join("\n");
  };

  const sendWhatsApp = (booking: TripBookingRow) => {
    const lead = leadOf(booking);
    if (!lead) return;
    if (!groupLink) toast.error(t("tourismAdmin.groupLinkMissingWarning"));
    const message = buildWhatsAppMessage(booking);
    const url = `https://wa.me/${toWhatsAppNumber(lead.phone)}?text=${encodeURIComponent(message)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const review = async (booking: TripBookingRow, status: "approved" | "rejected") => {
    if (status === "rejected" && !window.confirm(t("tourismAdmin.confirmReject"))) return;
    setBusyId(booking.id);
    const { data, error } = await supabase.rpc("review_trip_booking", {
      p_booking_id: booking.id,
      p_status: status,
    });
    setBusyId(null);
    if (error || (data as { error?: string } | null)?.error) {
      toast.error(
        (data as { error?: string } | null)?.error ??
          error?.message ??
          t("tourismAdmin.actionFailed"),
      );
      return;
    }
    await loadBookings();
    // Approving/rejecting can flip the trip's status (full <-> active)
    // — let the list page's own refetch catch the fresh row.
    onTripChanged();
    if (status === "approved") sendWhatsApp(booking);
  };

  // ── Refund (admin decides the amount case by case: 0 … amount paid) ──
  const [refundTarget, setRefundTarget] = useState<TripBookingRow | null>(null);
  const [refundAmount, setRefundAmount] = useState("");
  const [refundReason, setRefundReason] = useState("");
  const [refundBusy, setRefundBusy] = useState(false);

  const openRefund = (b: TripBookingRow) => {
    setRefundTarget(b);
    setRefundAmount(String(Number(b.amount))); // convenience default, fully editable
    setRefundReason("");
  };

  const refundAmountNum = Number(refundAmount.replace(",", "."));
  const refundAmountValid =
    refundTarget !== null &&
    refundAmount.trim() !== "" &&
    Number.isFinite(refundAmountNum) &&
    refundAmountNum >= 0 &&
    refundAmountNum <= Number(refundTarget.amount);

  const submitRefund = async () => {
    if (!refundTarget || !refundAmountValid || refundBusy) return;
    setRefundBusy(true);
    const { data, error } = await supabase.rpc("refund_trip_booking", {
      p_booking_id: refundTarget.id,
      p_refund_amount: refundAmountNum,
      p_reason: refundReason.trim(),
    });
    setRefundBusy(false);
    const serverError = (data as { error?: string } | null)?.error;
    if (error || serverError) {
      toast.error(serverError ?? error?.message ?? t("tourismAdmin.actionFailed"));
      return;
    }
    toast.success(t("tourismAdmin.refundDone"));
    setRefundTarget(null);
    await loadBookings();
    onTripChanged(); // seat freed → trip may flip full → active; totals refresh
  };

  // Seats taken is always derived live from this trip's own bookings
  // — never from a possibly-stale trip.seats_taken prop — so the
  // counter here reacts the instant an approve/reject changes it.
  const liveSeatsTaken = useMemo(
    () =>
      bookings
        .filter((b) => b.status === "pending" || b.status === "approved")
        .reduce((sum, b) => sum + b.trip_booking_passengers.length, 0),
    [bookings],
  );

  const counts = useMemo(() => {
    const pending = bookings.filter((b) => b.status === "pending").length;
    const approved = bookings.filter((b) => b.status === "approved");
    const rejected = bookings.filter((b) => b.status === "rejected").length;
    const refundedList = bookings.filter((b) => b.status === "refunded");
    const collected = bookings
      .filter((b) => b.status === "approved" || b.status === "refunded")
      .reduce((sum, b) => sum + Number(b.amount), 0);
    const refundedTotal = refundedList.reduce((sum, b) => sum + Number(b.refund_amount), 0);
    const approvedSeats = approved.reduce((sum, b) => sum + b.trip_booking_passengers.length, 0);
    const approvedRevenue = approved.reduce((sum, b) => sum + Number(b.amount), 0);
    return {
      total: bookings.length,
      pending,
      approvedCount: approved.length,
      rejected,
      refundedCount: refundedList.length,
      collected,
      refundedTotal,
      netRevenue: collected - refundedTotal,
      approvedSeats,
      approvedRevenue,
    };
  }, [bookings]);

  const filteredBookings = useMemo(() => {
    return bookings
      .filter((b) => packageFilter === "all" || b.package_type === packageFilter)
      .filter((b) => statusFilter === "all" || b.status === statusFilter)
      .filter((b) => {
        const haystack = [
          ...b.trip_booking_passengers.map((p) => p.full_name),
          ...b.trip_booking_passengers.map((p) => p.phone),
          b.sender_phone,
        ];
        return matchesQuery(haystack, search);
      });
  }, [bookings, packageFilter, statusFilter, search]);

  const manifestBookings = useMemo(
    () =>
      bookings.filter((b) =>
        includePending
          ? b.status === "pending" || b.status === "approved"
          : b.status === "approved",
      ),
    [bookings, includePending],
  );

  const exportManifestExcel = () => {
    const rows: Record<string, string | number>[] = [];
    let seq = 1;
    for (const b of manifestBookings) {
      const passengers = [...b.trip_booking_passengers].sort((x, y) => x.position - y.position);
      passengers.forEach((p, idx) => {
        rows.push({
          "#": seq++,
          [t("tripManifest.colPassengerName")]: p.full_name,
          [t("tripManifest.colPassengerPhone")]: p.phone,
          [t("tripManifest.colSenderPhone")]: b.sender_phone,
          [t("tripManifest.colPackage")]:
            b.package_type === "friends"
              ? t("tourismAdmin.packageFriendsBadge")
              : t("tourismAdmin.packageStandardBadge"),
          [t("tripManifest.colPickupPoint")]: b.pickup_point ?? "—",
          [t("tripManifest.colPaymentMethod")]: PAYMENT_METHOD_LABELS[b.payment_method],
          [t("tripManifest.colAmount")]: idx === 0 ? b.amount : "",
          [t("tripManifest.colStatus")]: bookingStatusLabel(b.status, t),
          [t("tripManifest.colBoarded")]: p.boarded_at ? "✓" : "—",
        });
      });
    }
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, sanitizeSheetName(trip.title));
    const out = XLSX.write(wb, { bookType: "xlsx", type: "array" }) as ArrayBuffer;
    const blob = new Blob([out], { type: "application/octet-stream" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `manifest-${trip.slug}.xlsx`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  const printableGroups = useMemo(() => {
    const groups = new Map<string, { name: string; phone: string }[]>();
    for (const b of manifestBookings) {
      const key = b.pickup_point ?? t("tripManifest.noPickupPoint");
      const list = groups.get(key) ?? [];
      for (const p of [...b.trip_booking_passengers].sort((x, y) => x.position - y.position)) {
        list.push({ name: p.full_name, phone: p.phone });
      }
      groups.set(key, list);
    }
    return [...groups.entries()];
  }, [manifestBookings, t]);

  if (loading) {
    return <p className="text-sm text-muted-foreground">{t("common.loading")}</p>;
  }

  const friendsBookings = filteredBookings.filter((b) => b.package_type === "friends");
  const standardBookings = filteredBookings.filter((b) => b.package_type === "standard");
  const seatsLabel = trip.max_seats === null ? "∞" : String(trip.max_seats);
  const seatPct =
    trip.max_seats && trip.max_seats > 0
      ? Math.min(100, (liveSeatsTaken / trip.max_seats) * 100)
      : 0;

  return (
    <div className="space-y-6">
      <style>{"@media print { @page { size: A4; margin: 12mm; } }"}</style>

      <RefundDialog
        booking={refundTarget}
        amount={refundAmount}
        reason={refundReason}
        busy={refundBusy}
        valid={refundAmountValid}
        t={t}
        onAmount={setRefundAmount}
        onReason={setRefundReason}
        onCancel={() => setRefundTarget(null)}
        onConfirm={() => void submitRefund()}
      />

      <div className="print:hidden">
        <div className="rounded-3xl border border-border bg-card p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs tracking-widest text-muted-foreground uppercase">
                {t("tripManifest.seatsLabel")}
              </p>
              <p className="text-xl font-bold">
                {liveSeatsTaken}/{seatsLabel}
              </p>
            </div>
            {trip.max_seats !== null && (
              <div className="h-2 w-40 overflow-hidden rounded-full bg-muted">
                <div
                  className={`h-full rounded-full ${
                    liveSeatsTaken >= trip.max_seats ? "bg-destructive" : "bg-success"
                  }`}
                  style={{ width: `${seatPct}%` }}
                />
              </div>
            )}
          </div>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <StatTile label={t("tourismAdmin.totalBookings")} value={counts.total} />
          <StatTile label={t("tourismAdmin.pendingCount")} value={counts.pending} />
          <StatTile label={t("tourismAdmin.approvedCount")} value={counts.approvedCount} />
          <StatTile label={t("tourismAdmin.rejectedCount")} value={counts.rejected} />
          <StatTile label={t("tourismAdmin.refundedCount")} value={counts.refundedCount} />
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <StatTile
            label={t("tourismAdmin.totalCollected")}
            value={`${counts.collected} ${t("common.egp")}`}
          />
          <StatTile
            label={t("tourismAdmin.totalRefunded")}
            value={`${counts.refundedTotal} ${t("common.egp")}`}
          />
          <StatTile
            label={t("tourismAdmin.netRevenue")}
            value={`${counts.netRevenue} ${t("common.egp")}`}
            accent
          />
        </div>

        <section className="mt-6 rounded-3xl border border-border bg-card p-6">
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <select
              className="h-9 rounded-md border border-input bg-background px-3 text-sm"
              value={packageFilter}
              onChange={(e) => setPackageFilter(e.target.value as PackageFilter)}
            >
              <option value="all">{t("tourismAdmin.filterPackageAll")}</option>
              <option value="standard">{t("tourismAdmin.filterPackageStandard")}</option>
              <option value="friends">{t("tourismAdmin.filterPackageFriends")}</option>
            </select>
            <select
              className="h-9 rounded-md border border-input bg-background px-3 text-sm"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            >
              <option value="all">{t("tourismAdmin.filterStatusAll")}</option>
              <option value="pending">{t("tourismAdmin.filterStatusPending")}</option>
              <option value="approved">{t("tourismAdmin.filterStatusApproved")}</option>
              <option value="rejected">{t("tourismAdmin.filterStatusRejected")}</option>
              <option value="refunded">{t("tourismAdmin.filterStatusRefunded")}</option>
            </select>
            <Input
              placeholder={t("tourismAdmin.searchPlaceholder")}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="max-w-xs"
            />
            <Button
              variant={grouped ? "default" : "outline"}
              className={grouped ? "btn-gold" : ""}
              onClick={() => setGrouped((g) => !g)}
            >
              {grouped ? t("tourismAdmin.flatViewToggle") : t("tourismAdmin.groupedViewToggle")}
            </Button>
          </div>

          {filteredBookings.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("tourismAdmin.noBookings")}</p>
          ) : grouped ? (
            <div className="space-y-6">
              {friendsBookings.length > 0 && (
                <div>
                  <h3 className="mb-3 font-semibold">{t("tourismAdmin.friendsCardsTitle")}</h3>
                  <div className="grid gap-4 md:grid-cols-2">
                    {friendsBookings.map((b) => (
                      <FriendsCard
                        key={b.id}
                        booking={b}
                        t={t}
                        busy={busyId === b.id}
                        onApprove={() => void review(b, "approved")}
                        onReject={() => void review(b, "rejected")}
                        onViewReceipt={() => void viewReceipt(b.receipt_path)}
                        onSendWhatsApp={() => sendWhatsApp(b)}
                        onRefund={() => openRefund(b)}
                      />
                    ))}
                  </div>
                </div>
              )}
              {standardBookings.length > 0 && (
                <div>
                  <h3 className="mb-3 font-semibold">{t("tourismAdmin.standardListTitle")}</h3>
                  <div className="space-y-2">
                    {standardBookings.map((b) => (
                      <StandardRow
                        key={b.id}
                        booking={b}
                        t={t}
                        busy={busyId === b.id}
                        onApprove={() => void review(b, "approved")}
                        onReject={() => void review(b, "rejected")}
                        onViewReceipt={() => void viewReceipt(b.receipt_path)}
                        onSendWhatsApp={() => sendWhatsApp(b)}
                        onRefund={() => openRefund(b)}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("tourismAdmin.columnDate")}</TableHead>
                    <TableHead>{t("tourismAdmin.columnPackage")}</TableHead>
                    <TableHead>{t("tourismAdmin.columnLead")}</TableHead>
                    <TableHead>{t("tripManifest.colPickupPoint")}</TableHead>
                    <TableHead>{t("tourismAdmin.columnSenderPhone")}</TableHead>
                    <TableHead>{t("tourismAdmin.columnMethod")}</TableHead>
                    <TableHead>{t("tourismAdmin.columnAmount")}</TableHead>
                    <TableHead>{t("tourismAdmin.columnStatus")}</TableHead>
                    <TableHead>{t("tourismAdmin.columnReceipt")}</TableHead>
                    <TableHead>{t("tourismAdmin.columnActions")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredBookings.map((b) => {
                    const lead = leadOf(b);
                    return (
                      <TableRow key={b.id}>
                        <TableCell className="text-xs whitespace-nowrap">
                          {new Date(b.created_at).toLocaleString(lang === "ar" ? "ar-EG" : "en-GB")}
                        </TableCell>
                        <TableCell>
                          <Badge
                            className={
                              b.package_type === "friends"
                                ? "bg-accent text-accent-foreground"
                                : "bg-muted text-muted-foreground"
                            }
                          >
                            {b.package_type === "friends"
                              ? t("tourismAdmin.packageFriendsBadge")
                              : t("tourismAdmin.packageStandardBadge")}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <p className="font-medium">{lead?.full_name ?? "—"}</p>
                          <p className="text-xs text-muted-foreground">{lead?.phone ?? "—"}</p>
                        </TableCell>
                        <TableCell className="whitespace-nowrap">{b.pickup_point ?? "—"}</TableCell>
                        <TableCell className="whitespace-nowrap">{b.sender_phone}</TableCell>
                        <TableCell>{PAYMENT_METHOD_LABELS[b.payment_method]}</TableCell>
                        <TableCell>
                          {b.amount} {t("common.egp")}
                        </TableCell>
                        <TableCell>
                          <StatusBadge status={b.status} t={t} />
                          <RefundNote booking={b} t={t} />
                        </TableCell>
                        <TableCell>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => void viewReceipt(b.receipt_path)}
                          >
                            {t("tourismAdmin.viewReceipt")}
                          </Button>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-2">
                            {b.status === "pending" && (
                              <>
                                <Button
                                  size="sm"
                                  className="btn-gold"
                                  disabled={busyId === b.id}
                                  onClick={() => void review(b, "approved")}
                                >
                                  <Check className="size-4" />
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={busyId === b.id}
                                  onClick={() => void review(b, "rejected")}
                                >
                                  <X className="size-4" />
                                </Button>
                              </>
                            )}
                            {b.status === "approved" && (
                              <>
                                <Button size="sm" variant="outline" onClick={() => sendWhatsApp(b)}>
                                  {t("tourismAdmin.sendWhatsapp")}
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="border-destructive text-destructive"
                                  onClick={() => openRefund(b)}
                                >
                                  <RotateCcw className="size-4" /> {t("tourismAdmin.refund")}
                                </Button>
                              </>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </section>

        <section className="mt-6 rounded-3xl border border-border bg-card p-6">
          <h3 className="mb-3 font-semibold">{t("tripManifest.exportTitle")}</h3>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={includePending}
                onCheckedChange={(v) => setIncludePending(v === true)}
              />
              {t("tripManifest.includePending")}
            </label>
            <Button variant="outline" onClick={exportManifestExcel}>
              <Download className="size-4" /> {t("tripManifest.exportExcel")}
            </Button>
            <Button variant="outline" onClick={() => window.print()}>
              <Printer className="size-4" /> {t("tripManifest.exportPrint")}
            </Button>
          </div>
        </section>
      </div>

      <div className="hidden print:block">
        <h1 className="text-xl font-bold">{trip.title}</h1>
        <p className="mt-1 text-sm">
          {formatTripDate(trip.trip_date, lang)}
          {trip.departure_time &&
            ` · ${t("tourismTrip.departureTimeLabel")}: ${trip.departure_time}`}
          {trip.return_time && ` · ${t("tourismTrip.returnTimeLabel")}: ${trip.return_time}`}
        </p>
        <p className="mt-1 text-sm font-semibold">
          {t("tripManifest.seatsLabel")}: {liveSeatsTaken}/{seatsLabel}
        </p>
        {printableGroups.map(([pickup, passengers]) => (
          <div key={pickup} className="mt-4">
            <h2 className="font-semibold">{pickup}</h2>
            <table className="mt-2 w-full border-collapse text-sm">
              <thead>
                <tr>
                  <th className="border border-gray-400 p-1">#</th>
                  <th className="border border-gray-400 p-1">
                    {t("tripManifest.colPassengerName")}
                  </th>
                  <th className="border border-gray-400 p-1">
                    {t("tripManifest.colPassengerPhone")}
                  </th>
                  <th className="border border-gray-400 p-1">☐</th>
                </tr>
              </thead>
              <tbody>
                {passengers.map((p, i) => (
                  <tr key={i}>
                    <td className="border border-gray-400 p-1">{i + 1}</td>
                    <td className="border border-gray-400 p-1">{p.name}</td>
                    <td className="border border-gray-400 p-1">{p.phone}</td>
                    <td className="border border-gray-400 p-1"></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </div>
    </div>
  );
}

function bookingStatusLabel(status: TripBookingStatus, t: (key: string) => string): string {
  if (status === "pending") return t("tourismAdmin.filterStatusPending");
  if (status === "approved") return t("tourismAdmin.filterStatusApproved");
  if (status === "refunded") return t("tourismAdmin.filterStatusRefunded");
  return t("tourismAdmin.filterStatusRejected");
}

function StatTile({
  label,
  value,
  accent,
}: {
  label: string;
  value: number | string;
  accent?: boolean;
}) {
  return (
    <div className={`rounded-2xl border p-4 ${accent ? "border-gilded" : "border-border bg-card"}`}>
      <p className="text-xs tracking-widest text-muted-foreground uppercase">{label}</p>
      <p className={`mt-1 text-xl font-bold ${accent ? "text-gilded" : ""}`}>{value}</p>
    </div>
  );
}

function StatusBadge({ status, t }: { status: TripBookingStatus; t: (key: string) => string }) {
  const config: Record<TripBookingStatus, { label: string; className: string }> = {
    pending: {
      label: t("tourismAdmin.filterStatusPending"),
      className: "bg-warning text-warning-foreground",
    },
    approved: {
      label: t("tourismAdmin.filterStatusApproved"),
      className: "bg-success text-success-foreground",
    },
    rejected: {
      label: t("tourismAdmin.filterStatusRejected"),
      className: "bg-destructive text-destructive-foreground",
    },
    refunded: {
      label: t("tourismAdmin.filterStatusRefunded"),
      className: "bg-violet-600 text-white",
    },
  };
  const c = config[status];
  return <Badge className={c.className}>{c.label}</Badge>;
}

function FriendsCard({
  booking,
  t,
  busy,
  onApprove,
  onReject,
  onViewReceipt,
  onSendWhatsApp,
  onRefund,
}: {
  booking: TripBookingRow;
  t: (key: string) => string;
  busy: boolean;
  onApprove: () => void;
  onReject: () => void;
  onViewReceipt: () => void;
  onSendWhatsApp: () => void;
  onRefund: () => void;
}) {
  const passengers = [...booking.trip_booking_passengers].sort((a, b) => a.position - b.position);
  return (
    <div className="space-y-3 rounded-2xl border border-border p-4">
      <div className="flex items-center justify-between">
        <Badge className="bg-accent text-accent-foreground">
          {t("tourismAdmin.packageFriendsBadge")}
        </Badge>
        <StatusBadge status={booking.status} t={t} />
      </div>
      <ul className="space-y-1">
        {passengers.map((p) => (
          <li key={p.id} className="flex items-center justify-between gap-2 text-sm">
            <span>
              {p.position}. {p.full_name}
              {p.position === 1 && (
                <Badge className="btn-gold ms-2 align-middle">{t("tourismAdmin.lead")}</Badge>
              )}
            </span>
            <span className="text-xs text-muted-foreground">{p.phone}</span>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">
        {t("tourismAdmin.senderPhoneShort")}: {booking.sender_phone} ·{" "}
        {PAYMENT_METHOD_LABELS[booking.payment_method]} · {booking.amount} {t("common.egp")}
        {booking.pickup_point && ` · ${booking.pickup_point}`}
      </p>
      <RefundNote booking={booking} t={t} />
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={onViewReceipt}>
          {t("tourismAdmin.viewReceipt")}
        </Button>
        {booking.status === "pending" && (
          <>
            <Button size="sm" className="btn-gold" disabled={busy} onClick={onApprove}>
              <Check className="size-4" /> {t("common.accept")}
            </Button>
            <Button size="sm" variant="outline" disabled={busy} onClick={onReject}>
              <X className="size-4" /> {t("common.reject")}
            </Button>
          </>
        )}
        {booking.status === "approved" && (
          <>
            <Button size="sm" variant="outline" onClick={onSendWhatsApp}>
              {t("tourismAdmin.sendWhatsapp")}
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="border-destructive text-destructive"
              onClick={onRefund}
            >
              <RotateCcw className="size-4" /> {t("tourismAdmin.refund")}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

function StandardRow({
  booking,
  t,
  busy,
  onApprove,
  onReject,
  onViewReceipt,
  onSendWhatsApp,
  onRefund,
}: {
  booking: TripBookingRow;
  t: (key: string) => string;
  busy: boolean;
  onApprove: () => void;
  onReject: () => void;
  onViewReceipt: () => void;
  onSendWhatsApp: () => void;
  onRefund: () => void;
}) {
  const lead = leadOf(booking);
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-border p-4">
      <div className="flex-1">
        <p className="font-medium">{lead?.full_name ?? "—"}</p>
        <p className="text-xs text-muted-foreground">
          {lead?.phone ?? "—"} · {t("tourismAdmin.senderPhoneShort")}: {booking.sender_phone} ·{" "}
          {PAYMENT_METHOD_LABELS[booking.payment_method]} · {booking.amount} {t("common.egp")}
          {booking.pickup_point && ` · ${booking.pickup_point}`}
        </p>
      </div>
      <StatusBadge status={booking.status} t={t} />
      <RefundNote booking={booking} t={t} />
      <Button size="sm" variant="outline" onClick={onViewReceipt}>
        {t("tourismAdmin.viewReceipt")}
      </Button>
      {booking.status === "pending" && (
        <>
          <Button size="sm" className="btn-gold" disabled={busy} onClick={onApprove}>
            <Check className="size-4" /> {t("common.accept")}
          </Button>
          <Button size="sm" variant="outline" disabled={busy} onClick={onReject}>
            <X className="size-4" /> {t("common.reject")}
          </Button>
        </>
      )}
      {booking.status === "approved" && (
        <>
          <Button size="sm" variant="outline" onClick={onSendWhatsApp}>
            {t("tourismAdmin.sendWhatsapp")}
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="border-destructive text-destructive"
            onClick={onRefund}
          >
            <RotateCcw className="size-4" /> {t("tourismAdmin.refund")}
          </Button>
        </>
      )}
    </div>
  );
}

function RefundNote({ booking, t }: { booking: TripBookingRow; t: (key: string) => string }) {
  if (booking.status !== "refunded") return null;
  return (
    <p className="mt-1 text-xs text-violet-600" title={booking.refund_reason ?? undefined}>
      {t("tourismAdmin.refundedLine")}: {Number(booking.refund_amount)} {t("common.egp")}
      {booking.refund_reason ? ` · ${booking.refund_reason}` : ""}
    </p>
  );
}

function RefundDialog({
  booking,
  amount,
  reason,
  busy,
  valid,
  t,
  onAmount,
  onReason,
  onCancel,
  onConfirm,
}: {
  booking: TripBookingRow | null;
  amount: string;
  reason: string;
  busy: boolean;
  valid: boolean;
  t: (key: string) => string;
  onAmount: (v: string) => void;
  onReason: (v: string) => void;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const lead = booking ? leadOf(booking) : undefined;
  return (
    <Dialog open={booking !== null} onOpenChange={(open) => !open && !busy && onCancel()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("tourismAdmin.refundTitle")}</DialogTitle>
          <DialogDescription>{t("tourismAdmin.refundAmountHint")}</DialogDescription>
        </DialogHeader>
        {booking && (
          <div className="space-y-4">
            <div className="rounded-xl border border-border p-3 text-sm">
              <p className="font-semibold">{lead?.full_name ?? "—"}</p>
              <p className="text-xs text-muted-foreground">{lead?.phone ?? "—"}</p>
              <p className="mt-2 text-xs text-muted-foreground">
                {t("tourismAdmin.refundSeats")}: {booking.trip_booking_passengers.length} ·{" "}
                {t("tourismAdmin.refundPaid")}:{" "}
                <span className="font-bold text-foreground">
                  {Number(booking.amount)} {t("common.egp")}
                </span>
              </p>
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium" htmlFor="refund-amount">
                {t("tourismAdmin.refundAmountLabel")}
              </label>
              <Input
                id="refund-amount"
                type="number"
                inputMode="decimal"
                min={0}
                max={Number(booking.amount)}
                step="0.01"
                value={amount}
                onChange={(e) => onAmount(e.target.value)}
              />
              {!valid && amount.trim() !== "" && (
                <p className="text-xs text-destructive">{t("tourismAdmin.refundInvalidAmount")}</p>
              )}
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium" htmlFor="refund-reason">
                {t("tourismAdmin.refundReasonLabel")}
              </label>
              <Textarea
                id="refund-reason"
                rows={2}
                value={reason}
                placeholder={t("tourismAdmin.refundReasonPlaceholder")}
                onChange={(e) => onReason(e.target.value)}
              />
            </div>
            <p className="rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-sm font-medium text-destructive">
              {t("tourismAdmin.refundWarning")}
            </p>
          </div>
        )}
        <DialogFooter className="gap-2">
          <Button variant="outline" disabled={busy} onClick={onCancel}>
            {t("common.cancel")}
          </Button>
          <Button variant="destructive" disabled={busy || !valid} onClick={onConfirm}>
            {t("tourismAdmin.refundConfirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
