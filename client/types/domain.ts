export type DomainChange =
  | { action: "add"; hostname: string; mode: "cloudfront" | "self-hosted" }
  | { action: "check" | "primary" | "remove"; id: string }
  | { action: "redirect"; id: string; enabled: boolean };

export type CustomDomain = {
  id: string;
  hostname: string;
  apex: boolean;
  mode: "cloudfront" | "self-hosted";
  verified: boolean;
  zone: string | null;
  provisioned: boolean;
  ownership: { name: string; value: string };
  challenge: { name: string; value: string } | null;
  target: string | null;
  validationUrl: string | null;
  validationRedirect: string | null;
  routing: boolean;
  tls: string;
  active: boolean;
  primary: boolean;
  redirect: boolean;
  removing: boolean;
};
