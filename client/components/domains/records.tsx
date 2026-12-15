"use client";

import { IconCheck, IconCopy, IconX } from "@tabler/icons-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { CustomDomain } from "@/types/domain";

function Field({ label, value }: { label: string; value: string }) {
  const [state, setState] = useState("Copy");
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setState("Copied");
    } catch {
      setState("Copy failed");
    }
    setTimeout(() => setState("Copy"), 1800);
  }
  return <div><dt>{label}</dt><dd><code>{value}</code>
    <Button variant="ghost" size="icon-xs" aria-label={`${state} ${label}`} onClick={copy}>
      {state === "Copied" ? <IconCheck /> : state === "Copy" ? <IconCopy /> : <IconX />}
    </Button><span className="sr-only" role="status">{state !== "Copy" && state}</span>
  </dd></div>;
}

export function Records({ domain }: { domain: CustomDomain }) {
  const { hostname, verified, target, apex, tls, validationUrl, validationRedirect } = domain;
  if (domain.removing) return <p>CloudFront is disconnecting this hostname. Remove its routing record at your DNS provider.</p>;
  if (!verified) return <>
    <p>Add this TXT record at your DNS provider, then verify ownership. Your existing traffic stays in place.</p>
    <dl className="dns-record">
      <div><dt>Type</dt><dd>TXT</dd></div>
      <Field label="Name" value={domain.ownership.name} />
      <Field label="Value" value={domain.ownership.value} />
    </dl>
  </>;
  if (!target) return <p>Ownership verified. Refresh after your first production deployment to configure HTTPS.</p>;
  if (["failed", "expired", "revoked", "validation-timed-out", "inactive"].includes(tls)) return <p role="alert">
    Certificate validation failed. Check the DNS and CAA records, then remove and add the hostname again.
  </p>;
  if (domain.mode === "self-hosted" && tls !== "active") return <>
    <p>Keep your current DNS records. {validationUrl && validationRedirect
      ? "Configure this HTTP redirect on your current host until HTTPS is ready."
      : "CloudFront is preparing the certificate. Refresh to check its status."}</p>
    {validationUrl && validationRedirect && <dl className="dns-record validation">
      <Field label="From" value={validationUrl} />
      <Field label="To" value={validationRedirect} />
    </dl>}
  </>;
  return <>
    <p>{domain.routing ? "DNS is connected. CloudFront is securing the domain. Certificates renew automatically." :
      apex ? "Point the root domain to the target with an ALIAS, ANAME or flattened CNAME record." :
        "Add this CNAME record at your DNS provider. If you use Cloudflare, select DNS only."}</p>
    <dl className="dns-record">
      <div><dt>Type</dt><dd>{apex ? "ALIAS" : "CNAME"}</dd></div>
      <Field label="Name" value={apex ? "@" : hostname} /><Field label="Target" value={target} />
    </dl>
  </>;
}
