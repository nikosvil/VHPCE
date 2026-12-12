"use client";

import { useSyncExternalStore } from "react";
import { currentTheme, type Theme } from "./theme";

const subscribe = (cb: () => void) => {
  window.addEventListener("vhpce-theme", cb);
  return () => window.removeEventListener("vhpce-theme", cb);
};

export function useTheme(): Theme {
  return useSyncExternalStore<Theme>(subscribe, currentTheme, () => "dark");
}
