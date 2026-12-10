import { RoleVaeCollective } from "@prisma/client";

import {
  NOT_AUTHORIZED,
  NOT_AUTHORIZED_RESOURCE_ACCESS,
} from "@/modules/shared/security/messages";
import { prismaClient } from "@/prisma/client";
import { authorizationHeaderForUser } from "@/test/helpers/authorization-helper";
import { createAccountHelper } from "@/test/helpers/entities/create-account-helper";
import { createSousCompteVaeCollectiveHelper } from "@/test/helpers/entities/create-sous-compte-vae-collective-helper";
import { createCohorteVaeCollectiveHelper } from "@/test/helpers/entities/create-vae-collective-helper";
import { getGraphQLClient } from "@/test/test-graphql-client";

import { graphql } from "../graphql/generated";

const createCategorieCohorteVaeCollectiveMutation = graphql(`
  mutation createCategorieCohorteVaeCollective(
    $commanditaireVaeCollectiveId: ID!
    $cohorteVaeCollectiveId: ID!
    $nomCategorie: String!
  ) {
    vaeCollective_createCategorieCohorteVaeCollective(
      commanditaireVaeCollectiveId: $commanditaireVaeCollectiveId
      cohorteVaeCollectiveId: $cohorteVaeCollectiveId
      nomCategorie: $nomCategorie
    ) {
      id
      nom
    }
  }
`);

const createCategorie = ({
  commanditaireVaeCollectiveId,
  cohorteVaeCollectiveId,
  nomCategorie = "Filiale Nord",
  role,
  keycloakId,
}: {
  commanditaireVaeCollectiveId: string;
  cohorteVaeCollectiveId: string;
  nomCategorie?: string;
  role: KeyCloakUserRole;
  keycloakId?: string;
}) =>
  getGraphQLClient({
    headers: {
      authorization: authorizationHeaderForUser({ role, keycloakId }),
    },
  }).request(createCategorieCohorteVaeCollectiveMutation, {
    commanditaireVaeCollectiveId,
    cohorteVaeCollectiveId,
    nomCategorie,
  });

const getGestionnaireKeycloakId = (
  cohorte: Awaited<ReturnType<typeof createCohorteVaeCollectiveHelper>>,
) => {
  const keycloakId =
    cohorte.commanditaireVaeCollective?.gestionnaire?.keycloakId;
  if (!keycloakId) {
    throw new Error("Gestionnaire account not found");
  }
  return keycloakId;
};

const createSousCompteWithRoleOnCohorte = async ({
  commanditaireVaeCollectiveId,
  cohorteVaeCollectiveId,
  role,
}: {
  commanditaireVaeCollectiveId: string;
  cohorteVaeCollectiveId: string;
  role: RoleVaeCollective;
}) => {
  const account = await createAccountHelper();
  const sousCompte = await createSousCompteVaeCollectiveHelper({
    commanditaireVaeCollectiveId,
    accountId: account.id,
  });
  await prismaClient.roleSpecificToSousCompteAndCohorteVaeCollective.create({
    data: {
      sousCompteVaeCollectiveId: sousCompte.id,
      cohorteVaeCollectiveId,
      role,
    },
  });
  return account.keycloakId;
};

const findCategories = (cohorteVaeCollectiveId: string) =>
  prismaClient.categorieCohorteVaeCollective.findMany({
    where: { cohorteVaeCollectiveId },
  });

