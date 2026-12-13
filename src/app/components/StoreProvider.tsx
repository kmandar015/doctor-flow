"use client";

import { useState } from "react";
import { Provider } from "react-redux";
import { makeStore } from "@/lib/store/store";

export function StoreProvider({ children }: { children: React.ReactNode }) {
  // Made once per mount, so each visitor gets their own store.
  const [store] = useState(makeStore);
  return <Provider store={store}>{children}</Provider>;
}
