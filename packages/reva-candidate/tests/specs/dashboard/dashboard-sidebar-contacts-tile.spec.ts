import {
  expect,
  graphql,
  test,
} from "next/experimental/testmode/playwright/msw";

import { login } from "@tests/helpers/auth/auth";
import {
  createCandidacyEntity,
  createCandidacyStatuses,
  type CreateCandidacyEntityOptions,
} from "@tests/helpers/entities/create-candidacy.entity";
import { createCandidateEntity } from "@tests/helpers/entities/create-candidate.entity";
import { createCertificationAuthorityEntity } from "@tests/helpers/entities/create-certification-authority.entity";
import { createCertificationEntity } from "@tests/helpers/entities/create-certification.entity";
import { createFeasibilityEntity } from "@tests/helpers/entities/create-feasibility.entity";
import { createOrganismEntity } from "@tests/helpers/entities/create-organism.entity";
import { dashboardHandlers } from "@tests/helpers/handlers/dashboard.handler";
import { graphQLResolver } from "@tests/helpers/network/msw";

import type { CandidacyEntity } from "@tests/helpers/entities/create-candidacy.entity";
import type {
  GraphQLHandler,
  MswFixture,
} from "next/experimental/testmode/playwright/msw";
import type { Page } from "playwright";

function createDashboardCandidacy(
  overrides: CreateCandidacyEntityOptions = {},
): CandidacyEntity {
  return createCandidacyEntity({
    candidate: createCandidateEntity(),
    typeAccompagnement: "ACCOMPAGNE",
    feasibilityFormat: "UPLOADED_PDF",
    candidacyStatuses: createCandidacyStatuses(["PROJET"]),
    feasibility: createFeasibilityEntity({
      certificationAuthority: null,
    }),
    certificationAuthorityLocalAccounts: null,
    ...overrides,
  });
}

async function setupDashboard(
  page: Page,
  msw: MswFixture,
  candidacy: CandidacyEntity,
  additionalHandlers: GraphQLHandler[] = [],
  activeFeaturesForConnectedUser: string[] = [],
) {
  const { handlers, dashboardWait } = dashboardHandlers({
    candidacy,
    activeFeaturesForConnectedUser,
  });

  msw.use(...handlers, ...additionalHandlers);
  await login(page);
  await dashboardWait(page);
}

test.describe("NoContactTile", () => {
  test("should display when no contacts exist", async ({ page, msw }) => {
    const candidacy = createDashboardCandidacy();

    await setupDashboard(page, msw, candidacy);

    await expect(page.getByTestId("no-contact-tile")).toBeVisible();
    await expect(page.getByTestId("aap-contact-tile")).toHaveCount(0);
    await expect(
      page.getByTestId("certification-authority-contact-tile"),
    ).toHaveCount(0);
  });
});

