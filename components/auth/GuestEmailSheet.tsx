"use client";

import AddEmailSheet from "@/components/enter/match/AddEmailSheet";
import type { ComponentProps } from "react";

/**
 * The Add your email sheet anywhere outside Enter Match (#84, #103). Its
 * colours come from the Enter Match palette, so it's wrapped in it here.
 */
export function GuestEmailSheet(props: ComponentProps<typeof AddEmailSheet>) {
  return (
    <div className="enter-screen" data-scheme="dark">
      <AddEmailSheet {...props} />
    </div>
  );
}
