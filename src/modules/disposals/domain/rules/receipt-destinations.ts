import { ReceiptDestination } from "../../../../generated/prisma/enums";

/**
 * Catalog of destinations a collector can declare on a counter receipt (INT-10), with the label
 * the apps show. The codes are the ReceiptDestination enum, so the database rejects anything else.
 */
export const RECEIPT_DESTINATIONS: readonly { id: ReceiptDestination; name: string }[] = [
  { id: ReceiptDestination.RECYCLING, name: "Reciclagem" },
  { id: ReceiptDestination.REUSE, name: "Reutilização" },
  { id: ReceiptDestination.COMPOSTING, name: "Compostagem" },
  { id: ReceiptDestination.ENERGY_RECOVERY, name: "Recuperação energética" },
  { id: ReceiptDestination.OTHER, name: "Outro" },
];