test.describe("AapContactTile", () => {
  test("should display when organism data is available", async ({
    page,
    msw,
  }) => {
    const candidacy = createDashboardCandidacy({
      organism: createOrganismEntity({
        emailContact: "contact@organism.test",
        telephone: "0123456789",
        nomPublic: null,
        adresseNumeroEtNomDeRue: null,
        adresseInformationsComplementaires: null,
        adresseCodePostal: null,
        adresseVille: null,
      }),
    });

    await setupDashboard(page, msw, candidacy);

    await expect(page.getByTestId("aap-contact-tile")).toBeVisible();
    await expect(page.getByTestId("no-contact-tile")).toHaveCount(0);
  });

  test("should display with complete address information when available", async ({
    page,
    msw,
  }) => {
    const candidacy = createDashboardCandidacy({
      organism: createOrganismEntity({
        emailContact: "contact@organism.test",
        telephone: "0123456789",
        nomPublic: null,
        adresseNumeroEtNomDeRue: "123 Rue de Test",
        adresseInformationsComplementaires: "Bâtiment A",
        adresseCodePostal: "75001",
        adresseVille: "Paris",
      }),
    });

    await setupDashboard(page, msw, candidacy);

    const aapContactTile = page.getByTestId("aap-contact-tile");

    await expect(aapContactTile).toBeVisible();
    await expect(aapContactTile).toContainText("123 Rue de Test");
    await expect(aapContactTile).toContainText("Bâtiment A");
    await expect(aapContactTile).toContainText("75001 Paris");
  });

  test("should use nomPublic instead of label when available", async ({
    page,
    msw,
  }) => {
    const candidacy = createDashboardCandidacy({
      organism: createOrganismEntity({
        nomPublic: "Public Organism Name",
        emailContact: "contact@organism.test",
        telephone: "0123456789",
        adresseNumeroEtNomDeRue: null,
        adresseInformationsComplementaires: null,
        adresseCodePostal: null,
        adresseVille: null,
      }),
    });

    await setupDashboard(page, msw, candidacy);

    const aapContactTile = page.getByTestId("aap-contact-tile");

    await expect(aapContactTile).toBeVisible();
    await expect(aapContactTile).toContainText("Public Organism Name");
  });

  test("should use administrative contact details as fallback", async ({
    page,
    msw,
  }) => {
    const candidacy = createDashboardCandidacy({
      organism: createOrganismEntity({
        emailContact: null,
        telephone: null,
        nomPublic: null,
        adresseNumeroEtNomDeRue: null,
        adresseInformationsComplementaires: null,
        adresseCodePostal: null,
        adresseVille: null,
        contactAdministrativeEmail: "admin@organism.test",
        contactAdministrativePhone: "9876543210",
      }),
    });

    await setupDashboard(page, msw, candidacy);

    const aapContactTile = page.getByTestId("aap-contact-tile");

    await expect(aapContactTile).toBeVisible();
    await expect(aapContactTile).toContainText("admin@organism.test");
    await expect(aapContactTile).toContainText("9876543210");
  });

  test("should not display when ACCOMPAGNEMENT_V2 is active", async ({
    page,
    msw,
  }) => {
    const candidacy = createDashboardCandidacy({
      organism: createOrganismEntity({
        emailContact: "contact@organism.test",
        telephone: "0123456789",
        nomPublic: null,
        adresseNumeroEtNomDeRue: null,
        adresseInformationsComplementaires: null,
        adresseCodePostal: null,
        adresseVille: null,
      }),
    });

    await setupDashboard(page, msw, candidacy, [], ["ACCOMPAGNEMENT_V2"]);

    await expect(page.getByTestId("aap-contact-tile")).toHaveCount(0);
    await expect(page.getByTestId("no-contact-tile")).toBeVisible();
  });
});

