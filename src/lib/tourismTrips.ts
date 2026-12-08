import type { Lang } from "@/lib/i18n/translations";

export type TripPackageType = "standard" | "friends";
export type TripPaymentMethod = "instapay" | "wallet";
export type TripBookingStatus = "pending" | "approved" | "rejected" | "refunded";

export const PAYMENT_METHODS: TripPaymentMethod[] = ["instapay", "wallet"];

// Arabic-first labels with the English brand/service name in
// parentheses — plain constants rather than translation keys, like
// the rest of this module's payment-method naming.
export const PAYMENT_METHOD_LABELS: Record<TripPaymentMethod, string> = {
  instapay: "إنستا باي (InstaPay)",
  wallet: "محفظة إلكترونية (E-Wallet)",
};

// Mirrors submit_trip_booking()'s own word-count checks server-side —
// a client-side pre-check so a guest gets immediate feedback instead
// of a round trip just to learn their name is too short.
export const LEAD_NAME_MIN_WORDS = 4;
export const OTHER_NAME_MIN_WORDS = 2;

export const EGYPT_MOBILE_REGEX = /^01[0125][0-9]{8}$/;

const ARABIC_INDIC_DIGITS = /[٠-٩]/g;
const PERSIAN_DIGITS = /[۰-۹]/g;

/** Converts Arabic-Indic/Persian digits to ASCII so phone inputs display and validate consistently. */
export function normalizeDigits(s: string): string {
  return s
    .replace(ARABIC_INDIC_DIGITS, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(PERSIAN_DIGITS, (d) => String(d.charCodeAt(0) - 0x06f0));
}

export function wordCount(name: string): number {
  return name.trim().split(/\s+/).filter(Boolean).length;
}

/** "01xxxxxxxxx" -> "20xxxxxxxxx" for wa.me links. */
export function toWhatsAppNumber(phone: string): string {
  const digits = normalizeDigits(phone).replace(/\D/g, "");
  if (digits.startsWith("20")) return digits;
  if (digits.startsWith("0")) return `20${digits.slice(1)}`;
  return digits;
}

/** "2026-11-21" -> "السبت 21/11/2026" (ar) or "Saturday 21/11/2026" (en). */
export function formatTripDate(isoDate: string, lang: Lang): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const date = new Date(y!, (m ?? 1) - 1, d ?? 1);
  const dd = String(d).padStart(2, "0");
  const mm = String(m).padStart(2, "0");
  const weekday = date.toLocaleDateString(lang === "ar" ? "ar-EG" : "en-US", { weekday: "long" });
  return `${weekday} ${dd}/${mm}/${y}`;
}

export type TourismTripStatus = "draft" | "active" | "full" | "closed";

export type PickupPoint = { name: string; time: string };
export type ItineraryItem = { time: string; activity: string };

/**
 * The trip-booking JSON shape returned by list_open_tourism_trips(),
 * get_open_tourism_trip() and admin_list_tourism_trips() — a trip is
 * 100% admin-configured, so every booking-facing page reads this
 * shape rather than any hardcoded trip data. seats_taken/seats_left
 * are server-computed (never stored); seats_left is null when
 * max_seats is null (unlimited).
 */
export type TourismTrip = {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  destination: string | null;
  description: string | null;
  trip_date: string;
  departure_time: string | null;
  return_time: string | null;
  pickup_points: PickupPoint[];
  itinerary: ItineraryItem[];
  includes: string[];
  excludes: string[];
  price: number;
  friends_price: number;
  friends_group_size: number;
  is_friends_offer_active: boolean;
  max_seats: number | null;
  seats_taken: number;
  seats_left: number | null;
  cover_image_url: string | null;
  payment_instructions: string | null;
  terms: string[];
  booking_deadline: string | null;
  status: TourismTripStatus;
};

/** admin_list_tourism_trips()'s rows — every trip, any status, plus booking stats. */
export type AdminTourismTrip = TourismTrip & {
  bookings_total: number;
  bookings_pending: number;
  bookings_approved: number;
  bookings_rejected: number;
  revenue_approved: number;
  bookings_refunded?: number;
  revenue_collected?: number;
  revenue_refunded?: number;
  revenue_net?: number;
  created_at: string;
};
