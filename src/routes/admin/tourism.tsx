import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { toast } from "sonner";
import { ArrowLeft, Ban, CheckCircle2, FileEdit, MapPin, Pencil, Plus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AdminGuard } from "@/components/admin/AdminGuard";
import { TripForm } from "@/components/admin/TripForm";
import { TripBookingsPanel } from "@/components/admin/TripBookingsPanel";
import { useLanguage } from "@/hooks/useLanguage";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatTripDate, type AdminTourismTrip, type TourismTripStatus } from "@/lib/tourismTrips";

const tourismSearchSchema = z.object({
  trip: z.string().optional().catch(undefined),
  tripStatus: z.string().optional().catch(undefined),
  package: z.string().optional().catch(undefined),
  status: z.string().optional().catch(undefined),
});

export const Route = createFileRoute("/admin/tourism")({
  head: () => ({ meta: [{ title: "الرحلات السياحية — Waleed & Talaat" }] }),
  validateSearch: (search: Record<string, unknown>) => {
    try {
      return tourismSearchSchema.parse(search);
    } catch {
      return {};
    }
  },
  component: () => (
    <AdminGuard requireAdmin>
      <TourismAdminPage />
    </AdminGuard>
  ),
});

const STATUS_BADGE_CLASS: Record<TourismTripStatus, string> = {
  draft: "bg-muted text-muted-foreground",
  active: "bg-success text-success-foreground",
  full: "bg-warning text-warning-foreground",
  closed: "bg-destructive text-destructive-foreground",
};

const FILTER_CHIPS: ("all" | TourismTripStatus)[] = ["all", "active", "draft", "closed"];

