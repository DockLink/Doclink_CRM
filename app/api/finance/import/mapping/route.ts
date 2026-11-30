import { NextResponse } from "next/server";
import { requireFinanceAccess } from "@/lib/finance-access";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  const { profile, response } = await requireFinanceAccess(request);
  if (response || !profile) return response!;

  const saved = await prisma.ledgerImportMapping.findUnique({ where: { ownerId: profile.id } });
  return NextResponse.json({ mapping: saved?.mapping ?? null });
}

export async function PUT(request: Request) {
  const { profile, response } = await requireFinanceAccess(request);
  if (response || !profile) return response!;

  const body = (await request.json().catch(() => null)) as { mapping?: Record<string, string> } | null;
  if (!body?.mapping || typeof body.mapping !== "object") {
    return NextResponse.json({ error: "mapping is required" }, { status: 400 });
  }

  const saved = await prisma.ledgerImportMapping.upsert({
    where: { ownerId: profile.id },
    update: { mapping: body.mapping },
    create: {
      id: crypto.randomUUID(),
      ownerId: profile.id,
      mapping: body.mapping,
    },
  });
  return NextResponse.json({ mapping: saved.mapping });
}
