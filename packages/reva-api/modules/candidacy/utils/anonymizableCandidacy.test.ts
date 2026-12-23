import { CandidacyStatusStep } from "@prisma/client";
import { subDays } from "date-fns";

import { isAnonymizableCandidacy } from "./anonymizableCandidacy";

const statusesHistory = (...statuses: CandidacyStatusStep[]) =>
  statuses.map((status, index) => ({
    status,
    createdAt: subDays(new Date(), statuses.length - index),
  }));

describe("isAnonymizableCandidacy", () => {
  test("accepts a candidacy whose current status is in scope", () => {
    expect(
      isAnonymizableCandidacy({
        status: "DOSSIER_FAISABILITE_INCOMPLET",
        candidacyStatuses: statusesHistory(
          "PROJET",
          "DOSSIER_FAISABILITE_INCOMPLET",
        ),
      }),
    ).toBe(true);
  });

  test("rejects a candidacy whose current status is out of scope", () => {
    expect(
      isAnonymizableCandidacy({
        status: "DOSSIER_FAISABILITE_COMPLET",
        candidacyStatuses: statusesHistory(
          "PROJET",
          "DOSSIER_FAISABILITE_COMPLET",
        ),
      }),
    ).toBe(false);
  });

  test("accepts an archived candidacy whose last status before archiving is in scope", () => {
    expect(
      isAnonymizableCandidacy({
        status: "ARCHIVE",
        candidacyStatuses: statusesHistory(
          "PROJET",
          "DOSSIER_FAISABILITE_RECEVABLE",
          "DOSSIER_FAISABILITE_NON_RECEVABLE",
          "ARCHIVE",
        ),
      }),
    ).toBe(true);
  });

  test("rejects an archived candidacy whose last status before archiving is out of scope", () => {
    expect(
      isAnonymizableCandidacy({
        status: "ARCHIVE",
        candidacyStatuses: statusesHistory(
          "PROJET",
          "DOSSIER_FAISABILITE_NON_RECEVABLE",
          "DOSSIER_FAISABILITE_RECEVABLE",
          "ARCHIVE",
        ),
      }),
    ).toBe(false);
  });

  test("rejects an archived candidacy without any other status", () => {
    expect(
      isAnonymizableCandidacy({
        status: "ARCHIVE",
        candidacyStatuses: statusesHistory("ARCHIVE"),
      }),
    ).toBe(false);
  });
});
