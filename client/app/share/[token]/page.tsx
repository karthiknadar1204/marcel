import { PublicAnalytics } from "@/components/analytics/analytics";

export const metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function SharedPage({ params }: PageProps<"/share/[token]">) {
  const {token} = await params;
  return <PublicAnalytics token={token} />;
}
