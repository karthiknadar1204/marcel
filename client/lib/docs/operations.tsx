import Link from "next/link";
import { Snippet } from "@/components/docs/snippet";
import type { Guide } from "./guide";

export const operations: Guide[] = [
  {
    slug: "domains", label: "Custom domains", title: "Connect a custom domain",
    description: "Point a hostname you control at your production release. Your DNS provider stores the records, and Marcel checks them and sets up HTTPS.",
    sections: [
      {
        id: "add", title: "Add the hostname",
        body: <>
          <p>Check that production has a live deployment and your sign-in allows domain changes. Replace <code>blog.example.com</code> with your hostname.</p>
          <Snippet>{`marcel production
marcel domains add blog.example.com`}</Snippet>
          <p>If the hostname already serves visitors, use <code>--self-hosted</code> when adding it to validate HTTPS before switching traffic.</p>
        </>,
      },
      {
        id: "dns", title: "Publish the DNS records",
        body: <>
          <p>Copy the TXT name and value Marcel prints into your DNS provider. If the provider appends your domain automatically, enter only the part before the domain.</p>
          <Snippet>marcel domains verify blog.example.com</Snippet>
          <p>Check the next instructions. The records depend on your hostname and verification stage.</p>
          <ul>
            <li><strong>TXT</strong> proves control of the hostname. CloudFront may also request a separate challenge record.</li>
            <li><strong>CNAME</strong> routes a subdomain like <code>blog.example.com</code> to the destination Marcel supplies.</li>
            <li><strong>ALIAS</strong> routes a root domain like <code>example.com</code>. Use the equivalent root alias feature at your provider.</li>
          </ul>
          <p>Keep unrelated DNS entries, including email records. Use the values from your project for every step.</p>
        </>,
      },
      {
        id: "https", title: "Check HTTPS",
        body: <>
          <Snippet>{`marcel domains inspect blog.example.com
marcel domains verify blog.example.com --wait`}</Snippet>
          <p>Once the domain is active, check the reported HTTP status and open the site. If verification times out, inspect the pending record before retrying.</p>
        </>,
      },
      {
        id: "remove", title: "Disconnect a domain",
        body: <>
          <p>Review the hostname before disconnecting. Visitors using this address will lose access to the project through it.</p>
          <Snippet>marcel domains remove blog.example.com --dry-run</Snippet>
          <p>To proceed, replace <code>--dry-run</code> with <code>--wait</code>. Once removal finishes, delete or replace the Marcel records at your DNS provider.</p>
        </>,
      },
    ],
  },
  {
    slug: "observability", label: "Logs & traces", title: "Logs, traces, and metrics",
    description: "Use build logs for a failed deployment. For a problem on a running site, find the request and inspect its trace.",
    sections: [
      {
        id: "build", title: "Find the build error",
        body: <>
          <Snippet>{`marcel deployments --status failed --limit 5
marcel logs --build --deployment DEPLOYMENT_ID`}</Snippet>
          <p>Replace <code>DEPLOYMENT_ID</code> with the failed build&apos;s ID. Find the first command that failed and read the lines above it. Check the project root and environment if a dependency or key is missing.</p>
        </>,
      },
      {
        id: "requests", title: "Filter runtime requests",
        body: <>
          <p>To find server errors from the last hour, filter for HTTP 5xx responses. Each row shows the method, path, status, duration, and request ID when available.</p>
          <Snippet>marcel logs --status 5xx --since 1h</Snippet>
          <p>Run <code>marcel logs --follow</code> while reproducing an issue. Press Ctrl+C to stop following new requests.</p>
        </>,
      },
      {
        id: "trace", title: "Inspect a slow request",
        body: <>
          <p>A trace shows the timing of one request. Each span measures one recorded operation inside it.</p>
          <Snippet>marcel traces --slow</Snippet>
          <p>Choose a request that took at least one second. Use its request ID in the next command. Look for the longest spans and the log messages around them.</p>
          <Snippet>marcel traces inspect REQUEST_ID</Snippet>
        </>,
      },
      {
        id: "metrics", title: "Compare routes",
        body: <>
          <Snippet>marcel metrics --period 1h --routes</Snippet>
          <p>Check the busiest routes to see whether the slowdown affects one path or several. Add <code>--series</code> to see when the change started.</p>
        </>,
      },
    ],
  },
  {
    slug: "analytics", label: "Web analytics", title: "Set up web analytics",
    description: "Install the tracker, verify a real pageview, and check which pages and traffic sources brought visitors to your site.",
    sections: [
      {
        id: "setup", title: "Review the tracker change",
        body: <>
          <p>Run setup in the linked checkout. It defaults to the production domain and your local timezone. Creating a production site requires analytics write and production access.</p>
          <Snippet>marcel analytics setup --dry-run</Snippet>
          <p>Check the hostname, timezone, and file. To specify another hostname, add <code>--domain blog.example.com</code> to both the dry run and setup. Use <code>--env preview</code> with an explicit domain to keep test visits separate.</p>
        </>,
      },
      {
        id: "install", title: "Deploy the tracker",
        body: <>
          <Snippet>marcel analytics setup</Snippet>
          <p>Marcel looks for a Next.js layout, a custom document, or an HTML entry point. If it can&apos;t find one, it prints a snippet to insert before the closing body tag. You can also choose <code>--manual</code>.</p>
          <p>Review <code>git diff</code>, commit and push the tracker change, then <Link href="/docs/production">deploy the updated commit</Link>.</p>
        </>,
      },
      {
        id: "verify", title: "Verify a pageview",
        body: <>
          <p>Visit the tracked domain in a browser. Check for a pageview within the last five minutes.</p>
          <Snippet>marcel analytics verify --since 5m --wait</Snippet>
          <p>Look for <code>Verified</code> and the last pageview time. If the command times out, check the live hostname, deployed commit, environment, and whether your browser blocked the script.</p>
        </>,
      },
      {
        id: "reports", title: "Read the reports",
        body: <>
          <Snippet>{`marcel analytics overview --period 7d --compare previous
marcel analytics pages --period 7d
marcel analytics sources --period 7d
marcel analytics countries --period 7d`}</Snippet>
          <p>For a specific date range, use <code>--from</code> and <code>--to</code> with dates in YYYY-MM-DD format. Both dates use the site&apos;s timezone. Revenue reports require separate permission.</p>
          <p>See <Link href="/docs/commands/analytics">all analytics commands</Link> for devices, funnels, goals, bots, and live traffic.</p>
        </>,
      },
    ],
  },
];
