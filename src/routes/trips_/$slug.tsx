import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, Hourglass, MapPin, UserX } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useLanguage } from "@/hooks/useLanguage";
import { useFormDraft } from "@/hooks/useFormDraft";
import {
  deleteDraftBlob,
  loadDraftBlob,
  saveDraftBlob,
  storedBlobToFile,
} from "@/lib/draftBlobStore";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  EGYPT_MOBILE_REGEX,
  LEAD_NAME_MIN_WORDS,
  OTHER_NAME_MIN_WORDS,
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS,
  formatTripDate,
  normalizeDigits,
  wordCount,
  type TourismTrip,
  type TripPackageType,
  type TripPaymentMethod,
} from "@/lib/tourismTrips";

export const Route = createFileRoute("/trips_/$slug")({
  head: () => ({
    meta: [
      { title: "رحلات سياحية — Waleed & Talaat" },
      { name: "description", content: "احجز مكانك في رحلاتنا السياحية." },
      { property: "og:title", content: "رحلات سياحية — Waleed & Talaat" },
      { property: "og:description", content: "احجز مكانك في رحلاتنا السياحية." },
    ],
  }),
  component: TripBookingPage,
});

type PassengerForm = { fullName: string; phone: string };

const emptyPassenger: PassengerForm = { fullName: "", phone: "" };

type BookingDraftData = {
  agreeChecked: boolean;
  termsAccepted: boolean;
  packageType: TripPackageType;
  standardPassenger: PassengerForm;
  friendsPassengers: PassengerForm[];
  pickupPoint: string;
  senderPhone: string;
  paymentMethod: TripPaymentMethod | "";
};

const defaultBookingDraft: BookingDraftData = {
  agreeChecked: false,
  termsAccepted: false,
  packageType: "standard",
  standardPassenger: emptyPassenger,
  friendsPassengers: Array.from({ length: 5 }, () => ({ ...emptyPassenger })),
  pickupPoint: "",
  senderPhone: "",
  paymentMethod: "",
};

// Mirrors submit_trip_booking()'s own rejection message so a stale tab
// (admin turned the offer off while the page was open) can be told
// apart from any other server error.
const FRIENDS_OFFER_UNAVAILABLE_MESSAGE = "عرض الصحاب غير متاح حالياً";

