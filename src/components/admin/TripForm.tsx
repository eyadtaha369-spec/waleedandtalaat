import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, Plus, Trash2, Upload } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useLanguage } from "@/hooks/useLanguage";
import { useFormDraft } from "@/hooks/useFormDraft";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { cairoLocalToIso, isoToCairoLocal } from "@/lib/schedule";
import type {
  AdminTourismTrip,
  ItineraryItem,
  PickupPoint,
  TourismTripStatus,
} from "@/lib/tourismTrips";

const COVER_MAX_BYTES = 5 * 1024 * 1024;
const COVER_ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];
// Only these three are ever chosen by an admin — "full" is a
// trigger-maintained consequence of seats filling up, not a status
// anyone sets directly.
const SELECTABLE_STATUSES: TourismTripStatus[] = ["draft", "active", "closed"];

type TripDraftData = {
  title: string;
  subtitle: string;
  destination: string;
  description: string;
  tripDate: string;
  departureTime: string;
  returnTime: string;
  bookingDeadline: string;
  price: string;
  maxSeats: string;
  status: TourismTripStatus;
  coverImageUrl: string | null;
  pickupPoints: PickupPoint[];
  itinerary: ItineraryItem[];
  includes: string[];
  excludes: string[];
  paymentInstructions: string;
  termsText: string;
  groupLink: string;
  friendsActive: boolean;
  friendsPrice: string;
  friendsGroupSize: string;
  friendsOpen: boolean;
};

function defaultsFromTrip(trip: AdminTourismTrip | null): TripDraftData {
  return {
    title: trip?.title ?? "",
    subtitle: trip?.subtitle ?? "",
    destination: trip?.destination ?? "",
    description: trip?.description ?? "",
    tripDate: trip?.trip_date ?? "",
    departureTime: trip?.departure_time ?? "",
    returnTime: trip?.return_time ?? "",
    bookingDeadline: trip?.booking_deadline ? isoToCairoLocal(trip.booking_deadline) : "",
    price: trip ? String(trip.price) : "",
    maxSeats: trip?.max_seats != null ? String(trip.max_seats) : "",
    status: trip && trip.status !== "full" ? trip.status : "draft",
    coverImageUrl: trip?.cover_image_url ?? null,
    pickupPoints: trip?.pickup_points ?? [],
    itinerary: trip?.itinerary ?? [],
    includes: trip?.includes ?? [],
    excludes: trip?.excludes ?? [],
    paymentInstructions: trip?.payment_instructions ?? "",
    termsText: trip?.terms?.join("\n") ?? "",
    // Not part of the trip row (lives in tourism_trip_secrets) — fetched
    // separately below once we know we're not showing a restored draft.
    groupLink: "",
    friendsActive: trip?.is_friends_offer_active ?? false,
    friendsPrice: trip ? String(trip.friends_price) : "",
    friendsGroupSize: trip ? String(trip.friends_group_size) : "5",
    friendsOpen: trip?.is_friends_offer_active ?? false,
  };
}

type TripFormProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trip: AdminTourismTrip | null; // null = create mode
  onSaved: () => void;
};

