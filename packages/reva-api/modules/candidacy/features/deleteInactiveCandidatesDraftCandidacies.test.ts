import {
  Candidate,
  CandidacyStatusStep,
  CandidacyTypeAccompagnement,
  Prisma,
} from "@prisma/client";
import { subDays, subHours, subYears } from "date-fns";

import { prismaClient } from "@/prisma/client";
import { createCandidacyHelper } from "@/test/helpers/entities/create-candidacy-helper";
import { createCandidateHelper } from "@/test/helpers/entities/create-candidate-helper";
import { createFileHelper } from "@/test/helpers/entities/create-file-helper";

import { deleteInactiveCandidatesDraftCandidacies } from "./deleteInactiveCandidatesDraftCandidacies";

const FOUR_YEARS_AGO = subYears(new Date(), 4);
const ONE_YEAR_AGO = subYears(new Date(), 1);

// By default, the candidate received its 24h deletion warning 2 days ago
const createInactiveCandidate = async (
  candidateArgs?: Partial<Candidate>,
  {
    oneDayWarningSentAt = subDays(new Date(), 2),
  }: {
    oneDayWarningSentAt?: Date | null;
  } = {},
) => {
  const candidate = await createCandidateHelper({
    createdAt: FOUR_YEARS_AGO,
    lastLoginViaPasswordAt: FOUR_YEARS_AGO,
    ...candidateArgs,
  });
  if (oneDayWarningSentAt) {
    await prismaClient.candidateDeletionWarning.create({
      data: {
        candidateId: candidate.id,
        timeBeforeDeletion: "ONE_DAY",
        sentAt: oneDayWarningSentAt,
      },
    });
  }
  return candidate;
};

const createCandidacyForCandidate = ({
  candidateId,
  status = "PROJET",
  typeAccompagnement = "ACCOMPAGNE",
  sentAt = null,
}: {
  candidateId: string;
  status?: CandidacyStatusStep;
  typeAccompagnement?: CandidacyTypeAccompagnement;
  sentAt?: Date | null;
}) =>
  createCandidacyHelper({
    candidacyActiveStatus: status,
    candidacyArgs: { candidateId, typeAccompagnement, sentAt },
  });

type DFFArgs = Omit<
  Prisma.DematerializedFeasibilityFileCreateWithoutFeasibilityInput,
  "id"
>;

const createAutonomeDraftCandidacyWithDFF = async (dffArgs: DFFArgs = {}) => {
  const candidate = await createInactiveCandidate();
  const candidacy = await createCandidacyForCandidate({
    candidateId: candidate.id,
    typeAccompagnement: "AUTONOME",
  });
  await prismaClient.feasibility.create({
    data: {
      candidacyId: candidacy.id,
      feasibilityFormat: "DEMATERIALIZED",
      dematerializedFeasibilityFile: { create: dffArgs },
    },
  });
  return candidacy;
};

const candidacyExists = async (candidacyId: string) =>
  (await prismaClient.candidacy.count({ where: { id: candidacyId } })) === 1;

