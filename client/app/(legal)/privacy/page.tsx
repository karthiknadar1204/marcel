import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy Policy | Marcel",
  description: "How Marcel uses Google account information, project data and site analytics, and how to request deletion.",
};

export default function PrivacyPolicy() {
  return (
    <>
      <h1>Privacy Policy</h1>
      <p className="legal-date">Last updated <time dateTime="2026-12-20">December 20, 2026</time></p>
      <p>
        Karthik Nadar operates Marcel, a platform for deploying websites from GitHub.
        This policy covers Marcel accounts, the deployment service and the analytics
        that project owners can enable on their sites.
      </p>

      <h2>Signing in with Google</h2>
      <p>
        When you sign in, Google provides your account identifier, name, email address,
        email verification status and profile picture. Marcel uses these details to
        recognize you, create or open your workspace and show who made changes to a project.
        Your workspace address includes a name derived from the part of your email before the @ sign.
      </p>
      <p>
        Marcel stores your profile and account connection in Neon PostgreSQL. It encrypts
        OAuth tokens before saving them. Google sign-in requests only basic identity
        information. It gives Marcel no access to your Gmail, Drive or GitHub repositories.
      </p>
      <p>
        Marcel uses essential cookies to complete sign-in and keep you signed in.
        Session records can include your IP address, browser information and an expiry time.
        Signing out ends the current session.
      </p>

      <h2>Connecting GitHub and deploying code</h2>
      <p>
        If you connect GitHub, Marcel uses the permissions you grant to list repositories,
        read source files and commit details, receive push and pull request events and
        report deployment status to GitHub. Access to private repositories depends on
        your GitHub App installation settings.
      </p>
      <p>
        Marcel stores build settings, domain names, deployment history and encrypted
        environment variable values. Builds and running applications can read the
        variables you assign to them. Build output, logs, request details and traces
        help you inspect deployments and help us diagnose failures.
      </p>

      <h2>Visitors and analytics</h2>
      <p>
        Sites deployed on Marcel can collect their own data. If a site owner enables
        Marcel Analytics, the owner can see page visits, referrers, approximate location,
        device details, visitor and session identifiers, and events the site sends.
        In cookieless mode, Marcel uses the IP address and browser information to
        generate a daily visitor identifier.
      </p>
      <p>
        Owners can also send customer identifiers or connect a payment provider to
        measure revenue. Payment events can include customer details, transaction
        identifiers, amounts and currencies. Site owners decide what they send and
        can share reports by link. Contact the site owner about the data their site collects.
      </p>

      <h2>Who receives data</h2>
      <p>
        Vercel serves the interface, Railway runs the API, Neon stores application
        records and AWS builds and serves projects and processes operational data.
        These providers process data needed to run their part of Marcel and may
        process it outside your country. Preview and production sites can be public,
        even when the source repository is private.
      </p>
      <p>
        We use Google account data only to provide and secure Marcel. We do not sell
        it, use it for advertising or use it to train AI models. We may disclose data
        when required by law or to investigate abuse and protect users.
        Our use and transfer of Google user data follows the{" "}
        <a href="https://developers.google.com/terms/api-services-user-data-policy">
          Google API Services User Data Policy
        </a>, including its Limited Use requirements.
      </p>

      <h2>Retention and deletion</h2>
      <p>
        Marcel keeps account information while your account is active and project
        records while you keep the project. Deleting a project removes its database
        records and starts cleanup of its hosted resources. Copies in backups, caches
        and operational logs can remain until they expire. We may retain specific
        records longer when required by law or needed to investigate abuse.
      </p>
      <p>
        You can revoke Marcel’s access in your{" "}
        <a href="https://myaccount.google.com/connections">Google Account connections</a>{" "}
        or change repository access in{" "}
        <a href="https://github.com/settings/installations">GitHub settings</a>.
        Revoking access leaves your existing Marcel data in place.
      </p>
      <p>
        To request access, correction or deletion of your account and associated data,
        email <a href="mailto:karthiknadar205@gmail.com">karthiknadar205@gmail.com</a>{" "}
        from your account address. We may ask you to confirm your identity before acting.
      </p>
    </>
  );
}
