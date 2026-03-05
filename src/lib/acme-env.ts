import acme from "acme-client";

export function getDirectoryUrl(env: "staging" | "production"): string {
  const override = process.env.ACME_DIRECTORY_URL?.trim();
  if (override) return override;
  return env === "production"
    ? acme.directory.letsencrypt.production
    : acme.directory.letsencrypt.staging;
}

