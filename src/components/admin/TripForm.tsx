import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, Plus, Trash2, Upload } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useLanguage } from "@/hooks/useLanguage";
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

  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [destination, setDestination] = useState("");
  const [description, setDescription] = useState("");
  const [tripDate, setTripDate] = useState("");
  const [departureTime, setDepartureTime] = useState("");
  const [returnTime, setReturnTime] = useState("");
  const [bookingDeadline, setBookingDeadline] = useState("");
  const [price, setPrice] = useState("");
  const [maxSeats, setMaxSeats] = useState("");
  const [status, setStatus] = useState<TourismTripStatus>("draft");
  const [coverImageUrl, setCoverImageUrl] = useState<string | null>(null);
  const [pickupPoints, setPickupPoints] = useState<PickupPoint[]>([]);
  const [itinerary, setItinerary] = useState<ItineraryItem[]>([]);
  const [includes, setIncludes] = useState<string[]>([]);
  const [excludes, setExcludes] = useState<string[]>([]);
  const [paymentInstructions, setPaymentInstructions] = useState("");
  const [termsText, setTermsText] = useState("");
  const [groupLink, setGroupLink] = useState("");
  const [friendsOpen, setFriendsOpen] = useState(false);
  const [friendsActive, setFriendsActive] = useState(false);
  const [friendsPrice, setFriendsPrice] = useState("");
  const [friendsGroupSize, setFriendsGroupSize] = useState("5");

  // Reset every time the dialog opens — covers both "create" (trip
  // null) and "edit" (trip given), and never leaks the previous
  // trip's draft into a different one.
  useEffect(() => {
    if (!open) return;
    setTitle(trip?.title ?? "");
    setSubtitle(trip?.subtitle ?? "");
    setDestination(trip?.destination ?? "");
    setDescription(trip?.description ?? "");
    setTripDate(trip?.trip_date ?? "");
    setDepartureTime(trip?.departure_time ?? "");
    setReturnTime(trip?.return_time ?? "");
    setBookingDeadline(trip?.booking_deadline ? isoToCairoLocal(trip.booking_deadline) : "");
    setPrice(trip ? String(trip.price) : "");
    setMaxSeats(trip?.max_seats != null ? String(trip.max_seats) : "");
    setStatus(trip && trip.status !== "full" ? trip.status : "draft");
    setCoverImageUrl(trip?.cover_image_url ?? null);
    setPickupPoints(trip?.pickup_points ?? []);
    setItinerary(trip?.itinerary ?? []);
    setIncludes(trip?.includes ?? []);
    setExcludes(trip?.excludes ?? []);
    setPaymentInstructions(trip?.payment_instructions ?? "");
    setTermsText(trip?.terms?.join("\n") ?? "");
    setFriendsActive(trip?.is_friends_offer_active ?? false);
    setFriendsPrice(trip ? String(trip.friends_price) : "");
    setFriendsGroupSize(trip ? String(trip.friends_group_size) : "5");
    setFriendsOpen(trip?.is_friends_offer_active ?? false);
    setGroupLink("");
    if (trip) {
      void supabase
        .from("tourism_trip_secrets")
        .select("whatsapp_group_link")
        .eq("trip_id", trip.id)
        .maybeSingle()
        .then(({ data }) => setGroupLink(data?.whatsapp_group_link ?? ""));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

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
    setCoverImageUrl(data.publicUrl);
  };

  const addPickupPoint = () => setPickupPoints((p) => [...p, { name: "", time: "" }]);
  const addItineraryRow = () => setItinerary((p) => [...p, { time: "", activity: "" }]);
  const addIncludeRow = () => setIncludes((p) => [...p, ""]);
  const addExcludeRow = () => setExcludes((p) => [...p, ""]);

  function move<T>(arr: T[], index: number, dir: -1 | 1): T[] {
    const next = [...arr];
    const target = index + dir;
    if (target < 0 || target >= next.length) return arr;
    [next[index], next[target]] = [next[target]!, next[index]!];
    return next;
  }

  const save = async () => {
    const trimmedTitle = title.trim();
    const trimmedDestination = destination.trim();
    const priceNum = Number(price);
    if (!trimmedTitle) {
      toast.error(t("tripForm.titleRequired"));
      return;
    }
    if (!trimmedDestination) {
      toast.error(t("tripForm.destinationRequired"));
      return;
    }
    if (!tripDate) {
      toast.error(t("tripForm.dateRequired"));
      return;
    }
    if (!Number.isFinite(priceNum) || priceNum < 0) {
      toast.error(t("tripForm.priceInvalid"));
      return;
    }
    const maxSeatsNum = Number(maxSeats);
    if (!Number.isInteger(maxSeatsNum) || maxSeatsNum < 1) {
      toast.error(t("tripForm.maxSeatsInvalid"));
      return;
    }
    const currentSeatsTaken = trip?.seats_taken ?? 0;
    if (maxSeatsNum < currentSeatsTaken) {
      toast.error(`${t("tripForm.maxSeatsBelowTakenPrefix")} ${currentSeatsTaken}`);
      return;
    }
    const cleanPickupPoints = pickupPoints
      .map((p) => ({ name: p.name.trim(), time: p.time.trim() }))
      .filter((p) => p.name !== "");
    const cleanItinerary = itinerary
      .map((i) => ({ time: i.time.trim(), activity: i.activity.trim() }))
      .filter((i) => i.time !== "" || i.activity !== "");
    const cleanIncludes = includes.map((s) => s.trim()).filter(Boolean);
    const cleanExcludes = excludes.map((s) => s.trim()).filter(Boolean);
    const terms = termsText
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
    const friendsPriceNum = Number(friendsPrice) || 0;
    const friendsGroupSizeNum = Number(friendsGroupSize) || 5;

    if (status === "closed" && trip?.status !== "closed") {
      if (!window.confirm(t("tripForm.confirmClose"))) return;
    }

    setSaving(true);
    const payload = {
      title: trimmedTitle,
      subtitle: subtitle.trim() || null,
      destination: trimmedDestination,
      description: description.trim() || null,
      trip_date: tripDate,
      departure_time: departureTime.trim() || null,
      return_time: returnTime.trim() || null,
      booking_deadline: bookingDeadline ? cairoLocalToIso(bookingDeadline) : null,
      price_per_person: priceNum,
      max_seats: maxSeatsNum,
      cover_image_url: coverImageUrl,
      pickup_points: cleanPickupPoints,
      itinerary: cleanItinerary,
      includes: cleanIncludes,
      excludes: cleanExcludes,
      payment_instructions: paymentInstructions.trim() || null,
      terms,
      status,
      is_friends_offer_active: friendsActive,
      friends_price: friendsPriceNum,
      friends_group_size: friendsGroupSizeNum,
    };

    const { error: tripError } = trip
      ? await supabase.from("tourism_trips").update(payload).eq("id", trip.id)
      : await supabase.from("tourism_trips").insert(payload);
    if (tripError) {
      setSaving(false);
      toast.error(tripError.message);
      return;
    }

    // The secret link is keyed by trip_id, which only exists after
    // insert — re-read the trip's own id for a brand-new trip by slug
    // isn't available here, so the group link is only saved on edit;
    // an admin sets it right after creating via the Edit dialog.
    if (trip) {
      const { error: secretError } = await supabase
        .from("tourism_trip_secrets")
        .upsert(
          { trip_id: trip.id, whatsapp_group_link: groupLink.trim() || null },
          { onConflict: "trip_id" },
        );
      if (secretError) {
        setSaving(false);
        toast.error(secretError.message);
        return;
      }
    }

    setSaving(false);
    toast.success(trip ? t("tripForm.savedToast") : t("tripForm.createdToast"));
    onOpenChange(false);
    onSaved();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{trip ? t("tripForm.editTitle") : t("tripForm.createTitle")}</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label>{t("tripForm.coverLabel")}</Label>
            <div className="flex items-center gap-3">
              <div className="relative h-20 w-32 shrink-0 overflow-hidden rounded-xl border border-border bg-muted">
                {coverImageUrl ? (
                  <img src={coverImageUrl} alt="" className="h-full w-full object-cover" />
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
              {coverImageUrl && (
                <Button type="button" variant="ghost" onClick={() => setCoverImageUrl(null)}>
                  {t("tripForm.coverRemove")}
                </Button>
              )}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>{t("tripForm.titleLabel")}</Label>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>{t("tripForm.subtitleLabel")}</Label>
              <Input value={subtitle} onChange={(e) => setSubtitle(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>{t("tripForm.destinationLabel")}</Label>
              <Input value={destination} onChange={(e) => setDestination(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>{t("tripForm.statusLabel")}</Label>
              <select
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                value={status}
                onChange={(e) => setStatus(e.target.value as TourismTripStatus)}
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
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-2">
              <Label>{t("tripForm.dateLabel")}</Label>
              <Input type="date" value={tripDate} onChange={(e) => setTripDate(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>{t("tripForm.departureTimeLabel")}</Label>
              <Input
                placeholder="05:00 ص"
                value={departureTime}
                onChange={(e) => setDepartureTime(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>{t("tripForm.returnTimeLabel")}</Label>
              <Input
                placeholder="10:00 م"
                value={returnTime}
                onChange={(e) => setReturnTime(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-2">
              <Label>{t("tripForm.priceLabel")}</Label>
              <Input
                type="number"
                min={0}
                value={price}
                onChange={(e) => setPrice(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>{t("tripForm.maxSeatsLabel")}</Label>
              <Input
                type="number"
                min={1}
                value={maxSeats}
                onChange={(e) => setMaxSeats(e.target.value)}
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
                value={bookingDeadline}
                onChange={(e) => setBookingDeadline(e.target.value)}
              />
            </div>
          </div>

          <ArrayBuilder
            label={t("tripForm.pickupPointsLabel")}
            rows={pickupPoints}
            onAdd={addPickupPoint}
            onRemove={(i) => setPickupPoints((p) => p.filter((_, idx) => idx !== i))}
            onMove={(i, dir) => setPickupPoints((p) => move(p, i, dir))}
            renderRow={(row, i) => (
              <>
                <Input
                  placeholder={t("tripForm.pickupNamePlaceholder")}
                  value={row.name}
                  onChange={(e) =>
                    setPickupPoints((p) =>
                      p.map((r, idx) => (idx === i ? { ...r, name: e.target.value } : r)),
                    )
                  }
                />
                <Input
                  placeholder={t("tripForm.pickupTimePlaceholder")}
                  value={row.time}
                  onChange={(e) =>
                    setPickupPoints((p) =>
                      p.map((r, idx) => (idx === i ? { ...r, time: e.target.value } : r)),
                    )
                  }
                />
              </>
            )}
          />

          <ArrayBuilder
            label={t("tripForm.itineraryLabel")}
            rows={itinerary}
            onAdd={addItineraryRow}
            onRemove={(i) => setItinerary((p) => p.filter((_, idx) => idx !== i))}
            onMove={(i, dir) => setItinerary((p) => move(p, i, dir))}
            renderRow={(row, i) => (
              <>
                <Input
                  className="max-w-28"
                  placeholder={t("tripForm.itineraryTimePlaceholder")}
                  value={row.time}
                  onChange={(e) =>
                    setItinerary((p) =>
                      p.map((r, idx) => (idx === i ? { ...r, time: e.target.value } : r)),
                    )
                  }
                />
                <Input
                  placeholder={t("tripForm.itineraryActivityPlaceholder")}
                  value={row.activity}
                  onChange={(e) =>
                    setItinerary((p) =>
                      p.map((r, idx) => (idx === i ? { ...r, activity: e.target.value } : r)),
                    )
                  }
                />
              </>
            )}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <StringListBuilder
              label={t("tripForm.includesLabel")}
              rows={includes}
              onAdd={addIncludeRow}
              onChange={(i, v) => setIncludes((p) => p.map((r, idx) => (idx === i ? v : r)))}
              onRemove={(i) => setIncludes((p) => p.filter((_, idx) => idx !== i))}
            />
            <StringListBuilder
              label={t("tripForm.excludesLabel")}
              rows={excludes}
              onAdd={addExcludeRow}
              onChange={(i, v) => setExcludes((p) => p.map((r, idx) => (idx === i ? v : r)))}
              onRemove={(i) => setExcludes((p) => p.filter((_, idx) => idx !== i))}
            />
          </div>

          <div className="space-y-2">
            <Label>{t("tourismAdmin.paymentInstructions")}</Label>
            <Textarea
              value={paymentInstructions}
              onChange={(e) => setPaymentInstructions(e.target.value)}
              rows={3}
            />
          </div>

          <div className="space-y-2">
            <Label>{t("tourismAdmin.termsLabel")}</Label>
            <Textarea value={termsText} onChange={(e) => setTermsText(e.target.value)} rows={5} />
          </div>

          {trip && (
            <div className="space-y-2">
              <Label>{t("tourismAdmin.whatsappGroupLink")}</Label>
              <Input value={groupLink} onChange={(e) => setGroupLink(e.target.value)} dir="ltr" />
            </div>
          )}

          <Collapsible open={friendsOpen} onOpenChange={setFriendsOpen}>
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
                <Switch checked={friendsActive} onCheckedChange={setFriendsActive} />
                <Label>{t("tourismAdmin.friendsOfferToggleLabel")}</Label>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>{t("tripForm.friendsPriceLabel")}</Label>
                  <Input
                    type="number"
                    min={0}
                    value={friendsPrice}
                    onChange={(e) => setFriendsPrice(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label>{t("tripForm.friendsGroupSizeLabel")}</Label>
                  <Input
                    type="number"
                    min={1}
                    value={friendsGroupSize}
                    onChange={(e) => setFriendsGroupSize(e.target.value)}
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