describe("deleteInactiveCandidatesDraftCandidacies", () => {
  describe("deleted candidacies", () => {
    test("deletes an ACCOMPAGNE draft candidacy of an inactive candidate", async () => {
      const candidate = await createInactiveCandidate();
      const candidacy = await createCandidacyForCandidate({
        candidateId: candidate.id,
      });

      const { deletedCandidacyIds, failedCandidacyIds } =
        await deleteInactiveCandidatesDraftCandidacies();

      expect(deletedCandidacyIds).toEqual([candidacy.id]);
      expect(failedCandidacyIds).toEqual([]);
      expect(await candidacyExists(candidacy.id)).toBe(false);
    });

    test("deletes an AUTONOME candidacy whose DF has only been opened", async () => {
      const candidacy = await createAutonomeDraftCandidacyWithDFF();

      const { deletedCandidacyIds } =
        await deleteInactiveCandidatesDraftCandidacies();

      expect(deletedCandidacyIds).toEqual([candidacy.id]);
      expect(await candidacyExists(candidacy.id)).toBe(false);
      expect(
        await prismaClient.feasibility.count({
          where: { candidacyId: candidacy.id },
        }),
      ).toBe(0);
    });

    test("deletes the draft candidacy of a candidate who never logged in and was created more than 3 years ago", async () => {
      const candidate = await createInactiveCandidate({
        lastLoginViaPasswordAt: null,
      });
      const candidacy = await createCandidacyForCandidate({
        candidateId: candidate.id,
      });

      const { deletedCandidacyIds } =
        await deleteInactiveCandidatesDraftCandidacies();

      expect(deletedCandidacyIds).toEqual([candidacy.id]);
    });

    test("deletes the related data without cascade and keeps the candidate", async () => {
      const candidate = await createInactiveCandidate();
      const candidacy = await createCandidacyForCandidate({
        candidateId: candidate.id,
      });
      await prismaClient.candidacyCandidateInfo.create({
        data: { candidacyId: candidacy.id },
      });

      await deleteInactiveCandidatesDraftCandidacies();

      expect(
        await prismaClient.candidacyCandidateInfo.count({
          where: { candidacyId: candidacy.id },
        }),
      ).toBe(0);
      expect(
        await prismaClient.candidaciesStatus.count({
          where: { candidacyId: candidacy.id },
        }),
      ).toBe(0);
      expect(
        await prismaClient.candidate.count({ where: { id: candidate.id } }),
      ).toBe(1);
    });

    test("only deletes the draft candidacies of an inactive candidate", async () => {
      const candidate = await createInactiveCandidate();
      const draftCandidacy = await createCandidacyForCandidate({
        candidateId: candidate.id,
      });
      const sentCandidacy = await createCandidacyForCandidate({
        candidateId: candidate.id,
        status: "VALIDATION",
        sentAt: FOUR_YEARS_AGO,
      });

      const { deletedCandidacyIds } =
        await deleteInactiveCandidatesDraftCandidacies();

      expect(deletedCandidacyIds).toEqual([draftCandidacy.id]);
      expect(await candidacyExists(sentCandidacy.id)).toBe(true);
    });
  });

  describe("deletion warning", () => {
    test.each<[string, Date | null]>([
      ["was not warned", null],
      ["was warned less than 24h ago", subHours(new Date(), 12)],
      [
        "was only warned during a previous inactivity cycle",
        subYears(new Date(), 5),
      ],
    ])(
      "keeps the draft candidacy of a candidate whose account is to be deleted and who %s",
      async (_: string, oneDayWarningSentAt: Date | null) => {
        const candidate = await createInactiveCandidate(
          {},
          { oneDayWarningSentAt },
        );
        const candidacy = await createCandidacyForCandidate({
          candidateId: candidate.id,
        });

        const { deletedCandidacyIds } =
          await deleteInactiveCandidatesDraftCandidacies();

        expect(deletedCandidacyIds).toEqual([]);
        expect(await candidacyExists(candidacy.id)).toBe(true);
      },
    );

    test("deletes the draft candidacy of an unwarned candidate who keeps its account thanks to a sent candidacy", async () => {
      const candidate = await createInactiveCandidate(
        {},
        { oneDayWarningSentAt: null },
      );
      const draftCandidacy = await createCandidacyForCandidate({
        candidateId: candidate.id,
      });
      const sentCandidacy = await createCandidacyForCandidate({
        candidateId: candidate.id,
        status: "VALIDATION",
        sentAt: FOUR_YEARS_AGO,
      });

      const { deletedCandidacyIds } =
        await deleteInactiveCandidatesDraftCandidacies();

      expect(deletedCandidacyIds).toEqual([draftCandidacy.id]);
      expect(await candidacyExists(sentCandidacy.id)).toBe(true);
    });
  });

  describe("kept candidacies", () => {
    test.each([
      { lastLoginViaPasswordAt: ONE_YEAR_AGO },
      { lastLoginViaMagicLinkAt: ONE_YEAR_AGO },
      { lastLoginViaFranceConnectAt: ONE_YEAR_AGO },
      { createdAt: ONE_YEAR_AGO, lastLoginViaPasswordAt: null },
    ])(
      "keeps the draft candidacy of a candidate active in the last 3 years (%o)",
      async (candidateArgs: Partial<Candidate>) => {
        const candidate = await createInactiveCandidate(candidateArgs);
        const candidacy = await createCandidacyForCandidate({
          candidateId: candidate.id,
        });

        const { deletedCandidacyIds } =
          await deleteInactiveCandidatesDraftCandidacies();

        expect(deletedCandidacyIds).toEqual([]);
        expect(await candidacyExists(candidacy.id)).toBe(true);
      },
    );

    test("keeps a candidacy sent to the AAP", async () => {
      const candidate = await createInactiveCandidate();
      const candidacy = await createCandidacyForCandidate({
        candidateId: candidate.id,
        status: "VALIDATION",
        sentAt: FOUR_YEARS_AGO,
      });

      const { deletedCandidacyIds } =
        await deleteInactiveCandidatesDraftCandidacies();

      expect(deletedCandidacyIds).toEqual([]);
      expect(await candidacyExists(candidacy.id)).toBe(true);
    });

    test("keeps a PROJET candidacy with a sentAt date", async () => {
      const candidate = await createInactiveCandidate();
      const candidacy = await createCandidacyForCandidate({
        candidateId: candidate.id,
        sentAt: FOUR_YEARS_AGO,
      });

      const { deletedCandidacyIds } =
        await deleteInactiveCandidatesDraftCandidacies();

      expect(deletedCandidacyIds).toEqual([]);
      expect(await candidacyExists(candidacy.id)).toBe(true);
    });

    test("keeps an archived candidacy, even if it was archived as a draft", async () => {
      const candidate = await createInactiveCandidate();
      const candidacy = await createCandidacyForCandidate({
        candidateId: candidate.id,
        status: "ARCHIVE",
      });

      const { deletedCandidacyIds } =
        await deleteInactiveCandidatesDraftCandidacies();

      expect(deletedCandidacyIds).toEqual([]);
      expect(await candidacyExists(candidacy.id)).toBe(true);
    });

    test("keeps a PROJET candidacy whose status history shows it was sent", async () => {
      const candidate = await createInactiveCandidate();
      const candidacy = await createCandidacyForCandidate({
        candidateId: candidate.id,
      });
      await prismaClient.candidaciesStatus.create({
        data: { candidacyId: candidacy.id, status: "VALIDATION" },
      });

      const { deletedCandidacyIds } =
        await deleteInactiveCandidatesDraftCandidacies();

      expect(deletedCandidacyIds).toEqual([]);
      expect(await candidacyExists(candidacy.id)).toBe(true);
    });

    test.each<[string, DFFArgs]>([
      ["a completed part", { certificationPartComplete: true }],
      [
        "competence blocs in progress",
        { competenceBlocsPartCompletion: "IN_PROGRESS" },
      ],
      [
        "an eligibility requirement",
        { eligibilityRequirement: "FULL_ELIGIBILITY_REQUIREMENT" },
      ],
      [
        "a prerequisite",
        { prerequisites: { create: { label: "Permis B", state: "ACQUIRED" } } },
      ],
    ])(
      "keeps an AUTONOME candidacy whose DF has %s",
      async (_: string, dffArgs: DFFArgs) => {
        const candidacy = await createAutonomeDraftCandidacyWithDFF(dffArgs);

        const { deletedCandidacyIds } =
          await deleteInactiveCandidatesDraftCandidacies();

        expect(deletedCandidacyIds).toEqual([]);
        expect(await candidacyExists(candidacy.id)).toBe(true);
      },
    );

    test("keeps an AUTONOME candidacy whose DF has an attachment", async () => {
      const file = await createFileHelper();
      const candidacy = await createAutonomeDraftCandidacyWithDFF({
        attachments: { create: { type: "ID_CARD", fileId: file.id } },
      });

      const { deletedCandidacyIds } =
        await deleteInactiveCandidatesDraftCandidacies();

      expect(deletedCandidacyIds).toEqual([]);
      expect(await candidacyExists(candidacy.id)).toBe(true);
    });

    test("keeps an AUTONOME candidacy whose PDF feasibility file was sent", async () => {
      const candidate = await createInactiveCandidate();
      const candidacy = await createCandidacyForCandidate({
        candidateId: candidate.id,
        typeAccompagnement: "AUTONOME",
      });
      await prismaClient.feasibility.create({
        data: {
          candidacyId: candidacy.id,
          feasibilityFormat: "UPLOADED_PDF",
          feasibilityFileSentAt: FOUR_YEARS_AGO,
        },
      });

      const { deletedCandidacyIds } =
        await deleteInactiveCandidatesDraftCandidacies();

      expect(deletedCandidacyIds).toEqual([]);
      expect(await candidacyExists(candidacy.id)).toBe(true);
    });
  });
});
