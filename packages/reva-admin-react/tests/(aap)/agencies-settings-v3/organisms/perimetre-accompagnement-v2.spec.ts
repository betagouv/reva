import {
  expect,
  graphql,
  HttpResponse,
  test,
} from "next/experimental/testmode/playwright/msw";

import { login } from "../../../shared/helpers/auth/login";
import { getAAPCommonHandlers } from "../../../shared/helpers/common-handlers/aap/getAapCommon.handlers";
import { graphQLResolver } from "../../../shared/helpers/network/msw";
import { waitGraphQL } from "../../../shared/helpers/network/requests";

import type { Page } from "@playwright/test";

const fvae = graphql.link("https://reva-api/api/graphql");

const ORGANISM_ID = "b162e2fc-f640-4802-8808-45b99689b671";
const MAISON_MERE_ID = "733540e0-1bb1-4b8d-a66d-97fc992ff522";
const ORGANISM_BASE_PATH = `/admin2/agencies-settings-v3/${MAISON_MERE_ID}/organisms/${ORGANISM_ID}`;
const FEATURE_FLAG = "AAP_PERIMETRE_ACCOMPAGNEMENT_V2";

const organismFields = {
  id: ORGANISM_ID,
  label: "Mon lieu d'accueil",
  nomPublic: "Nom affiché",
  telephone: "0650505050",
  siteInternet: "https://example.com",
  emailContact: "test@example.com",
  maisonMereAAP: {
    id: MAISON_MERE_ID,
    raisonSociale: "Raison Sociale Example",
  },
  certifications: [],
};

const organismPageHandlers = [
  fvae.query(
    "getOrganismForOrganismRemotePage",
    graphQLResolver({
      organism_getOrganism: {
        ...organismFields,
        remoteZones: ["FRANCE_METROPOLITAINE"],
        modaliteAccompagnementRenseigneeEtValide: true,
      },
    }),
  ),
  fvae.query(
    "getOrganismForOrganismOnSitePage",
    graphQLResolver({
      organism_getOrganism: {
        ...organismFields,
        adresseNumeroEtNomDeRue: "4 Rue de la Tour du Pin",
        conformeNormesAccessibilite: "CONFORME",
        adresseInformationsComplementaires: "",
        adresseCodePostal: "33000",
        adresseVille: "Bordeaux",
        hasCandidacies: false,
      },
    }),
  ),
  fvae.query(
    "getOrganismForOrganismDisponiblePourVaeCollectiveToggle",
    graphQLResolver({
      organism_getOrganism: {
        id: ORGANISM_ID,
        disponiblePourVaeCollective: false,
      },
    }),
  ),
  fvae.query(
    "getOrganismForOrganismVisibilityToggle",
    graphQLResolver({
      organism_getOrganism: {
        id: ORGANISM_ID,
        fermePourAbsenceOuConges: false,
      },
    }),
  ),
];

type Typology = "expertFiliere" | "expertBranche" | "expertBrancheEtFiliere";

function choiceQueryData({
  typology,
  hasFormacodesAndDegrees,
}: {
  typology: Typology;
  hasFormacodesAndDegrees: boolean;
}) {
  return {
    organism_getOrganism: {
      id: ORGANISM_ID,
      label: organismFields.label,
      typology,
      conventionCollectives: [
        { id: "ccn-1", label: "Sport" },
        { id: "ccn-2", label: "Métallurgie" },
      ],
      formacodesAndDegrees: {
        info: { totalRows: hasFormacodesAndDegrees ? 1 : 0 },
      },
      paginatedCertifications: { info: { totalRows: 42 } },
    },
    searchCertificationsForCandidate: { info: { totalRows: 2034 } },
  };
}

function createChoiceHandler({
  typology,
  hasFormacodesAndDegrees,
}: {
  typology: Typology;
  hasFormacodesAndDegrees: boolean;
}) {
  return fvae.query(
    "getOrganismForPerimetreAccompagnementChoice",
    graphQLResolver(choiceQueryData({ typology, hasFormacodesAndDegrees })),
  );
}

function selectAllCertificationsHandlers() {
  return [
    ...handlersFor({ flagEnabled: true }),
    fvae.mutation(
      "selectAllFormacodesAndDegreesForOrganismForPerimetreAccompagnementChoice",
      ({ variables }) =>
        variables.organismId === ORGANISM_ID
          ? HttpResponse.json({
              data: {
                organism_selectAllFormacodesAndDegreesForOrganism: {
                  id: ORGANISM_ID,
                },
              },
            })
          : HttpResponse.json({
              errors: [{ message: "unexpected organismId" }],
            }),
    ),
  ];
}

