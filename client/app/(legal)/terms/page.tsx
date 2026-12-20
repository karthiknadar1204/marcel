import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Terms of Service | Marcel",
  description: "Terms for using Marcel to build, deploy and manage websites.",
};

export default function TermsOfService() {
  return (
    <>
      <h1>Terms of Service</h1>
      <p className="legal-date">Effective <time dateTime="2026-12-20">December 20, 2026</time></p>
      <p>
        These terms govern your use of Marcel, a deployment platform operated by
        Karthik Nadar. By signing in or using Marcel to deploy a project, you agree
        to these terms. The <Link href="/privacy">Privacy Policy</Link> explains
        how Marcel handles data.
      </p>

      <h2>Your account</h2>
      <p>
        Use an account you control. If you act for an organization, you must have
        permission to use Marcel on its behalf. Keep your sign-in, CLI credentials
        and integration keys secure. Revoke compromised access and report suspected
        unauthorized use promptly.
      </p>

      <h2>Your code and deployments</h2>
      <p>
        You keep your rights to your code, content and domains. You give Marcel
        and its infrastructure providers permission to copy, build, run, store and
        serve your project as needed to provide the service. Only deploy material
        you have the right to use and publish.
      </p>
      <p>
        Importing a project can start a deployment. Repository changes can trigger
        further builds. Preview URLs and production URLs can expose your site to
        anyone with the link. Review your dependencies, build scripts and environment
        variables before deploying. Keep secrets out of public files and logs.
      </p>

      <h2>Acceptable use</h2>
      <p>
        Use Marcel lawfully and respect other people’s rights. Do not distribute
        malware, run phishing campaigns, send spam, mine cryptocurrency, bypass
        resource limits or attempt to access another user’s data. Do not interfere
        with other projects or the infrastructure that runs them.
      </p>

      <h2>Domains, integrations and site visitors</h2>
      <p>
        Only connect domains and repositories you are authorized to manage.
        Check DNS records when you connect or remove a domain. Third-party services
        you connect have their own terms and may charge you separately.
      </p>
      <p>
        You are responsible for the content and behavior of your sites, the data
        you collect and the information you send to Marcel. Provide appropriate
        notices and obtain any required consent before enabling analytics or
        sharing visitor or payment data.
      </p>

      <h2>Availability and ending use</h2>
      <p>
        Builds can fail, deployments can become unavailable and data can be lost.
        Keep independent copies of your source code, settings and important data.
        Marcel offers no guaranteed uptime or recovery time.
      </p>
      <p>
        You can stop using Marcel, delete projects or request account deletion.
        We may restrict or suspend deployments or accounts to address abuse,
        security risks, legal requirements or violations of these terms.
        Removing a project can take its URLs offline.
      </p>

      <h2>Changes and contact</h2>
      <p>
        We will post changes to these terms here with an updated effective date.
        For questions or abuse reports, email{" "}
        <a href="mailto:karthiknadar205@gmail.com">karthiknadar205@gmail.com</a>.
        Include the relevant project URL and leave out passwords and secret keys.
      </p>
    </>
  );
}
