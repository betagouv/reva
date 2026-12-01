import { Country, Department } from "@prisma/client";

import {
  Degree,
  VulnerabilityIndicator,
} from "../referential/referential.types";

export interface Candidate {
  id: string;
  keycloakId: string;
  gender?: Gender | null;
  email: string;
  firstname: string;
  firstname2?: string | null;
  firstname3?: string | null;
  middleNames?: string | null;
  lastname: string;
  givenName?: string | null;
  phone: string;
  street?: string | null;
  city?: string | null;
  zip?: string | null;
  departmentId?: string | null;
  department?: Department;
  birthDepartmentId?: string | null;
  birthDepartment?: Department | null;
  birthdate?: Date | null;
  birthCity?: string | null;
  countryId?: string | null;
  country?: Country | null;
  nationality?: string | null;
  highestDegree?: Degree | null;
  highestDegreeLabel?: string | null;
  niveauDeFormationLePlusEleveDegreeId?: string | null;
  niveauDeFormationLePlusEleve?: Degree | null;
  highestDegreeId?: string | null;
  vulnerabilityIndicator?: VulnerabilityIndicator | null;
  vulnerabilityIndicatorId?: string | null;
  createdAt: Date;
  updatedAt?: Date | null;
}

export type Gender = "undisclosed" | "man" | "woman";

export type TypeAccompagnement = "AUTONOME" | "ACCOMPAGNE";

// eslint-disable-next-line
export interface CandidateLoginInput {
  email: string;
  action: "login";
}

export type CandidateAuthenticationInput = CandidateLoginInput;

export type CandidateResetPasswordInput = {
  email: string;
  action: "reset-password" | "finalize-registration";
  certificationId?: string;
};

export enum CandidateBusinessEvent {
  CREATED_CANDIDATE = "Created Candidate",
}

export interface CandidateUpdateInput {
  gender: Gender;
  email: string;
  phone: string;
  firstname: string;
  firstname2?: string;
  firstname3?: string;
  middleNames?: string;
  lastname: string;
  givenName?: string;
  birthdate: string;
  birthCity: string;
  birthDepartmentId: string | null;
  countryId: Country["id"];
  nationality: string;
  street: string;
  zip: string;
  city: string;
  departmentId?: string | null;
  addressComplement?: string;
  residenceCountryId?: string | null;
}

export interface CandidateUpdateBySelfInput {
  gender: Gender;
  email: string;
  phone: string;
  firstname: string;
  firstname2?: string;
  firstname3?: string;
  middleNames?: string;
  lastname: string;
  givenName?: string;
  birthdate: string;
  birthCity: string;
  birthDepartmentId: string | null;
  countryId: Country["id"];
  nationality: string;
  street: string;
  zip: string;
  city: string;
  departmentId?: string | null;
  addressComplement?: string;
  residenceCountryId?: string | null;
}

export interface CandidateProfileUpdateInput {
  highestDegreeId: string;
  highestDegreeLabel: string;
  niveauDeFormationLePlusEleveDegreeId: string;
}
