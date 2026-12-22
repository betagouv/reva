import { Candidate } from "@prisma/client";
import { subDays, subHours, subYears } from "date-fns";

import * as getKeycloakAdminModule from "@/modules/shared/auth/getKeycloakAdmin";
import { prismaClient } from "@/prisma/client";
import { createCandidacyHelper } from "@/test/helpers/entities/create-candidacy-helper";
import { createCandidateHelper } from "@/test/helpers/entities/create-candidate-helper";

import { deleteInactiveEmptyCandidates } from "./deleteInactiveEmptyCandidates";

const FOUR_YEARS_AGO = subYears(new Date(), 4);
const ONE_YEAR_AGO = subYears(new Date(), 1);

const keycloakError = (status: number) =>
  Object.assign(new Error(`Keycloak error ${status}`), {
    response: { status },
  });

const mockKeycloakUsersDel = (
  usersDel: ReturnType<typeof vi.fn> = vi.fn().mockResolvedValue(undefined),
) => {
  vi.spyOn(getKeycloakAdminModule, "getKeycloakAdmin").mockImplementation(
    () =>
      Promise.resolve({ users: { del: usersDel } }) as unknown as ReturnType<
        typeof getKeycloakAdminModule.getKeycloakAdmin
      >,
  );
  return usersDel;
};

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

const candidateExists = async (candidateId: string) =>
  (await prismaClient.candidate.count({ where: { id: candidateId } })) > 0;

describe("deleteInactiveEmptyCandidates", () => {
  beforeEach(() => {
    vi.stubEnv("KEYCLOAK_APP_REALM", "reva-app");
  });

  test("deletes an inactive warned candidate without candidacy from Keycloak and the database", async () => {
    const usersDel = mockKeycloakUsersDel();
    const candidate = await createInactiveCandidate();

    const { deletedCandidateIds, failedCandidateIds } =
      await deleteInactiveEmptyCandidates();

    expect(deletedCandidateIds).toEqual([candidate.id]);
    expect(failedCandidateIds).toEqual([]);
    expect(usersDel).toHaveBeenCalledExactlyOnceWith({
      id: candidate.keycloakId,
      realm: "reva-app",
    });
    expect(await candidateExists(candidate.id)).toBe(false);
    expect(
      await prismaClient.candidateDeletionWarning.count({
        where: { candidateId: candidate.id },
      }),
    ).toBe(0);
  });

  test("deletes the candidate from the database when its Keycloak user is already deleted", async () => {
    mockKeycloakUsersDel(vi.fn().mockRejectedValue(keycloakError(404)));
    const candidate = await createInactiveCandidate();

    const { deletedCandidateIds } = await deleteInactiveEmptyCandidates();

    expect(deletedCandidateIds).toEqual([candidate.id]);
    expect(await candidateExists(candidate.id)).toBe(false);
  });

  test("keeps the candidate when Keycloak fails and still deletes the others", async () => {
    const failingCandidate = await createInactiveCandidate();
    const otherCandidate = await createInactiveCandidate();
    mockKeycloakUsersDel(
      vi.fn(({ id }: { id: string }) =>
        id === failingCandidate.keycloakId
          ? Promise.reject(keycloakError(500))
          : Promise.resolve(),
      ),
    );

    const { deletedCandidateIds, failedCandidateIds } =
      await deleteInactiveEmptyCandidates();

    expect(deletedCandidateIds).toEqual([otherCandidate.id]);
    expect(failedCandidateIds).toEqual([failingCandidate.id]);
    expect(await candidateExists(failingCandidate.id)).toBe(true);
    expect(await candidateExists(otherCandidate.id)).toBe(false);
  });

  describe("kept candidates", () => {
    test.each<[string, Date | null]>([
      ["was not warned", null],
      ["was warned less than 24h ago", subHours(new Date(), 12)],
      [
        "was only warned during a previous inactivity cycle",
        subYears(new Date(), 5),
      ],
    ])(
      "keeps an inactive candidate without candidacy who %s",
      async (_: string, oneDayWarningSentAt: Date | null) => {
        const usersDel = mockKeycloakUsersDel();
        const candidate = await createInactiveCandidate(
          {},
          { oneDayWarningSentAt },
        );

        const { deletedCandidateIds } = await deleteInactiveEmptyCandidates();

        expect(deletedCandidateIds).toEqual([]);
        expect(usersDel).not.toHaveBeenCalled();
        expect(await candidateExists(candidate.id)).toBe(true);
      },
    );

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
      "keeps a candidate who %s",
      async (_: string, candidateArgs: Partial<Candidate>) => {
        mockKeycloakUsersDel();
        const candidate = await createInactiveCandidate(candidateArgs);

        const { deletedCandidateIds } = await deleteInactiveEmptyCandidates();

        expect(deletedCandidateIds).toEqual([]);
        expect(await candidateExists(candidate.id)).toBe(true);
      },
    );

    test("keeps an inactive warned candidate who still has a draft candidacy", async () => {
      const usersDel = mockKeycloakUsersDel();
      const candidate = await createInactiveCandidate();
      await createCandidacyHelper({
        candidacyActiveStatus: "PROJET",
        candidacyArgs: { candidateId: candidate.id },
      });

      const { deletedCandidateIds } = await deleteInactiveEmptyCandidates();

      expect(deletedCandidateIds).toEqual([]);
      expect(usersDel).not.toHaveBeenCalled();
      expect(await candidateExists(candidate.id)).toBe(true);
    });
  });
});
