import { useRef, useState } from "react";
import Papa from "papaparse";
import * as XLSX from "xlsx";
import { toast } from "sonner";
import { Download, Upload, UserPlus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { SmartAvatar } from "@/components/SmartAvatar";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { credentialsWhatsAppLink } from "@/lib/credentials";
import { RecoverCredentialsPanel } from "@/components/admin/RecoverCredentialsPanel";
import { useLanguage } from "@/hooks/useLanguage";
import { withUtf8Bom, excelTextCell } from "@/lib/csvExport";
import { normalizeRouteName, stopColumnHeaderForRoute } from "@/lib/routeAliases";
import { normalizePhotoUrl } from "@/lib/driveImage";
import {
  mapSubscriptionChoice,
  subscriptionBadge,
  type InstallmentStatus,
  type PaymentStatus,
  type SubscriptionType,
} from "@/lib/subscription";

type ParsedRow = {
  full_name: string;
  phone: string;
  route: string;
  photo_url: string;
  pickup_stop: string;
  subscription_type: SubscriptionType;
  payment_status: PaymentStatus;
  installment_status: InstallmentStatus;
  initial_amount_paid: number;
  payment_method: string;
  trips_total: number;
  username: string;
  temp_password: string;
};

type ImportResult = {
  full_name: string;
  phone: string;
  username: string;
  email: string;
  temp_password: string;
  status: "created" | "updated" | "failed";
  error?: string;
  warning?: string;
};

/**
 * Pulls a value out of a row by trying several possible header
 * spellings, in order — exact key match first, then falling back to
 * any column whose actual header CONTAINS one of the given terms.
 * The fallback matters: a real sheet's header is often longer/more
 * specific than the short term we search for (e.g. the actual column
 * is "برجاء الاختيار من الآتي", not just "برجاء") — an exact-only
 * match would silently find nothing and this column would always
 * read as empty.
 */
function pick(row: Record<string, unknown>, keys: string[]): string {
  for (const k of keys) {
    const v = row[k];
    if (v !== undefined && v !== null && String(v).trim() !== "") return String(v).trim();
  }
  for (const k of keys) {
    const matchKey = Object.keys(row).find((rk) => rk.includes(k));
    if (matchKey) {
      const v = row[matchKey];
      if (v !== undefined && v !== null && String(v).trim() !== "") return String(v).trim();
    }
  }
  return "";
}

/** Trim + collapse internal whitespace/newlines, e.g. " اسم الطالب\n" -> "اسم الطالب". */
function normalizeHeaderName(h: string): string {
  return h.replace(/\s+/g, " ").trim();
}

function normalizeRowHeaders(row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) {
    out[normalizeHeaderName(k)] = v;
  }
  return out;
}

// Some Google Form exports title the student-name column the same as
// (or a numbered duplicate of) the photo-upload question — e.g. "4x6
// صورة شخصية 2" — instead of "اسم الطالب". Any column whose header
// starts with this prefix is a candidate for either the photo or the
// name, disambiguated below by whether its value looks like a URL.
const PHOTO_OR_NAME_HEADER_PREFIX = "4x6 صورة شخصية";

function photoOrNameCandidates(row: Record<string, unknown>): string[] {
  const out: string[] = [];
  for (const k of Object.keys(row)) {
    if (!k.startsWith(PHOTO_OR_NAME_HEADER_PREFIX)) continue;
    const v = row[k];
    if (v === undefined || v === null) continue;
    const s = String(v).trim();
    if (s) out.push(s);
  }
  return out;
}

const isUrlValue = (s: string) => /^https?:\/\//i.test(s);
const isPurelyNumericValue = (s: string) => /^\d+(\.\d+)?$/.test(s);

/**
 * The student's name, with a fallback for sheets that mislabel the
 * name column under the photo question's own header (see above). Used
 * both to decide whether a row has a name at all, and as the row's
 * actual full_name — so both places agree on what "the name" is.
 */
function resolveName(row: Record<string, unknown>): string {
  const direct = pick(row, ["اسم الطالب", "Name", "Full Name"]);
  if (direct) return direct;
  const candidate = photoOrNameCandidates(row).find(
    (s) => !isUrlValue(s) && !isPurelyNumericValue(s),
  );
  return candidate ?? "";
}

/**
 * The student's photo URL — prefers whichever "4x6 صورة شخصية..."
 * column actually holds a URL, so a sheet with the photo and name
 * columns swapped or duplicated still resolves both correctly.
 */