test.describe("CertificationAuthorityContactTile", () => {
  test("should display when certification authority data is available", async ({
    page,
    msw,
  }) => {
    const candidacy = createDashboardCandidacy({
      feasibility: createFeasibilityEntity({
        certificationAuthority: createCertificationAuthorityEntity({
          label: "Test Certification Authority",
          contactFullName: "John Doe",
          contactEmail: "john.doe@authority.test",
        }),
      }),
    });

    await setupDashboard(page, msw, candidacy);

    await expect(
      page.getByTestId("certification-authority-contact-tile"),
    ).toBeVisible();
    await expect(page.getByTestId("no-contact-tile")).toHaveCount(0);
  });

  test("should handle missing contact information", async ({ page, msw }) => {
    const candidacy = createDashboardCandidacy({
      feasibility: createFeasibilityEntity({
        certificationAuthority: createCertificationAuthorityEntity({
          label: "Test Certification Authority",
          contactFullName: null,
          contactEmail: null,
          contactPhone: null,
        }),
      }),
    });

    await setupDashboard(page, msw, candidacy);

    const certificationAuthorityContactTile = page.getByTestId(
      "certification-authority-contact-tile",
    );

    await expect(certificationAuthorityContactTile).toBeVisible();
    await expect(certificationAuthorityContactTile).toContainText(
      "Test Certification Authority",
    );
  });

  test("should lead me to the certification authority details page when i click on the tile", async ({
    page,
    msw,
  }) => {
    const candidacy = createDashboardCandidacy({
      feasibility: createFeasibilityEntity({
        certificationAuthority: createCertificationAuthorityEntity({
          label: "Test Certification Authority",
        }),
      }),
    });

    const fvae = graphql.link("https://reva-api/api/graphql");

    const getCandidacyByIdForCertificationAuthorityDetailsPageHandler =
      fvae.query(
        "getCandidacyByIdForCertificationAuthorityDetailsPage",
        graphQLResolver({
          getCandidacyById: {},
        }),
      );

    await setupDashboard(page, msw, candidacy, [
      getCandidacyByIdForCertificationAuthorityDetailsPageHandler,
    ]);

    await page.getByTestId("certification-authority-contact-tile").click();

    await expect(page).toHaveURL(
      "/candidat/candidates/1/candidacies/1/certification-authority-details/",
    );
  });

  test("should display data from candidacy.certificationAuthority when the NEW_CANDIDACY_CERTIFICATION_AUTHORITY_CARD feature is active", async ({
    page,
    msw,
  }) => {
    const candidacy = createDashboardCandidacy({
      feasibility: createFeasibilityEntity({
        certificationAuthority: null,
      }),
      certificationAuthority: createCertificationAuthorityEntity({
        label: "Candidacy Certification Authority",
        contactFullName: "Jane Doe",
        contactEmail: "jane.doe@authority.test",
      }),
    });

    await setupDashboard(
      page,
      msw,
      candidacy,
      [],
      ["NEW_CANDIDACY_CERTIFICATION_AUTHORITY_CARD"],
    );

    const certificationAuthorityContactTile = page.getByTestId(
      "certification-authority-contact-tile",
    );

    await expect(certificationAuthorityContactTile).toBeVisible();
    await expect(certificationAuthorityContactTile).toContainText(
      "Candidacy Certification Authority",
    );
    await expect(page.getByTestId("no-contact-tile")).toHaveCount(0);
  });

  test("should not display when the NEW_CANDIDACY_CERTIFICATION_AUTHORITY_CARD feature is active and candidacy.certificationAuthority is missing, even if feasibility.certificationAuthority is set", async ({
    page,
    msw,
  }) => {
    const candidacy = createDashboardCandidacy({
      feasibility: createFeasibilityEntity({
        certificationAuthority: createCertificationAuthorityEntity({
          label: "Feasibility Certification Authority",
        }),
      }),
      certificationAuthority: null,
    });

    await setupDashboard(
      page,
      msw,
      candidacy,
      [],
      ["NEW_CANDIDACY_CERTIFICATION_AUTHORITY_CARD"],
    );

    await expect(
      page.getByTestId("certification-authority-contact-tile"),
    ).toHaveCount(0);
    await expect(page.getByTestId("no-contact-tile")).toBeVisible();
  });
});

