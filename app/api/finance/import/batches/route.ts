import { NextResponse } from "next/server";
import { requireFinanceAccess } from "@/lib/finance-access";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  const { profile, response } = await requireFinanceAccess(request);
  if (response || !profile) return response!;

  const batches = await prisma.ledgerImportBatch.findMany({
    orderBy: { createdAt: "desc" },
    take: 50,
    include: { createdBy: { select: { id: true, name: true } } },
  });

  return NextResponse.json({
    batches: batches.map((b) => ({
      id: b.id,
      filename: b.filename,
      summary: b.summary,
      createdAt: b.createdAt.toISOString(),
      undoneAt: b.undoneAt?.toISOString() ?? null,
      createdBy: b.createdBy,
    })),
  });
}
