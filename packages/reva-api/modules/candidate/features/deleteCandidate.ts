import { deleteCandidacyNonCascadingRelations } from "@/modules/candidacy/utils/deleteCandidacyNonCascadingRelations";
import { getKeycloakAdmin } from "@/modules/shared/auth/getKeycloakAdmin";
import { logger } from "@/modules/shared/logger/logger";
import { prismaClient } from "@/prisma/client";

const isNotFoundError = (error: unknown) => {
  const { response, status } =
    (error as { response?: { status?: number }; status?: number }) ?? {};
  return response?.status === 404 || status === 404;
};

/**
 * Deletes a candidate account from Keycloak (app realm) then from the database,
 * along with all its candidacies.
 * A Keycloak user not found (already deleted) does not prevent the database deletion.
 * Any other Keycloak error is thrown and the database is left untouched.
 */
export const deleteCandidate = async ({
  id,
  keycloakId,
}: {
  id: string;
  keycloakId: string;
}) => {
  const realm = process.env.KEYCLOAK_APP_REALM;
  if (!realm) {
    throw new Error('"KEYCLOAK_APP_REALM" env var is missing');
  }

  try {
    const keycloakAdmin = await getKeycloakAdmin();
    await keycloakAdmin.users.del({ id: keycloakId, realm });
  } catch (error) {
    if (!isNotFoundError(error)) {
      throw error;
    }
    logger.warn(
      { candidateId: id, keycloakId },
      "Utilisateur Keycloak introuvable pour le candidat, suppression en base poursuivie",
    );
  }

  // Candidacy relations without onDelete: Cascade are purged first
  // so that the candidate deletion cascades without constraint errors
  await prismaClient.$transaction([
    ...deleteCandidacyNonCascadingRelations({ candidateId: id }),
    prismaClient.candidate.delete({ where: { id } }),
  ]);
};
