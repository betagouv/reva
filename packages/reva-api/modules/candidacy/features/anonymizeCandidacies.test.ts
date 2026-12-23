import { subDays } from "date-fns";

import * as fileService from "@/modules/shared/file/file.service";
import { prismaClient } from "@/prisma/client";
import { createAppointmentHelper } from "@/test/helpers/entities/create-appointment-helper";
import { createCandidacyDropOutHelper } from "@/test/helpers/entities/create-candidacy-drop-out-helper";
import { createCandidacyHelper } from "@/test/helpers/entities/create-candidacy-helper";
import { createFeasibilityUploadedPdfHelper } from "@/test/helpers/entities/create-feasibility-uploaded-pdf-helper";
import { createFundingRequestUnifvaeHelper } from "@/test/helpers/entities/create-funding-request-unifvae-helper";

import { anonymizeCandidacies } from "./anonymizeCandidacies";

const ANONYMIZED_TEXT = expect.stringMatching(
  /-anonymise(e|s|es)?-[0-9a-f-]{36}$/,
);

const FIRST_APPOINTMENT_DATE = subDays(new Date(), 30);
const SECOND_APPOINTMENT_DATE = subDays(new Date(), 10);

const createCandidacyWithPersonalData = async () => {
  const candidacy = await createCandidacyHelper({
    candidacyArgs: {
      certificateSkills: "Blocs de compétences de Jean Dupont",
      otherTraining: "Autres formations de Jean Dupont",
      typologyAdditional: "Précision sur la typologie",
      archivingReasonAdditionalInformation: "Raison de l'archivage",
      certificationAuthorityTransferReason: "Raison du transfert",
      individualHourCount: 12,
      firstAppointmentOccuredAt: FIRST_APPOINTMENT_DATE,
    },
  });
  const candidacyId = candidacy.id;

  await prismaClient.accompagnement.updateMany({
    where: { candidacyId },
    data: {
      certificateSkills: "Blocs de compétences de Jean Dupont",
      otherTraining: "Autres formations de Jean Dupont",
    },
  });
  await prismaClient.candidacyCandidateInfo.create({
    data: {
      candidacyId,
      street: "1 rue de la Paix",
      city: "Paris",
      zip: "75001",
      addressComplement: "Bâtiment A",
    },
  });
  await prismaClient.experience.create({
    data: {
      candidacyId,
      title: "Aide-soignant chez M. Martin",
      description: "J'ai accompagné M. Martin au quotidien",
      duration: "betweenOneAndThreeYears",
      startedAt: subDays(new Date(), 1000),
    },
  });
  await createAppointmentHelper({
    candidacyId,
    title: "Rendez-vous avec Jean Dupont",
    description: "Préparation du dossier",
    location: "12 avenue Foch",
    date: FIRST_APPOINTMENT_DATE,
  });
  await createAppointmentHelper({ candidacyId, date: SECOND_APPOINTMENT_DATE });
  await createCandidacyDropOutHelper({
    candidacyId,
    otherReasonContent: "Raison personnelle",
  });
  const goal = await prismaClient.goal.findFirstOrThrow();
  await prismaClient.candicadiesOnGoals.create({
    data: { candidacyId, goalId: goal.id, additionalInformation: "Précision" },
  });
  const financingMethod =
    await prismaClient.candidacyFinancingMethod.findFirstOrThrow();
  await prismaClient.candidacyOnCandidacyFinancingMethod.create({
    data: {
      candidacyId,
      candidacyFinancingMethodId: financingMethod.id,
      additionalInformation: "Précision",
      amount: 100,
    },
  });
  await createFundingRequestUnifvaeHelper({
    candidacyId,
    candidateFirstname: "Jean",
    candidateSecondname: "Pierre",
    candidateLastname: "Dupont",
    certificateSkills: "Blocs de compétences de Jean Dupont",
    otherTraining: "Autres formations de Jean Dupont",
    fundingContactFirstname: "Marie",
    fundingContactLastname: "Durand",
    fundingContactEmail: "marie.durand@example.com",
    fundingContactPhone: "0600000000",
  });

  return candidacy;
};