export function TripForm({ open, onOpenChange, trip, onSaved }: TripFormProps) {
  const { t } = useLanguage();
  const [saving, setSaving] = useState(false);
  const [coverUploading, setCoverUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const draftKey = trip ? `admin_trip_setup_${trip.id}` : "admin_trip_setup";
  const draft = useFormDraft<TripDraftData>(draftKey, defaultsFromTrip(trip));
  const d = draft.value;
  const set = <K extends keyof TripDraftData>(key: K, value: TripDraftData[K]) =>
    draft.setValue((prev) => ({ ...prev, [key]: value }));

  // The WhatsApp group link lives in a separate table, not the trip
  // row, so it isn't part of `defaultsFromTrip` — fetch it once per
  // edit session, but only when we're NOT showing a restored draft
  // (which may already hold an in-progress, unsaved edit to it).
  useEffect(() => {
    if (!trip || draft.restored) return;
    void supabase
      .from("tourism_trip_secrets")
      .select("whatsapp_group_link")
      .eq("trip_id", trip.id)
      .maybeSingle()
      .then(({ data }) => {
        draft.setValue((prev) => ({ ...prev, groupLink: data?.whatsapp_group_link ?? "" }));
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trip?.id, draft.restored]);

  const resetDraft = () => draft.clear();

  const onCoverPick = async (file: File | null) => {
    if (!file) return;
    if (!COVER_ALLOWED_TYPES.includes(file.type)) {
      toast.error(t("tripForm.coverTypeError"));
      return;
    }
    if (file.size > COVER_MAX_BYTES) {
      toast.error(t("tripForm.coverSizeError"));
      return;
    }
    setCoverUploading(true);
    const ext = file.name.split(".").pop() ?? "jpg";
    const path = `${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage.from("tourism-covers").upload(path, file);
    setCoverUploading(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    const { data } = supabase.storage.from("tourism-covers").getPublicUrl(path);
    set("coverImageUrl", data.publicUrl);
  };

  const addPickupPoint = () => set("pickupPoints", [...d.pickupPoints, { name: "", time: "" }]);
  const addItineraryRow = () => set("itinerary", [...d.itinerary, { time: "", activity: "" }]);
  const addIncludeRow = () => set("includes", [...d.includes, ""]);
  const addExcludeRow = () => set("excludes", [...d.excludes, ""]);

  function move<T>(arr: T[], index: number, dir: -1 | 1): T[] {
    const next = [...arr];
    const target = index + dir;
    if (target < 0 || target >= next.length) return arr;
    [next[index], next[target]] = [next[target]!, next[index]!];
    return next;
  }

  const save = async () => {
    const trimmedTitle = d.title.trim();
    const trimmedDestination = d.destination.trim();
    const priceNum = Number(d.price);
    if (!trimmedTitle) {
      toast.error(t("tripForm.titleRequired"));
      return;
    }
    if (!trimmedDestination) {
      toast.error(t("tripForm.destinationRequired"));
      return;
    }
    if (!d.tripDate) {
      toast.error(t("tripForm.dateRequired"));
      return;
    }
    if (!Number.isFinite(priceNum) || priceNum < 0) {
      toast.error(t("tripForm.priceInvalid"));
      return;
    }
    const maxSeatsNum = Number(d.maxSeats);
    if (!Number.isInteger(maxSeatsNum) || maxSeatsNum < 1) {
      toast.error(t("tripForm.maxSeatsInvalid"));
      return;
    }
    const currentSeatsTaken = trip?.seats_taken ?? 0;
    if (maxSeatsNum < currentSeatsTaken) {
      toast.error(`${t("tripForm.maxSeatsBelowTakenPrefix")} ${currentSeatsTaken}`);
      return;
    }
    const cleanPickupPoints = d.pickupPoints
      .map((p) => ({ name: p.name.trim(), time: p.time.trim() }))
      .filter((p) => p.name !== "");
    const cleanItinerary = d.itinerary
      .map((i) => ({ time: i.time.trim(), activity: i.activity.trim() }))
      .filter((i) => i.time !== "" || i.activity !== "");
    const cleanIncludes = d.includes.map((s) => s.trim()).filter(Boolean);
    const cleanExcludes = d.excludes.map((s) => s.trim()).filter(Boolean);
    const terms = d.termsText
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
    const friendsPriceNum = Number(d.friendsPrice) || 0;
    const friendsGroupSizeNum = Number(d.friendsGroupSize) || 5;

    if (d.status === "closed" && trip?.status !== "closed") {
      if (!window.confirm(t("tripForm.confirmClose"))) return;
    }

    setSaving(true);
    const payload = {
      title: trimmedTitle,
      subtitle: d.subtitle.trim() || null,
      destination: trimmedDestination,
      description: d.description.trim() || null,
      trip_date: d.tripDate,
      departure_time: d.departureTime.trim() || null,
      return_time: d.returnTime.trim() || null,
      booking_deadline: d.bookingDeadline ? cairoLocalToIso(d.bookingDeadline) : null,
      price_per_person: priceNum,
      max_seats: maxSeatsNum,
      cover_image_url: d.coverImageUrl,
      pickup_points: cleanPickupPoints,
      itinerary: cleanItinerary,
      includes: cleanIncludes,
      excludes: cleanExcludes,
      payment_instructions: d.paymentInstructions.trim() || null,
      terms,
      status: d.status,
      is_friends_offer_active: d.friendsActive,
      friends_price: friendsPriceNum,
      friends_group_size: friendsGroupSizeNum,
    };

    let tripId: string;
    if (trip) {
      tripId = trip.id;
      const { error: tripError } = await supabase
        .from("tourism_trips")
        .update(payload)
        .eq("id", trip.id);
      if (tripError) {
        setSaving(false);
        toast.error(tripError.message);
        return;
      }
    } else {
      const { data: inserted, error: tripError } = await supabase
        .from("tourism_trips")
        .insert(payload)
        .select("id")
        .single();
      if (tripError || !inserted) {
        setSaving(false);
        toast.error(tripError?.message ?? "Could not create trip");
        return;
      }
      tripId = inserted.id;
    }

    // Keyed by trip_id either way now — on create, that id only exists
    // after the insert above, which is also why the WhatsApp link used
    // to only save on edit; fixed by upserting here regardless.
    const { error: secretError } = await supabase
      .from("tourism_trip_secrets")
      .upsert(
        { trip_id: tripId, whatsapp_group_link: d.groupLink.trim() || null },
        { onConflict: "trip_id" },
      );
    if (secretError) {
      setSaving(false);
      toast.error(secretError.message);
      return;
    }

    setSaving(false);
    toast.success(trip ? t("tripForm.savedToast") : t("tripForm.createdToast"));
    const savedGroupLink = d.groupLink;
    draft.clear();
    // The group link lives outside `defaultsFromTrip` (fetched
    // separately, only once per trip id) — clear() alone would reset
    // it to "", so reopening this same trip right after saving (the
    // component never unmounts) would wrongly show it as empty.
    draft.setValue((prev) => ({ ...prev, groupLink: savedGroupLink }));
    onOpenChange(false);
    onSaved();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{trip ? t("tripForm.editTitle") : t("tripForm.createTitle")}</DialogTitle>
        </DialogHeader>

        {draft.restored && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-accent/50 bg-accent/5 p-3 text-sm">
            <span>{t("tripForm.draftRestored")}</span>
            <Button type="button" size="sm" variant="outline" onClick={resetDraft}>
              {t("tripForm.draftReset")}
            </Button>
          </div>
        )}

        <div className="space-y-4">
          <div className="space-y-2">
            <Label>{t("tripForm.coverLabel")}</Label>
            <div className="flex items-center gap-3">
              <div className="relative h-20 w-32 shrink-0 overflow-hidden rounded-xl border border-border bg-muted">
                {d.coverImageUrl ? (
                  <img src={d.coverImageUrl} alt="" className="h-full w-full object-cover" />
                ) : (
                  <div className="surface-navy h-full w-full" />
                )}
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => void onCoverPick(e.target.files?.[0] ?? null)}
              />
              <Button
                type="button"
                variant="outline"
                disabled={coverUploading}
                onClick={() => fileRef.current?.click()}
              >
                <Upload className="size-4" />{" "}
                {coverUploading ? t("common.loading") : t("tripForm.coverUpload")}
              </Button>
              {d.coverImageUrl && (
                <Button type="button" variant="ghost" onClick={() => set("coverImageUrl", null)}>
                  {t("tripForm.coverRemove")}
                </Button>
              )}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>{t("tripForm.titleLabel")}</Label>
              <Input value={d.title} onChange={(e) => set("title", e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>{t("tripForm.subtitleLabel")}</Label>
              <Input value={d.subtitle} onChange={(e) => set("subtitle", e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>{t("tripForm.destinationLabel")}</Label>
              <Input value={d.destination} onChange={(e) => set("destination", e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>{t("tripForm.statusLabel")}</Label>
              <select
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                value={d.status}
                onChange={(e) => set("status", e.target.value as TourismTripStatus)}
              >
                {SELECTABLE_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {t(`tripStatus.${s}`)}
                  </option>
                ))}
              </select>
              {trip?.status === "full" && (
                <p className="text-xs text-muted-foreground">{t("tripForm.statusFullNote")}</p>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <Label>{t("tripForm.descriptionLabel")}</Label>
            <Textarea
              value={d.description}
              onChange={(e) => set("description", e.target.value)}
              rows={3}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-2">
              <Label>{t("tripForm.dateLabel")}</Label>
              <Input
                type="date"
                value={d.tripDate}
                onChange={(e) => set("tripDate", e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>{t("tripForm.departureTimeLabel")}</Label>
              <Input
                placeholder="05:00 ص"
                value={d.departureTime}
                onChange={(e) => set("departureTime", e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>{t("tripForm.returnTimeLabel")}</Label>
              <Input
                placeholder="10:00 م"
                value={d.returnTime}
                onChange={(e) => set("returnTime", e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-2">
              <Label>{t("tripForm.priceLabel")}</Label>
              <Input
                type="number"
                min={0}
                value={d.price}
                onChange={(e) => set("price", e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>{t("tripForm.maxSeatsLabel")}</Label>
              <Input
                type="number"
                min={1}
                value={d.maxSeats}
                onChange={(e) => set("maxSeats", e.target.value)}
              />
              {trip && (
                <p className="text-xs text-muted-foreground">
                  {t("tripForm.seatsTakenNowPrefix")} {trip.seats_taken}
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label>{t("tripForm.bookingDeadlineLabel")}</Label>
              <Input
                type="datetime-local"
                value={d.bookingDeadline}
                onChange={(e) => set("bookingDeadline", e.target.value)}
              />
            </div>
          </div>

          <ArrayBuilder
            label={t("tripForm.pickupPointsLabel")}
            rows={d.pickupPoints}
            onAdd={addPickupPoint}
            onRemove={(i) =>
              set(
                "pickupPoints",
                d.pickupPoints.filter((_, idx) => idx !== i),
              )
            }
            onMove={(i, dir) => set("pickupPoints", move(d.pickupPoints, i, dir))}
            renderRow={(row, i) => (
              <>
                <Input
                  placeholder={t("tripForm.pickupNamePlaceholder")}
                  value={row.name}
                  onChange={(e) =>
                    set(
                      "pickupPoints",
                      d.pickupPoints.map((r, idx) =>
                        idx === i ? { ...r, name: e.target.value } : r,
                      ),
                    )
                  }
                />
                <Input
                  placeholder={t("tripForm.pickupTimePlaceholder")}
                  value={row.time}
                  onChange={(e) =>
                    set(
                      "pickupPoints",
                      d.pickupPoints.map((r, idx) =>
                        idx === i ? { ...r, time: e.target.value } : r,
                      ),
                    )
                  }
                />
              </>
            )}
          />

          <ArrayBuilder
            label={t("tripForm.itineraryLabel")}
            rows={d.itinerary}
            onAdd={addItineraryRow}
            onRemove={(i) =>
              set(
                "itinerary",
                d.itinerary.filter((_, idx) => idx !== i),
              )
            }
            onMove={(i, dir) => set("itinerary", move(d.itinerary, i, dir))}
            renderRow={(row, i) => (
              <>
                <Input
                  className="max-w-28"
                  placeholder={t("tripForm.itineraryTimePlaceholder")}
                  value={row.time}
                  onChange={(e) =>
                    set(
                      "itinerary",
                      d.itinerary.map((r, idx) => (idx === i ? { ...r, time: e.target.value } : r)),
                    )
                  }
                />
                <Input
                  placeholder={t("tripForm.itineraryActivityPlaceholder")}
                  value={row.activity}
                  onChange={(e) =>
                    set(
                      "itinerary",
                      d.itinerary.map((r, idx) =>
                        idx === i ? { ...r, activity: e.target.value } : r,
                      ),
                    )
                  }
                />
              </>
            )}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <StringListBuilder
              label={t("tripForm.includesLabel")}
              rows={d.includes}
              onAdd={addIncludeRow}
              onChange={(i, v) =>
                set(
                  "includes",
                  d.includes.map((r, idx) => (idx === i ? v : r)),
                )
              }
              onRemove={(i) =>
                set(
                  "includes",
                  d.includes.filter((_, idx) => idx !== i),
                )
              }
            />
            <StringListBuilder
              label={t("tripForm.excludesLabel")}
              rows={d.excludes}
              onAdd={addExcludeRow}
              onChange={(i, v) =>
                set(
                  "excludes",
                  d.excludes.map((r, idx) => (idx === i ? v : r)),
                )
              }
              onRemove={(i) =>
                set(
                  "excludes",
                  d.excludes.filter((_, idx) => idx !== i),
                )
              }
            />
          </div>

          <div className="space-y-2">
            <Label>{t("tourismAdmin.paymentInstructions")}</Label>
            <Textarea
              value={d.paymentInstructions}
              onChange={(e) => set("paymentInstructions", e.target.value)}
              rows={3}
            />
          </div>

          <div className="space-y-2">
            <Label>{t("tourismAdmin.termsLabel")}</Label>
            <Textarea
              value={d.termsText}
              onChange={(e) => set("termsText", e.target.value)}
              rows={5}
            />
          </div>

          <div className="space-y-2">
            <Label>{t("tourismAdmin.whatsappGroupLink")}</Label>
            <Input
              value={d.groupLink}
              onChange={(e) => set("groupLink", e.target.value)}
              dir="ltr"
            />
          </div>

          <Collapsible open={d.friendsOpen} onOpenChange={(v) => set("friendsOpen", v)}>
            <CollapsibleTrigger asChild>
              <button
                type="button"
                className="flex w-full cursor-pointer items-center justify-between rounded-xl border border-dashed border-border p-3 text-sm font-medium"
              >
                {t("tripForm.friendsOfferSection")}
              </button>
            </CollapsibleTrigger>
            <CollapsibleContent className="mt-3 space-y-3 rounded-xl border border-border p-3">
              <div className="flex items-center gap-3">
                <Switch
                  checked={d.friendsActive}
                  onCheckedChange={(v) => set("friendsActive", v)}
                />
                <Label>{t("tourismAdmin.friendsOfferToggleLabel")}</Label>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>{t("tripForm.friendsPriceLabel")}</Label>
                  <Input
                    type="number"
                    min={0}
                    value={d.friendsPrice}
                    onChange={(e) => set("friendsPrice", e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label>{t("tripForm.friendsGroupSizeLabel")}</Label>
                  <Input
                    type="number"
                    min={1}
                    value={d.friendsGroupSize}
                    onChange={(e) => set("friendsGroupSize", e.target.value)}
                  />
                </div>
              </div>
            </CollapsibleContent>
          </Collapsible>
        </div>

        <DialogFooter>
          <Button className="btn-gold w-full" disabled={saving} onClick={() => void save()}>
            {saving ? t("common.loading") : t("tripForm.saveButton")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ArrayBuilder<T>({
  label,
  rows,
  onAdd,
  onRemove,
  onMove,
  renderRow,
}: {
  label: string;
  rows: T[];
  onAdd: () => void;
  onRemove: (index: number) => void;
  onMove: (index: number, dir: -1 | 1) => void;
  renderRow: (row: T, index: number) => React.ReactNode;
}) {
  const { t } = useLanguage();
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <Label>{label}</Label>
        <Button type="button" size="sm" variant="outline" onClick={onAdd}>
          <Plus className="size-3.5" /> {t("tripForm.addRow")}
        </Button>
      </div>
      <div className="space-y-2">
        {rows.map((row, i) => (
          <div key={i} className="flex items-center gap-2">
            <div className="grid flex-1 grid-cols-2 gap-2">{renderRow(row, i)}</div>
            <Button type="button" size="sm" variant="ghost" onClick={() => onMove(i, -1)}>
              <ArrowUp className="size-3.5" />
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => onMove(i, 1)}>
              <ArrowDown className="size-3.5" />
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => onRemove(i)}>
              <Trash2 className="size-3.5 text-destructive" />
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
}

function StringListBuilder({
  label,
  rows,
  onAdd,
  onChange,
  onRemove,
}: {
  label: string;
  rows: string[];
  onAdd: () => void;
  onChange: (index: number, value: string) => void;
  onRemove: (index: number) => void;
}) {
  const { t } = useLanguage();
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <Label>{label}</Label>
        <Button type="button" size="sm" variant="outline" onClick={onAdd}>
          <Plus className="size-3.5" /> {t("tripForm.addRow")}
        </Button>
      </div>
      <div className="space-y-2">
        {rows.map((row, i) => (
          <div key={i} className="flex items-center gap-2">
            <Input value={row} onChange={(e) => onChange(i, e.target.value)} />
            <Button type="button" size="sm" variant="ghost" onClick={() => onRemove(i)}>
              <Trash2 className="size-3.5 text-destructive" />
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
}
