import { LiveTracking } from "@/components/tracking/LiveTracking";
import { requireAccess } from "@/lib/auth/session";
import { mapsConfig } from "@/lib/maps-config";
import { trackingSnapshot } from "@/lib/tracking/snapshot";

export const dynamic = "force-dynamic";
export const metadata = { title: "Live tracking" };

export default async function TrackingPage({ searchParams }: { searchParams: Promise<{ truck?: string }> }) {
  await requireAccess("/tracking");
  const { truck } = await searchParams;
  return <LiveTracking initial={await trackingSnapshot()} initialTruckId={truck} config={mapsConfig()} />;
}
