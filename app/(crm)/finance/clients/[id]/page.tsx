import FinanceClientDetail from "@/components/FinanceClientDetail";

export default async function FinanceClientDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <FinanceClientDetail clientId={id} />;
}