function resolvePhoto(row: Record<string, unknown>): string {
  const candidates = photoOrNameCandidates(row);
  const urlCandidate = candidates.find(isUrlValue);
  if (urlCandidate) return urlCandidate;
  const viaOtherHeaders = pick(row, ["Photo URL", "photo_url"]);
  if (viaOtherHeaders) return viaOtherHeaders;
  return candidates[0] ?? "";
}

// What onFile tells the user when nothing parsed, so a wrong/renamed
// header is obvious instead of a bare "No valid rows found".
const EXPECTED_HEADERS = ["اسم الطالب", "رقم الطالب", "4x6 صورة شخصية", "الخط"];

function buildNoValidRowsMessage(headers: string[]): string {
  const normalized = headers.map(normalizeHeaderName).filter(Boolean);
  const missing = EXPECTED_HEADERS.filter(
    (expected) => !normalized.some((h) => h === expected || h.includes(expected)),
  );
  const shown = normalized.slice(0, 8);
  const foundText = shown.length > 0 ? shown.join(", ") : "none";
  const suffix = normalized.length > shown.length ? ", ..." : "";
  return missing.length > 0
    ? `No valid rows found. Missing: ${missing.join(", ")}. Found: ${foundText}${suffix}.`
    : `No valid rows found. Found: ${foundText}${suffix}.`;
}

// Keywords anywhere in a row's cell values mean "don't import this
// student" — works for CSV and Excel alike, since it only looks at
// values, never styling.
const REFUND_KEYWORDS = [
  "مسترد",
  "استرداد",
  "ملغي",
  "ملغى",
  "مسترد فلوسه",
  "refunded",
  "cancelled",
  "canceled",
];

function rowMatchesRefundKeyword(row: Record<string, unknown>): boolean {
  return Object.values(row).some((v) => {
    const s = String(v ?? "").toLowerCase();
    return REFUND_KEYWORDS.some((k) => s.includes(k.toLowerCase()));
  });
}

// Direct cell fill colors only — this can NOT see colors applied via
// Excel's Conditional Formatting rules, which live in a completely
// separate part of the file that a static read never touches. Only
// rows colored by manually setting a cell's fill (Format Cells) are
// caught here.
const RED_FILL_HEXES = new Set(["FF0000", "FFC7CE", "EFE4E1"]);

function isReddishHex(hex: string): boolean {
  const clean = hex.toUpperCase().replace(/^0+(?=[0-9A-F]{6}$)/, "");
  if (RED_FILL_HEXES.has(clean)) return true;
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return r > 180 && g < 160 && b < 160;
}

function sheetRowHasRedFill(sheet: XLSX.WorkSheet, rowIndex: number, colCount: number): boolean {
  // Real rosters have incidental colored cells (a flagged receipt
  // link, a stray empty cell with leftover formatting) that don't
  // mean "this student is cancelled" — only treat the row as
  // genuinely marked when most of its actual data is red, not just
  // one or two cells.
  let redCount = 0;
  let populatedCount = 0;
  for (let c = 0; c < colCount; c++) {
    const cell = sheet[XLSX.utils.encode_cell({ r: rowIndex, c })];
    if (cell?.v === undefined || cell.v === null || cell.v === "") continue;
    populatedCount++;
    const style = cell?.s as { fgColor?: { rgb?: string }; bgColor?: { rgb?: string } } | undefined;
    const rgb = style?.fgColor?.rgb ?? style?.bgColor?.rgb;
    if (rgb && isReddishHex(rgb)) redCount++;
  }
  if (populatedCount === 0) return false;
  return redCount >= 4 && redCount / populatedCount >= 0.5;
}

