import type { CustomDomain } from "@/types/domain";

type SetupState = Pick<CustomDomain, "mode" | "apex" | "verified" | "provisioned" | "target" | "routing" | "tls">;

export const steps = {
  ownership: { title: "Verify domain ownership", action: "Verify" },
  production: { title: "Deploy to production", action: "View deployments" },
  prepare: { title: "Prepare the DNS target", action: "Prepare DNS" },
  challenge: { title: "Verify with CloudFront", action: "Verify TXT" },
  routing: { title: "Route traffic to Marcel", action: "Check DNS" },
  https: { title: "Activate HTTPS", action: "Refresh" },
};

export type Step = keyof typeof steps;

export function domainSetup(domain: SetupState, productionReady: boolean) {
  const order: Step[] = ["ownership"];
  if (!productionReady) order.push("production");
  if (domain.verified && productionReady && !domain.target) order.push("prepare");
  if (domain.mode === "self-hosted") {
    order.push("https", "routing");
  } else {
    if (domain.apex) order.push("challenge");
    order.push("routing", "https");
  }

  const complete: Record<Step, boolean> = {
    ownership: domain.verified,
    production: productionReady,
    prepare: !!domain.target,
    challenge: domain.provisioned,
    routing: domain.routing,
    https: domain.tls === "active",
  };
  const current = order.find(step => !complete[step]);
  return { order, current, complete };
}

export function recordName(fullName: string, zone: string | null) {
  if (!zone) return fullName;
  if (fullName === zone) return "@";
  return fullName.endsWith("." + zone) ? fullName.slice(0, -zone.length - 1) : fullName;
}
