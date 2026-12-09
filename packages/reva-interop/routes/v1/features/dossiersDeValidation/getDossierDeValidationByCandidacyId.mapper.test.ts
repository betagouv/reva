import { describe, expect, test } from "vitest";

import { buildDossierDeValidationFixture } from "../__testUtils/fixtures.js";

import { mapGetDossierDeValidationByCandidacyId } from "./getDossierDeValidationByCandidacyId.mapper.js";

const withAmenagement = (
  amenagementSpecifique: {
    justificationDescription: string;
    justificationFile: {
      name: string;
      mimeType: string;
      previewUrl: string | null;
    } | null;
  } | null,
) => {
  const candidacy = buildDossierDeValidationFixture();

  return buildDossierDeValidationFixture({
    activeDossierDeValidation: {
      ...candidacy.activeDossierDeValidation!,
      amenagementSpecifique,
    },
  });
};

describe("mapGetDossierDeValidationByCandidacyId", () => {
  test("maps demandeAmenagementSpecifique with its justificatif", () => {
    const mapped = mapGetDossierDeValidationByCandidacyId(
      withAmenagement({
        justificationDescription: "Temps majoré d'un tiers",
        justificationFile: {
          name: "justificatif.pdf",
          mimeType: "application/pdf",
          previewUrl: "/files/justificatif.pdf",
        },
      }),
    );

    expect(mapped.data?.demandeAmenagementSpecifique).toEqual({
      description: "Temps majoré d'un tiers",
      justificatif: {
        nom: "justificatif.pdf",
        url: "https://api.example.com/files/justificatif.pdf",
        typeMime: "application/pdf",
      },
    });
  });

  test("maps demandeAmenagementSpecifique without a justificatif when the file is missing", () => {
    const mapped = mapGetDossierDeValidationByCandidacyId(
      withAmenagement({
        justificationDescription: "Salle au calme",
        justificationFile: null,
      }),
    );

    expect(mapped.data?.demandeAmenagementSpecifique).toEqual({
      description: "Salle au calme",
      justificatif: undefined,
    });
  });

  test("leaves demandeAmenagementSpecifique unset when amenagementSpecifique is null", () => {
    const mapped = mapGetDossierDeValidationByCandidacyId(
      withAmenagement(null),
    );

    expect(mapped.data?.demandeAmenagementSpecifique).toBeUndefined();
  });

  test("returns undefined data when the candidacy has no active dossier", () => {
    const mapped = mapGetDossierDeValidationByCandidacyId(
      buildDossierDeValidationFixture({ activeDossierDeValidation: null }),
    );

    expect(mapped.data).toBeUndefined();
  });
});
