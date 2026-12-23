import { Candidate, CandidacyStatusStep } from "@prisma/client";
import { subDays, subYears } from "date-fns";

import * as fileService from "@/modules/shared/file/file.service";
import { prismaClient } from "@/prisma/client";
import { createCandidacyHelper } from "@/test/helpers/entities/create-candidacy-helper";
import { createCandidateHelper } from "@/test/helpers/entities/create-candidate-helper";

import { anonymizeInactiveCandidatesCandidacies } from "./anonymizeInactiveCandidatesCandidacies";

const ONE_YEAR_AGO = subYears(new Date(), 1);
const FOUR_YEARS_AGO = subYears(new Date(), 4);
const NINE_YEARS_AGO = subYears(new Date(), 9);
const ELEVEN_YEARS_AGO = subYears(new Date(), 11);

const createCandidateInactiveSince = (
  date: Date,
  candidateArgs?: Partial<Candidate>,
) =>
  createCandidateHelper({
    createdAt: date,
    lastLoginViaPasswordAt: date,
    ...candidateArgs,
  });

const createCandidacy = async (
  candidateId: string,
  status: CandidacyStatusStep,
  createdAt: Date,
) =>
  createCandidacyHelper({
    candidacyActiveStatus: status,
    candidacyArgs: { candidateId, createdAt },
  });

const archive = async (
  candidacyId: string,
  statusBeforeArchiving: CandidacyStatusStep,
) =>
  prismaClient.candidaciesStatus.create({
    data: {
      candidacyId,
      status: statusBeforeArchiving,
      createdAt: subDays(new Date(), 10),
    },
  });

const isAnonymized = async (candidacyId: string) =>
  (
    await prismaClient.candidacy.findUniqueOrThrow({
      where: { id: candidacyId },
    })
  ).anonymizedAt !== null;

