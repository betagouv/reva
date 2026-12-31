import {
  expect,
  graphql,
  HttpResponse,
  test,
} from "next/experimental/testmode/playwright/msw";

import { login } from "../../../../shared/helpers/auth/login";
import { getAAPCommonHandlers } from "../../../../shared/helpers/common-handlers/aap/getAapCommon.handlers";
import { graphQLResolver } from "../../../../shared/helpers/network/msw";
import { waitGraphQL } from "../../../../shared/helpers/network/requests";

import type { Locator, Page } from "@playwright/test";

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

const formacodes = [
  {
    id: "main",
    type: "MAIN_DOMAIN",
    code: "4",
    label: "Services",
    parentCode: null,
  },
  {
    id: "communication",
    type: "DOMAIN",
    code: "463",
    label: "Communication",
    parentCode: "4",
  },
  {
    id: "computing",
    type: "DOMAIN",
    code: "326",
    label: "Informatique",
    parentCode: "4",
  },
  {
    id: "corporate",
    type: "SUB_DOMAIN",
    code: "46301",
    label: "Communication entreprise",
    parentCode: "463",
  },
  {
    id: "digital",
    type: "SUB_DOMAIN",
    code: "46329",
    label: "Communication numérique",
    parentCode: "463",
  },
  {
    id: "assembly",
    type: "SUB_DOMAIN",
    code: "30463",
    label: "Langage assembleur",
    parentCode: "326",
  },
];

const CORPORATE = "46301 Communication entreprise";
const DIGITAL = "46329 Communication numérique";
const SELECT_ALL = "Tout sélectionner";
const LEVELS = [3, 4, 5, 6, 7, 8];

const UPDATE_MUTATION =
  "updateFormacodesAndDegreesForOrganismForSelectionPerimetreAccompagnement";

const CERTIFICATIONS_QUERY = "getCertificationsForCertificationsTooltip";

const certifications = [
  {
    id: "certification-1",
    codeRncp: "11111",
    label: "Chargé de communication",
    formacodeId: "corporate",
    level: 6,
  },
  {
    id: "certification-2",
    codeRncp: "22222",
    label: "Community manager",
    formacodeId: "digital",
    level: 6,
  },
  {
    id: "certification-3",
    codeRncp: "33333",
    label: "Assistant de communication",
    formacodeId: "corporate",
    level: 5,
  },
];

type FormacodeAndDegree = { formacodeId: string; degreeId: string };

const HIDDEN_PAIR = { formacodeId: "not-displayed", degreeId: "degree-3" };
const SAVED_PAIR = { formacodeId: "digital", degreeId: "degree-5" };

let savedPairs: FormacodeAndDegree[] = [];

const { aapCommonHandlers } = getAAPCommonHandlers({
  activeFeaturesForConnectedUser: ["AAP_PERIMETRE_ACCOMPAGNEMENT_V2"],
});

