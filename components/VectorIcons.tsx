/*
 * The Vector icons: Tabler outline icons (https://tabler.io/icons), copied in as their shapes only.
 * Each is drawn in the current text colour on a 24px grid with a 1.75 line, as docs/design.md says.
 * Badges keep their own drawings, in their own file.
 *
 * Tabler Icons are under the MIT License:
 *
 * Copyright (c) 2020-2026 Paweł Kuna
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

import type { ReactElement, SVGProps } from "react";

export type IconProps = {
  /** Width and height in px: 24 in the tab bar, 20 in rows and buttons, 16–18 beside words. */
  size?: number;
  /** The icon's name for screen readers. Without one, screen readers skip it. */
  label?: string;
  /** The line's width: 1.75, or 2.25 for the plus on the round Match button. */
  line?: number;
  className?: string;
};

/** One of the icons below. */
export type VectorIcon = (props: IconProps) => ReactElement;

/** An icon from its Tabler shapes. */
function iconFrom(shapes: readonly string[]): VectorIcon {
  return function Icon({ size = 20, label, line = 1.75, className }: IconProps): ReactElement {
    const forScreenReaders: SVGProps<SVGSVGElement> = label
      ? { role: "img", "aria-label": label }
      : { "aria-hidden": true, focusable: false };
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={line}
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
        {...forScreenReaders}
      >
        {shapes.map((d) => (
          <path key={d} d={d} />
        ))}
      </svg>
    );
  };
}

export const HomeIcon = iconFrom([
  "M5 12l-2 0l9 -9l9 9l-2 0",
  "M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2 -2v-7",
  "M9 21v-6a2 2 0 0 1 2 -2h2a2 2 0 0 1 2 2v6",
]);

export const CirclePlusIcon = iconFrom(["M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0", "M9 12h6", "M12 9v6"]);

export const PlusIcon = iconFrom(["M12 5l0 14", "M5 12l14 0"]);

export const ChartBarIcon = iconFrom([
  "M3 13a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v6a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1l0 -6",
  "M15 9a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v10a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1l0 -10",
  "M9 5a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v14a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1l0 -14",
  "M4 20h14",
]);

export const UserIcon = iconFrom(["M8 7a4 4 0 1 0 8 0a4 4 0 0 0 -8 0", "M6 21v-2a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4v2"]);

export const SettingsIcon = iconFrom([
  "M10.325 4.317c.426 -1.756 2.924 -1.756 3.35 0a1.724 1.724 0 0 0 2.573 1.066c1.543 -.94 3.31 .826 2.37 2.37a1.724 1.724 0 0 0 1.065 2.572c1.756 .426 1.756 2.924 0 3.35a1.724 1.724 0 0 0 -1.066 2.573c.94 1.543 -.826 3.31 -2.37 2.37a1.724 1.724 0 0 0 -2.572 1.065c-.426 1.756 -2.924 1.756 -3.35 0a1.724 1.724 0 0 0 -2.573 -1.066c-1.543 .94 -3.31 -.826 -2.37 -2.37a1.724 1.724 0 0 0 -1.065 -2.572c-1.756 -.426 -1.756 -2.924 0 -3.35a1.724 1.724 0 0 0 1.066 -2.573c-.94 -1.543 .826 -3.31 2.37 -2.37c1 .608 2.296 .07 2.572 -1.065",
  "M9 12a3 3 0 1 0 6 0a3 3 0 0 0 -6 0",
]);

export const MessageIcon = iconFrom([
  "M8 9h8",
  "M8 13h6",
  "M18 4a3 3 0 0 1 3 3v8a3 3 0 0 1 -3 3h-5l-5 3v-3h-2a3 3 0 0 1 -3 -3v-8a3 3 0 0 1 3 -3h12",
]);

export const InfoCircleIcon = iconFrom(["M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0", "M12 9h.01", "M11 12h1v4h1"]);

export const Share2Icon = iconFrom([
  "M8 9h-1a2 2 0 0 0 -2 2v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2 -2v-8a2 2 0 0 0 -2 -2h-1",
  "M12 14v-11",
  "M9 6l3 -3l3 3",
]);

export const ChevronDownIcon = iconFrom(["M6 9l6 6l6 -6"]);

export const ChevronRightIcon = iconFrom(["M9 6l6 6l-6 6"]);

export const XIcon = iconFrom(["M18 6l-12 12", "M6 6l12 12"]);

export const CheckIcon = iconFrom(["M5 12l5 5l10 -10"]);

