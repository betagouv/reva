import {
  expect,
  graphql,
  test,
} from "next/experimental/testmode/playwright/msw";

import { login } from "../../../../shared/helpers/auth/login";
import { getAAPCommonHandlers } from "../../../../shared/helpers/common-handlers/aap/getAapCommon.handlers";
import { graphQLResolver } from "../../../../shared/helpers/network/msw";

const fvae = graphql.link("https://reva-api/api/graphql");

const ORGANISM_ID = "b162e2fc-f640-4802-8808-45b99689b671";
const MAISON_MERE_ID = "733540e0-1bb1-4b8d-a66d-97fc992ff522";
const ORGANISM_BASE_PATH = `/admin2/agencies-settings-v3/${MAISON_MERE_ID}/organisms/${ORGANISM_ID}`;
const PAGE_TITLE = "Périmètre d’accompagnement via le Formacode";
const CARD_BOTTOM_PADDING = 32;

const organism = {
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

const { aapCommonHandlers } = getAAPCommonHandlers({
  activeFeaturesForConnectedUser: ["AAP_PERIMETRE_ACCOMPAGNEMENT_V2"],
});

const handlers = [
  ...aapCommonHandlers,
  fvae.query(
    "getOrganismForOrganismRemotePage",
    graphQLResolver({
      organism_getOrganism: {
        ...organism,
        remoteZones: ["FRANCE_METROPOLITAINE"],
        modaliteAccompagnementRenseigneeEtValide: true,
      },
    }),
  ),
  fvae.query(
    "getOrganismForOrganismOnSitePage",
    graphQLResolver({
      organism_getOrganism: {
        ...organism,
        adresseNumeroEtNomDeRue: "4 Rue de la Tour du Pin",
        conformeNormesAccessibilite: "CONFORME",
        adresseInformationsComplementaires: "",
        adresseCodePostal: "33000",
        adresseVille: "Bordeaux",
        hasCandidacies: false,
      },
    }),
  ),
];

for (const { modalite, organismBreadcrumbLabel } of [
  { modalite: "remote", organismBreadcrumbLabel: "Accompagnement à distance" },
  { modalite: "on-site", organismBreadcrumbLabel: organism.nomPublic },
]) {
  const organismPageUrl = `${ORGANISM_BASE_PATH}/${modalite}/`;
  const perimetrePageUrl = `${organismPageUrl}perimetre-accompagnement-v2/`;
  const selectionPageUrl = `${perimetrePageUrl}selection-perimetre-accompagnement/`;

  test.describe(`${modalite} - perimetre d'accompagnement selection page`, () => {
    test.use({ mswHandlers: [handlers, { scope: "test" }] });

    test.beforeEach(async ({ page }) => {
      await login({ role: "aap", page });
      await page.goto(selectionPageUrl);
    });

    test("displays the title and the breadcrumb", async ({ page }) => {
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        PAGE_TITLE,
      );

      const breadcrumb = page.locator(".fr-breadcrumb");
      await expect(
        breadcrumb.getByRole("link", { name: "Paramètres" }),
      ).toBeVisible();
      await expect(
        breadcrumb.getByRole("link", { name: organismBreadcrumbLabel }),
      ).toBeVisible();
      await expect(breadcrumb.getByText(PAGE_TITLE)).toBeVisible();
    });

    test("displays the resources", async ({ page }) => {
      const ressources = page.getByTestId("resources-block");

      await expect(
        ressources.getByRole("link", {
          name: "Comprendre le Formacode sur France VAE",
        }),
      ).toBeVisible();
      await expect(
        ressources.getByRole("link", {
          name: "Consulter la nomenclature du Formacode",
        }),
      ).toBeVisible();
      await expect(
        ressources.getByRole("link", { name: "Guide pas à pas" }),
      ).toBeVisible();
    });

    test("the organism breadcrumb link leads to the organism page", async ({
      page,
    }) => {
      await page
        .locator(".fr-breadcrumb")
        .getByRole("link", { name: organismBreadcrumbLabel })
        .click();

      await expect(page).toHaveURL(new RegExp(`${organismPageUrl}?$`));
    });

    test("the back button leads to the perimetre d'accompagnement page", async ({
      page,
    }) => {
      await page.getByRole("link", { name: "Retour" }).click();

      await expect(page).toHaveURL(new RegExp(`${perimetrePageUrl}?$`));
    });

    test("the back button sits at the bottom of the page", async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 1400 });

      const backButton = page.getByRole("link", { name: "Retour" });
      await expect(backButton).toBeVisible();

      await expect
        .poll(async () => {
          const button = await backButton.boundingBox();
          const card = await page
            .locator("#content > .fr-container > div")
            .boundingBox();
          if (!button || !card) {
            return Infinity;
          }
          return card.y + card.height - (button.y + button.height);
        })
        .toBeLessThanOrEqual(CARD_BOTTOM_PADDING + 8);
    });
  });
}
