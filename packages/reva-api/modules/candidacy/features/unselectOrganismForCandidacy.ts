import { CandidacyStatusStep } from "@prisma/client";

import {
  getCurrentAccompagnement,
  terminateAccompagnement,
} from "@/modules/accompagnement/features/accompagnement.helpers";
import { logCandidacyAuditEvent } from "@/modules/candidacy-log/features/logCandidacyAuditEvent";
import {
  FunctionalCodeError,
  FunctionalError,
} from "@/modules/shared/error/functionalError";
import {
  CANDIDATURE_NON_TROUVEE,
  ERREUR_MISE_A_JOUR_ORGANISME,
} from "@/modules/shared/errors/messages";
import { logger } from "@/modules/shared/logger/logger";
import { prismaClient } from "@/prisma/client";

import { sendPreviousOrganismCandidateChangeOrganismEmail } from "../emails/sendPreviousOrganismCandidateChangeOrganismEmail";
import { resetTrainingInformation } from "../training/features/resetTrainingInformation";

import { canCandidateUpdateCandidacy } from "./canCandidateUpdateCandidacy";
import { updateCandidacyOrganism } from "./updateCandidacyOrganism";
import { updateCandidacyStatus } from "./updateCandidacyStatus";

export const unselectOrganismForCandidacy = async ({
  candidacyId,
  userKeycloakId,
  userEmail,
  userRoles,
}: {
  candidacyId: string;
  userKeycloakId?: string;
  userEmail?: string;
  userRoles: KeyCloakUserRole[];
}) => {
  const candidacy = await prismaClient.candidacy.findFirst({
    where: { id: candidacyId },
    select: {
      id: true,
      organism: true,
      candidate: true,
      certificationId: true,
      status: true,
      typeAccompagnement: true,
    },
  });

  if (!candidacy) {
    throw new FunctionalError(
      FunctionalCodeError.CANDIDACY_DOES_NOT_EXIST,
      CANDIDATURE_NON_TROUVEE,
    );
  }

  if (!(await canCandidateUpdateCandidacy({ candidacy }))) {
    throw new Error(
      "Impossible de changer d'organisme d'accompagnement après avoir confirmé le parcours",
    );
  }

  const organism = candidacy.organism;
  if (!organism) {
    return prismaClient.candidacy.findUniqueOrThrow({
      where: { id: candidacyId },
    });
  }

  try {
    const updatedCandidacy = await updateCandidacyOrganism({
      candidacyId,
      organismId: null,
    });

    if (candidacy.status === CandidacyStatusStep.PARCOURS_ENVOYE) {
      await resetTrainingInformation({
        candidacyId,
        updateStatusToValidation: true,
        userKeycloakId,
        userEmail,
        userRoles,
      });
    }

    if (candidacy.status === CandidacyStatusStep.PRISE_EN_CHARGE) {
      await updateCandidacyStatus({
        candidacyId,
        status: CandidacyStatusStep.VALIDATION,
      });
    }

    await prismaClient.candidacy.update({
      where: { id: candidacyId },
      data: { firstAppointmentOccuredAt: null },
    });

    const currentAccompagnement = await getCurrentAccompagnement({
      candidacyId,
    });
    if (currentAccompagnement) {
      await terminateAccompagnement({
        accompagnementId: currentAccompagnement.id,
        endedAt: new Date(),
        candidacyStatusAtEnd: candidacy.status,
        endAccompagnementDate: null,
        endAccompagnementStatus: "NOT_REQUESTED",
        endAccompagnementReason: null,
        endAccompagnementCandidateDropOutReasonId: null,
      });
    }

    const { candidate, certificationId } = candidacy;
    const certification = await prismaClient.certification.findUnique({
      where: { id: certificationId || "" },
    });

    if (candidate && organism && certification) {
      await sendPreviousOrganismCandidateChangeOrganismEmail({
        email: organism.contactAdministrativeEmail,
        candidateFullName: `${candidate.firstname} ${candidate.lastname}`,
        certificationName: certification.label,
      });
    }

    await logCandidacyAuditEvent({
      candidacyId,
      eventType: "ORGANISM_UNSELECTED",
      userKeycloakId,
      userEmail,
      userRoles,
      details: { organism: { id: organism.id, label: organism.label } },
    });

    return updatedCandidacy;
  } catch (e) {
    logger.error(e);
    throw new FunctionalError(
      FunctionalCodeError.ORGANISM_NOT_UPDATED,
      ERREUR_MISE_A_JOUR_ORGANISME,
    );
  }
};
