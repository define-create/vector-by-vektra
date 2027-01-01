import { StatusTag } from "@/components/StatusTag";

/**
 * Marks a card that shows example data, so a new Player never mistakes it for
 * their own (#71): a Warning status tag (#123).
 */
export function ExampleTag() {
  return <StatusTag tone="warning">Example</StatusTag>;
}
