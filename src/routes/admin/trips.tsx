import { createFileRoute, redirect } from "@tanstack/react-router";

// The tourism admin page moved to /admin/tourism (multi-trip CRUD +
// bookings) — keep this route alive as a redirect so old links/
// bookmarks still land somewhere.
export const Route = createFileRoute("/admin/trips")({
  beforeLoad: () => {
    throw redirect({ to: "/admin/tourism" });
  },
});
