import { NextResponse } from "next/server";
import { requireFinanceAccess } from "@/lib/finance-access";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  const { profile, response } = await requireFinanceAccess(request);
  if (response || !profile) return response!;

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q")?.trim() ?? "";
  const includeInactive = searchParams.get("includeInactive") === "true";
  const clientsOnly = searchParams.get("clientsOnly") === "true";
  const value = searchParams.get("value")?.trim() ?? "";
  const take = Math.min(100, Math.max(1, Number(searchParams.get("limit") || 40) || 40));

  if (value) {
    const [source, id] = value.split(":");
    if (source === "invoice_client" && id) {
      const client = await prisma.invoiceClient.findUnique({
        where: { id },
        select: { id: true, clientName: true, companyName: true, contactPerson: true },
      });
      if (!client) return NextResponse.json({ options: [], parties: [] });
      return NextResponse.json({
        options: [{
          id: client.id,
          source: "invoice_client" as const,
          name: client.companyName || client.clientName,
          subtitle: client.clientName !== client.companyName ? client.clientName : client.contactPerson,
          kind: "client",
          value: `invoice_client:${client.id}`,
        }],
        parties: [],
      });
    }
    if (source === "ledger_party" && id) {
      const party = await prisma.ledgerParty.findUnique({ where: { id } });
      if (!party) return NextResponse.json({ options: [], parties: [] });
      return NextResponse.json({
        options: [{
          id: party.id,
          source: "ledger_party" as const,
          name: party.name,
          subtitle: party.kind,
          kind: party.kind,
          value: `ledger_party:${party.id}`,
          isActive: party.isActive,
        }],
        parties: [party],
      });
    }
  }

  const [ledgerParties, invoiceClients] = await Promise.all([
    clientsOnly
      ? Promise.resolve([])
      : prisma.ledgerParty.findMany({
          where: {
            ...(includeInactive ? {} : { isActive: true }),
            ...(q ? { name: { contains: q, mode: "insensitive" } } : {}),
          },
          orderBy: { name: "asc" },
          take,
        }),
    prisma.invoiceClient.findMany({
      where: q
        ? {
            OR: [
              { clientName: { contains: q, mode: "insensitive" } },
              { companyName: { contains: q, mode: "insensitive" } },
            ],
          }
        : {},
      orderBy: { companyName: "asc" },
      take,
      select: { id: true, clientName: true, companyName: true, contactPerson: true },
    }),
  ]);

  const options = [
    ...invoiceClients.map((c) => ({
      id: c.id,
      source: "invoice_client" as const,
      name: c.companyName || c.clientName,
      subtitle: c.clientName !== c.companyName ? c.clientName : c.contactPerson,
      kind: "client",
      value: `invoice_client:${c.id}`,
    })),
    ...ledgerParties.map((p) => ({
      id: p.id,
      source: "ledger_party" as const,
      name: p.name,
      subtitle: p.kind,
      kind: p.kind,
      value: `ledger_party:${p.id}`,
      isActive: p.isActive,
    })),
  ].sort((a, b) => a.name.localeCompare(b.name));

  return NextResponse.json({ options, parties: ledgerParties });
}

export async function POST(request: Request) {
  const { profile, response } = await requireFinanceAccess(request);
  if (response || !profile) return response!;

  const body = (await request.json().catch(() => null)) as {
    name?: string;
    kind?: "employee" | "contractor" | "vendor";
  } | null;
  const name = body?.name?.trim();
  const kind = body?.kind;
  if (!name || !kind || !["employee", "contractor", "vendor"].includes(kind)) {
    return NextResponse.json({ error: "name and kind (employee|contractor|vendor) are required" }, { status: 400 });
  }

  const party = await prisma.ledgerParty.create({
    data: {
      id: crypto.randomUUID(),
      name,
      kind,
      createdById: profile.id,
    },
  });
  return NextResponse.json({ party }, { status: 201 });
}

export async function PATCH(request: Request) {
  const { profile, response } = await requireFinanceAccess(request);
  if (response || !profile) return response!;

  const body = (await request.json().catch(() => null)) as {
    id?: string;
    name?: string;
    kind?: "employee" | "contractor" | "vendor";
    isActive?: boolean;
  } | null;
  if (!body?.id) return NextResponse.json({ error: "id is required" }, { status: 400 });

  const party = await prisma.ledgerParty.update({
    where: { id: body.id },
    data: {
      ...(body.name?.trim() ? { name: body.name.trim() } : {}),
      ...(body.kind ? { kind: body.kind } : {}),
      ...(typeof body.isActive === "boolean" ? { isActive: body.isActive } : {}),
    },
  });
  return NextResponse.json({ party });
}
