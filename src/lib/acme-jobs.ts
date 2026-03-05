import acme from "acme-client";
import archiver from "archiver";
import { nanoid } from "nanoid";
import { PassThrough } from "node:stream";
import { createHash } from "node:crypto";

export type ChallengeMethod = "dns-01" | "http-01";

export type PublicJobStatus =
  | "queued"
  | "waiting_dns"
  | "waiting_http"
  | "issuing"
  | "done"
  | "error";

export type DnsTxtRecord = {
  domain: string;
  recordName: string;
  recordType: "TXT";
  recordValue: string;
};

export type HttpChallenge = {
  domain: string;
  token: string;
  urlPath: string;
  content: string;
};

export type PublicJob = {
  id: string;
  createdAt: string;
  status: PublicJobStatus;
  email: string;
  domains: string[];
  method: ChallengeMethod;
  directoryUrl: string;
  records: DnsTxtRecord[];
  httpChallenges: HttpChallenge[];
  error?: string;
  certificateReady: boolean;
};

type JobInternal = {
  id: string;
  createdAt: Date;
  status: PublicJobStatus;
  email: string;
  domains: string[];
  method: ChallengeMethod;
  directoryUrl: string;
  records: DnsTxtRecord[];
  httpChallenges: HttpChallenge[];
  error?: string;
  certificatePem?: string;
  privateKeyPem?: string;
  continuePromise: Promise<void>;
  continueResolve: (() => void) | null;
};

const jobs = new Map<string, JobInternal>();
const httpChallengeStore = new Map<string, string>(); // token -> keyAuthorization

function toPublicJob(job: JobInternal): PublicJob {
  return {
    id: job.id,
    createdAt: job.createdAt.toISOString(),
    status: job.status,
    email: job.email,
    domains: job.domains,
    method: job.method,
    directoryUrl: job.directoryUrl,
    records: job.records,
    httpChallenges: job.httpChallenges,
    error: job.error,
    certificateReady: Boolean(job.certificatePem && job.privateKeyPem),
  };
}

export function createJob(opts: {
  email: string;
  domains: string[];
  directoryUrl: string;
  method: ChallengeMethod;
}): PublicJob {
  const id = nanoid();
  let continueResolve: (() => void) | null = null;
  const continuePromise = new Promise<void>((resolve) => {
    continueResolve = resolve;
  });

  const job: JobInternal = {
    id,
    createdAt: new Date(),
    status: "queued",
    email: opts.email,
    domains: opts.domains,
    method: opts.method,
    directoryUrl: opts.directoryUrl,
    records: [],
    httpChallenges: [],
    continuePromise,
    continueResolve,
  };

  jobs.set(id, job);

  void issueCertificate(job).catch((err: unknown) => {
    const msg = err instanceof Error ? err.message : "Unknown error";
    job.status = "error";
    job.error = msg;
  });

  return toPublicJob(job);
}

export function getJob(id: string): PublicJob | null {
  const job = jobs.get(id);
  if (!job) return null;
  return toPublicJob(job);
}

export function continueJob(id: string): PublicJob | null {
  const job = jobs.get(id);
  if (!job) return null;
  job.continueResolve?.();
  job.continueResolve = null;
  return toPublicJob(job);
}

export function getHttpChallenge(token: string): string | null {
  return httpChallengeStore.get(token) ?? null;
}

