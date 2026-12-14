import {
  NOT_AUTHORIZED,
  NOT_AUTHORIZED_RESOURCE_ACCESS,
  SESSION_EXPIRED,
} from "@/modules/shared/security/messages";
import { prismaClient } from "@/prisma/client";
import { authorizationHeaderForUser } from "@/test/helpers/authorization-helper";
import { createSousCompteVaeCollectiveHelper } from "@/test/helpers/entities/create-sous-compte-vae-collective-helper";
import { createCohorteVaeCollectiveHelper } from "@/test/helpers/entities/create-vae-collective-helper";
import { getGraphQLClient } from "@/test/test-graphql-client";

import { graphql } from "../graphql/generated";

// CohorteVaeCollective is reachable anonymously through the public
// `cohorteVaeCollective(codeInscription)` query, so `categories` must be
// protected at the field level.
const getCohorteCategoriesByCodeInscription = graphql(`
  query getCohorteCategoriesByCodeInscription($codeInscription: String!) {
    cohorteVaeCollective(codeInscription: $codeInscription) {
      categories {
        id
        nom
      }
    }
  }
`);

const getCategories = ({
  codeInscription,
  role,
  keycloakId,
}: {
  codeInscription: string;
  role?: KeyCloakUserRole;
  keycloakId?: string;
}) =>
  getGraphQLClient(
    role
      ? {
          headers: {
            authorization: authorizationHeaderForUser({ role, keycloakId }),
          },
        }
      : {},
  ).request(getCohorteCategoriesByCodeInscription, { codeInscription });

const createCohorteWithCategorie = async (codeInscription: string) => {
  const cohorte = await createCohorteVaeCollectiveHelper({ codeInscription });
  const categorie = await prismaClient.categorieCohorteVaeCollective.create({
    data: { nom: "Catégorie 1", cohorteVaeCollectiveId: cohorte.id },
  });
  const gestionnaireKeycloakId =
    cohorte.commanditaireVaeCollective?.gestionnaire?.keycloakId;

  if (!gestionnaireKeycloakId) {
    throw new Error("Gestionnaire account not found");
  }

  return { cohorte, categorie, gestionnaireKeycloakId };
};

const createSousCompteKeycloakId = async (
  commanditaireVaeCollectiveId: string,
) => {
  const sousCompte = await createSousCompteVaeCollectiveHelper({
    commanditaireVaeCollectiveId,
  });
  const account = await prismaClient.account.findUniqueOrThrow({
    where: { id: sousCompte.accountId },
  });
  return account.keycloakId;
};

describe("CohorteVaeCollective.categories security", () => {
  test("should reject an anonymous caller", async () => {
    await createCohorteWithCategorie("CATSEC01");

    await expect(
      getCategories({ codeInscription: "CATSEC01" }),
    ).rejects.toThrowError(SESSION_EXPIRED);
  });

  test("should return the categories to a candidate", async () => {
    const { categorie } = await createCohorteWithCategorie("CATSEC02");

    const res = await getCategories({
      codeInscription: "CATSEC02",
      role: "candidate",
    });

    expect(res.cohorteVaeCollective?.categories).toEqual([
      { id: categorie.id, nom: categorie.nom },
    ]);
  });

  test("should reject an account without a vae collective or candidate role", async () => {
    await createCohorteWithCategorie("CATSEC10");

    await expect(
      getCategories({ codeInscription: "CATSEC10", role: "manage_candidacy" }),
    ).rejects.toThrowError(NOT_AUTHORIZED);
  });

  test("should reject the gestionnaire of another commanditaire", async () => {
    await createCohorteWithCategorie("CATSEC03");
    const { gestionnaireKeycloakId: otherGestionnaireKeycloakId } =
      await createCohorteWithCategorie("CATSEC04");

    await expect(
      getCategories({
        codeInscription: "CATSEC03",
        role: "manage_vae_collective",
        keycloakId: otherGestionnaireKeycloakId,
      }),
    ).rejects.toThrowError(NOT_AUTHORIZED_RESOURCE_ACCESS);
  });

  test("should reject a sous-compte of another commanditaire", async () => {
    await createCohorteWithCategorie("CATSEC05");
    const { cohorte: otherCohorte } =
      await createCohorteWithCategorie("CATSEC06");
    const otherSousCompteKeycloakId = await createSousCompteKeycloakId(
      otherCohorte.commanditaireVaeCollectiveId,
    );

    await expect(
      getCategories({
        codeInscription: "CATSEC05",
        role: "sous_compte_vae_collective",
        keycloakId: otherSousCompteKeycloakId,
      }),
    ).rejects.toThrowError(NOT_AUTHORIZED_RESOURCE_ACCESS);
  });

  test("should return the categories to the gestionnaire of the commanditaire", async () => {
    const { categorie, gestionnaireKeycloakId } =
      await createCohorteWithCategorie("CATSEC07");

    const res = await getCategories({
      codeInscription: "CATSEC07",
      role: "manage_vae_collective",
      keycloakId: gestionnaireKeycloakId,
    });

    expect(res.cohorteVaeCollective?.categories).toEqual([
      { id: categorie.id, nom: categorie.nom },
    ]);
  });

  test("should return the categories to a sous-compte of the commanditaire", async () => {
    const { cohorte, categorie } = await createCohorteWithCategorie("CATSEC08");
    const sousCompteKeycloakId = await createSousCompteKeycloakId(
      cohorte.commanditaireVaeCollectiveId,
    );

    const res = await getCategories({
      codeInscription: "CATSEC08",
      role: "sous_compte_vae_collective",
      keycloakId: sousCompteKeycloakId,
    });

    expect(res.cohorteVaeCollective?.categories).toEqual([
      { id: categorie.id, nom: categorie.nom },
    ]);
  });

  test("should return the categories to an admin", async () => {
    const { categorie } = await createCohorteWithCategorie("CATSEC09");

    const res = await getCategories({
      codeInscription: "CATSEC09",
      role: "admin",
    });

    expect(res.cohorteVaeCollective?.categories).toEqual([
      { id: categorie.id, nom: categorie.nom },
    ]);
  });
});
