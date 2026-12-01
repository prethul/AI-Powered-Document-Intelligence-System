import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { invoiceLineItems } from "@/db/schema";
import { eq, asc } from "drizzle-orm";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const invId = Number(id);

  const items = await db
    .select()
    .from(invoiceLineItems)
    .where(eq(invoiceLineItems.invoiceId, invId))
    .orderBy(asc(invoiceLineItems.lineNumber));

  return NextResponse.json({
    invoice_id: invId,
    line_items: items,
  });
}
