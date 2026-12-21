import { NOT_AUTHORIZED } from "@/modules/shared/security/messages";
import { prismaClient } from "@/prisma/client";
import { authorizationHeaderForUser } from "@/test/helpers/authorization-helper";
import { createCandidacyHelper } from "@/test/helpers/entities/create-candidacy-helper";
import { createCohorteVaeCollectiveHelper } from "@/test/helpers/entities/create-vae-collective-helper";
import { getGraphQLClient } from "@/test/test-graphql-client";

import { graphql } from "../graphql/generated";

const getCohorteCategoriesCandidacyCount = graphql(`
  query vaeCollective_getCohorteCategoriesCandidacyCount(
    $commanditaireVaeCollectiveId: ID!
    $cohorteVaeCollectiveId: ID!
  ) {
    vaeCollective_getCohorteVaeCollectiveById(
      commanditaireVaeCollectiveId: $commanditaireVaeCollectiveId
      cohorteVaeCollectiveId: $cohorteVaeCollectiveId
    ) {
      id
      categories {
        id
        candidacyCount
      }
    }
  }
`);

const getCategoriesCandidacyCountByCodeInscription = graphql(`
  query getCategoriesCandidacyCountByCodeInscription(
    $codeInscription: String!
  ) {
    cohorteVaeCollective(codeInscription: $codeInscription) {
      categories {
        id
        candidacyCount
      }
    }
  }
`);

const createCategorie = (nom: string, cohorteVaeCollectiveId: string) =>
  prismaClient.categorieCohorteVaeCollective.create({
    data: { nom, cohorteVaeCollectiveId },
  });

describe("categorie cohorte vae collective candidacy count", () => {
  test("should return the number of candidacies of each categorie", async () => {
    const cohorte = await createCohorteVaeCollectiveHelper();
    const otherCohorte = await createCohorteVaeCollectiveHelper();

    const userKeycloakId =
      cohorte.commanditaireVaeCollective?.gestionnaire?.keycloakId;

    if (!userKeycloakId) {
      throw new Error("Compte gestionnaire non trouvé");
    }

    const categorieA = await createCategorie("Filiale A", cohorte.id);
    const categorieB = await createCategorie("Filiale B", cohorte.id);
    const otherCategorie = await createCategorie("Filiale C", otherCohorte.id);

    await createCandidacyHelper({
      candidacyArgs: {
        cohorteVaeCollectiveId: cohorte.id,
        categorieCohorteVaeCollectiveId: categorieA.id,
      },
    });
    await createCandidacyHelper({
      candidacyArgs: {
        cohorteVaeCollectiveId: cohorte.id,
        categorieCohorteVaeCollectiveId: categorieA.id,
      },
    });
    await createCandidacyHelper({
      candidacyArgs: {
        cohorteVaeCollectiveId: otherCohorte.id,
        categorieCohorteVaeCollectiveId: otherCategorie.id,
      },
    });

    const graphqlClient = getGraphQLClient({
      headers: {
        authorization: authorizationHeaderForUser({
          role: "manage_vae_collective",
          keycloakId: userKeycloakId,
        }),
      },
    });

    const res = await graphqlClient.request(
      getCohorteCategoriesCandidacyCount,
      {
        commanditaireVaeCollectiveId: cohorte.commanditaireVaeCollectiveId,
        cohorteVaeCollectiveId: cohorte.id,
      },
    );

    expect(res.vaeCollective_getCohorteVaeCollectiveById?.categories).toEqual(
      expect.arrayContaining([
        { id: categorieA.id, candidacyCount: 2 },
        { id: categorieB.id, candidacyCount: 0 },
      ]),
    );
  });

  test("should not return the candidacy count to a candidate", async () => {
    const cohorte = await createCohorteVaeCollectiveHelper({
      codeInscription: "CATCOUNT01",
    });
    await createCategorie("Filiale A", cohorte.id);

    await expect(
      getGraphQLClient({
        headers: {
          authorization: authorizationHeaderForUser({ role: "candidate" }),
        },
      }).request(getCategoriesCandidacyCountByCodeInscription, {
        codeInscription: "CATCOUNT01",
      }),
    ).rejects.toThrowError(NOT_AUTHORIZED);
  });
});
