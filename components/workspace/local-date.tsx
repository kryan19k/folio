"use client";
import { useSyncExternalStore } from "react";
const subscribe = () => () => {};

/** Rendered in the browser only, because the server does not know the reader's time zone. */
export function LocalDate({ value }: { value: string }) {
  const text = useSyncExternalStore(subscribe,
    () => new Date(value).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }),
    () => "");
  return <time dateTime={value}>{text}</time>;
}
