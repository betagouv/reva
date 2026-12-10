import {
  expect,
  graphql,
  HttpResponse,
  test,
} from "next/experimental/testmode/playwright/msw";

import { login } from "../../../../../shared/utils/auth/login";

const fvae = graphql.link("https://reva-api/api/graphql");

const commanditaireId = "115c2693-b625-491b-8b91-c7b3875d86a0";
const cohorteVaeCollectiveId = "0eda2cbf-78ae-47af-9f28-34d05f972712";
const cohortePageUrl = `/vae-collective/commanditaires/${commanditaireId}/cohortes/${cohorteVaeCollectiveId}`;
const pageUrl = `${cohortePageUrl}/categories`;

const mockGetCohorteByIdForCategoriesPage = (
  categories: { id: string }[] = [],
) =>
  fvae.query("getCohorteByIdForCategoriesPage", () =>
    HttpResponse.json({
      data: {
        vaeCollective_getCohorteVaeCollectiveById: {
          id: cohorteVaeCollectiveId,
          nom: "macohorte",
          categories,
        },
      },
    }),
  );

test.describe("systeme categorisation page", () => {
  test.describe("when the cohorte has no categories", () => {
    test.use({
      mswHandlers: [[mockGetCohorteByIdForCategoriesPage()], { scope: "test" }],
    });

    test("it should display the title, the description and the no categories message", async ({
      page,
    }) => {
      await login({ page, role: "gestionnaireVaeCollective" });
      await page.goto(pageUrl);

      await expect(
        page.getByRole("heading", {
          level: 1,
          name: "Système de catégorisation",
        }),
      ).toBeVisible();
      await expect(
        page.getByText("Votre cohorte comprend plusieurs sous-groupes"),
      ).toBeVisible();
      await expect(page.getByTestId("no-categories-message")).toHaveText(
        "Aucune catégorie ajoutée. Le système de catégorisation est désactivé, ajoutez au moins une catégorie pour l’activer.",
      );
    });

    test("it should display the cohorte name in the breadcrumb and a Retour link to the cohorte page", async ({
      page,
    }) => {
      await login({ page, role: "gestionnaireVaeCollective" });
      await page.goto(pageUrl);

      await expect(
        page.locator(".fr-breadcrumb").getByRole("link", { name: "macohorte" }),
      ).toHaveAttribute("href", cohortePageUrl);
      await expect(page.getByRole("link", { name: "Retour" })).toHaveAttribute(
        "href",
        cohortePageUrl,
      );
    });
  });

  test.describe("when the cohorte has categories", () => {
    test.use({
      mswHandlers: [
        [
          mockGetCohorteByIdForCategoriesPage([
            { id: "c2f8a8f4-1d2e-4b5a-9c3d-7e6f5a4b3c2d" },
          ]),
        ],
        { scope: "test" },
      ],
    });

    test("it should not display the no categories message", async ({
      page,
    }) => {
      await login({ page, role: "gestionnaireVaeCollective" });
      await page.goto(pageUrl);

      await expect(
        page.getByRole("heading", {
          level: 1,
          name: "Système de catégorisation",
        }),
      ).toBeVisible();
      await expect(page.getByTestId("no-categories-message")).toHaveCount(0);
    });
  });
});
