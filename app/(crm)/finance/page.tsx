import { Suspense } from "react";
import FinanceLedger from "@/components/FinanceLedger";

export default function FinancePage() {
  return (
    <Suspense fallback={<div style={{ padding: 24, fontSize: 13, color: "#6B7280" }}>Loading finance…</div>}>
      <FinanceLedger />
    </Suspense>
  );
}
