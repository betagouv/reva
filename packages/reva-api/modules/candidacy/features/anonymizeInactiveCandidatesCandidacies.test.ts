import { Candidate, CandidacyStatusStep } from "@prisma/client";
import { subDays, subYears } from "date-fns";

import * as fileService from "@/modules/shared/file/file.service";
import { prismaClient } from "@/prisma/client";
import { createCandidacyHelper } from "@/test/helpers/entities/create-candidacy-helper";
import { createCandidateHelper } from "@/test/helpers/entities/create-candidate-helper";

import { anonymizeInactiveCandidatesCandidacies } from "./anonymizeInactiveCandidatesCandidacies";

const FOUR_YEARS_AGO = subYears(new Date(), 4);
const ONE_YEAR_AGO = subYears(new Date(), 1);

const createInactiveCandidate = (candidateArgs?: Partial<Candidate>) =>
  createCandidateHelper({
    createdAt: FOUR_YEARS_AGO,
    lastLoginViaPasswordAt: FOUR_YEARS_AGO,
    ...candidateArgs,
  });

const createCandidacy = async (
  candidateId: string,
  status: CandidacyStatusStep,
  createdAt = FOUR_YEARS_AGO,
) =>
  createCandidacyHelper({
    candidacyActiveStatus: status,
    candidacyArgs: { candidateId, createdAt },
  });

const createArchivedCandidacy = async (
  candidateId: string,
  statusBeforeArchiving: CandidacyStatusStep,
) => {
  const candidacy = await createCandidacy(candidateId, "ARCHIVE");
  await prismaClient.candidaciesStatus.create({
    data: {
      candidacyId: candidacy.id,
      status: statusBeforeArchiving,
      createdAt: subDays(new Date(), 10),
    },
  });
  return candidacy;
};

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

  test.each<CandidacyStatusStep>([
    "VALIDATION",
    "PRISE_EN_CHARGE",
    "PARCOURS_ENVOYE",
    "PARCOURS_CONFIRME",
    "DOSSIER_FAISABILITE_ENVOYE",
    "DOSSIER_FAISABILITE_INCOMPLET",
    "DOSSIER_FAISABILITE_NON_RECEVABLE",
  ])(
    "anonymizes a %s candidacy of an inactive candidate",
    async (status: CandidacyStatusStep) => {
      const candidate = await createInactiveCandidate();
      const candidacy = await createCandidacy(candidate.id, status);

      const { anonymizedCandidacyIds } =
        await anonymizeInactiveCandidatesCandidacies();

      expect(anonymizedCandidacyIds).toEqual([candidacy.id]);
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
    "keeps a %s candidacy of an inactive candidate",
    async (status: CandidacyStatusStep) => {
      const candidate = await createInactiveCandidate();
      const candidacy = await createCandidacy(candidate.id, status);

      const { anonymizedCandidacyIds } =
        await anonymizeInactiveCandidatesCandidacies();

      expect(anonymizedCandidacyIds).toEqual([]);
      expect(await isAnonymized(candidacy.id)).toBe(false);
    },
  );

  test("anonymizes an archived candidacy that was not admissible before archiving", async () => {
    const candidate = await createInactiveCandidate();
    const candidacy = await createArchivedCandidacy(
      candidate.id,
      "DOSSIER_FAISABILITE_NON_RECEVABLE",
    );

    const { anonymizedCandidacyIds } =
      await anonymizeInactiveCandidatesCandidacies();

    expect(anonymizedCandidacyIds).toEqual([candidacy.id]);
  });

  test("keeps an archived candidacy that was admissible before archiving", async () => {
    const candidate = await createInactiveCandidate();
    const candidacy = await createArchivedCandidacy(
      candidate.id,
      "DOSSIER_FAISABILITE_RECEVABLE",
    );

    const { anonymizedCandidacyIds } =
      await anonymizeInactiveCandidatesCandidacies();

    expect(anonymizedCandidacyIds).toEqual([]);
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
      const candidacy = await createCandidacy(
        candidate.id,
        "DOSSIER_FAISABILITE_INCOMPLET",
      );

      const { anonymizedCandidacyIds } =
        await anonymizeInactiveCandidatesCandidacies();

      expect(anonymizedCandidacyIds).toEqual([]);
      expect(await isAnonymized(candidacy.id)).toBe(false);
    },
  );

  test("only anonymizes the in-scope candidacies of a candidate", async () => {
    const candidate = await createInactiveCandidate();
    const notAdmissibleCandidacy = await createCandidacy(
      candidate.id,
      "DOSSIER_FAISABILITE_NON_RECEVABLE",
    );
    const admissibleCandidacy = await createCandidacy(
      candidate.id,
      "DOSSIER_FAISABILITE_RECEVABLE",
    );

    const { anonymizedCandidacyIds } =
      await anonymizeInactiveCandidatesCandidacies();

    expect(anonymizedCandidacyIds).toEqual([notAdmissibleCandidacy.id]);
    expect(await isAnonymized(admissibleCandidacy.id)).toBe(false);
  });

  test("skips the candidacies already anonymized", async () => {
    const candidate = await createInactiveCandidate();
    await createCandidacyHelper({
      candidacyActiveStatus: "DOSSIER_FAISABILITE_INCOMPLET",
      candidacyArgs: { candidateId: candidate.id, anonymizedAt: new Date() },
    });

    const { anonymizedCandidacyIds, failedCandidacies } =
      await anonymizeInactiveCandidatesCandidacies();

    expect(anonymizedCandidacyIds).toEqual([]);
    expect(failedCandidacies).toEqual([]);
  });

  test("anonymizes at most maxCandidaciesPerRun candidacies, the oldest first", async () => {
    const candidate = await createInactiveCandidate();
    const oldestCandidacy = await createCandidacy(
      candidate.id,
      "DOSSIER_FAISABILITE_INCOMPLET",
      subYears(new Date(), 6),
    );
    const newestCandidacy = await createCandidacy(
      candidate.id,
      "DOSSIER_FAISABILITE_INCOMPLET",
      subYears(new Date(), 5),
    );

    const { anonymizedCandidacyIds } =
      await anonymizeInactiveCandidatesCandidacies({ maxCandidaciesPerRun: 1 });

    expect(anonymizedCandidacyIds).toEqual([oldestCandidacy.id]);
    expect(await isAnonymized(newestCandidacy.id)).toBe(false);
  });
});