test.describe("NoCertificationAuthorityContactTile", () => {
  test("should display when the NEW_CANDIDACY_CERTIFICATION_AUTHORITY_CARD feature is active, a certification is selected and candidacy.certificationAuthority is missing", async ({
    page,
    msw,
  }) => {
    const candidacy = createDashboardCandidacy({
      certification: createCertificationEntity(),
      certificationAuthority: null,
    });

    await setupDashboard(
      page,
      msw,
      candidacy,
      [],
      ["NEW_CANDIDACY_CERTIFICATION_AUTHORITY_CARD"],
    );

    await expect(
      page.getByTestId("no-certification-authority-contact-tile"),
    ).toBeVisible();
    await expect(
      page.getByTestId("certification-authority-contact-tile"),
    ).toHaveCount(0);
    // NoContactTile is shown alongside it since it only checks organism/certificationAuthority
    await expect(page.getByTestId("no-contact-tile")).toBeVisible();
  });

  test("should not display when the feature is active but no certification is selected", async ({
    page,
    msw,
  }) => {
    const candidacy = createDashboardCandidacy({
      certification: null,
      certificationAuthority: null,
    });

    await setupDashboard(
      page,
      msw,
      candidacy,
      [],
      ["NEW_CANDIDACY_CERTIFICATION_AUTHORITY_CARD"],
    );

    await expect(
      page.getByTestId("no-certification-authority-contact-tile"),
    ).toHaveCount(0);
    await expect(page.getByTestId("no-contact-tile")).toBeVisible();
  });

  test("should not display when a certification authority is available", async ({
    page,
    msw,
  }) => {
    const candidacy = createDashboardCandidacy({
      certification: createCertificationEntity(),
      certificationAuthority: createCertificationAuthorityEntity({
        label: "Candidacy Certification Authority",
      }),
    });

    await setupDashboard(
      page,
      msw,
      candidacy,
      [],
      ["NEW_CANDIDACY_CERTIFICATION_AUTHORITY_CARD"],
    );

    await expect(
      page.getByTestId("no-certification-authority-contact-tile"),
    ).toHaveCount(0);
    await expect(
      page.getByTestId("certification-authority-contact-tile"),
    ).toBeVisible();
  });

  test("should not display when the NEW_CANDIDACY_CERTIFICATION_AUTHORITY_CARD feature is inactive, even without a certification authority", async ({
    page,
    msw,
  }) => {
    const candidacy = createDashboardCandidacy({
      certification: createCertificationEntity(),
      certificationAuthority: null,
    });

    await setupDashboard(page, msw, candidacy);

    await expect(
      page.getByTestId("no-certification-authority-contact-tile"),
    ).toHaveCount(0);
  });

  test("should not display when no certification authority is set but at least one is available for the certification", async ({
    page,
    msw,
  }) => {
    const candidacy = createDashboardCandidacy({
      certification: createCertificationEntity(),
      certificationAuthority: null,
      certificationAuthorities: [createCertificationAuthorityEntity()],
    });

    await setupDashboard(
      page,
      msw,
      candidacy,
      [],
      ["NEW_CANDIDACY_CERTIFICATION_AUTHORITY_CARD"],
    );

    await expect(
      page.getByTestId("no-certification-authority-contact-tile"),
    ).toHaveCount(0);
  });
});

test.describe("MultipleCertificationAuthorityAvailableContactTile", () => {
  test("should display when the NEW_CANDIDACY_CERTIFICATION_AUTHORITY_CARD feature is active, no certification authority is set and multiple are available", async ({
    page,
    msw,
  }) => {
    const candidacy = createDashboardCandidacy({
      certificationAuthority: null,
      certificationAuthorities: [
        createCertificationAuthorityEntity({ id: "cert-authority-1" }),
        createCertificationAuthorityEntity({ id: "cert-authority-2" }),
      ],
    });

    await setupDashboard(
      page,
      msw,
      candidacy,
      [],
      ["NEW_CANDIDACY_CERTIFICATION_AUTHORITY_CARD"],
    );

    await expect(
      page.getByTestId(
        "multiple-certification-authority-available-contact-tile",
      ),
    ).toBeVisible();
    await expect(
      page.getByTestId("certification-authority-contact-tile"),
    ).toHaveCount(0);
  });

  test("should link to the multiple certification authorities selection disclaimer page for the candidacy", async ({
    page,
    msw,
  }) => {
    const candidacy = createDashboardCandidacy({
      certificationAuthority: null,
      certificationAuthorities: [
        createCertificationAuthorityEntity({ id: "cert-authority-1" }),
        createCertificationAuthorityEntity({ id: "cert-authority-2" }),
      ],
    });

    await setupDashboard(
      page,
      msw,
      candidacy,
      [],
      ["NEW_CANDIDACY_CERTIFICATION_AUTHORITY_CARD"],
    );

    const multipleCertificationAuthorityAvailableContactTile = page.getByTestId(
      "multiple-certification-authority-available-contact-tile",
    );

    await expect(
      multipleCertificationAuthorityAvailableContactTile.getByRole("link"),
    ).toHaveAttribute(
      "href",
      `/candidat/candidates/${candidacy.candidate?.id}/candidacies/${candidacy.id}/multiple-certification-authorities-selection/disclaimer/`,
    );
  });

  test("should not display when only one certification authority is available", async ({
    page,
    msw,
  }) => {
    const candidacy = createDashboardCandidacy({
      certificationAuthority: null,
      certificationAuthorities: [createCertificationAuthorityEntity()],
    });

    await setupDashboard(
      page,
      msw,
      candidacy,
      [],
      ["NEW_CANDIDACY_CERTIFICATION_AUTHORITY_CARD"],
    );

    await expect(
      page.getByTestId(
        "multiple-certification-authority-available-contact-tile",
      ),
    ).toHaveCount(0);
  });

  test("should not display when a certification authority is already set, even if multiple are available", async ({
    page,
    msw,
  }) => {
    const candidacy = createDashboardCandidacy({
      certificationAuthority: createCertificationAuthorityEntity({
        label: "Candidacy Certification Authority",
      }),
      certificationAuthorities: [
        createCertificationAuthorityEntity({ id: "cert-authority-1" }),
        createCertificationAuthorityEntity({ id: "cert-authority-2" }),
      ],
    });

    await setupDashboard(
      page,
      msw,
      candidacy,
      [],
      ["NEW_CANDIDACY_CERTIFICATION_AUTHORITY_CARD"],
    );

    await expect(
      page.getByTestId(
        "multiple-certification-authority-available-contact-tile",
      ),
    ).toHaveCount(0);
    await expect(
      page.getByTestId("certification-authority-contact-tile"),
    ).toBeVisible();
  });

  test("should not display when the NEW_CANDIDACY_CERTIFICATION_AUTHORITY_CARD feature is inactive, even with multiple certification authorities available", async ({
    page,
    msw,
  }) => {
    const candidacy = createDashboardCandidacy({
      certificationAuthority: null,
      certificationAuthorities: [
        createCertificationAuthorityEntity({ id: "cert-authority-1" }),
        createCertificationAuthorityEntity({ id: "cert-authority-2" }),
      ],
    });

    await setupDashboard(page, msw, candidacy);

    await expect(
      page.getByTestId(
        "multiple-certification-authority-available-contact-tile",
      ),
    ).toHaveCount(0);
  });
});

