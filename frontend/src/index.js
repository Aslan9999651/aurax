import React from "react";
import ReactDOM from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "@/index.css";
import App from "@/App";

try {
  const params = new URLSearchParams(window.location.search);
  const refCode = (params.get("ref") || "").trim().toUpperCase();
  if (refCode) {
    localStorage.setItem("aurax_pending_ref_code", refCode);
  }
} catch {}

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 60_000, refetchOnWindowFocus: false } },
});

const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(
  <QueryClientProvider client={queryClient}>
    <App />
  </QueryClientProvider>
);
