"use client";

import { IconCheck, IconCopy, IconX } from "@tabler/icons-react";
import { useState } from "react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import type { CustomDomain } from "@/types/domain";
import { domainSetup, recordName, steps, type Step } from "./setup";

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
      {state === "Copied" ? <IconCheck className="text-emerald-400" /> : state === "Copy" ? <IconCopy /> : <IconX />}
    </Button><span className="sr-only" role="status">{state !== "Copy" && state}</span>
  </dd></div>;
}

type RecordProps = { type: "TXT" | "ALIAS" | "CNAME"; name: string; value: string; zone: string | null };

function DnsRecord({ type, name, value, zone }: RecordProps) {
  const host = recordName(name, zone);
  return <>
    <dl className="dns-record">
      <div><dt>Type</dt><dd>{type}</dd></div>
      <Field label="Name" value={host} />
      <Field label={type === "TXT" ? "Value" : "Target"} value={value} />
    </dl>
    {zone && host !== name && <div className="dns-hint">
      <span>If your provider adds <code>{zone}</code>, use the short name above.</span>
      <dl><Field label="Full name" value={name} /></dl>
    </div>}
  </>;
}

function Instructions({ domain, step }: { domain: CustomDomain; step: Step }) {
  const { hostname, zone, ownership, challenge, target, apex, mode, validationUrl, validationRedirect } = domain;
  switch (step) {
    case "ownership":
      return <>
        <p>{domain.verified ? "Marcel verified this TXT record. Keep it in place." :
          "Add this TXT record at your DNS provider. Keep the default TTL and leave your existing records in place."}</p>
        <DnsRecord type="TXT" zone={zone} {...ownership} />
      </>;
    case "production":
      return <p>Promote a preview or deploy to production before connecting this domain. Your ownership verification is saved.</p>;
    case "prepare":
      return <p>Choose Prepare DNS to request the configuration for this domain. Keep your current DNS records in place.</p>;
    case "challenge":
      return challenge && <>
        <p>{domain.provisioned ? "Keep this TXT record in place for CloudFront." :
          <>Add a second TXT record for CloudFront. Keep <code>_marcel</code> and your existing routing records unchanged.</>}</p>
        <DnsRecord type="TXT" zone={zone} {...challenge} />
      </>;
    case "routing":
      return target && <>
        <p>{domain.routing ? "DNS is pointing to Marcel." : apex
          ? "Point the root domain to this target with an ALIAS, ANAME or flattened CNAME. Replace only conflicting website records at @."
          : "Point this hostname to the target below. If you use Cloudflare, choose DNS only."}
          {" "}Keep your TXT and email records.</p>
        <DnsRecord type={apex ? "ALIAS" : "CNAME"} name={hostname} value={target} zone={zone} />
      </>;
    case "https":
      if (domain.tls === "active") return <p>The HTTPS certificate is active.</p>;
      if (mode === "self-hosted" && validationUrl && validationRedirect) return <>
        <p>Set up a temporary HTTP 301 redirect for this path on your current host. Keep DNS in place until HTTPS is active.</p>
        <dl className="dns-record validation">
          <Field label="From" value={validationUrl} />
          <Field label="To" value={validationRedirect} />
        </dl>
      </>;
      return <p>{mode === "self-hosted"
        ? "CloudFront is preparing certificate validation. Keep DNS pointed to your existing host."
        : "CloudFront is activating HTTPS. Leave the DNS records in place while Marcel checks the certificate."}</p>;
  }
}

export function Records({ domain, setup }: { domain: CustomDomain; setup: ReturnType<typeof domainSetup> }) {
  const { current, order, complete } = setup;
  if (domain.removing) return <p>CloudFront is disconnecting this hostname. Remove its routing record at your DNS provider.</p>;
  const failed = ["failed", "expired", "revoked", "validation-timed-out", "inactive"].includes(domain.tls);
  return <>
    <Accordion key={current} defaultValue={current ? [current] : []} className="domain-steps" multiple>
      {order.map((step, index) => {
        const done = complete[step];
        const waiting = !done && step !== current;
        return <AccordionItem key={step} value={step} disabled={waiting} className="domain-step">
          <AccordionTrigger aria-current={step === current ? "step" : undefined}>
            <span className="step-number" data-complete={done}>
              {done ? <><IconCheck /><span className="sr-only">Completed</span></> : index + 1}
            </span>
            {step === "routing" ? (domain.apex ? "Route traffic with an ALIAS" : "Route traffic with a CNAME") : steps[step].title}
            {waiting && <span className="sr-only">Pending</span>}
          </AccordionTrigger>
          {!waiting && <AccordionContent>
            {step === "https" && failed ? <p role="alert">Certificate validation failed. Check the DNS and CAA records before retrying.</p>
              : <Instructions domain={domain} step={step} />}
          </AccordionContent>}
        </AccordionItem>;
      })}
    </Accordion>
    {failed && current !== "https" && <p role="alert">Certificate validation failed. Check DNS and CAA records.</p>}
  </>;
}
