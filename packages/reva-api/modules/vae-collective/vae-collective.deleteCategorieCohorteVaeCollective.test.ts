import { RoleVaeCollective } from "@prisma/client";

import {
  NOT_AUTHORIZED,
  NOT_AUTHORIZED_RESOURCE_ACCESS,
} from "@/modules/shared/security/messages";
import { prismaClient } from "@/prisma/client";
import { authorizationHeaderForUser } from "@/test/helpers/authorization-helper";
import { createAccountHelper } from "@/test/helpers/entities/create-account-helper";
import { createCandidacyHelper } from "@/test/helpers/entities/create-candidacy-helper";
import { createSousCompteVaeCollectiveHelper } from "@/test/helpers/entities/create-sous-compte-vae-collective-helper";
import { createCohorteVaeCollectiveHelper } from "@/test/helpers/entities/create-vae-collective-helper";
import { getGraphQLClient } from "@/test/test-graphql-client";

import { graphql } from "../graphql/generated";

const deleteCategorieCohorteVaeCollectiveMutation = graphql(`
  mutation deleteCategorieCohorteVaeCollective(
    $commanditaireVaeCollectiveId: ID!
    $cohorteVaeCollectiveId: ID!
    $categorieCohorteVaeCollectiveId: ID!
  ) {
    vaeCollective_deleteCategorieCohorteVaeCollective(
      commanditaireVaeCollectiveId: $commanditaireVaeCollectiveId
      cohorteVaeCollectiveId: $cohorteVaeCollectiveId
      categorieCohorteVaeCollectiveId: $categorieCohorteVaeCollectiveId
    )
  }
`);

const deleteCategorie = ({
  commanditaireVaeCollectiveId,
  cohorteVaeCollectiveId,
  categorieCohorteVaeCollectiveId,
  role,
  keycloakId,
}: {
  commanditaireVaeCollectiveId: string;
  cohorteVaeCollectiveId: string;
  categorieCohorteVaeCollectiveId: string;
  role: KeyCloakUserRole;
  keycloakId?: string;
}) =>
  getGraphQLClient({
    headers: {
      authorization: authorizationHeaderForUser({ role, keycloakId }),
    },
  }).request(deleteCategorieCohorteVaeCollectiveMutation, {
    commanditaireVaeCollectiveId,
    cohorteVaeCollectiveId,
    categorieCohorteVaeCollectiveId,
  });

const createCohorteWithCategorie = async (
  cohorteArgs?: Parameters<typeof createCohorteVaeCollectiveHelper>[0],
) => {
  const cohorte = await createCohorteVaeCollectiveHelper(cohorteArgs);
  const categorie = await prismaClient.categorieCohorteVaeCollective.create({
    data: { nom: "Filiale Nord", cohorteVaeCollectiveId: cohorte.id },
  });
  return { cohorte, categorie };
};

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

const categorieExists = async (categorieCohorteVaeCollectiveId: string) =>
  !!(await prismaClient.categorieCohorteVaeCollective.findUnique({
    where: { id: categorieCohorteVaeCollectiveId },
  }));

