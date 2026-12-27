"use client";

import * as React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "motion/react";
import { Toaster } from "sonner";
import { useAuthStore } from "@/stores/auth-store";

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = React.useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      })
  );

  const fetchMe = useAuthStore((s) => s.fetchMe);

  React.useEffect(() => {
    void fetchMe();
  }, [fetchMe]);

  return (
    <MotionConfig reducedMotion="user">
      <QueryClientProvider client={queryClient}>
        {children}
        <Toaster
          richColors
          position="top-right"
          closeButton
          toastOptions={{
            className:
              "rounded-2xl border border-slate-200/80 shadow-lg shadow-slate-900/5",
          }}
        />
      </QueryClientProvider>
    </MotionConfig>
  );
}
