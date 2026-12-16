import { NOT_AUTHORIZED_RESOURCE_ACCESS } from "@/modules/shared/security/messages";
import { prismaClient } from "@/prisma/client";
import { authorizationHeaderForUser } from "@/test/helpers/authorization-helper";
import { createCandidacyHelper } from "@/test/helpers/entities/create-candidacy-helper";
import { createCohorteVaeCollectiveHelper } from "@/test/helpers/entities/create-vae-collective-helper";
import { getGraphQLClient } from "@/test/test-graphql-client";

import { graphql } from "../graphql/generated";

const getCohorteCandidacies = graphql(`
  query getCohorteCandidaciesFilteredByCategorie(
    $commanditaireVaeCollectiveId: ID!
    $cohorteVaeCollectiveId: ID!
    $categorieCohorteVaeCollectiveIds: [ID!]
    $includeCandidaciesWithoutCategorie: Boolean
  ) {
    vaeCollective_getCohorteVaeCollectiveById(
      commanditaireVaeCollectiveId: $commanditaireVaeCollectiveId
      cohorteVaeCollectiveId: $cohorteVaeCollectiveId
    ) {
      candidacies(
        categorieCohorteVaeCollectiveIds: $categorieCohorteVaeCollectiveIds
        includeCandidaciesWithoutCategorie: $includeCandidaciesWithoutCategorie
      ) {
        rows {
          id
        }
        info {
          totalRows
        }
      }
    }
  }
`);

const createCohorteWithCategorizedCandidacies = async () => {
  const cohorte = await createCohorteVaeCollectiveHelper();
  const categorie = await prismaClient.categorieCohorteVaeCollective.create({
    data: { nom: "Catégorie A", cohorteVaeCollectiveId: cohorte.id },
  });
  const candidacyInCategorie = await createCandidacyHelper({
    candidacyArgs: {
      cohorteVaeCollectiveId: cohorte.id,
      categorieCohorteVaeCollectiveId: categorie.id,
    },
  });
  const candidacyWithoutCategorie = await createCandidacyHelper({
    candidacyArgs: { cohorteVaeCollectiveId: cohorte.id },
  });

  const gestionnaireKeycloakId =
    cohorte.commanditaireVaeCollective?.gestionnaire?.keycloakId;
  if (!gestionnaireKeycloakId) {
    throw new Error("Gestionnaire account not found");
  }

  return {
    cohorte,
    categorie,
    candidacyInCategorie,
    candidacyWithoutCategorie,
    gestionnaireKeycloakId,
  };
};

const requestCohorteCandidacies = ({
  keycloakId,
  role = "manage_vae_collective",
  commanditaireVaeCollectiveId,
  cohorteVaeCollectiveId,
  categorieCohorteVaeCollectiveIds,
  includeCandidaciesWithoutCategorie,
}: {
  keycloakId?: string;
  role?: KeyCloakUserRole;
  commanditaireVaeCollectiveId: string;
  cohorteVaeCollectiveId: string;
  categorieCohorteVaeCollectiveIds?: string[];
  includeCandidaciesWithoutCategorie?: boolean;
}) =>
  getGraphQLClient({
    headers: {
      authorization: authorizationHeaderForUser({ role, keycloakId }),
    },
  }).request(getCohorteCandidacies, {
    commanditaireVaeCollectiveId,
    cohorteVaeCollectiveId,
    categorieCohorteVaeCollectiveIds,
    includeCandidaciesWithoutCategorie,
  });

describe("CohorteVaeCollective.candidacies categorie filter", () => {
  test("should return only the candidacies of the selected categorie to the gestionnaire", async () => {
    const { cohorte, categorie, candidacyInCategorie, gestionnaireKeycloakId } =
      await createCohorteWithCategorizedCandidacies();

    const res = await requestCohorteCandidacies({
      keycloakId: gestionnaireKeycloakId,
      commanditaireVaeCollectiveId: cohorte.commanditaireVaeCollectiveId,
      cohorteVaeCollectiveId: cohorte.id,
      categorieCohorteVaeCollectiveIds: [categorie.id],
    });

    expect(res.vaeCollective_getCohorteVaeCollectiveById?.candidacies).toEqual({
      rows: [{ id: candidacyInCategorie.id }],
      info: { totalRows: 1 },
    });
  });

  test("should return only the candidacies without categorie to an admin", async () => {
    const { cohorte, candidacyWithoutCategorie } =
      await createCohorteWithCategorizedCandidacies();

    const res = await requestCohorteCandidacies({
      role: "admin",
      commanditaireVaeCollectiveId: cohorte.commanditaireVaeCollectiveId,
      cohorteVaeCollectiveId: cohorte.id,
      includeCandidaciesWithoutCategorie: true,
    });

    expect(res.vaeCollective_getCohorteVaeCollectiveById?.candidacies).toEqual({
      rows: [{ id: candidacyWithoutCategorie.id }],
      info: { totalRows: 1 },
    });
  });

  test("should reject the gestionnaire of another commanditaire", async () => {
    const { cohorte, categorie } =
      await createCohorteWithCategorizedCandidacies();
    const { gestionnaireKeycloakId: otherGestionnaireKeycloakId } =
      await createCohorteWithCategorizedCandidacies();

    await expect(
      requestCohorteCandidacies({
        keycloakId: otherGestionnaireKeycloakId,
        commanditaireVaeCollectiveId: cohorte.commanditaireVaeCollectiveId,
        cohorteVaeCollectiveId: cohorte.id,
        categorieCohorteVaeCollectiveIds: [categorie.id],
      }),
    ).rejects.toThrowError(NOT_AUTHORIZED_RESOURCE_ACCESS);
  });
});
