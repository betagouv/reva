import { subYears } from "date-fns";

import { anonymizeAccounts } from "@/modules/account/features/anonymizeAccounts";
import * as getKeycloakAdminModule from "@/modules/shared/auth/getKeycloakAdmin";
import { prismaClient } from "@/prisma/client";
import { createSousCompteVaeCollectiveHelper } from "@/test/helpers/entities/create-sous-compte-vae-collective-helper";
import { createCohorteVaeCollectiveHelper } from "@/test/helpers/entities/create-vae-collective-helper";

const UUID_PATTERN = "[0-9a-f-]{36}";

const mockKeycloakAdmin = () =>
  vi.spyOn(getKeycloakAdminModule, "getKeycloakAdmin").mockImplementation(
    () =>
      Promise.resolve({
        users: {
          findOne: vi.fn().mockResolvedValue({}),
          update: vi.fn().mockResolvedValue(undefined),
        },
      }) as unknown as ReturnType<
        typeof getKeycloakAdminModule.getKeycloakAdmin
      >,
  );

const disableAndAnonymizeAccount = async (accountId: string) => {
  await prismaClient.account.update({
    where: { id: accountId },
    data: { disabledAt: subYears(new Date(), 2) },
  });
  const { anonymizedAccounts } = await anonymizeAccounts({
    accountIds: [accountId],
  });
  expect(anonymizedAccounts).toHaveLength(1);
};

const createCohorte = async () => {
  const cohorte = await createCohorteVaeCollectiveHelper();
  return {
    cohorte,
    commanditaire: cohorte.commanditaireVaeCollective,
    gestionnaireAccountId: cohorte.commanditaireVaeCollective
      .gestionnaireAccountId as string,
  };
};

const getCommanditaireWithCohortes = (id: string) =>
  prismaClient.commanditaireVaeCollective.findUniqueOrThrow({
    where: { id },
    include: { cohorteVaeCollectives: true },
  });

describe("anonymizeCommanditaireVaeCollectiveOfGestionnaire", () => {
  beforeEach(() => {
    mockKeycloakAdmin();
  });

  test("anonymizes the commanditaire of an anonymized gestionnaire and all its cohortes", async () => {
    const { commanditaire, gestionnaireAccountId } = await createCohorte();
    await createCohorteVaeCollectiveHelper({
      commanditaireVaeCollective: { connect: { id: commanditaire.id } },
    });

    await disableAndAnonymizeAccount(gestionnaireAccountId);

    const anonymized = await getCommanditaireWithCohortes(commanditaire.id);
    expect(anonymized.raisonSociale).toMatch(
      new RegExp(`^raison-sociale-anonymise-${UUID_PATTERN}$`),
    );
    expect(anonymized.anonymizedAt).not.toBeNull();
    expect(anonymized.cohorteVaeCollectives).toHaveLength(2);
    for (const cohorte of anonymized.cohorteVaeCollectives) {
      expect(cohorte.nom).toMatch(
        new RegExp(`^nom-anonymise-${UUID_PATTERN}$`),
      );
      expect(cohorte.anonymizedAt).not.toBeNull();
    }
  });

  test("leaves the other commanditaires and their cohortes untouched", async () => {
    const { gestionnaireAccountId } = await createCohorte();
    const other = await createCohorte();

    await disableAndAnonymizeAccount(gestionnaireAccountId);

    const untouched = await getCommanditaireWithCohortes(
      other.commanditaire.id,
    );
    expect(untouched).toMatchObject({
      raisonSociale: other.commanditaire.raisonSociale,
      anonymizedAt: null,
      cohorteVaeCollectives: [{ nom: other.cohorte.nom, anonymizedAt: null }],
    });
  });

  test("does not anonymize the commanditaire when only a sous-compte is anonymized", async () => {
    const { commanditaire, cohorte } = await createCohorte();
    const sousCompte = await createSousCompteVaeCollectiveHelper({
      commanditaireVaeCollectiveId: commanditaire.id,
    });

    await disableAndAnonymizeAccount(sousCompte.accountId);

    expect(await getCommanditaireWithCohortes(commanditaire.id)).toMatchObject({
      raisonSociale: commanditaire.raisonSociale,
      anonymizedAt: null,
      cohorteVaeCollectives: [{ nom: cohorte.nom, anonymizedAt: null }],
    });
  });
});
