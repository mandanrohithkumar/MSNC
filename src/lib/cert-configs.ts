import {
  EWS_CERT_SCHEMA,
  NCL_CERT_SCHEMA,
  OBC_CERT_SCHEMA,
} from "./cert-configs-group-a";
import {
  AGRI_INCOME_SCHEMA,
  NA_BIRTH_SCHEMA,
  NA_DEATH_SCHEMA,
} from "./cert-configs-group-b";
import {
  GAP_CERT_SCHEMA,
  NATIVITY_CERT_SCHEMA,
  UBC_CERT_SCHEMA,
} from "./cert-configs-group-c";
import type { CertSchema } from "./generic-cert-schema";
import { deduplicateCertSchema } from "./service-registry";

const RAW_SCHEMA_LIST: CertSchema[] = [
  NCL_CERT_SCHEMA,
  EWS_CERT_SCHEMA,
  OBC_CERT_SCHEMA,
  AGRI_INCOME_SCHEMA,
  NA_BIRTH_SCHEMA,
  NA_DEATH_SCHEMA,
  UBC_CERT_SCHEMA,
  GAP_CERT_SCHEMA,
  NATIVITY_CERT_SCHEMA,
];

/**
 * Normalized & load-time deduplicated registry keyed strictly by serviceId.
 */
export const CERT_SCHEMA_BY_ID: Record<string, CertSchema> = Object.fromEntries(
  RAW_SCHEMA_LIST.map((schema) => [schema.serviceId, deduplicateCertSchema(schema)])
);

export function getCertSchema(serviceId: string): CertSchema | null {
  return CERT_SCHEMA_BY_ID[serviceId] ?? null;
}
