import path from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import bcrypt from "bcryptjs";
import { createClient } from "@supabase/supabase-js";
import { PrismaClient } from "../generated/prisma/client";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
config({ path: path.resolve(__dirname, "..", ".env") });

const directUrl = process.env.DIRECT_URL;
if (!directUrl) {
  throw new Error("DIRECT_URL is required. Add it to your environment or .env before running the seed script.");
}

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!supabaseUrl || !supabaseServiceRoleKey) {
  throw new Error(
    "NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required before running the seed script.",
  );
}
const resolvedSupabaseUrl = supabaseUrl;
const resolvedSupabaseServiceRoleKey = supabaseServiceRoleKey;

const adapter = new PrismaPg({
  connectionString: directUrl,
  ssl: { rejectUnauthorized: false },
});

const prisma = new PrismaClient({ adapter });

async function main() {
  const password = process.env.SUPERADMIN_PASSWORD ?? "SuperAdmin@123";
  const supabaseAdmin = createClient(resolvedSupabaseUrl, resolvedSupabaseServiceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const email = "superadmin@doclink.com";

  const { data: authUsers, error: authUsersError } = await supabaseAdmin.auth.admin.listUsers({ perPage: 1000 });
  if (authUsersError) throw authUsersError;

  let authUser = authUsers.users.find((candidate: { email?: string | null }) => candidate.email?.toLowerCase() === email);
  if (!authUser) {
    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      app_metadata: { role: "superadmin" },
    });
    if (error || !data.user) throw error ?? new Error("Unable to create Supabase superadmin");
    authUser = data.user;
  } else {
    const { error } = await supabaseAdmin.auth.admin.updateUserById(authUser.id, {
      password,
      email_confirm: true,
      app_metadata: { ...(authUser.app_metadata ?? {}), role: "superadmin" },
    });
    if (error) throw error;
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const existing = await prisma.user.findUnique({ where: { email } });

  // Keep public.users.id aligned with auth.users.id (login + middleware both key by Auth id).
  // Referencing FKs use ON UPDATE CASCADE in the init migration.
  if (existing && existing.id !== authUser.id) {
    await prisma.$executeRaw`
      UPDATE users
      SET id = ${authUser.id}::uuid
      WHERE email = ${email}
    `;
  }

  const user = await prisma.user.upsert({
    where: { email },
    update: {
      name: "Super Admin",
      passwordHash,
      role: "superadmin",
      isActive: true,
    },
    create: {
      id: authUser.id,
      name: "Super Admin",
      email,
      passwordHash,
      role: "superadmin",
      isActive: true,
    },
  });

  console.log(`Superadmin created: ${user.email} (${user.id})`);

  const openingDate = new Date(Date.UTC(2024, 0, 1));
  for (const account of [
    { code: "hnb_savings", name: "HNB Savings" },
    { code: "hnb_current", name: "HNB Current" },
    { code: "boc", name: "BOC" },
  ]) {
    await prisma.ledgerAccount.upsert({
      where: { code: account.code },
      update: { name: account.name, isActive: true },
      create: {
        id: crypto.randomUUID(),
        code: account.code,
        name: account.name,
        openingBalance: 0,
        openingDate,
        currency: "LKR",
      },
    });
  }

  const categories: Array<{ name: string; kind: "income" | "expense"; systemKey?: string }> = [
    { name: "Client payment", kind: "income" },
    { name: "Other income", kind: "income" },
    { name: "Late fee", kind: "income", systemKey: "late_fee" },
    { name: "Refund", kind: "expense", systemKey: "refund" },
    { name: "Office", kind: "expense" },
    { name: "Software", kind: "expense" },
    { name: "Travel", kind: "expense" },
    { name: "Contractor", kind: "expense" },
    { name: "Bank charges", kind: "expense" },
    { name: "Transfer out", kind: "expense", systemKey: "transfer_out" },
    { name: "Transfer in", kind: "income", systemKey: "transfer_in" },
  ];
  for (const cat of categories) {
    if (cat.systemKey) {
      await prisma.ledgerCategory.upsert({
        where: { systemKey: cat.systemKey },
        update: { name: cat.name, kind: cat.kind, isSystem: true, isActive: true },
        create: {
          id: crypto.randomUUID(),
          name: cat.name,
          kind: cat.kind,
          isSystem: true,
          systemKey: cat.systemKey,
        },
      });
    } else {
      const existingCat = await prisma.ledgerCategory.findFirst({ where: { kind: cat.kind, name: cat.name } });
      if (!existingCat) {
        await prisma.ledgerCategory.create({
          data: { id: crypto.randomUUID(), name: cat.name, kind: cat.kind },
        });
      }
    }
  }
  console.log("Finance ledger defaults seeded");
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());