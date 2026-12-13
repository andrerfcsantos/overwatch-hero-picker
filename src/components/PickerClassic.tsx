"use client";

import type { Picker } from "@/hooks/usePicker";
import ClassicDesignNotice from "@/components/ClassicDesignNotice";
import PickerContent from "@/components/PickerContent";
// The classic design's global styles, fetched with this view only.
import "@/components/classic.css";

/**
 * The random hero page in the classic design. Its own module so the page can
 * load it only for the visitors still on that design.
 */
export default function PickerClassic({ picker }: { picker: Picker }) {
  return (
    <>
      <ClassicDesignNotice />
      <PickerContent picker={picker} />
    </>
  );
}