describe("vaeCollective_createCategorieCohorteVaeCollective", () => {
  test("should let the gestionnaire of the commanditaire create a categorie", async () => {
    const cohorte = await createCohorteVaeCollectiveHelper();

    const res = await createCategorie({
      commanditaireVaeCollectiveId: cohorte.commanditaireVaeCollectiveId,
      cohorteVaeCollectiveId: cohorte.id,
      role: "manage_vae_collective",
      keycloakId: getGestionnaireKeycloakId(cohorte),
    });

    const categories = await findCategories(cohorte.id);
    expect(categories).toHaveLength(1);
    expect(res.vaeCollective_createCategorieCohorteVaeCollective).toEqual({
      id: categories[0].id,
      nom: "Filiale Nord",
    });
  });

  test("should let an admin create a categorie", async () => {
    const cohorte = await createCohorteVaeCollectiveHelper();

    await createCategorie({
      commanditaireVaeCollectiveId: cohorte.commanditaireVaeCollectiveId,
      cohorteVaeCollectiveId: cohorte.id,
      role: "admin",
    });

    expect(await findCategories(cohorte.id)).toHaveLength(1);
  });

  test("should let a sous-compte with the EDITEUR_COHORTE role on the cohorte create a categorie", async () => {
    const cohorte = await createCohorteVaeCollectiveHelper();
    const keycloakId = await createSousCompteWithRoleOnCohorte({
      commanditaireVaeCollectiveId: cohorte.commanditaireVaeCollectiveId,
      cohorteVaeCollectiveId: cohorte.id,
      role: "EDITEUR_COHORTE",
    });

    await createCategorie({
      commanditaireVaeCollectiveId: cohorte.commanditaireVaeCollectiveId,
      cohorteVaeCollectiveId: cohorte.id,
      role: "sous_compte_vae_collective",
      keycloakId,
    });

    expect(await findCategories(cohorte.id)).toHaveLength(1);
  });

  test("should reject a sous-compte with only the LECTEUR_COHORTE role on the cohorte", async () => {
    const cohorte = await createCohorteVaeCollectiveHelper();
    const keycloakId = await createSousCompteWithRoleOnCohorte({
      commanditaireVaeCollectiveId: cohorte.commanditaireVaeCollectiveId,
      cohorteVaeCollectiveId: cohorte.id,
      role: "LECTEUR_COHORTE",
    });

    await expect(
      createCategorie({
        commanditaireVaeCollectiveId: cohorte.commanditaireVaeCollectiveId,
        cohorteVaeCollectiveId: cohorte.id,
        role: "sous_compte_vae_collective",
        keycloakId,
      }),
    ).rejects.toThrowError(NOT_AUTHORIZED_RESOURCE_ACCESS);
    expect(await findCategories(cohorte.id)).toHaveLength(0);
  });

  test("should reject a sous-compte whose EDITEUR_COHORTE role is on another cohorte", async () => {
    const cohorte = await createCohorteVaeCollectiveHelper();
    const otherCohorte = await createCohorteVaeCollectiveHelper({
      commanditaireVaeCollective: {
        connect: { id: cohorte.commanditaireVaeCollectiveId },
      },
    });
    const keycloakId = await createSousCompteWithRoleOnCohorte({
      commanditaireVaeCollectiveId: cohorte.commanditaireVaeCollectiveId,
      cohorteVaeCollectiveId: otherCohorte.id,
      role: "EDITEUR_COHORTE",
    });

    await expect(
      createCategorie({
        commanditaireVaeCollectiveId: cohorte.commanditaireVaeCollectiveId,
        cohorteVaeCollectiveId: cohorte.id,
        role: "sous_compte_vae_collective",
        keycloakId,
      }),
    ).rejects.toThrowError(NOT_AUTHORIZED_RESOURCE_ACCESS);
    expect(await findCategories(cohorte.id)).toHaveLength(0);
  });

  test("should reject the gestionnaire of another commanditaire", async () => {
    const cohorte = await createCohorteVaeCollectiveHelper();
    const otherCohorte = await createCohorteVaeCollectiveHelper();

    await expect(
      createCategorie({
        commanditaireVaeCollectiveId: cohorte.commanditaireVaeCollectiveId,
        cohorteVaeCollectiveId: cohorte.id,
        role: "manage_vae_collective",
        keycloakId: getGestionnaireKeycloakId(otherCohorte),
      }),
    ).rejects.toThrowError(NOT_AUTHORIZED_RESOURCE_ACCESS);
    expect(await findCategories(cohorte.id)).toHaveLength(0);
  });

  test("should reject a candidate", async () => {
    const cohorte = await createCohorteVaeCollectiveHelper();

    await expect(
      createCategorie({
        commanditaireVaeCollectiveId: cohorte.commanditaireVaeCollectiveId,
        cohorteVaeCollectiveId: cohorte.id,
        role: "candidate",
      }),
    ).rejects.toThrowError(NOT_AUTHORIZED);
  });
});