describe("anonymizeCandidacies", () => {
  beforeEach(() => {
    vi.spyOn(fileService, "deleteFileOrThrow").mockResolvedValue(undefined);
  });

  test("anonymizes the personal data of the candidacy and keeps its structured data", async () => {
    const candidacy = await createCandidacyWithPersonalData();

    const { anonymizedCandidacyIds, failedCandidacies } =
      await anonymizeCandidacies({ candidacyIds: [candidacy.id] });

    expect(anonymizedCandidacyIds).toEqual([candidacy.id]);
    expect(failedCandidacies).toEqual([]);

    const anonymizedCandidacy = await prismaClient.candidacy.findUniqueOrThrow({
      where: { id: candidacy.id },
      include: {
        accompagnements: true,
        candidacyCandidateInfo: true,
        experiences: true,
        appointments: { orderBy: { date: "asc" } },
        candidacyDropOut: true,
        goals: true,
        candidacyOnCandidacyFinancingMethod: true,
        fundingRequestUnifvae: true,
      },
    });

    expect(anonymizedCandidacy).toMatchObject({
      anonymizedAt: expect.any(Date),
      certificateSkills: null,
      otherTraining: null,
      typologyAdditional: null,
      archivingReasonAdditionalInformation: null,
      certificationAuthorityTransferReason: null,
      status: candidacy.status,
      organismId: candidacy.organismId,
      certificationId: candidacy.certificationId,
      individualHourCount: 12,
      firstAppointmentOccuredAt: expect.any(Date),
      candidacyCandidateInfo: {
        street: null,
        city: null,
        zip: null,
        addressComplement: null,
      },
      experiences: [
        expect.objectContaining({
          title: ANONYMIZED_TEXT,
          description: ANONYMIZED_TEXT,
          duration: "betweenOneAndThreeYears",
        }),
      ],
      candidacyDropOut: { otherReasonContent: null },
      goals: [expect.objectContaining({ additionalInformation: null })],
      candidacyOnCandidacyFinancingMethod: [
        expect.objectContaining({ additionalInformation: null }),
      ],
      fundingRequestUnifvae: {
        candidateFirstname: ANONYMIZED_TEXT,
        candidateSecondname: null,
        candidateLastname: ANONYMIZED_TEXT,
        certificateSkills: ANONYMIZED_TEXT,
        otherTraining: ANONYMIZED_TEXT,
        fundingContactFirstname: null,
        fundingContactLastname: null,
        fundingContactEmail: null,
        fundingContactPhone: null,
      },
    });
    for (const accompagnement of anonymizedCandidacy.accompagnements) {
      expect(accompagnement).toMatchObject({
        certificateSkills: null,
        otherTraining: null,
      });
    }

    // The number of appointments and their dates are kept
    expect(anonymizedCandidacy.appointments).toEqual([
      expect.objectContaining({
        title: ANONYMIZED_TEXT,
        description: null,
        location: null,
        date: FIRST_APPOINTMENT_DATE,
      }),
      expect.objectContaining({
        title: ANONYMIZED_TEXT,
        date: SECOND_APPOINTMENT_DATE,
      }),
    ]);
  });

  test("leaves the candidate untouched", async () => {
    const candidacy = await createCandidacyWithPersonalData();

    await anonymizeCandidacies({ candidacyIds: [candidacy.id] });

    expect(
      await prismaClient.candidate.findUniqueOrThrow({
        where: { id: candidacy.candidateId },
      }),
    ).toEqual(candidacy.candidate);
  });

  test("deletes the feasibility files of the candidacy", async () => {
    const feasibility = await createFeasibilityUploadedPdfHelper();
    const feasibilityFileId =
      feasibility.feasibilityUploadedPdf!.feasibilityFileId;

    await anonymizeCandidacies({ candidacyIds: [feasibility.candidacyId] });

    expect(
      await prismaClient.file.count({ where: { id: feasibilityFileId } }),
    ).toBe(0);
  });

  test("refuses an already anonymized candidacy", async () => {
    const candidacy = await createCandidacyHelper({
      candidacyArgs: { anonymizedAt: new Date(), otherTraining: "Formation" },
    });

    const { anonymizedCandidacyIds, failedCandidacies } =
      await anonymizeCandidacies({ candidacyIds: [candidacy.id] });

    expect(anonymizedCandidacyIds).toEqual([]);
    expect(failedCandidacies).toEqual([
      { candidacyId: candidacy.id, error: expect.any(Error) },
    ]);
    expect(
      await prismaClient.candidacy.findUniqueOrThrow({
        where: { id: candidacy.id },
      }),
    ).toMatchObject({ otherTraining: "Formation" });
  });

  test("rolls back a failing candidacy and still anonymizes the others", async () => {
    const failingFeasibility = await createFeasibilityUploadedPdfHelper();
    const failingCandidacyId = failingFeasibility.candidacyId;
    await prismaClient.candidacy.update({
      where: { id: failingCandidacyId },
      data: { otherTraining: "Formation" },
    });
    const otherCandidacy = await createCandidacyHelper();
    vi.mocked(fileService.deleteFileOrThrow).mockRejectedValueOnce(
      new Error("S3 error"),
    );

    const { anonymizedCandidacyIds, failedCandidacies } =
      await anonymizeCandidacies({
        candidacyIds: [failingCandidacyId, otherCandidacy.id],
      });

    expect(anonymizedCandidacyIds).toEqual([otherCandidacy.id]);
    expect(failedCandidacies).toEqual([
      { candidacyId: failingCandidacyId, error: new Error("S3 error") },
    ]);
    expect(
      await prismaClient.candidacy.findUniqueOrThrow({
        where: { id: failingCandidacyId },
      }),
    ).toMatchObject({ anonymizedAt: null, otherTraining: "Formation" });
  });

  test("reports an unknown candidacy as failed", async () => {
    const unknownCandidacyId = "00000000-0000-0000-0000-000000000000";

    const { failedCandidacies } = await anonymizeCandidacies({
      candidacyIds: [unknownCandidacyId],
    });

    expect(failedCandidacies).toEqual([
      { candidacyId: unknownCandidacyId, error: expect.any(Error) },
    ]);
  });
});
