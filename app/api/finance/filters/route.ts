import { NextResponse } from "next/server";
import { requireFinanceAccess } from "@/lib/finance-access";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  const { profile, response } = await requireFinanceAccess(request);
  if (response || !profile) return response!;

  const filters = await prisma.ledgerSavedFilter.findMany({
    where: { ownerId: profile.id },
    orderBy: { name: "asc" },
  });
  return NextResponse.json({
    filters: filters.map((f) => ({
      id: f.id,
      name: f.name,
      filter: f.filter,
      updatedAt: f.updatedAt.toISOString(),
    })),
  });
}

export async function POST(request: Request) {
  const { profile, response } = await requireFinanceAccess(request);
  if (response || !profile) return response!;

  const body = (await request.json().catch(() => null)) as { name?: string; filter?: unknown } | null;
  const name = body?.name?.trim();
  if (!name || body?.filter == null) {
    return NextResponse.json({ error: "name and filter are required" }, { status: 400 });
  }

  const saved = await prisma.ledgerSavedFilter.create({
    data: {
      id: crypto.randomUUID(),
      name,
      filter: body.filter as object,
      ownerId: profile.id,
    },
  });
  return NextResponse.json({ filter: saved }, { status: 201 });
}

export async function DELETE(request: Request) {
  const { profile, response } = await requireFinanceAccess(request);
  if (response || !profile) return response!;

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

  const existing = await prisma.ledgerSavedFilter.findFirst({ where: { id, ownerId: profile.id } });
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });
  await prisma.ledgerSavedFilter.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
