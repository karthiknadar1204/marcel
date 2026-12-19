import { WorldTV } from "@/components/world/tv";
import { backendOrigin } from "@/lib/backend";
import "@/styles/world.css";

export const metadata = { title: "World TV · Marcel" };

export default function TVPage() {
  return <WorldTV origin={new URL(process.env.NEXT_PUBLIC_WORLD_ORIGIN ?? backendOrigin).origin}/>;
}
