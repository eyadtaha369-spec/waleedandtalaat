import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { CalendarClock, MapPin, Palmtree } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useLanguage } from "@/hooks/useLanguage";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatTripDate, type TourismTrip } from "@/lib/tourismTrips";

export const Route = createFileRoute("/tourism")({
  head: () => ({
    meta: [
      { title: "رحلات سياحية — Waleed & Talaat" },
      { name: "description", content: "تصفح واحجز رحلاتنا السياحية المتاحة." },
    ],
  }),
  component: TourismListPage,
});

function TourismListPage() {
  const { t, lang } = useLanguage();
  // undefined = still loading; [] = loaded, genuinely empty.
  const [trips, setTrips] = useState<TourismTrip[] | undefined>(undefined);

  const fetchTrips = useCallback(async () => {
    const { data } = await supabase.rpc("list_open_tourism_trips");
    setTrips((data as TourismTrip[] | null) ?? []);
  }, []);

  useEffect(() => {
    void fetchTrips();
  }, [fetchTrips]);

  // Seats/deadlines can change while this tab just sits open.
  useEffect(() => {
    const onFocus = () => void fetchTrips();
    window.addEventListener("focus", onFocus);
    const interval = setInterval(() => void fetchTrips(), 60_000);
    return () => {
      window.removeEventListener("focus", onFocus);
      clearInterval(interval);
    };
  }, [fetchTrips]);

  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <div className="surface-navy shadow-luxe rounded-3xl p-6">
        <p className="text-xs tracking-[0.25em] uppercase opacity-70">{t("tourism.subtitle")}</p>
        <h1 className="text-2xl font-bold">{t("tourism.title")}</h1>
      </div>

      <div className="mt-6">
        {trips === undefined ? (
          <p className="text-sm text-muted-foreground">{t("common.loading")}</p>
        ) : trips.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-border bg-card p-12 text-center">
            <Palmtree className="text-muted-foreground size-10" />
            <p className="text-sm font-medium text-muted-foreground">{t("tourism.emptyTitle")}</p>
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2">
            {trips.map((trip) => (
              <div
                key={trip.id}
                className="overflow-hidden rounded-3xl border border-border bg-card"
              >
                <div className="relative h-36 bg-muted">
                  {trip.cover_image_url ? (
                    <img
                      src={trip.cover_image_url}
                      alt={trip.title}
                      className="absolute inset-0 h-full w-full object-cover"
                    />
                  ) : (
                    <div className="surface-navy absolute inset-0" />
                  )}
                  {trip.seats_left !== null && (
                    <Badge
                      className={`absolute top-3 end-3 ${
                        trip.seats_left <= 5
                          ? "bg-warning text-warning-foreground"
                          : "bg-success text-success-foreground"
                      }`}
                    >
                      {t("tourismTrip.seatsLeftPrefix")} {trip.seats_left}{" "}
                      {t("tourismTrip.seatsLeftSuffix")}
                    </Badge>
                  )}
                </div>
                <div className="space-y-2 p-5">
                  <h2 className="text-lg font-bold">{trip.title}</h2>
                  {trip.destination && (
                    <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                      <MapPin className="size-3.5" /> {trip.destination}
                    </p>
                  )}
                  <p className="text-sm font-semibold">
                    {formatTripDate(trip.trip_date, lang)} · {trip.price} {t("common.egp")}
                  </p>
                  {trip.booking_deadline && (
                    <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <CalendarClock className="size-3.5" />
                      {t("tourismTrip.deadlineLabel")}:{" "}
                      {new Date(trip.booking_deadline).toLocaleDateString(
                        lang === "ar" ? "ar-EG" : "en-GB",
                      )}
                    </p>
                  )}
                  <Link to="/trips/$slug" params={{ slug: trip.slug }}>
                    <Button className="btn-gold mt-2 w-full">{t("tourismTrip.bookNow")}</Button>
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