export async function getJobZip(id: string): Promise<Buffer | null> {
  const job = jobs.get(id);
  if (!job) return null;
  if (!job.certificatePem || !job.privateKeyPem) return null;

  const chain = acme.crypto.splitPemChain(job.certificatePem);
  const certPem = chain[0] ?? job.certificatePem;
  const chainPem = chain.slice(1).join("\n");
  const fullchainPem = job.certificatePem;
  const privkeyPem = job.privateKeyPem;

  const archive = archiver("zip", { zlib: { level: 9 } });
  const stream = new PassThrough();
  const chunks: Buffer[] = [];

  stream.on("data", (c) => chunks.push(Buffer.from(c)));

  const done = new Promise<Buffer>((resolve, reject) => {
    stream.on("end", () => resolve(Buffer.concat(chunks)));
    stream.on("error", reject);
    archive.on("error", reject);
  });

  archive.pipe(stream);
  archive.append(certPem.endsWith("\n") ? certPem : certPem + "\n", {
    name: "cert.pem",
  });
  archive.append(
    fullchainPem.endsWith("\n") ? fullchainPem : fullchainPem + "\n",
    { name: "fullchain.pem" },
  );
  archive.append(privkeyPem.endsWith("\n") ? privkeyPem : privkeyPem + "\n", {
    name: "privkey.pem",
  });
  archive.append(chainPem ? (chainPem.endsWith("\n") ? chainPem : chainPem + "\n") : "", {
    name: "chain.pem",
  });
  archive.append(
    `Files:\n- cert.pem: leaf certificate\n- chain.pem: intermediate certificates\n- fullchain.pem: cert.pem + chain.pem\n- privkey.pem: private key\n\nIssued via ACME directory:\n${job.directoryUrl}\n`,
    { name: "README.txt" },
  );

  await archive.finalize();
  return await done;
}

async function issueCertificate(job: JobInternal): Promise<void> {
  job.status = "queued";
  const accountKey = await acme.crypto.createPrivateKey();

  const client = new acme.Client({
    directoryUrl: job.directoryUrl,
    accountKey,
  });

  await client.createAccount({
    termsOfServiceAgreed: true,
    contact: [`mailto:${job.email}`],
  });

  job.status = "queued";
  const [certificateKey, certificateCsr] = await acme.crypto.createCsr({
    altNames: job.domains,
  });

  const challengeCreateFn: acme.ClientAutoOptions["challengeCreateFn"] = async (
    authz,
    challenge,
    keyAuthorization,
  ) => {
    const identifier = authz.identifier?.value ?? "";

    if (challenge.type === "dns-01") {
      const cleanDomain = identifier.startsWith("*.")
        ? identifier.slice(2)
        : identifier;
      const recordName = `_acme-challenge.${cleanDomain}`;
      const recordValue = createHash("sha256")
        .update(keyAuthorization)
        .digest("base64url");

      const existing = job.records.find(
        (r) => r.recordName === recordName && r.recordValue === recordValue,
      );
      if (!existing) {
        job.records.push({
          domain: identifier,
          recordName,
          recordType: "TXT",
          recordValue,
        });
      }

      job.status = "waiting_dns";
      await job.continuePromise;
      job.status = "issuing";
      return;
    }

    if (challenge.type === "http-01") {
      const token = challenge.token ?? "";
      if (token) {
        httpChallengeStore.set(token, keyAuthorization);
        const urlPath = `/.well-known/acme-challenge/${token}`;
        const exists = job.httpChallenges.find((c) => c.token === token);
        if (!exists) {
          job.httpChallenges.push({
            domain: identifier,
            token,
            urlPath,
            content: keyAuthorization,
          });
        }
      }

      job.status = "waiting_http";
      await job.continuePromise;
      job.status = "issuing";
    }
  };

  const challengeRemoveFn: acme.ClientAutoOptions["challengeRemoveFn"] = async () => {
    // Best-effort cleanup
    for (const c of job.httpChallenges) {
      httpChallengeStore.delete(c.token);
    }
  };

  const certificatePem = await client.auto({
    csr: certificateCsr,
    email: job.email,
    termsOfServiceAgreed: true,
    challengePriority: job.method === "http-01" ? ["http-01", "dns-01"] : ["dns-01", "http-01"],
    skipChallengeVerification: true,
    challengeCreateFn,
    challengeRemoveFn,
  });

  job.certificatePem = certificatePem;
  job.privateKeyPem = Buffer.isBuffer(certificateKey)
    ? certificateKey.toString("utf8")
    : String(certificateKey);
  job.status = "done";
}
