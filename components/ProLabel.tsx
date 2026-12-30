import { StatusTag } from "@/components/StatusTag";

/**
 * The label on every feature planned for Pro (#88): the same words and look
 * everywhere, so nobody is surprised later. Nothing is blocked. It is a Plain
 * status tag (#121).
 */
export const PRO_LABEL = "Pro, free during early access";

export default function ProLabel() {
  return (
    <StatusTag>{PRO_LABEL}</StatusTag>
  );
}