function TourismAdminPage() {
  const { t, lang } = useLanguage();
  const urlSearch = Route.useSearch();
  const navigate = Route.useNavigate();
  const setUrlParam = (patch: { trip?: string | undefined; tripStatus?: string | undefined }) =>
    void navigate({ search: (p) => ({ ...p, ...patch }), replace: true });

  const [trips, setTrips] = useState<AdminTourismTrip[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingTrip, setEditingTrip] = useState<AdminTourismTrip | null>(null);

  const tripStatusFilter: "all" | TourismTripStatus =
    urlSearch.tripStatus === "active" ||
    urlSearch.tripStatus === "draft" ||
    urlSearch.tripStatus === "closed"
      ? urlSearch.tripStatus
      : "all";

  // Only the very first load shows a spinner — a background refresh
  // (after saving, approving a booking, etc.) must never swap the
  // mounted list/form out for "loading…" and back.
  const firstLoadDone = useRef(false);
  const loadTrips = async () => {
    if (!firstLoadDone.current) setLoading(true);
    const { data, error } = await supabase.rpc("admin_list_tourism_trips");
    if (!firstLoadDone.current) setLoading(false);
    firstLoadDone.current = true;
    if (error) {
      toast.error(error.message);
      return;
    }
    setTrips((data as AdminTourismTrip[]) ?? []);
  };

  useEffect(() => {
    void loadTrips();
  }, []);

  const selectedTrip = urlSearch.trip ? trips.find((tr) => tr.id === urlSearch.trip) : undefined;

  const quickSetStatus = async (trip: AdminTourismTrip, newStatus: TourismTripStatus) => {
    if (newStatus === "closed" && !window.confirm(t("tripAdminList.confirmClose"))) return;
    setBusyId(trip.id);
    const { error } = await supabase
      .from("tourism_trips")
      .update({ status: newStatus })
      .eq("id", trip.id);
    setBusyId(null);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(t("tripAdminList.statusUpdated"));
    // "active" at capacity comes back as "full" — re-read rather than
    // optimistically trusting what we just sent.
    void loadTrips();
  };

  const openCreate = () => {
    setEditingTrip(null);
    setFormOpen(true);
  };
  const openEdit = (trip: AdminTourismTrip) => {
    setEditingTrip(trip);
    setFormOpen(true);
  };

  const filteredTrips = trips.filter((trip) => {
    if (tripStatusFilter === "all") return true;
    if (tripStatusFilter === "active") return trip.status === "active" || trip.status === "full";
    return trip.status === tripStatusFilter;
  });

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <div className="surface-navy shadow-luxe flex flex-wrap items-center justify-between gap-4 rounded-3xl p-6">
        <div>
          <p className="text-xs tracking-[0.25em] uppercase opacity-70">Admin</p>
          <h1 className="text-2xl font-bold">{t("tourismAdmin.title")}</h1>
        </div>
        <Link to="/admin" className="text-sm text-white/80 hover:text-white">
          <ArrowLeft className="me-1 inline size-4" /> {t("common.backToConsole")}
        </Link>
      </div>

      {selectedTrip ? (
        <div className="mt-6">
          <button
            type="button"
            className="mb-4 text-sm text-accent underline underline-offset-2"
            onClick={() => setUrlParam({ trip: undefined })}
          >
            <ArrowLeft className="me-1 inline size-4" /> {t("tripAdminList.backToList")}
          </button>
          <h2 className="mb-4 text-xl font-bold">{selectedTrip.title}</h2>
          <TripBookingsPanel trip={selectedTrip} onTripChanged={loadTrips} />
        </div>
      ) : (
        <div className="mt-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {FILTER_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => setUrlParam({ tripStatus: chip })}
                  className={`rounded-full border px-4 py-1.5 text-sm ${
                    tripStatusFilter === chip
                      ? "border-accent bg-accent text-accent-foreground"
                      : "border-input bg-background"
                  }`}
                >
                  {t(`tripAdminList.filter.${chip}`)}
                </button>
              ))}
            </div>
            <Button className="btn-gold" onClick={openCreate}>
              <Plus className="size-4" /> {t("tripAdminList.newTrip")}
            </Button>
          </div>

          {loading ? (
            <p className="text-sm text-muted-foreground">{t("common.loading")}</p>
          ) : filteredTrips.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("tripAdminList.noTrips")}</p>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2">
              {filteredTrips.map((trip) => {
                const seatsLabel = trip.max_seats === null ? "∞" : String(trip.max_seats);
                const seatPct =
                  trip.max_seats && trip.max_seats > 0
                    ? Math.min(100, (trip.seats_taken / trip.max_seats) * 100)
                    : 0;
                return (
                  <div
                    key={trip.id}
                    className="overflow-hidden rounded-3xl border border-border bg-card"
                  >
                    <div className="flex gap-4 p-5">
                      <div className="relative size-20 shrink-0 overflow-hidden rounded-xl bg-muted">
                        {trip.cover_image_url ? (
                          <img
                            src={trip.cover_image_url}
                            alt=""
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="surface-navy h-full w-full" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <h2 className="truncate font-bold">{trip.title}</h2>
                          <Badge className={STATUS_BADGE_CLASS[trip.status]}>
                            {t(`tripStatus.${trip.status}`)}
                          </Badge>
                        </div>
                        {trip.destination && (
                          <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                            <MapPin className="size-3" /> {trip.destination}
                          </p>
                        )}
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {formatTripDate(trip.trip_date, lang)}
                        </p>
                        <div className="mt-2 flex items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                            <div
                              className="h-full rounded-full bg-accent"
                              style={{ width: `${seatPct}%` }}
                            />
                          </div>
                          <span className="text-xs whitespace-nowrap text-muted-foreground">
                            {trip.seats_taken}/{seatsLabel}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 border-t border-border px-5 py-3 text-center text-xs">
                      <div className={trip.bookings_pending > 0 ? "text-warning font-bold" : ""}>
                        <p className="font-bold">{trip.bookings_pending}</p>
                        <p className="text-muted-foreground">{t("tourismAdmin.pendingCount")}</p>
                      </div>
                      <div>
                        <p className="font-bold">{trip.bookings_approved}</p>
                        <p className="text-muted-foreground">{t("tourismAdmin.approvedCount")}</p>
                      </div>
                      <div>
                        <p className="font-bold">
                          {trip.revenue_net ?? trip.revenue_approved} {t("common.egp")}
                        </p>
                        <p className="text-muted-foreground">
                          {trip.revenue_refunded
                            ? `${t("tourismAdmin.netRevenue")} (−${trip.revenue_refunded})`
                            : t("tourismAdmin.approvedRevenue")}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 border-t border-border p-4">
                      <Button
                        size="sm"
                        className="btn-gold"
                        onClick={() => setUrlParam({ trip: trip.id })}
                      >
                        {t("tripAdminList.openBookings")}
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => openEdit(trip)}>
                        <Pencil className="size-3.5" /> {t("tripAdminList.edit")}
                      </Button>
                      {trip.status !== "active" && trip.status !== "full" && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busyId === trip.id}
                          onClick={() => void quickSetStatus(trip, "active")}
                        >
                          <CheckCircle2 className="size-3.5" /> {t("tripAdminList.activate")}
                        </Button>
                      )}
                      {trip.status !== "draft" && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busyId === trip.id}
                          onClick={() => void quickSetStatus(trip, "draft")}
                        >
                          <FileEdit className="size-3.5" /> {t("tripAdminList.moveToDraft")}
                        </Button>
                      )}
                      {trip.status !== "closed" && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busyId === trip.id}
                          onClick={() => void quickSetStatus(trip, "closed")}
                        >
                          <Ban className="size-3.5" /> {t("tripAdminList.close")}
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      <TripForm open={formOpen} onOpenChange={setFormOpen} trip={editingTrip} onSaved={loadTrips} />
    </main>
  );
}
