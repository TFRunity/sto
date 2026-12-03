import { ReportDetailsScreen } from "@/features/director/reports/details/view";

export default async function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ReportDetailsScreen id={id} />;
}