function resetPerimetreHandlers() {
  let hasBeenReset = false;
  // Listed before handlersFor: msw uses the first matching handler.
  return [
    fvae.query("getOrganismForPerimetreAccompagnementChoice", () =>
      HttpResponse.json({
        data: choiceQueryData({
          typology: "expertBranche",
          hasFormacodesAndDegrees: !hasBeenReset,
        }),
      }),
    ),
    fvae.mutation(
      "updateFormacodesAndDegreesForOrganismForPerimetreAccompagnementChoice",
      ({ variables }) => {
        if (
          variables.organismId !== ORGANISM_ID ||
          variables.formacodesAndDegrees.length !== 0
        ) {
          return HttpResponse.json({
            errors: [{ message: "unexpected variables" }],
          });
        }
        hasBeenReset = true;
        return HttpResponse.json({
          data: {
            organism_updateFormacodesAndDegreesForOrganism: {
              id: ORGANISM_ID,
            },
          },
        });
      },
    ),
    ...handlersFor({ flagEnabled: true }),
  ];
}

async function openResetPerimetreModal(page: Page) {
  await page
    .getByTestId("reset-perimetre-block")
    .getByRole("button", { name: "Réinitialiser le référencement" })
    .click();
  const modal = page.getByRole("dialog", {
    name: "Réinitialiser le référencement de cet organisme",
  });
  await expect(modal).toBeVisible();
  return modal;
}

async function openSelectAllCertificationsModal(page: Page) {
  await page
    .getByRole("button", {
      name: /Se positionner sur la totalité du périmètre/,
    })
    .click();
  const modal = page.getByRole("dialog", {
    name: "Se positionner sur la totalité du périmètre d’accompagnement",
  });
  await expect(modal).toBeVisible();
  return modal;
}

function handlersFor({
  flagEnabled,
  typology = "expertBranche",
  hasFormacodesAndDegrees = false,
}: {
  flagEnabled: boolean;
  typology?: Typology;
  hasFormacodesAndDegrees?: boolean;
}) {
  const { aapCommonHandlers } = getAAPCommonHandlers({
    activeFeaturesForConnectedUser: flagEnabled ? [FEATURE_FLAG] : [],
  });
  return [
    ...aapCommonHandlers,
    ...organismPageHandlers,
    createChoiceHandler({ typology, hasFormacodesAndDegrees }),
  ];
}

async function clickPerimetreAccompagnementEditButton(page: Page) {
  await page
    .getByTestId("perimetre-accompagnement-card")
    .getByRole("button", { name: "Modifier" })
    .click();
}