const handlers = [
  ...aapCommonHandlers,
  fvae.query(
    "getOrganismAndReferentialForSelectionPerimetreAccompagnement",
    (info) =>
      graphQLResolver({
        organism_getOrganism: {
          id: ORGANISM_ID,
          formacodesAndDegrees: {
            rows: savedPairs.map(({ formacodeId, degreeId }) => ({
              formacode: { id: formacodeId },
              degree: { id: degreeId },
            })),
          },
        },
        getDegrees: [8, 7, 6, 5, 4, 3, 2, 1].map((level) => ({
          id: `degree-${level}`,
          level,
        })),
        getFormacodes: formacodes,
      })(info),
  ),
  fvae.query(CERTIFICATIONS_QUERY, (info) => {
    const { domaines, levels } = info.variables.filters;
    return graphQLResolver({
      getCertifications: certifications
        .filter(
          ({ formacodeId, level }) =>
            domaines.includes(formacodeId) && levels.includes(level),
        )
        .map(({ id, codeRncp, label }) => ({ id, codeRncp, label })),
    })(info);
  }),
  fvae.mutation(UPDATE_MUTATION, (info) => {
    savedPairs = info.variables.formacodesAndDegrees;
    return graphQLResolver({
      organism_updateFormacodesAndDegreesForOrganism: { id: ORGANISM_ID },
    })(info);
  }),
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

const openDomain = async (page: Page, label: string) => {
  const mainDomain = page.getByRole("button", { name: "Services" });
  if ((await mainDomain.getAttribute("aria-expanded")) !== "true") {
    await mainDomain.click();
  }
  await page.getByRole("button", { name: label }).click();
  return page.getByRole("table").filter({ visible: true }).last();
};

const checkbox = (table: Locator, name: string) =>
  table.getByRole("checkbox", { name, exact: true });

// DSFR draws the box on the label, which covers the native input
const toggle = (table: Locator, name: string) =>
  checkbox(table, name).locator("xpath=following-sibling::label").click();

const hoverCheckbox = (table: Locator, name: string) =>
  checkbox(table, name).locator("xpath=following-sibling::label").hover();

const expectPartial = (table: Locator, name: string) =>
  expect(checkbox(table, name)).toBeChecked({ indeterminate: true });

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
      savedPairs = [];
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

    test("the perimetre d'accompagnement breadcrumb link leads to the perimetre d'accompagnement page", async ({
      page,
    }) => {
      await page
        .locator(".fr-breadcrumb")
        .getByRole("link", { name: "Périmètre d’accompagnement", exact: true })
        .click();

      await expect(page).toHaveURL(new RegExp(`${perimetrePageUrl}?$`));
    });

    test("the back button leads to the perimetre d'accompagnement page", async ({
      page,
    }) => {
      await page.getByTestId("back-button").click();

      await expect(page).toHaveURL(new RegExp(`${perimetrePageUrl}?$`));
    });

    test("the back button sits at the bottom of the page", async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 1400 });

      const backButton = page.getByTestId("back-button");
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

    test.describe("formacodes and degrees table", () => {
      test("displays the sub-domains of the domain with levels 3 to 8", async ({
        page,
      }) => {
        const table = await openDomain(page, "463 Communication");

        await expect(table.getByRole("row")).toHaveCount(3);
        await expect(checkbox(table, DIGITAL)).toBeVisible();
        await expect(
          table.getByRole("row").nth(1).getByRole("cell"),
        ).toHaveText([CORPORATE, ...LEVELS.map(String)]);
      });

      test("selecting one level makes its row, column and table partially selected", async ({
        page,
      }) => {
        const table = await openDomain(page, "463 Communication");
        await toggle(table, `${CORPORATE}, niveau 3`);

        await expect(checkbox(table, `${CORPORATE}, niveau 3`)).toBeChecked();
        await expectPartial(table, CORPORATE);
        await expectPartial(table, `${SELECT_ALL}, niveau 3`);
        await expectPartial(table, SELECT_ALL);
        await expect(checkbox(table, DIGITAL)).not.toBeChecked();
      });

      test("the row checkbox selects then clears every level of the row", async ({
        page,
      }) => {
        const table = await openDomain(page, "463 Communication");

        await toggle(table, CORPORATE);
        for (const level of LEVELS) {
          await expect(
            checkbox(table, `${CORPORATE}, niveau ${level}`),
          ).toBeChecked();
          await expect(
            checkbox(table, `${DIGITAL}, niveau ${level}`),
          ).not.toBeChecked();
        }

        await toggle(table, CORPORATE);
        await expect(
          table.getByRole("checkbox", { checked: true }),
        ).toHaveCount(0);
      });

      test("the column checkbox selects the level on every row", async ({
        page,
      }) => {
        const table = await openDomain(page, "463 Communication");
        await toggle(table, `${SELECT_ALL}, niveau 4`);

        await expect(checkbox(table, `${CORPORATE}, niveau 4`)).toBeChecked();
        await expect(checkbox(table, `${DIGITAL}, niveau 4`)).toBeChecked();
        await expect(
          checkbox(table, `${CORPORATE}, niveau 3`),
        ).not.toBeChecked();
        await expectPartial(table, CORPORATE);
      });

      test("the select all checkbox only affects its own table", async ({
        page,
      }) => {
        const table = await openDomain(page, "463 Communication");
        await toggle(table, SELECT_ALL);
        await expect(
          table.getByRole("checkbox", { checked: true }),
        ).toHaveCount(21);

        const otherTable = await openDomain(page, "326 Informatique");
        await expect(
          checkbox(otherTable, "30463 Langage assembleur"),
        ).toBeVisible();
        await expect(
          otherTable.getByRole("checkbox", { checked: true }),
        ).toHaveCount(0);
      });

      test("selecting every level of a row one by one checks the row", async ({
        page,
      }) => {
        const table = await openDomain(page, "463 Communication");
        for (const level of LEVELS) {
          await toggle(table, `${CORPORATE}, niveau ${level}`);
        }

        await expect(checkbox(table, CORPORATE)).toBeChecked();
      });
    });

    test.describe("certifications tooltip", () => {
      const tooltip = (page: Page) =>
        page.getByTestId("certifications-tooltip");

      for (const { name, links } of [
        {
          name: `${CORPORATE}, niveau 6`,
          links: ["11111 - Chargé de communication"],
        },
        {
          name: CORPORATE,
          links: [
            "11111 - Chargé de communication",
            "33333 - Assistant de communication",
          ],
        },
        {
          name: `${SELECT_ALL}, niveau 6`,
          links: [
            "11111 - Chargé de communication",
            "22222 - Community manager",
          ],
        },
        {
          name: SELECT_ALL,
          links: certifications.map(
            ({ codeRncp, label }) => `${codeRncp} - ${label}`,
          ),
        },
      ]) {
        test(`hovering "${name}" lists the certifications it would add`, async ({
          page,
        }) => {
          const table = await openDomain(page, "463 Communication");
          await hoverCheckbox(table, name);

          await expect(tooltip(page)).toContainText(
            "Certifications concernées par ce choix :",
          );
          await expect(tooltip(page).getByRole("link")).toHaveText(links);
        });
      }

      test("only asks for the displayed levels", async ({ page }) => {
        const table = await openDomain(page, "463 Communication");

        const query = waitGraphQL(page, CERTIFICATIONS_QUERY);
        await hoverCheckbox(table, CORPORATE);
        const { variables } = (await query).request().postDataJSON();

        expect(variables).toEqual({
          filters: { domaines: ["corporate"], levels: LEVELS },
        });
      });

      test("says when no certification matches", async ({ page }) => {
        const table = await openDomain(page, "463 Communication");
        await hoverCheckbox(table, `${CORPORATE}, niveau 3`);

        await expect(tooltip(page)).toHaveText(
          "Aucune certification concernée par ce choix",
        );
      });

      test("stays open while hovered, then closes", async ({ page }) => {
        const table = await openDomain(page, "463 Communication");
        await hoverCheckbox(table, `${CORPORATE}, niveau 6`);

        const link = tooltip(page).getByRole("link");
        await expect(link).toHaveAttribute(
          "href",
          /\/certification-details\/certification-1\/?$/,
        );
        await link.hover();
        await expect(link).toBeVisible();

        await page.getByRole("heading", { level: 1 }).hover();
        await expect(tooltip(page)).toHaveCount(0);
      });
    });

    test.describe("saving the selection", () => {
      const submitButton = (page: Page) =>
        page.getByRole("button", { name: "Enregistrer le formulaire" });

      test.beforeEach(async ({ page }) => {
        savedPairs = [SAVED_PAIR, HIDDEN_PAIR];
        await page.reload();
      });

      test("displays the saved selection", async ({ page }) => {
        const table = await openDomain(page, "463 Communication");

        await expect(checkbox(table, `${DIGITAL}, niveau 5`)).toBeChecked();
        await expect(
          table.getByRole("checkbox", { checked: true }),
        ).toHaveCount(1);
        await expect(submitButton(page)).toBeDisabled();
      });

      test("only saves the displayed formacodes", async ({ page }) => {
        const table = await openDomain(page, "463 Communication");
        await toggle(table, `${CORPORATE}, niveau 3`);

        const mutation = waitGraphQL(page, UPDATE_MUTATION);
        await submitButton(page).click();
        const { variables } = (await mutation).request().postDataJSON();

        expect(variables).toEqual({
          organismId: ORGANISM_ID,
          formacodesAndDegrees: [
            { formacodeId: "corporate", degreeId: "degree-3" },
            SAVED_PAIR,
          ],
        });
      });

      test("saving leads to the perimetre d'accompagnement page", async ({
        page,
      }) => {
        const table = await openDomain(page, "463 Communication");
        await toggle(table, `${CORPORATE}, niveau 3`);
        await submitButton(page).click();

        await expect(page.getByTestId("toast-success")).toBeVisible();
        await expect(page).toHaveURL(new RegExp(`${perimetrePageUrl}?$`));
      });

      test("a failed save keeps the page and its changes", async ({
        page,
        msw,
      }) => {
        msw.use(
          fvae.mutation(UPDATE_MUTATION, () =>
            HttpResponse.json({ errors: [{ message: "Erreur" }] }),
          ),
        );
        const table = await openDomain(page, "463 Communication");
        await toggle(table, `${CORPORATE}, niveau 3`);
        await submitButton(page).click();

        await expect(page.getByTestId("toast-error")).toBeVisible();
        await expect(page).toHaveURL(new RegExp(`${selectionPageUrl}?$`));
        await expect(checkbox(table, `${CORPORATE}, niveau 3`)).toBeChecked();
        await expect(submitButton(page)).toBeEnabled();
      });

      test("unselecting the only change disables the submit button again", async ({
        page,
      }) => {
        const table = await openDomain(page, "463 Communication");

        await toggle(table, `${CORPORATE}, niveau 3`);
        await expect(submitButton(page)).toBeEnabled();
        await toggle(table, `${CORPORATE}, niveau 3`);
        await expect(submitButton(page)).toBeDisabled();
      });

      test("the back button asks for confirmation when there are unsaved changes", async ({
        page,
      }) => {
        const table = await openDomain(page, "463 Communication");
        await toggle(table, `${CORPORATE}, niveau 3`);
        await page.getByTestId("back-button").click();
        await page.getByTestId("leave-page-button").click();

        await expect(page).toHaveURL(new RegExp(`${perimetrePageUrl}?$`));
      });
    });
  });
}