// A sheet exported by Google Sheets' "Download as Excel" can leave a
// stray tab full of its own internal `=IFERROR(__xludf...)` cache
// formulas (used to re-evaluate custom functions) instead of real
// roster data — skip it rather than trying to parse it as a roster.
function sheetIsXludfPlaceholder(sheet: XLSX.WorkSheet): boolean {
  for (const addr of Object.keys(sheet)) {
    if (addr.startsWith("!")) continue;
    const cell = sheet[addr] as XLSX.CellObject | undefined;
    const formula = cell?.f;
    if (typeof formula === "string" && /^IFERROR\(__xludf/i.test(formula.trim())) return true;
  }
  return false;
}

function rowsToParsed(
  data: Record<string, unknown>[],
  isRowSkipped?: (originalIndex: number) => boolean,
): { parsed: ParsedRow[]; skippedCount: number } {
  let skippedCount = 0;
  const parsed: ParsedRow[] = [];

  data.forEach((rawRow, originalIndex) => {
    const r = normalizeRowHeaders(rawRow);
    const name = resolveName(r);
    if (!name) return;
    if (rowMatchesRefundKeyword(r) || (isRowSkipped?.(originalIndex) ?? false)) {
      skippedCount++;
      return;
    }

    const phone = pick(r, ["رقم الطالب", "WhatsApp Number", "Phone"]);
    const rawRoute = pick(r, ["الخط", "Route"]);
    const planRaw = pick(r, ["برجاء الاختيار من الآتي", "برجاء", "Subscription Type"]);
    const plan = mapSubscriptionChoice(planRaw);
    const explicitTrips = Number(pick(r, ["Initial Trips Count", "Trips"]) || 0) || 0;
    const canonicalRoute = normalizeRouteName(rawRoute);
    // The sheet has one column per route, headed with that route's own
    // name — but only the column matching THIS student's own route
    // actually holds their real stop; every other route's column for
    // this row holds a meaningless leftover number. A purely numeric
    // value means nothing was really filled in for that column.
    const routeStopHeader = stopColumnHeaderForRoute(canonicalRoute);
    const routeStopRaw = routeStopHeader ? pick(r, [routeStopHeader]) : "";
    const routeStop = /^\d+(\.\d+)?$/.test(routeStopRaw) ? "" : routeStopRaw;
    parsed.push({
      full_name: name,
      phone,
      route: canonicalRoute,
      photo_url: normalizePhotoUrl(resolvePhoto(r)),
      pickup_stop: routeStop || pick(r, ["برجاء كتابة نقطة الركوب", "Pickup Stop"]),
      subscription_type: plan.subscription_type,
      payment_status: plan.payment_status,
      installment_status: plan.installment_status,
      initial_amount_paid: Number(pick(r, ["المبلغ المدفوع", "Initial Amount Paid"]) || 0) || 0,
      payment_method: pick(r, [
        "برجاء اختيار طريقة التسديد التي سددت بها ",
        "برجاء اختيار طريقة التسديد التي سددت بها",
        "Payment Method",
      ]),
      trips_total: explicitTrips || plan.trips_total || 0,
      username: phone.replace(/\D/g, ""),
      temp_password: "wt@2027",
    });
  });

  return { parsed, skippedCount };
}

export function ImportPanel() {
  const { t } = useLanguage();
  const [rows, setRows] = useState<ParsedRow[]>([]);
  const [results, setResults] = useState<ImportResult[]>([]);
  const [busy, setBusy] = useState(false);
  const [skippedOnLoad, setSkippedOnLoad] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);

  const onFile = async (file: File) => {
    const isExcel = /\.xlsx?$/i.test(file.name);

    if (isExcel) {
      const buf = await file.arrayBuffer();
      const workbook = XLSX.read(buf, { type: "array", cellStyles: true });
      if (workbook.SheetNames.length === 0) {
        toast.error("Could not read a sheet from this file.");
        return;
      }

      let parsed: ParsedRow[] = [];
      let skippedCount = 0;
      let headersSeen: string[] = [];

      // The roster data isn't always on the first sheet (e.g. a sheet
      // genuinely has its header wrong, or an earlier tab is a Google
      // Sheets formula-cache placeholder) — try each sheet in order
      // and use the first one that actually yields rows.
      for (const sheetName of workbook.SheetNames) {
        const sheet = workbook.Sheets[sheetName];
        if (!sheet || sheetIsXludfPlaceholder(sheet)) continue;
        // blankrows:true keeps data[i] aligned 1:1 with the sheet's
        // actual (i+1)-th data row (row 0 is the header) — needed so
        // the red-fill lookup below checks the right row.
        const data = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
          defval: "",
          blankrows: true,
        });
        if (headersSeen.length === 0 && data.length > 0) {
          headersSeen = Object.keys(data[0]!);
        }
        const range = sheet["!ref"] ? XLSX.utils.decode_range(sheet["!ref"]) : null;
        const colCount = range ? range.e.c + 1 : 0;
        const result = rowsToParsed(data, (i) => sheetRowHasRedFill(sheet, i + 1, colCount));
        if (result.parsed.length > 0) {
          parsed = result.parsed;
          skippedCount = result.skippedCount;
          break;
        }
      }

      if (parsed.length === 0) {
        toast.error(buildNoValidRowsMessage(headersSeen));
        return;
      }
      setRows(parsed);
      setResults([]);
      setSkippedOnLoad(skippedCount);
      if (skippedCount > 0) {
        toast.success(`${skippedCount} ${t("import.skippedRefunded")}`);
      }
      return;
    }

    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: (res) => {
        const { parsed, skippedCount } = rowsToParsed(res.data);
        if (parsed.length === 0) {
          toast.error(buildNoValidRowsMessage(res.meta.fields ?? []));
          return;
        }
        setRows(parsed);
        setResults([]);
        setSkippedOnLoad(skippedCount);
        if (skippedCount > 0) {
          toast.success(`${skippedCount} ${t("import.skippedRefunded")}`);
        }
      },
      error: (err) => toast.error(err.message),
    });
  };

  const createAccounts = async () => {
    setBusy(true);
    const CHUNK_SIZE = 40;
    const allResults: ImportResult[] = [];
    let chunkFailed = false;
    for (let i = 0; i < rows.length; i += CHUNK_SIZE) {
      const chunk = rows.slice(i, i + CHUNK_SIZE);
      const { data, error } = await supabase.functions.invoke("bulk-import-students", {
        body: { students: chunk },
      });
      if (error) {
        chunkFailed = true;
        chunk.forEach((r, j) =>
          allResults.push({
            full_name: r.full_name,
            phone: r.phone,
            username: r.username,
            email: "",
            temp_password: "",
            status: "failed",
            error: `Row ${i + j + 2} failed: ${error.message ?? "network/edge function error"}`,
          }),
        );
      } else {
        allResults.push(...((data?.results as ImportResult[]) ?? []));
      }
      setResults([...allResults]); // keep the table live as batches finish
    }
    setBusy(false);
    const created = allResults;
    const failCount = created.filter((r) => r.status === "failed").length;
    const updatedCount = created.filter((r) => r.status === "updated").length;
    const createdCount = created.length - failCount - updatedCount;
    const lines = [
      `${t("import.totalProcessed")}: ${created.length}`,
      `${t("import.newlyCreated")}: ${createdCount}`,
      `${t("import.updatedExisted")}: ${updatedCount}`,
      failCount > 0 ? `${t("import.failed")}: ${failCount}` : null,
      skippedOnLoad > 0 ? `${t("import.skippedRefunded")}: ${skippedOnLoad}` : null,
    ].filter(Boolean);
    toast.success(t("import.summaryTitle"), { description: lines.join("\n") });
    if (chunkFailed) toast.error("Some batches failed outright — see the failed rows below.");
  };

  const downloadCredentials = () => {
    const csv = Papa.unparse(
      results.map((r) => ({
        Name: r.full_name,
        Phone: excelTextCell(r.phone),
        Username: r.username,
        "Login Email": r.email,
        "Temporary Password": r.temp_password,
        Status: r.status,
      })),
    );
    const blob = new Blob([withUtf8Bom(csv)], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "waleed-talaat-new-accounts.csv";
    link.click();
    URL.revokeObjectURL(link.href);
  };

  return (
    <div className="space-y-5">
      <section className="rounded-3xl border border-border bg-card p-6">
        <h2 className="font-semibold">{t("import.bulkTitle")}</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Upload the roster sheet (.xlsx or .csv) with columns: <code dir="rtl">اسم الطالب</code>,{" "}
          <code dir="rtl">رقم الطالب</code>, <code dir="rtl">4x6 صورة شخصية</code>,{" "}
          <code dir="rtl">الخط</code>, and <code dir="rtl">برجاء الاختيار من الآتي</code> for the
          subscription plan — matched by keyword, not exact wording, so any phrasing containing قسط
          / سداد / كامل / مسدد / 70 / رحلة / أسبوعي / اسبوعي / دحيحة is read correctly. Payment
          amount, receipt and other columns are ignored automatically. A row whose phone number
          already matches an existing student updates that student's profile instead of creating a
          duplicate account — remaining trip balance is never touched by an update, but
          subscription/payment fields are refreshed, so re-uploading the same corrected sheet fixes
          any student who previously imported with the wrong plan. Rows mentioning مسترد / استرداد /
          ملغي / refunded / cancelled anywhere, or manually filled with a red cell color, are
          skipped automatically. Note: colors applied via Excel's Conditional Formatting rules
          (rather than a manually-set cell fill) can't be detected this way — add one of the
          keywords above too for those rows to guarantee they're skipped.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <input
            ref={fileRef}
            type="file"
            accept=".csv,.xlsx,.xls"
            className="hidden"
            onChange={(e) => e.target.files?.[0] && void onFile(e.target.files[0])}
          />
          <Button variant="outline" onClick={() => fileRef.current?.click()}>
            <Upload className="size-4" /> {t("import.chooseFile")}
          </Button>
          {rows.length > 0 && (
            <Button className="btn-gold" disabled={busy} onClick={() => void createAccounts()}>
              <UserPlus className="size-4" /> {t("import.createAccounts")} ({rows.length})
            </Button>
          )}
          {results.length > 0 && (
            <Button variant="secondary" onClick={downloadCredentials}>
              <Download className="size-4" /> {t("import.downloadCredentials")}
            </Button>
          )}
        </div>
      </section>

      {rows.length > 0 && (
        <section className="overflow-x-auto rounded-3xl border border-border bg-card p-6">
          <h3 className="mb-4 font-semibold">{t("import.previewTitle")}</h3>
          {skippedOnLoad > 0 && (
            <p className="mb-3 text-sm text-destructive">
              🔴 {skippedOnLoad} {t("import.skippedRefunded")}
            </p>
          )}
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("import.photo")}</TableHead>
                <TableHead>{t("common.name")}</TableHead>
                <TableHead>{t("common.phone")}</TableHead>
                <TableHead>{t("common.route")}</TableHead>
                <TableHead>{t("import.plan")}</TableHead>
                <TableHead>{t("import.username")}</TableHead>
                <TableHead>{t("import.tempPassword")}</TableHead>
                {results.length > 0 && <TableHead>{t("common.status")}</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r, idx) => {
                const outcome = results[idx];
                return (
                  <TableRow key={r.username}>
                    <TableCell>
                      {r.photo_url ? (
                        <div className="size-8 overflow-hidden rounded-full">
                          <SmartAvatar
                            photoUrl={r.photo_url}
                            name={r.full_name}
                            className="size-full text-[10px]"
                          />
                        </div>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                    <TableCell className="font-medium">{r.full_name}</TableCell>
                    <TableCell className="whitespace-nowrap">{r.phone || "—"}</TableCell>
                    <TableCell>{r.route || "—"}</TableCell>
                    <TableCell>
                      {(() => {
                        const b = subscriptionBadge(r.subscription_type, r.payment_status);
                        return (
                          <span className="whitespace-nowrap">
                            {b.emoji} {b.label}
                          </span>
                        );
                      })()}
                    </TableCell>
                    <TableCell className="font-mono text-xs">{r.username}</TableCell>
                    <TableCell className="font-mono text-xs">{r.temp_password}</TableCell>
                    {results.length > 0 && (
                      <TableCell>
                        {outcome?.status === "created" ? (
                          <span className="inline-flex items-center gap-1">
                            <a
                              href={credentialsWhatsAppLink({
                                full_name: r.full_name,
                                phone: r.phone,
                                email: outcome.email || `${r.username}@wt-shuttle.app`,
                                temp_password: r.temp_password,
                              })}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-success underline underline-offset-2"
                            >
                              {t("import.sendWhatsapp")}
                            </a>
                            {outcome.warning && (
                              <span className="text-warning cursor-help" title={outcome.warning}>
                                ⚠️
                              </span>
                            )}
                          </span>
                        ) : outcome?.status === "updated" ? (
                          <span className="text-accent">{t("import.updated")}</span>
                        ) : outcome ? (
                          <span className="text-destructive" title={outcome.error}>
                            {t("import.failed")}
                            {outcome.error ? `: ${outcome.error}` : ""}
                          </span>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                    )}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </section>
      )}

      {results.some((r) => r.status === "failed") && (
        <section className="rounded-3xl border border-destructive/40 bg-card p-6">
          <h3 className="mb-3 font-semibold text-destructive">{t("import.failed")}</h3>
          <ul className="space-y-2 text-sm">
            {results
              .filter((r) => r.status === "failed")
              .map((r, i) => (
                <li key={`${r.phone}-${i}`} className="rounded-lg border border-border p-3">
                  <p className="font-medium">{r.full_name || "—"}</p>
                  <p className="text-xs text-muted-foreground">{r.phone || "—"}</p>
                  <p className="mt-1 text-xs text-destructive">{r.error}</p>
                </li>
              ))}
          </ul>
        </section>
      )}

      <RecoverCredentialsPanel />
    </div>
  );
}
