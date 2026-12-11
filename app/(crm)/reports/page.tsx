"use client";

import { Reports } from "@/components/Reports";
import { useRole } from "@/lib/role-context";

export default function ReportsPage() {
  const role = useRole();
  if (role !== "superadmin" && role !== "admin") {
    return (
      <div style={{ padding: 40, color: "#6B7280", fontSize: 14 }}>
        Reports are available to Admin and Superadmin only.
      </div>
    );
  }
  return <Reports />;
}
