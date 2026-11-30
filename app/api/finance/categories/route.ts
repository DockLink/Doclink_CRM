import { NextResponse } from "next/server";
import { requireFinanceAccess } from "@/lib/finance-access";
import { ensureFinanceDefaults } from "@/lib/finance-ledger";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  const { profile, response } = await requireFinanceAccess(request);
  if (response || !profile) return response!;
  await ensureFinanceDefaults();
  const categories = await prisma.ledgerCategory.findMany({
    orderBy: [{ kind: "asc" }, { name: "asc" }],
  });
  return NextResponse.json({
    categories: categories.map((c) => ({
      id: c.id,
      name: c.name,
      kind: c.kind,
      isSystem: c.isSystem,
      systemKey: c.systemKey,
      isActive: c.isActive,
    })),
  });
}

export async function POST(request: Request) {
  const { profile, response } = await requireFinanceAccess(request);
  if (response || !profile) return response!;

  const body = (await request.json().catch(() => null)) as { name?: string; kind?: "income" | "expense" } | null;
  const name = body?.name?.trim();
  const kind = body?.kind;
  if (!name || (kind !== "income" && kind !== "expense")) {
    return NextResponse.json({ error: "Name and kind (income|expense) are required" }, { status: 400 });
  }

  const existing = await prisma.ledgerCategory.findFirst({ where: { kind, name } });
  if (existing) {
    if (!existing.isActive) {
      const revived = await prisma.ledgerCategory.update({ where: { id: existing.id }, data: { isActive: true } });
      return NextResponse.json({ category: revived });
    }
    return NextResponse.json({ error: "Category already exists" }, { status: 409 });
  }

  const category = await prisma.ledgerCategory.create({
    data: { id: crypto.randomUUID(), name, kind },
  });
  return NextResponse.json({ category }, { status: 201 });
}

export async function PATCH(request: Request) {
  const { profile, response } = await requireFinanceAccess(request);
  if (response || !profile) return response!;

  const body = (await request.json().catch(() => null)) as {
    id?: string;
    name?: string;
    isActive?: boolean;
  } | null;
  if (!body?.id) return NextResponse.json({ error: "id is required" }, { status: 400 });

  const current = await prisma.ledgerCategory.findUnique({ where: { id: body.id } });
  if (!current) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (current.isSystem && body.name && body.name.trim() !== current.name) {
    return NextResponse.json({ error: "System categories cannot be renamed" }, { status: 400 });
  }

  const category = await prisma.ledgerCategory.update({
    where: { id: body.id },
    data: {
      ...(body.name?.trim() ? { name: body.name.trim() } : {}),
      ...(typeof body.isActive === "boolean" ? { isActive: body.isActive } : {}),
    },
  });
  return NextResponse.json({ category });
}
