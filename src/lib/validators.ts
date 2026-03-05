import { z } from "zod";

const domainToken = z
  .string()
  .trim()
  .min(1)
  .regex(
    /^(\*\.)?([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i,
    "Invalid domain",
  );

export const createOrderSchema = z.object({
  email: z.string().trim().email(),
  domains: z
    .array(domainToken)
    .min(1)
    .max(50)
    .transform((arr) =>
      Array.from(
        new Set(
          arr
            .map((d) => d.trim().toLowerCase())
            .filter(Boolean)
            .map((d) => (d.startsWith("*.") ? `*.${d.slice(2)}` : d)),
        ),
      ),
    ),
  environment: z.enum(["staging", "production"]).default("staging"),
  method: z.enum(["dns-01", "http-01"]).default("dns-01"),
}).superRefine((val, ctx) => {
  if (val.method === "http-01" && val.domains.some((d) => d.startsWith("*."))) {
    ctx.addIssue({
      code: "custom",
      path: ["domains"],
      message: "Wildcard domains require dns-01",
    });
  }
});

export type CreateOrderInput = z.infer<typeof createOrderSchema>;

