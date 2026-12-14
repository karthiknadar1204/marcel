type Provider = "google" | "github";

const origins: Record<Provider, string> = {
  google: "https://accounts.google.com",
  github: "https://github.com",
};

export function connectGitHub(errorPath: string) {
  return openSocialAuth("github", "/dashboard/import?github=connected", errorPath);
}

export async function openSocialAuth(provider: Provider, callbackURL: string, errorCallbackURL: string) {
  const action = provider === "google" ? "sign-in/social" : "link-social";
  const response = await fetch(`/api/auth/${action}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      provider, callbackURL, errorCallbackURL, disableRedirect: true,
      ...(provider === "github" && { additionalParams: { prompt: "select_account" } }),
    }),
  });
  if (!response.ok) throw new Error("Authorization unavailable");
  const { url } = await response.json();
  if (typeof url !== "string" || new URL(url).origin !== origins[provider]) throw new Error("Invalid authorization URL");
  window.location.assign(url);
}
