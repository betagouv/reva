import { CandidacyStatusStep } from "@prisma/client";
import { subDays } from "date-fns";

import { isAnonymizableCandidacy } from "./anonymizableCandidacy";

const candidacyWithStatuses = (...statuses: CandidacyStatusStep[]) => ({
  status: statuses[statuses.length - 1],
  candidacyStatuses: statuses.map((status, index) => ({
    status,
    createdAt: subDays(new Date(), statuses.length - index),
  })),
});

describe("isAnonymizableCandidacy", () => {
  describe("not admissible case", () => {
    test("accepts a candidacy whose current status is in scope", () => {
      expect(
        isAnonymizableCandidacy(
          "NOT_ADMISSIBLE",
          candidacyWithStatuses("PROJET", "DOSSIER_FAISABILITE_INCOMPLET"),
        ),
      ).toBe(true);
    });

    test.each<CandidacyStatusStep>([
      "DOSSIER_FAISABILITE_COMPLET",
      "DOSSIER_FAISABILITE_RECEVABLE",
    ])(
      "rejects a candidacy whose current status is %s",
      (status: CandidacyStatusStep) => {
        expect(
          isAnonymizableCandidacy(
            "NOT_ADMISSIBLE",
            candidacyWithStatuses("PROJET", status),
          ),
        ).toBe(false);
      },
    );

    test("accepts an archived candidacy whose last status before archiving is in scope", () => {
      expect(
        isAnonymizableCandidacy(
          "NOT_ADMISSIBLE",
          candidacyWithStatuses(
            "PROJET",
            "DOSSIER_FAISABILITE_RECEVABLE",
            "DOSSIER_FAISABILITE_NON_RECEVABLE",
            "ARCHIVE",
          ),
        ),
      ).toBe(true);
    });

    test("rejects an archived candidacy whose last status before archiving is out of scope", () => {
      expect(
        isAnonymizableCandidacy(
          "NOT_ADMISSIBLE",
          candidacyWithStatuses(
            "PROJET",
            "DOSSIER_FAISABILITE_NON_RECEVABLE",
            "DOSSIER_FAISABILITE_RECEVABLE",
            "ARCHIVE",
          ),
        ),
      ).toBe(false);
    });

    test("rejects an archived candidacy without any other status", () => {
      expect(
        isAnonymizableCandidacy(
          "NOT_ADMISSIBLE",
          candidacyWithStatuses("ARCHIVE"),
        ),
      ).toBe(false);
    });
  });

  describe("admissible case", () => {
    test.each<CandidacyStatusStep>([
      "DOSSIER_FAISABILITE_RECEVABLE",
      "DOSSIER_DE_VALIDATION_ENVOYE",
      "DOSSIER_DE_VALIDATION_SIGNALE",
      "DOSSIER_PRO",
      "CERTIFICATION",
    ])(
      "accepts a candidacy whose current status is %s",
      (status: CandidacyStatusStep) => {
        expect(
          isAnonymizableCandidacy(
            "ADMISSIBLE",
            candidacyWithStatuses("PROJET", status),
          ),
        ).toBe(true);
      },
    );

    test.each<CandidacyStatusStep>([
      "DOSSIER_FAISABILITE_COMPLET",
      "DOSSIER_FAISABILITE_NON_RECEVABLE",
    ])(
      "rejects a candidacy whose current status is %s",
      (status: CandidacyStatusStep) => {
        expect(
          isAnonymizableCandidacy(
            "ADMISSIBLE",
            candidacyWithStatuses("PROJET", status),
          ),
        ).toBe(false);
      },
    );

    test("accepts an archived candidacy that was admissible before archiving", () => {
      expect(
        isAnonymizableCandidacy(
          "ADMISSIBLE",
          candidacyWithStatuses(
            "PROJET",
            "DOSSIER_FAISABILITE_RECEVABLE",
            "ARCHIVE",
          ),
        ),
      ).toBe(true);
    });

    test("rejects an archived candidacy that was not admissible before archiving", () => {
      expect(
        isAnonymizableCandidacy(
          "ADMISSIBLE",
          candidacyWithStatuses(
            "PROJET",
            "DOSSIER_FAISABILITE_NON_RECEVABLE",
            "ARCHIVE",
          ),
        ),
      ).toBe(false);
    });
  });
});