test.describe("Multiple Contact Tiles", () => {
  test("should display both AAP and certification authority tiles when both exist", async ({
    page,
    msw,
  }) => {
    const candidacy = createDashboardCandidacy({
      organism: createOrganismEntity({
        emailContact: "contact@organism.test",
        telephone: "0123456789",
        nomPublic: null,
        adresseNumeroEtNomDeRue: null,
        adresseInformationsComplementaires: null,
        adresseCodePostal: null,
        adresseVille: null,
      }),
      feasibility: createFeasibilityEntity({
        certificationAuthority: createCertificationAuthorityEntity({
          label: "Test Certification Authority",
          contactFullName: "John Doe",
          contactEmail: "john.doe@authority.test",
        }),
      }),
    });

    await setupDashboard(page, msw, candidacy);

    await expect(page.getByTestId("aap-contact-tile")).toBeVisible();
    await expect(
      page.getByTestId("certification-authority-contact-tile"),
    ).toBeVisible();
    await expect(page.getByTestId("no-contact-tile")).toHaveCount(0);
  });

  test("should hide the AAP contact tile and keep the certification authority tile when ACCOMPAGNEMENT_V2 is active", async ({
    page,
    msw,
  }) => {
    const candidacy = createDashboardCandidacy({
      organism: createOrganismEntity({
        emailContact: "contact@organism.test",
        telephone: "0123456789",
        nomPublic: null,
        adresseNumeroEtNomDeRue: null,
        adresseInformationsComplementaires: null,
        adresseCodePostal: null,
        adresseVille: null,
      }),
      feasibility: createFeasibilityEntity({
        certificationAuthority: createCertificationAuthorityEntity({
          label: "Test Certification Authority",
          contactFullName: "John Doe",
          contactEmail: "john.doe@authority.test",
        }),
      }),
    });

    await setupDashboard(page, msw, candidacy, [], ["ACCOMPAGNEMENT_V2"]);

    await expect(page.getByTestId("aap-contact-tile")).toHaveCount(0);
    await expect(
      page.getByTestId("certification-authority-contact-tile"),
    ).toBeVisible();
    await expect(page.getByTestId("no-contact-tile")).toHaveCount(0);
  });
});
