import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

export const getRouter = () => {
  // Default off: a mobile tab refocusing (switching back from
  // WhatsApp/the Gallery) must never trigger a background refetch an
  // in-progress form has to sit through — any query that genuinely
  // wants refetch-on-focus/reconnect sets it explicitly per-call.
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { refetchOnWindowFocus: false, refetchOnReconnect: false },
    },
  });

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreloadStaleTime: 0,
  });

  return router;
};