for (const modalite of ["remote", "on-site"] as const) {
  const organismPageUrl = `${ORGANISM_BASE_PATH}/${modalite}/`;
  const v2PageUrl = `${ORGANISM_BASE_PATH}/${modalite}/perimetre-accompagnement-v2/`;

  test.describe(`${modalite} - with the feature flag enabled`, () => {
    test.use({
      mswHandlers: [handlersFor({ flagEnabled: true }), { scope: "test" }],
    });

    test("the edit button leads to the new perimetre d'accompagnement page", async ({
      page,
    }) => {
      await login({ role: "aap", page });
      await page.goto(organismPageUrl);
      await waitGraphQL(page, "activeFeaturesForConnectedUser");

      await clickPerimetreAccompagnementEditButton(page);

      await expect(page).toHaveURL(new RegExp(`${v2PageUrl.slice(0, -1)}/?$`));
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        "Périmètre d’accompagnement",
      );
    });

    test("displays both tiles, the branches and the resources", async ({
      page,
    }) => {
      await login({ role: "aap", page });
      await page.goto(v2PageUrl);
      await waitGraphQL(page, "getOrganismForPerimetreAccompagnementChoice");

      await expect(
        page.getByRole("button", {
          name: /Se positionner sur la totalité du périmètre/,
        }),
      ).toBeVisible();
      await expect(
        page.getByRole("link", {
          name: /Paramètrer un positionnement affiné/,
        }),
      ).toBeVisible();

      const branches = page.getByTestId("branches-block");
      await expect(branches.getByText("Sport")).toBeVisible();
      await expect(branches.getByText("Métallurgie")).toBeVisible();

      const ressources = page.getByTestId("ressources-block");
      await expect(
        ressources.getByRole("link", {
          name: /Comprendre le Formacode sur France VAE/,
        }),
      ).toBeVisible();
      await expect(
        ressources.getByRole("link", {
          name: /Consulter la nomenclature du Formacode/,
        }),
      ).toBeVisible();
      await expect(
        ressources.getByRole("link", { name: /Guide pas à pas/ }),
      ).toBeVisible();

      await expect(page.getByRole("link", { name: "Retour" })).toBeVisible();
    });
  });

  test.describe(`${modalite} - refining the perimetre d'accompagnement`, () => {
    test.use({
      mswHandlers: [handlersFor({ flagEnabled: true }), { scope: "test" }],
    });

    test("the refine tile leads to the perimetre d'accompagnement selection page", async ({
      page,
    }) => {
      await login({ role: "aap", page });
      await page.goto(v2PageUrl);
      await waitGraphQL(page, "getOrganismForPerimetreAccompagnementChoice");

      await page
        .getByRole("link", { name: /Paramètrer un positionnement affiné/ })
        .click();

      await expect(page).toHaveURL(
        new RegExp(`${v2PageUrl}selection-perimetre-accompagnement/?$`),
      );
    });
  });

  test.describe(`${modalite} - with an organism that does not manage branches`, () => {
    test.use({
      mswHandlers: [
        handlersFor({ flagEnabled: true, typology: "expertFiliere" }),
        { scope: "test" },
      ],
    });

    test("hides the branches block", async ({ page }) => {
      await login({ role: "aap", page });
      await page.goto(v2PageUrl);
      await waitGraphQL(page, "getOrganismForPerimetreAccompagnementChoice");

      await expect(page.getByTestId("ressources-block")).toBeVisible();
      await expect(page.getByTestId("branches-block")).toHaveCount(0);
    });
  });

  test.describe(`${modalite} - with an organism already positioned on formacodes and degrees`, () => {
    test.use({
      mswHandlers: [
        handlersFor({ flagEnabled: true, hasFormacodesAndDegrees: true }),
        { scope: "test" },
      ],
    });

    test("displays the certifications coverage instead of the tiles", async ({
      page,
    }) => {
      await login({ role: "aap", page });
      await page.goto(v2PageUrl);
      await waitGraphQL(page, "getOrganismForPerimetreAccompagnementChoice");

      await expect(
        page.getByTestId("certifications-coverage-block"),
      ).toContainText(
        "Cet organisme couvre 42 certifications sur les 2034 référencées par France VAE.",
      );
      await expect(
        page.getByRole("button", {
          name: /Se positionner sur la totalité du périmètre/,
        }),
      ).toHaveCount(0);
      await expect(
        page.getByRole("link", {
          name: /Paramètrer un positionnement affiné/,
        }),
      ).toHaveCount(0);
      await expect(page.getByTestId("branches-block")).toBeVisible();
    });

    test("the refine button leads to the perimetre d'accompagnement selection page", async ({
      page,
    }) => {
      await login({ role: "aap", page });
      await page.goto(v2PageUrl);
      await waitGraphQL(page, "getOrganismForPerimetreAccompagnementChoice");

      await page
        .getByTestId("certifications-coverage-block")
        .getByRole("link", { name: "Affiner le référencement" })
        .click();

      await expect(page).toHaveURL(
        new RegExp(`${v2PageUrl}selection-perimetre-accompagnement/?$`),
      );
    });
  });

  test.describe(`${modalite} - positioning the organism on all certifications`, () => {
    test.use({
      mswHandlers: [selectAllCertificationsHandlers(), { scope: "test" }],
    });

    test("the first tile opens a modal showing the France VAE certifications count", async ({
      page,
    }) => {
      await login({ role: "aap", page });
      await page.goto(v2PageUrl);
      await waitGraphQL(page, "getOrganismForPerimetreAccompagnementChoice");

      const modal = await openSelectAllCertificationsModal(page);

      await expect(modal).toContainText(
        "France VAE compte 2034 certifications",
      );
      await expect(
        modal.getByRole("button", { name: "Annuler" }),
      ).toBeVisible();
      await expect(
        modal.getByRole("button", { name: "Confirmer" }),
      ).toBeVisible();
    });

    test("cancelling closes the modal and keeps the tiles", async ({
      page,
    }) => {
      await login({ role: "aap", page });
      await page.goto(v2PageUrl);
      await waitGraphQL(page, "getOrganismForPerimetreAccompagnementChoice");

      const modal = await openSelectAllCertificationsModal(page);
      await modal.getByRole("button", { name: "Annuler" }).click();

      await expect(modal).toBeHidden();
      await expect(
        page.getByRole("button", {
          name: /Se positionner sur la totalité du périmètre/,
        }),
      ).toBeVisible();
    });

    test("confirming positions the organism on all certifications and redirects to the perimetre d'accompagnement selection page", async ({
      page,
    }) => {
      await login({ role: "aap", page });
      await page.goto(v2PageUrl);
      await waitGraphQL(page, "getOrganismForPerimetreAccompagnementChoice");

      const modal = await openSelectAllCertificationsModal(page);
      const mutation = waitGraphQL(
        page,
        "selectAllFormacodesAndDegreesForOrganismForPerimetreAccompagnementChoice",
      );
      await modal.getByRole("button", { name: "Confirmer" }).click();
      await mutation;

      await expect(page).toHaveURL(
        new RegExp(`${v2PageUrl}selection-perimetre-accompagnement/?$`),
      );
    });
  });

  test.describe(`${modalite} - resetting the perimetre d'accompagnement`, () => {
    test("displays the reset section below the certifications coverage", async ({
      page,
      msw,
    }) => {
      msw.use(...resetPerimetreHandlers());
      await login({ role: "aap", page });
      await page.goto(v2PageUrl);
      await waitGraphQL(page, "getOrganismForPerimetreAccompagnementChoice");

      const resetBlock = page.getByTestId("reset-perimetre-block");
      await expect(resetBlock).toContainText(
        "Vous souhaitez reprendre ce référencement depuis le début ?",
      );
      await expect(resetBlock).toContainText(
        "Attention : les choix effectués précédemment seront définitivement perdus.",
      );
      await expect(
        resetBlock.getByRole("button", {
          name: "Réinitialiser le référencement",
        }),
      ).toBeVisible();
    });

    test("the reset button opens a modal naming the organism and cancelling keeps the coverage", async ({
      page,
      msw,
    }) => {
      msw.use(...resetPerimetreHandlers());
      await login({ role: "aap", page });
      await page.goto(v2PageUrl);
      await waitGraphQL(page, "getOrganismForPerimetreAccompagnementChoice");

      const modal = await openResetPerimetreModal(page);
      await expect(modal).toContainText(organismFields.label);

      await modal.getByRole("button", { name: "Annuler" }).click();

      await expect(modal).toBeHidden();
      await expect(
        page.getByTestId("certifications-coverage-block"),
      ).toBeVisible();
    });

    test("confirming resets the formacodes and degrees and displays the tiles again", async ({
      page,
      msw,
    }) => {
      msw.use(...resetPerimetreHandlers());
      await login({ role: "aap", page });
      await page.goto(v2PageUrl);
      await waitGraphQL(page, "getOrganismForPerimetreAccompagnementChoice");

      const modal = await openResetPerimetreModal(page);
      const mutation = waitGraphQL(
        page,
        "updateFormacodesAndDegreesForOrganismForPerimetreAccompagnementChoice",
      );
      await modal.getByRole("button", { name: "Confirmer" }).click();
      await mutation;

      await expect(modal).toBeHidden();
      await expect(
        page.getByRole("button", {
          name: /Se positionner sur la totalité du périmètre/,
        }),
      ).toBeVisible();
      await expect(
        page.getByRole("link", { name: /Paramètrer un positionnement affiné/ }),
      ).toBeVisible();
      await expect(
        page.getByTestId("certifications-coverage-block"),
      ).toHaveCount(0);
      await expect(page.getByTestId("reset-perimetre-block")).toHaveCount(0);
    });
  });

  test.describe(`${modalite} - with the feature flag disabled`, () => {
    test.use({
      mswHandlers: [handlersFor({ flagEnabled: false }), { scope: "test" }],
    });

    test("the edit button leads to the legacy perimetre d'accompagnement page", async ({
      page,
    }) => {
      await login({ role: "aap", page });
      await page.goto(organismPageUrl);
      await waitGraphQL(page, "activeFeaturesForConnectedUser");

      await clickPerimetreAccompagnementEditButton(page);

      await expect(page).toHaveURL(
        new RegExp(`${organismPageUrl}perimetre-accompagnement/?$`),
      );
    });
  });
}
