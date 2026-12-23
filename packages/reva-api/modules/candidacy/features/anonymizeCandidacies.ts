import { randomUUID } from "crypto";

import { Prisma } from "@prisma/client";
import { uniq } from "lodash";

import { anonymizeDossiersDeValidationOfCandidacy } from "@/modules/dossier-de-validation/features/anonymizeDossiersDeValidationOfCandidacy";
import { anonymizeFeasibilitiesOfCandidacy } from "@/modules/feasibility/features/anonymizeFeasibilitiesOfCandidacy";
import { anonymizeJurysOfCandidacy } from "@/modules/jury/features/anonymizeJurysOfCandidacy";
import { logger } from "@/modules/shared/logger/logger";
import { prismaClient } from "@/prisma/client";

import { CandidacyAnonymizationCase } from "../utils/anonymizableCandidacy";

type FailedCandidacy = { candidacyId: string; error: Error };

const toError = (error: unknown) =>
  error instanceof Error ? error : new Error(String(error));

/**
 * Clears the candidacy free-text fields and its address snapshot,
 * and replaces the required free-text fields (experiences, appointments, funding requests)
 * with values built from a random token, so they cannot be linked back to the candidate.
 * Appointment types and dates, hour counts, checkboxes and links (AAP, certifier, certification) are kept.
 */
const anonymizeCandidacyData = async ({
  tx,
  candidacyId,
  anonymizationToken: token,
}: {
  tx: Prisma.TransactionClient;
  candidacyId: string;
  anonymizationToken: string;
}) => {
  const where = { candidacyId };

  await tx.candidacyCandidateInfo.updateMany({
    where,
    data: { street: null, city: null, zip: null, addressComplement: null },
  });

  await tx.experience.updateMany({
    where,
    data: {
      title: `titre-anonymise-${token}`,
      description: `description-anonymisee-${token}`,
    },
  });

  await tx.appointment.updateMany({
    where,
    data: {
      title: `titre-anonymise-${token}`,
      description: null,
      location: null,
    },
  });

  await tx.accompagnement.updateMany({
    where,
    data: { certificateSkills: null, otherTraining: null },
  });

  await tx.candidacyDropOut.updateMany({
    where,
    data: { otherReasonContent: null },
  });

  await tx.candicadiesOnGoals.updateMany({
    where,
    data: { additionalInformation: null },
  });

  await tx.candidacyOnCandidacyFinancingMethod.updateMany({
    where,
    data: { additionalInformation: null },
  });

  await tx.fundingRequest.updateMany({
    where,
    data: {
      certificateSkills: `blocs-de-competences-anonymises-${token}`,
      otherTraining: `autres-formations-anonymisees-${token}`,
    },
  });

  await tx.fundingRequestUnifvae.updateMany({
    where,
    data: {
      candidateFirstname: `prenom-anonymise-${token}`,
      candidateSecondname: null,
      candidateThirdname: null,
      candidateLastname: `nom-anonymise-${token}`,
      certificateSkills: `blocs-de-competences-anonymises-${token}`,
      otherTraining: `autres-formations-anonymisees-${token}`,
      fundingContactFirstname: null,
      fundingContactLastname: null,
      fundingContactEmail: null,
      fundingContactPhone: null,
    },
  });

  await tx.candidacy.update({
    where: { id: candidacyId },
    data: {
      certificateSkills: null,
      otherTraining: null,
      typologyAdditional: null,
      archivingReasonAdditionalInformation: null,
      certificationAuthorityTransferReason: null,
      anonymizedAt: new Date(),
    },
  });
};

/**
 * Anonymizes the data specific to admissible candidacies:
 * the candidate comment on the AAP opinion, the dossiers de validation and the jurys.
 */
const anonymizeAdmissibleCandidacyData = async ({
  tx,
  candidacyId,
  anonymizationToken,
}: {
  tx: Prisma.TransactionClient;
  candidacyId: string;
  anonymizationToken: string;
}) => {
  await tx.dematerializedFeasibilityFile.updateMany({
    where: { feasibility: { candidacyId } },
    data: { candidateDecisionComment: null },
  });
  await anonymizeDossiersDeValidationOfCandidacy({
    tx,
    candidacyId,
    anonymizationToken,
  });
  await anonymizeJurysOfCandidacy({ tx, candidacyId });
};

/**
 * Deletes the files and anonymizes the personal data of a candidacy, in a single transaction,
 * according to its anonymization case.
 * The candidate account itself is not modified.
 */
const anonymizeCandidacy = async (
  anonymizationCase: CandidacyAnonymizationCase,
  candidacyId: string,
  candidacy: { anonymizedAt: Date | null } | undefined,
) => {
  if (!candidacy) {
    throw new Error(`Candidature pour l'id ${candidacyId} non trouvée`);
  }

  if (candidacy.anonymizedAt) {
    throw new Error(`Candidature pour l'id ${candidacyId} déjà anonymisée`);
  }

  const anonymizationToken = randomUUID();

  await prismaClient.$transaction(async (tx) => {
    await anonymizeFeasibilitiesOfCandidacy({ tx, candidacyId });

    switch (anonymizationCase) {
      case "NOT_ADMISSIBLE":
        break;
      case "ADMISSIBLE":
        await anonymizeAdmissibleCandidacyData({
          tx,
          candidacyId,
          anonymizationToken,
        });
        break;
    }

    await anonymizeCandidacyData({ tx, candidacyId, anonymizationToken });
  });
};

/**
 * Anonymizes the given candidacies one by one, according to their anonymization case.
 * A candidacy that cannot be anonymized is logged and skipped; the others are still processed.
 */
export const anonymizeCandidacies = async ({
  candidacyIds,
  anonymizationCase,
}: {
  candidacyIds: string[];
  anonymizationCase: CandidacyAnonymizationCase;
}): Promise<{
  anonymizedCandidacyIds: string[];
  failedCandidacies: FailedCandidacy[];
}> => {
  const uniqueCandidacyIds = uniq(candidacyIds);
  const candidacies = await prismaClient.candidacy.findMany({
    where: { id: { in: uniqueCandidacyIds } },
    select: { id: true, anonymizedAt: true },
  });

  const anonymizedCandidacyIds: string[] = [];
  const failedCandidacies: FailedCandidacy[] = [];

  for (const candidacyId of uniqueCandidacyIds) {
    try {
      await anonymizeCandidacy(
        anonymizationCase,
        candidacyId,
        candidacies.find((c) => c.id === candidacyId),
      );
      anonymizedCandidacyIds.push(candidacyId);
    } catch (e) {
      const error = toError(e);
      logger.warn(
        { candidacyId, anonymizationCase, error: error.message },
        "Impossible d'anonymiser la candidature",
      );
      failedCandidacies.push({ candidacyId, error });
    }
  }

  return { anonymizedCandidacyIds, failedCandidacies };
};