function TripBookingPage() {
  const { t, lang } = useLanguage();
  const { slug } = Route.useParams();
  const { user } = useAuth();
  const [trip, setTrip] = useState<TourismTrip | null | undefined>(undefined);

  // Per-device AND per-signed-in-user — a shared phone where a
  // different student signs in afterward must never see the previous
  // one's half-filled booking. "anon" covers the (normal, no login
  // required) guest-booking case.
  const draftKey = `tourism_booking_${slug}:${user?.id ?? "anon"}`;
  const draft = useFormDraft<BookingDraftData>(draftKey, defaultBookingDraft);
  const d = draft.value;
  const set = <K extends keyof BookingDraftData>(key: K, value: BookingDraftData[K]) =>
    draft.setValue((prev) => ({ ...prev, [key]: value }));
  const receiptBlobKey = `${draftKey}:receipt`;

  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [heroLoaded, setHeroLoaded] = useState(false);

  const fetchTrip = useCallback(async () => {
    const { data } = await supabase.rpc("get_open_tourism_trip", { p_slug: slug });
    setTrip((data as TourismTrip | null) ?? null);
  }, [slug]);

  useEffect(() => {
    void fetchTrip();
  }, [fetchTrip]);

  // Keep seats/offer/deadline in sync with the admin's live edits — a
  // tab left open shouldn't keep showing (or let someone submit) a
  // trip the admin has since closed, filled, or changed. This must
  // ONLY ever update `trip` itself — never any form field — or every
  // 60s (and every refocus) would re-trigger whatever reset the draft
  // was written to prevent in the first place.
  useEffect(() => {
    const onFocus = () => void fetchTrip();
    window.addEventListener("focus", onFocus);
    const interval = setInterval(() => void fetchTrip(), 60_000);
    return () => {
      window.removeEventListener("focus", onFocus);
      clearInterval(interval);
    };
  }, [fetchTrip]);

  // Once the (freshly-fetched, possibly restored-from-a-stale-draft)
  // trip is known, narrowly correct just the two fields that depend on
  // it — never touch passenger names/phones/payment method. Re-runs on
  // every trip refresh, but is a no-op once both fields already agree
  // with the current trip (setValue bails out via Object.is when the
  // updater returns the same object back).
  useEffect(() => {
    if (!trip) return;
    draft.setValue((prev) => {
      let next = prev;
      if (prev.pickupPoint && !trip.pickup_points.some((pp) => pp.name === prev.pickupPoint)) {
        next = { ...next, pickupPoint: "" };
      }
      if (prev.packageType === "friends" && !trip.is_friends_offer_active) {
        next = { ...next, packageType: "standard" };
      }
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trip]);

  // The receipt is a File — can't live in the localStorage draft — so
  // it's restored separately from IndexedDB once we know the key.
  const receiptRestoredRef = useRef(false);
  useEffect(() => {
    if (receiptRestoredRef.current) return;
    receiptRestoredRef.current = true;
    void loadDraftBlob(receiptBlobKey).then((stored) => {
      if (stored) setReceiptFile(storedBlobToFile(stored));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const resetDraft = () => {
    draft.clear();
    setReceiptFile(null);
    void deleteDraftBlob(receiptBlobKey);
  };

  const pickReceiptFile = (file: File | null) => {
    setReceiptFile(file);
    if (file) void saveDraftBlob(receiptBlobKey, file);
    else void deleteDraftBlob(receiptBlobKey);
  };

  const updateFriendPassenger = (index: number, field: keyof PassengerForm, value: string) => {
    set(
      "friendsPassengers",
      d.friendsPassengers.map((p, i) => (i === index ? { ...p, [field]: value } : p)),
    );
  };

  const submit = async () => {
    if (!trip) return;
    const canBookFriends =
      trip.is_friends_offer_active &&
      (trip.seats_left === null || trip.seats_left >= trip.friends_group_size);
    // Never submit "friends" once the offer (or its seat room) is off,
    // even if stale UI state somehow still says otherwise — the
    // server enforces this too, but there's no reason to rely on that
    // alone.
    const effectivePackageType: TripPackageType =
      d.packageType === "friends" && canBookFriends ? "friends" : "standard";
    const passengers =
      effectivePackageType === "standard" ? [d.standardPassenger] : d.friendsPassengers;

    if (trip.pickup_points.length > 0 && !d.pickupPoint) {
      toast.error(t("tourismTrip.choosePickupFirst"));
      return;
    }
    if (!d.paymentMethod) {
      toast.error(t("tourismTrip.choosePaymentMethodFirst"));
      return;
    }
    if (!receiptFile) {
      toast.error(t("tourismTrip.chooseReceiptFirst"));
      return;
    }
    if (!receiptFile.type.startsWith("image/")) {
      toast.error(t("tourismTrip.receiptNotImage"));
      return;
    }
    if (receiptFile.size > 8 * 1024 * 1024) {
      toast.error(t("tourismTrip.receiptTooLarge"));
      return;
    }

    for (let i = 0; i < passengers.length; i++) {
      const p = passengers[i]!;
      const minWords = i === 0 ? LEAD_NAME_MIN_WORDS : OTHER_NAME_MIN_WORDS;
      if (wordCount(p.fullName) < minWords) {
        toast.error(i === 0 ? t("tourismTrip.leadNameTooShort") : t("tourismTrip.nameTooShort"));
        return;
      }
      if (!EGYPT_MOBILE_REGEX.test(normalizeDigits(p.phone).replace(/\D/g, ""))) {
        toast.error(t("tourismTrip.phoneInvalid"));
        return;
      }
    }
    if (!EGYPT_MOBILE_REGEX.test(normalizeDigits(d.senderPhone).replace(/\D/g, ""))) {
      toast.error(t("tourismTrip.phoneInvalid"));
      return;
    }

    setBusy(true);
    const ext = receiptFile.name.split(".").pop() ?? "jpg";
    const path = `${crypto.randomUUID()}.${ext}`;
    const { error: uploadError } = await supabase.storage
      .from("trip-receipts")
      .upload(path, receiptFile);
    if (uploadError) {
      setBusy(false);
      toast.error(t("tourismTrip.uploadFailed"));
      return;
    }

    const { error } = await supabase.rpc("submit_trip_booking", {
      p_trip_id: trip.id,
      p_package: effectivePackageType,
      p_sender_phone: normalizeDigits(d.senderPhone),
      p_payment_method: d.paymentMethod,
      p_receipt_path: path,
      p_passengers: passengers.map((p) => ({
        full_name: p.fullName.trim(),
        phone: normalizeDigits(p.phone),
      })),
      p_pickup_point: d.pickupPoint || null,
    });
    setBusy(false);
    if (error) {
      toast.error(error.message || t("tourismTrip.errorGeneric"));
      if (error.message === FRIENDS_OFFER_UNAVAILABLE_MESSAGE) set("packageType", "standard");
      // The server re-checked seats/deadline/status at submit time —
      // whatever it found, refresh so the page reflects it instead of
      // just showing a toast over stale numbers.
      void fetchTrip();
      return;
    }
    draft.clear();
    void deleteDraftBlob(receiptBlobKey);
    setSent(true);
  };

  if (trip === undefined) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-16 text-muted-foreground">
        {t("common.loading")}
      </main>
    );
  }

  if (trip === null) {
    return (
      <main className="surface-navy flex min-h-[calc(100vh-64px)] items-center justify-center px-4 py-12">
        <div className="shadow-luxe w-full max-w-md rounded-3xl bg-card p-8 text-center text-card-foreground">
          <Hourglass className="text-accent mx-auto size-10" />
          <h1 className="mt-4 text-xl font-bold">{t("tourismTrip.notFound")}</h1>
          <Link to="/tourism" className="mt-4 inline-block">
            <Button variant="outline">{t("tourismTrip.backToListLink")}</Button>
          </Link>
        </div>
      </main>
    );
  }

  const friendsOfferActive = trip.is_friends_offer_active;
  const isFull = trip.seats_left === 0;
  const canBookFriends =
    friendsOfferActive && (trip.seats_left === null || trip.seats_left >= trip.friends_group_size);
  const effectivePackageType: TripPackageType =
    d.packageType === "friends" && canBookFriends ? "friends" : "standard";
  const visibleTerms = friendsOfferActive
    ? trip.terms
    : trip.terms.filter((term) => !term.includes("الصحاب"));

  return (
    <main className="min-h-[calc(100vh-64px)]">
      <div className="mx-auto max-w-2xl px-4 pt-6">
        <div className="relative aspect-[4/3] overflow-hidden rounded-3xl bg-muted sm:aspect-[16/9]">
          {trip.cover_image_url ? (
            <img
              src={trip.cover_image_url}
              alt={trip.title}
              fetchPriority="high"
              onLoad={() => setHeroLoaded(true)}
              className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${
                heroLoaded ? "opacity-100" : "opacity-0"
              }`}
              style={{ objectPosition: "center 60%" }}
            />
          ) : (
            <div className="surface-navy absolute inset-0" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-5 text-white">
            <h1 className="text-2xl font-bold drop-shadow-lg sm:text-3xl">{trip.title}</h1>
            {(trip.subtitle || trip.destination) && (
              <p className="mt-1 flex items-center gap-1.5 text-sm opacity-90 drop-shadow-lg">
                {trip.destination && <MapPin className="size-3.5" />}
                {trip.subtitle ?? trip.destination}
              </p>
            )}
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-semibold drop-shadow-lg">
              <span>{formatTripDate(trip.trip_date, lang)}</span>
              {trip.departure_time && (
                <>
                  <span className="opacity-60">•</span>
                  <span>
                    {t("tourismTrip.departureTimeLabel")}: {trip.departure_time}
                  </span>
                </>
              )}
              {trip.return_time && (
                <>
                  <span className="opacity-60">•</span>
                  <span>
                    {t("tourismTrip.returnTimeLabel")}: {trip.return_time}
                  </span>
                </>
              )}
              <span className="opacity-60">•</span>
              <span>
                {trip.price} {t("common.egp")}
              </span>
              {trip.seats_left !== null && (
                <Badge
                  className={
                    trip.seats_left <= 5
                      ? "bg-warning text-warning-foreground"
                      : "bg-success text-success-foreground"
                  }
                >
                  {t("tourismTrip.seatsLeftPrefix")} {trip.seats_left}{" "}
                  {t("tourismTrip.seatsLeftSuffix")}
                </Badge>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-2xl space-y-5 px-4 py-8">
        {trip.description && (
          <div className="rounded-3xl border border-border bg-card p-6 text-sm text-card-foreground">
            {trip.description}
          </div>
        )}

        {trip.itinerary.length > 0 && (
          <div className="rounded-3xl border border-border bg-card p-6">
            <h2 className="mb-3 font-semibold">{t("tourismTrip.programTitle")}</h2>
            <ol className="space-y-2">
              {trip.itinerary.map((step, i) => (
                <li key={i} className="flex gap-3 text-sm">
                  <span className="shrink-0 font-semibold text-accent">{step.time}</span>
                  <span>{step.activity}</span>
                </li>
              ))}
            </ol>
          </div>
        )}

        {(trip.includes.length > 0 || trip.excludes.length > 0) && (
          <div className="grid gap-4 sm:grid-cols-2">
            {trip.includes.length > 0 && (
              <div className="rounded-3xl border border-border bg-card p-6">
                <h2 className="mb-3 font-semibold">{t("tourismTrip.includesTitle")}</h2>
                <ul className="space-y-1.5 text-sm">
                  {trip.includes.map((item, i) => (
                    <li key={i} className="flex gap-2">
                      <CheckCircle2 className="text-success mt-0.5 size-4 shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {trip.excludes.length > 0 && (
              <div className="rounded-3xl border border-border bg-card p-6">
                <h2 className="mb-3 font-semibold">{t("tourismTrip.excludesTitle")}</h2>
                <ul className="space-y-1.5 text-sm">
                  {trip.excludes.map((item, i) => (
                    <li key={i} className="flex gap-2">
                      <UserX className="text-destructive mt-0.5 size-4 shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {sent ? (
          <div className="shadow-luxe rounded-3xl bg-card p-8 text-center text-card-foreground">
            <CheckCircle2 className="text-success mx-auto size-10" />
            <h2 className="mt-4 text-xl font-bold">{t("tourismTrip.successTitle")}</h2>
            <p className="mt-2 text-sm text-muted-foreground">{t("tourismTrip.successBody")}</p>
          </div>
        ) : isFull ? (
          <div className="shadow-luxe rounded-3xl bg-card p-8 text-center text-card-foreground">
            <UserX className="text-destructive mx-auto size-10" />
            <h2 className="mt-4 text-xl font-bold">{t("tourismTrip.seatsFullTitle")}</h2>
            <p className="mt-2 text-sm text-muted-foreground">{t("tourismTrip.seatsFullBody")}</p>
          </div>
        ) : (
          <div className="shadow-luxe space-y-5 rounded-3xl bg-card p-6 text-card-foreground">
            {friendsOfferActive && (
              <div className="space-y-2">
                <Label>{t("tourismTrip.packageTitle")}</Label>
                <RadioGroup
                  value={effectivePackageType}
                  onValueChange={(v) => set("packageType", v as TripPackageType)}
                  className="grid gap-3"
                >
                  <label
                    className={`flex cursor-pointer items-center gap-3 rounded-2xl border p-4 ${
                      effectivePackageType === "standard"
                        ? "border-accent bg-accent/5"
                        : "border-border"
                    }`}
                  >
                    <RadioGroupItem value="standard" />
                    <span className="font-semibold">
                      {t("tourismTrip.packageStandardTitle")} - {trip.price} {t("common.egp")}
                    </span>
                  </label>
                  <label
                    className={`flex cursor-pointer items-center gap-3 rounded-2xl border p-4 ${
                      !canBookFriends
                        ? "cursor-not-allowed border-border opacity-50"
                        : effectivePackageType === "friends"
                          ? "border-accent bg-accent/5"
                          : "border-border"
                    }`}
                  >
                    <RadioGroupItem value="friends" disabled={!canBookFriends} />
                    <span className="font-semibold">
                      {t("tourismTrip.packageFriendsTitle")} -{" "}
                      {t("tourismTrip.packageFriendsTotalPrefix")} {trip.friends_price}{" "}
                      {t("common.egp")} {t("tourismTrip.packageFriendsForLabel")}{" "}
                      {trip.friends_group_size} {t("tourismTrip.packageFriendsTotalSuffix")}
                    </span>
                  </label>
                </RadioGroup>
              </div>
            )}

            {effectivePackageType === "standard" ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>{t("tourismTrip.fullNameLabel")}</Label>
                  <Input
                    value={d.standardPassenger.fullName}
                    onChange={(e) =>
                      set("standardPassenger", { ...d.standardPassenger, fullName: e.target.value })
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label>{t("tourismTrip.phoneLabel")}</Label>
                  <Input
                    inputMode="tel"
                    value={d.standardPassenger.phone}
                    onChange={(e) =>
                      set("standardPassenger", {
                        ...d.standardPassenger,
                        phone: normalizeDigits(e.target.value),
                      })
                    }
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-sm font-medium text-destructive">
                  {t("tourismTrip.friendsWarningPrefix")} ({trip.friends_price} {t("common.egp")}){" "}
                  {t("tourismTrip.friendsWarningSuffix")}
                </div>
                <div className="rounded-xl border border-dashed border-accent/50 bg-accent/5 p-3 text-sm">
                  {t("tourismTrip.friendsInfoNote")}
                </div>
                {d.friendsPassengers.map((p, i) => (
                  <div key={i} className="space-y-2 rounded-xl border border-border p-3">
                    <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                      {i === 0
                        ? t("tourismTrip.leadPersonLabel")
                        : `${t("tourismTrip.passengerLabel")} ${i + 1}`}
                    </p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-2">
                        <Label>{t("tourismTrip.fullNameLabel")}</Label>
                        <Input
                          value={p.fullName}
                          onChange={(e) => updateFriendPassenger(i, "fullName", e.target.value)}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>{t("tourismTrip.phoneLabel")}</Label>
                        <Input
                          inputMode="tel"
                          value={p.phone}
                          onChange={(e) =>
                            updateFriendPassenger(i, "phone", normalizeDigits(e.target.value))
                          }
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {trip.pickup_points.length > 0 && (
              <div className="space-y-2">
                <Label>{t("tourismTrip.pickupPointLabel")}</Label>
                <select
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                  value={d.pickupPoint}
                  onChange={(e) => set("pickupPoint", e.target.value)}
                >
                  <option value="" disabled>
                    {t("tourismTrip.pickupPointLabel")}
                  </option>
                  {trip.pickup_points.map((pp) => (
                    <option key={pp.name} value={pp.name}>
                      {pp.name} — {pp.time}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="space-y-2">
              <Label>{t("tourismTrip.senderPhoneLabel")}</Label>
              <Input
                inputMode="tel"
                value={d.senderPhone}
                onChange={(e) => set("senderPhone", normalizeDigits(e.target.value))}
              />
            </div>

            {trip.payment_instructions && (
              <div className="rounded-xl border border-dashed border-accent/50 bg-accent/5 p-3 text-sm">
                {trip.payment_instructions}
              </div>
            )}

            <div className="space-y-2">
              <Label>{t("tourismTrip.paymentMethodLabel")}</Label>
              <div className="grid grid-cols-2 gap-2">
                {PAYMENT_METHODS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => set("paymentMethod", m)}
                    className={`rounded-md border px-3 py-2 text-sm ${
                      d.paymentMethod === m
                        ? "border-accent bg-accent text-accent-foreground"
                        : "border-input bg-background"
                    }`}
                  >
                    {PAYMENT_METHOD_LABELS[m]}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <Label>{t("tourismTrip.receiptUploadLabel")}</Label>
              <Input
                type="file"
                accept="image/*"
                onChange={(e) => pickReceiptFile(e.target.files?.[0] ?? null)}
              />
              {receiptFile && <p className="text-xs text-muted-foreground">{receiptFile.name}</p>}
            </div>

            <Button
              className="btn-gold w-full"
              disabled={busy || !d.termsAccepted}
              onClick={() => void submit()}
            >
              {busy ? t("tourismTrip.submitting") : t("tourismTrip.submit")}
            </Button>

            <button
              type="button"
              onClick={resetDraft}
              className="w-full text-center text-xs text-muted-foreground underline"
            >
              {t("tourismTrip.resetDraft")}
            </button>
          </div>
        )}
      </div>

      <Dialog open={!d.termsAccepted && !sent && !isFull} onOpenChange={() => {}}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("tourismTrip.termsTitle")}</DialogTitle>
          </DialogHeader>
          <ul className="max-h-64 space-y-2 overflow-y-auto text-sm">
            {visibleTerms.map((term, i) => (
              <li key={i} className="flex gap-2">
                <span>•</span>
                <span>{term}</span>
              </li>
            ))}
          </ul>
          <div className="flex items-center gap-2 pt-2">
            <Checkbox
              id="trip-terms-agree"
              checked={d.agreeChecked}
              onCheckedChange={(v) => set("agreeChecked", !!v)}
            />
            <Label htmlFor="trip-terms-agree">{t("tourismTrip.termsAgree")}</Label>
          </div>
          <DialogFooter>
            <Button
              className="btn-gold w-full"
              disabled={!d.agreeChecked}
              onClick={() => set("termsAccepted", true)}
            >
              {t("tourismTrip.continue")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}