export const AlertTriangleIcon = iconFrom([
  "M12 9v4",
  "M10.363 3.591l-8.106 13.534a1.914 1.914 0 0 0 1.636 2.871h16.214a1.914 1.914 0 0 0 1.636 -2.87l-8.106 -13.536a1.914 1.914 0 0 0 -3.274 0",
  "M12 16h.01",
]);

export const SearchIcon = iconFrom(["M3 10a7 7 0 1 0 14 0a7 7 0 1 0 -14 0", "M21 21l-6 -6"]);

export const TrophyIcon = iconFrom([
  "M8 21l8 0",
  "M12 17l0 4",
  "M7 4l10 0",
  "M17 4v8a5 5 0 0 1 -10 0v-8",
  "M3 9a2 2 0 1 0 4 0a2 2 0 1 0 -4 0",
  "M17 9a2 2 0 1 0 4 0a2 2 0 1 0 -4 0",
]);

export const CalendarIcon = iconFrom([
  "M4 7a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2v-12",
  "M16 3v4",
  "M8 3v4",
  "M4 11h16",
]);

export const UsersIcon = iconFrom([
  "M5 7a4 4 0 1 0 8 0a4 4 0 1 0 -8 0",
  "M3 21v-2a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4v2",
  "M16 3.13a4 4 0 0 1 0 7.75",
  "M21 21v-2a4 4 0 0 0 -3 -3.85",
]);

export const CopyIcon = iconFrom([
  "M7 9.667a2.667 2.667 0 0 1 2.667 -2.667h8.666a2.667 2.667 0 0 1 2.667 2.667v8.666a2.667 2.667 0 0 1 -2.667 2.667h-8.666a2.667 2.667 0 0 1 -2.667 -2.667l0 -8.666",
  "M4.012 16.737a2.005 2.005 0 0 1 -1.012 -1.737v-10c0 -1.1 .9 -2 2 -2h10c.75 0 1.158 .385 1.5 1",
]);

export const FlagIcon = iconFrom(["M5 5a5 5 0 0 1 7 0a5 5 0 0 0 7 0v9a5 5 0 0 1 -7 0a5 5 0 0 0 -7 0v-9", "M5 21v-7"]);

export const BoltIcon = iconFrom(["M13 3l0 7l6 0l-8 11l0 -7l-6 0l8 -11"]);

// Enter Match's icons (#146)

export const HistoryIcon = iconFrom(["M12 7v5l3 3", "M13 20.94a9 9 0 1 0 -4.087 -.49", "M4 21h5v-5"]);

export const LayoutBottombarIcon = iconFrom([
  "M4 6a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2l0 -12",
  "M4 15l16 0",
]);

export const KeyboardIcon = iconFrom([
  "M2 8a2 2 0 0 1 2 -2h16a2 2 0 0 1 2 2v8a2 2 0 0 1 -2 2h-16a2 2 0 0 1 -2 -2l0 -8",
  "M6 10l0 .01",
  "M10 10l0 .01",
  "M14 10l0 .01",
  "M18 10l0 .01",
  "M6 14l0 .01",
  "M18 14l0 .01",
  "M10 14l4 .01",
]);

export const SunIcon = iconFrom([
  "M8 12a4 4 0 1 0 8 0a4 4 0 1 0 -8 0",
  "M3 12h1m8 -9v1m8 8h1m-9 8v1m-6.4 -15.4l.7 .7m12.1 -.7l-.7 .7m0 11.4l.7 .7m-12.1 -.7l-.7 .7",
]);

export const MoonIcon = iconFrom(["M12 3c.132 0 .263 0 .393 0a7.5 7.5 0 0 0 7.92 12.446a9 9 0 1 1 -8.313 -12.454l0 .008"]);

export const MapPinIcon = iconFrom([
  "M9 11a3 3 0 1 0 6 0a3 3 0 0 0 -6 0",
  "M17.657 16.657l-4.243 4.243a2 2 0 0 1 -2.827 0l-4.244 -4.243a8 8 0 1 1 11.314 0",
]);

export const MinusIcon = iconFrom(["M5 12l14 0"]);

export const CircleCheckIcon = iconFrom(["M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0", "M9 12l2 2l4 -4"]);

export const UserPlusIcon = iconFrom(["M8 7a4 4 0 1 0 8 0a4 4 0 0 0 -8 0", "M16 19h6", "M19 16v6", "M6 21v-2a4 4 0 0 1 4 -4h4"]);

export const RepeatIcon = iconFrom(["M4 12v-3a3 3 0 0 1 3 -3h13m-3 -3l3 3l-3 3", "M20 12v3a3 3 0 0 1 -3 3h-13m3 3l-3 -3l3 -3"]);

export const ArrowsExchangeIcon = iconFrom(["M7 10h14l-4 -4", "M17 14h-14l4 4"]);