describe("anonymizeInactiveCandidatesCandidacies", () => {
  beforeEach(() => {
    vi.spyOn(fileService, "deleteFileOrThrow").mockResolvedValue(undefined);
  });

  describe("not admissible candidacies", () => {
    const createInactiveCandidate = (candidateArgs?: Partial<Candidate>) =>
      createCandidateInactiveSince(FOUR_YEARS_AGO, candidateArgs);

    const createNotAdmissibleCandidacy = (
      candidateId: string,
      status: CandidacyStatusStep,
      createdAt = FOUR_YEARS_AGO,
    ) => createCandidacy(candidateId, status, createdAt);

    test.each<CandidacyStatusStep>([
      "VALIDATION",
      "PRISE_EN_CHARGE",
      "PARCOURS_ENVOYE",
      "PARCOURS_CONFIRME",
      "DOSSIER_FAISABILITE_ENVOYE",
      "DOSSIER_FAISABILITE_INCOMPLET",
      "DOSSIER_FAISABILITE_NON_RECEVABLE",
    ])(
      "anonymizes a %s candidacy of a candidate inactive for 3 years",
      async (status: CandidacyStatusStep) => {
        const candidate = await createInactiveCandidate();
        const candidacy = await createNotAdmissibleCandidacy(
          candidate.id,
          status,
        );

        const { notAdmissible, admissible } =
          await anonymizeInactiveCandidatesCandidacies();

        expect(notAdmissible.anonymizedCandidacyIds).toEqual([candidacy.id]);
        expect(admissible.anonymizedCandidacyIds).toEqual([]);
        expect(await isAnonymized(candidacy.id)).toBe(true);
      },
    );

    test.each<CandidacyStatusStep>([
      "PROJET",
      "DOSSIER_FAISABILITE_COMPLET",
      "DOSSIER_FAISABILITE_RECEVABLE",
      "DOSSIER_DE_VALIDATION_ENVOYE",
      "CERTIFICATION",
    ])(
      "keeps a %s candidacy of a candidate inactive for 3 years",
      async (status: CandidacyStatusStep) => {
        const candidate = await createInactiveCandidate();
        const candidacy = await createNotAdmissibleCandidacy(
          candidate.id,
          status,
        );

        const { notAdmissible } =
          await anonymizeInactiveCandidatesCandidacies();

        expect(notAdmissible.anonymizedCandidacyIds).toEqual([]);
        expect(await isAnonymized(candidacy.id)).toBe(false);
      },
    );

    test("anonymizes an archived candidacy that was not admissible before archiving", async () => {
      const candidate = await createInactiveCandidate();
      const candidacy = await createNotAdmissibleCandidacy(
        candidate.id,
        "ARCHIVE",
      );
      await archive(candidacy.id, "DOSSIER_FAISABILITE_NON_RECEVABLE");

      const { notAdmissible } = await anonymizeInactiveCandidatesCandidacies();

      expect(notAdmissible.anonymizedCandidacyIds).toEqual([candidacy.id]);
    });

    test("keeps an archived candidacy that was admissible before archiving", async () => {
      const candidate = await createInactiveCandidate();
      const candidacy = await createNotAdmissibleCandidacy(
        candidate.id,
        "ARCHIVE",
      );
      await archive(candidacy.id, "DOSSIER_FAISABILITE_RECEVABLE");

      const { notAdmissible } = await anonymizeInactiveCandidatesCandidacies();

      expect(notAdmissible.anonymizedCandidacyIds).toEqual([]);
      expect(await isAnonymized(candidacy.id)).toBe(false);
    });

    test.each<[string, Partial<Candidate>]>([
      ["was created recently", { createdAt: ONE_YEAR_AGO }],
      [
        "logged in by password recently",
        { lastLoginViaPasswordAt: ONE_YEAR_AGO },
      ],
      [
        "logged in by magic link recently",
        { lastLoginViaMagicLinkAt: ONE_YEAR_AGO },
      ],
      [
        "logged in by FranceConnect recently",
        { lastLoginViaFranceConnectAt: ONE_YEAR_AGO },
      ],
    ])(
      "keeps the candidacy of a candidate who %s",
      async (_: string, candidateArgs: Partial<Candidate>) => {
        const candidate = await createInactiveCandidate(candidateArgs);
        const candidacy = await createNotAdmissibleCandidacy(
          candidate.id,
          "DOSSIER_FAISABILITE_INCOMPLET",
        );

        const { notAdmissible } =
          await anonymizeInactiveCandidatesCandidacies();

        expect(notAdmissible.anonymizedCandidacyIds).toEqual([]);
        expect(await isAnonymized(candidacy.id)).toBe(false);
      },
    );

    test("only anonymizes the not admissible candidacies of a candidate", async () => {
      const candidate = await createInactiveCandidate();
      const notAdmissibleCandidacy = await createNotAdmissibleCandidacy(
        candidate.id,
        "DOSSIER_FAISABILITE_NON_RECEVABLE",
      );
      const admissibleCandidacy = await createNotAdmissibleCandidacy(
        candidate.id,
        "DOSSIER_FAISABILITE_RECEVABLE",
      );

      const { notAdmissible } = await anonymizeInactiveCandidatesCandidacies();

      expect(notAdmissible.anonymizedCandidacyIds).toEqual([
        notAdmissibleCandidacy.id,
      ]);
      expect(await isAnonymized(admissibleCandidacy.id)).toBe(false);
    });

    test("skips the candidacies already anonymized", async () => {
      const candidate = await createInactiveCandidate();
      await createCandidacyHelper({
        candidacyActiveStatus: "DOSSIER_FAISABILITE_INCOMPLET",
        candidacyArgs: { candidateId: candidate.id, anonymizedAt: new Date() },
      });

      const { notAdmissible } = await anonymizeInactiveCandidatesCandidacies();

      expect(notAdmissible).toEqual({
        anonymizedCandidacyIds: [],
        failedCandidacies: [],
      });
    });

    test("anonymizes at most maxCandidaciesPerRun candidacies, the oldest first", async () => {
      const candidate = await createInactiveCandidate();
      const oldestCandidacy = await createNotAdmissibleCandidacy(
        candidate.id,
        "DOSSIER_FAISABILITE_INCOMPLET",
        subYears(new Date(), 6),
      );
      const newestCandidacy = await createNotAdmissibleCandidacy(
        candidate.id,
        "DOSSIER_FAISABILITE_INCOMPLET",
        subYears(new Date(), 5),
      );

      const { notAdmissible } = await anonymizeInactiveCandidatesCandidacies({
        maxCandidaciesPerRun: 1,
      });

      expect(notAdmissible.anonymizedCandidacyIds).toEqual([
        oldestCandidacy.id,
      ]);
      expect(await isAnonymized(newestCandidacy.id)).toBe(false);
    });
  });

  describe("admissible candidacies", () => {
    const createInactiveCandidate = (candidateArgs?: Partial<Candidate>) =>
      createCandidateInactiveSince(ELEVEN_YEARS_AGO, candidateArgs);

    // By default, the candidacy was declared admissible 11 years ago
    const createAdmissibleCandidacy = async (
      candidateId: string,
      status: CandidacyStatusStep,
      {
        admissibilityDecisionSentAt = ELEVEN_YEARS_AGO,
        createdAt = ELEVEN_YEARS_AGO,
      }: { admissibilityDecisionSentAt?: Date; createdAt?: Date } = {},
    ) => {
      const candidacy = await createCandidacy(candidateId, status, createdAt);
      await prismaClient.feasibility.create({
        data: {
          candidacyId: candidacy.id,
          decision: "ADMISSIBLE",
          decisionSentAt: admissibilityDecisionSentAt,
        },
      });
      return candidacy;
    };

    test.each<CandidacyStatusStep>([
      "DOSSIER_FAISABILITE_RECEVABLE",
      "DOSSIER_DE_VALIDATION_ENVOYE",
      "DOSSIER_DE_VALIDATION_SIGNALE",
      "DOSSIER_PRO",
      "CERTIFICATION",
    ])(
      "anonymizes a %s candidacy admissible for 10 years of a candidate inactive for 10 years",
      async (status: CandidacyStatusStep) => {
        const candidate = await createInactiveCandidate();
        const candidacy = await createAdmissibleCandidacy(candidate.id, status);

        const { notAdmissible, admissible } =
          await anonymizeInactiveCandidatesCandidacies();

        expect(admissible.anonymizedCandidacyIds).toEqual([candidacy.id]);
        expect(notAdmissible.anonymizedCandidacyIds).toEqual([]);
        expect(await isAnonymized(candidacy.id)).toBe(true);
      },
    );

    test("anonymizes an archived candidacy that was admissible before archiving", async () => {
      const candidate = await createInactiveCandidate();
      const candidacy = await createAdmissibleCandidacy(
        candidate.id,
        "ARCHIVE",
      );
      await archive(candidacy.id, "DOSSIER_FAISABILITE_RECEVABLE");

      const { admissible } = await anonymizeInactiveCandidatesCandidacies();

      expect(admissible.anonymizedCandidacyIds).toEqual([candidacy.id]);
    });

    test("keeps a candidacy declared admissible less than 10 years ago", async () => {
      const candidate = await createInactiveCandidate();
      const candidacy = await createAdmissibleCandidacy(
        candidate.id,
        "DOSSIER_DE_VALIDATION_ENVOYE",
        { admissibilityDecisionSentAt: NINE_YEARS_AGO },
      );

      const { admissible } = await anonymizeInactiveCandidatesCandidacies();

      expect(admissible.anonymizedCandidacyIds).toEqual([]);
      expect(await isAnonymized(candidacy.id)).toBe(false);
    });

    test("keeps a candidacy without admissibility decision", async () => {
      const candidate = await createInactiveCandidate();
      const candidacy = await createCandidacy(
        candidate.id,
        "DOSSIER_DE_VALIDATION_ENVOYE",
        ELEVEN_YEARS_AGO,
      );

      const { admissible } = await anonymizeInactiveCandidatesCandidacies();

      expect(admissible.anonymizedCandidacyIds).toEqual([]);
      expect(await isAnonymized(candidacy.id)).toBe(false);
    });

    test("keeps the admissible candidacy of a candidate inactive for only 4 years", async () => {
      const candidate = await createCandidateInactiveSince(FOUR_YEARS_AGO);
      const candidacy = await createAdmissibleCandidacy(
        candidate.id,
        "DOSSIER_DE_VALIDATION_ENVOYE",
      );

      const { notAdmissible, admissible } =
        await anonymizeInactiveCandidatesCandidacies();

      expect(admissible.anonymizedCandidacyIds).toEqual([]);
      expect(notAdmissible.anonymizedCandidacyIds).toEqual([]);
      expect(await isAnonymized(candidacy.id)).toBe(false);
    });

    test.each<[string, Partial<Candidate>]>([
      ["was created recently", { createdAt: ONE_YEAR_AGO }],
      [
        "logged in by password recently",
        { lastLoginViaPasswordAt: ONE_YEAR_AGO },
      ],
      [
        "logged in by magic link recently",
        { lastLoginViaMagicLinkAt: ONE_YEAR_AGO },
      ],
      [
        "logged in by FranceConnect recently",
        { lastLoginViaFranceConnectAt: ONE_YEAR_AGO },
      ],
    ])(
      "keeps the admissible candidacy of a candidate who %s",
      async (_: string, candidateArgs: Partial<Candidate>) => {
        const candidate = await createInactiveCandidate(candidateArgs);
        const candidacy = await createAdmissibleCandidacy(
          candidate.id,
          "CERTIFICATION",
        );

        const { admissible } = await anonymizeInactiveCandidatesCandidacies();

        expect(admissible.anonymizedCandidacyIds).toEqual([]);
        expect(await isAnonymized(candidacy.id)).toBe(false);
      },
    );

    test("skips the admissible candidacies already anonymized", async () => {
      const candidate = await createInactiveCandidate();
      const candidacy = await createAdmissibleCandidacy(
        candidate.id,
        "CERTIFICATION",
      );
      await prismaClient.candidacy.update({
        where: { id: candidacy.id },
        data: { anonymizedAt: new Date() },
      });

      const { admissible } = await anonymizeInactiveCandidatesCandidacies();

      expect(admissible).toEqual({
        anonymizedCandidacyIds: [],
        failedCandidacies: [],
      });
    });

    test("anonymizes at most maxCandidaciesPerRun admissible candidacies, the oldest first", async () => {
      const candidate = await createInactiveCandidate();
      const oldestCandidacy = await createAdmissibleCandidacy(
        candidate.id,
        "CERTIFICATION",
        { createdAt: subYears(new Date(), 13) },
      );
      const newestCandidacy = await createAdmissibleCandidacy(
        candidate.id,
        "CERTIFICATION",
        { createdAt: subYears(new Date(), 12) },
      );

      const { admissible } = await anonymizeInactiveCandidatesCandidacies({
        maxCandidaciesPerRun: 1,
      });

      expect(admissible.anonymizedCandidacyIds).toEqual([oldestCandidacy.id]);
      expect(await isAnonymized(newestCandidacy.id)).toBe(false);
    });
  });

  test("anonymizes each case with its own rules in the same run", async () => {
    const candidate = await createCandidateInactiveSince(ELEVEN_YEARS_AGO);
    const notAdmissibleCandidacy = await createCandidacy(
      candidate.id,
      "DOSSIER_FAISABILITE_NON_RECEVABLE",
      ELEVEN_YEARS_AGO,
    );
    const admissibleCandidacy = await createCandidacy(
      candidate.id,
      "DOSSIER_DE_VALIDATION_ENVOYE",
      ELEVEN_YEARS_AGO,
    );
    await prismaClient.feasibility.create({
      data: {
        candidacyId: admissibleCandidacy.id,
        decision: "ADMISSIBLE",
        decisionSentAt: ELEVEN_YEARS_AGO,
      },
    });

    const { notAdmissible, admissible } =
      await anonymizeInactiveCandidatesCandidacies();

    expect(notAdmissible.anonymizedCandidacyIds).toEqual([
      notAdmissibleCandidacy.id,
    ]);
    expect(admissible.anonymizedCandidacyIds).toEqual([admissibleCandidacy.id]);
  });
});
