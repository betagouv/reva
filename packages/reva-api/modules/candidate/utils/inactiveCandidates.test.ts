import { CandidateDeletionWarning } from "@prisma/client";

import {
  getCandidateLastActivityDate,
  getCandidateScheduledDeletionDate,
  getCurrentInactivityCycleDeletionWarnings,
} from "./inactiveCandidates";

const CREATED_AT = new Date("2020-01-01T00:00:00Z");
const LATER = new Date("2022-06-01T00:00:00Z");

const LOGIN_FIELDS = [
  "lastLoginViaPasswordAt",
  "lastLoginViaMagicLinkAt",
  "lastLoginViaFranceConnectAt",
] as const;
type LoginField = (typeof LOGIN_FIELDS)[number];

describe("getCandidateLastActivityDate", () => {
  test("returns the creation date when the candidate never logged in", () => {
    expect(
      getCandidateLastActivityDate({
        createdAt: CREATED_AT,
        lastLoginViaPasswordAt: null,
        lastLoginViaMagicLinkAt: null,
        lastLoginViaFranceConnectAt: null,
      }),
    ).toEqual(CREATED_AT);
  });

  test.each(LOGIN_FIELDS)(
    "returns %s when it is the most recent date",
    (field: LoginField) => {
      expect(
        getCandidateLastActivityDate({
          createdAt: CREATED_AT,
          lastLoginViaPasswordAt: null,
          lastLoginViaMagicLinkAt: null,
          lastLoginViaFranceConnectAt: null,
          [field]: LATER,
        }),
      ).toEqual(LATER);
    },
  );
});

describe("getCandidateScheduledDeletionDate", () => {
  test("returns the last activity date plus 3 years", () => {
    expect(
      getCandidateScheduledDeletionDate({
        createdAt: CREATED_AT,
        lastLoginViaPasswordAt: null,
        lastLoginViaMagicLinkAt: LATER,
        lastLoginViaFranceConnectAt: null,
      }),
    ).toEqual(new Date("2025-06-01T00:00:00Z"));
  });
});

describe("getCurrentInactivityCycleDeletionWarnings", () => {
  const createWarning = (sentAt: Date): CandidateDeletionWarning => ({
    id: sentAt.toISOString(),
    candidateId: "candidate-id",
    timeBeforeDeletion: "ONE_DAY",
    sentAt,
  });

  test("ignores the warnings sent before the last activity", () => {
    const previousCycleWarning = createWarning(
      new Date("2022-01-01T00:00:00Z"),
    );
    const currentCycleWarning = createWarning(new Date("2025-05-01T00:00:00Z"));

    expect(
      getCurrentInactivityCycleDeletionWarnings({
        createdAt: CREATED_AT,
        lastLoginViaPasswordAt: LATER,
        lastLoginViaMagicLinkAt: null,
        lastLoginViaFranceConnectAt: null,
        deletionWarnings: [previousCycleWarning, currentCycleWarning],
      }),
    ).toEqual([currentCycleWarning]);
  });
});