describe("vaeCollective_deleteCategorieCohorteVaeCollective", () => {
  test("should let the gestionnaire of the commanditaire delete a categorie", async () => {
    const { cohorte, categorie } = await createCohorteWithCategorie();

    await deleteCategorie({
      commanditaireVaeCollectiveId: cohorte.commanditaireVaeCollectiveId,
      cohorteVaeCollectiveId: cohorte.id,
      categorieCohorteVaeCollectiveId: categorie.id,
      role: "manage_vae_collective",
      keycloakId: getGestionnaireKeycloakId(cohorte),
    });

    expect(await categorieExists(categorie.id)).toBe(false);
  });

  test("should unlink the candidacies of a deleted categorie", async () => {
    const { cohorte, categorie } = await createCohorteWithCategorie();
    const candidacy = await createCandidacyHelper({
      candidacyArgs: {
        cohorteVaeCollectiveId: cohorte.id,
        categorieCohorteVaeCollectiveId: categorie.id,
      },
    });

    await deleteCategorie({
      commanditaireVaeCollectiveId: cohorte.commanditaireVaeCollectiveId,
      cohorteVaeCollectiveId: cohorte.id,
      categorieCohorteVaeCollectiveId: categorie.id,
      role: "admin",
    });

    expect(await categorieExists(categorie.id)).toBe(false);
    const updatedCandidacy = await prismaClient.candidacy.findUniqueOrThrow({
      where: { id: candidacy.id },
    });
    expect(updatedCandidacy.categorieCohorteVaeCollectiveId).toBeNull();
    expect(updatedCandidacy.cohorteVaeCollectiveId).toBe(cohorte.id);
  });

  test("should let an admin delete a categorie", async () => {
    const { cohorte, categorie } = await createCohorteWithCategorie();

    await deleteCategorie({
      commanditaireVaeCollectiveId: cohorte.commanditaireVaeCollectiveId,
      cohorteVaeCollectiveId: cohorte.id,
      categorieCohorteVaeCollectiveId: categorie.id,
      role: "admin",
    });

    expect(await categorieExists(categorie.id)).toBe(false);
  });

  test("should let a sous-compte with the EDITEUR_COHORTE role on the cohorte delete a categorie", async () => {
    const { cohorte, categorie } = await createCohorteWithCategorie();
    const keycloakId = await createSousCompteWithRoleOnCohorte({
      commanditaireVaeCollectiveId: cohorte.commanditaireVaeCollectiveId,
      cohorteVaeCollectiveId: cohorte.id,
      role: "EDITEUR_COHORTE",
    });

    await deleteCategorie({
      commanditaireVaeCollectiveId: cohorte.commanditaireVaeCollectiveId,
      cohorteVaeCollectiveId: cohorte.id,
      categorieCohorteVaeCollectiveId: categorie.id,
      role: "sous_compte_vae_collective",
      keycloakId,
    });

    expect(await categorieExists(categorie.id)).toBe(false);
  });

  test("should not delete a categorie belonging to another cohorte", async () => {
    const { cohorte } = await createCohorteWithCategorie();
    const { categorie: otherCohorteCategorie } =
      await createCohorteWithCategorie();

    await expect(
      deleteCategorie({
        commanditaireVaeCollectiveId: cohorte.commanditaireVaeCollectiveId,
        cohorteVaeCollectiveId: cohorte.id,
        categorieCohorteVaeCollectiveId: otherCohorteCategorie.id,
        role: "manage_vae_collective",
        keycloakId: getGestionnaireKeycloakId(cohorte),
      }),
    ).rejects.toThrow();
    expect(await categorieExists(otherCohorteCategorie.id)).toBe(true);
  });

  test("should reject a sous-compte with only the LECTEUR_COHORTE role on the cohorte", async () => {
    const { cohorte, categorie } = await createCohorteWithCategorie();
    const keycloakId = await createSousCompteWithRoleOnCohorte({
      commanditaireVaeCollectiveId: cohorte.commanditaireVaeCollectiveId,
      cohorteVaeCollectiveId: cohorte.id,
      role: "LECTEUR_COHORTE",
    });

    await expect(
      deleteCategorie({
        commanditaireVaeCollectiveId: cohorte.commanditaireVaeCollectiveId,
        cohorteVaeCollectiveId: cohorte.id,
        categorieCohorteVaeCollectiveId: categorie.id,
        role: "sous_compte_vae_collective",
        keycloakId,
      }),
    ).rejects.toThrowError(NOT_AUTHORIZED_RESOURCE_ACCESS);
    expect(await categorieExists(categorie.id)).toBe(true);
  });

  test("should reject a sous-compte whose EDITEUR_COHORTE role is on another cohorte", async () => {
    const { cohorte, categorie } = await createCohorteWithCategorie();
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
      deleteCategorie({
        commanditaireVaeCollectiveId: cohorte.commanditaireVaeCollectiveId,
        cohorteVaeCollectiveId: cohorte.id,
        categorieCohorteVaeCollectiveId: categorie.id,
        role: "sous_compte_vae_collective",
        keycloakId,
      }),
    ).rejects.toThrowError(NOT_AUTHORIZED_RESOURCE_ACCESS);
    expect(await categorieExists(categorie.id)).toBe(true);
  });

  test("should reject the gestionnaire of another commanditaire", async () => {
    const { cohorte, categorie } = await createCohorteWithCategorie();
    const otherCohorte = await createCohorteVaeCollectiveHelper();

    await expect(
      deleteCategorie({
        commanditaireVaeCollectiveId: cohorte.commanditaireVaeCollectiveId,
        cohorteVaeCollectiveId: cohorte.id,
        categorieCohorteVaeCollectiveId: categorie.id,
        role: "manage_vae_collective",
        keycloakId: getGestionnaireKeycloakId(otherCohorte),
      }),
    ).rejects.toThrowError(NOT_AUTHORIZED_RESOURCE_ACCESS);
    expect(await categorieExists(categorie.id)).toBe(true);
  });

  test("should reject a candidate", async () => {
    const { cohorte, categorie } = await createCohorteWithCategorie();

    await expect(
      deleteCategorie({
        commanditaireVaeCollectiveId: cohorte.commanditaireVaeCollectiveId,
        cohorteVaeCollectiveId: cohorte.id,
        categorieCohorteVaeCollectiveId: categorie.id,
        role: "candidate",
      }),
    ).rejects.toThrowError(NOT_AUTHORIZED);
    expect(await categorieExists(categorie.id)).toBe(true);
  });
});
