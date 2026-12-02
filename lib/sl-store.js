"use client";
import { useSyncExternalStore } from "react";

// Tiny client-side store: which "Sound familiar?" items the visitor checked.
// The checklist writes it, the tailored response card and the form read it.
let selected = [];
const EMPTY = [];
const subs = new Set();
export function setPains(next) {
  selected = next;
  subs.forEach((f) => f());
}
const subscribe = (f) => { subs.add(f); return () => subs.delete(f); };
export const usePains = () => useSyncExternalStore(subscribe, () => selected, () => EMPTY);
