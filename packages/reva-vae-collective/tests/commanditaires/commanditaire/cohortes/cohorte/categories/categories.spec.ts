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

type Categorie = { id: string; nom: string; candidacyCount: number };

const categorieA = {
  id: "c2f8a8f4-1d2e-4b5a-9c3d-7e6f5a4b3c2d",
  nom: "Filiale A",
  candidacyCount: 2,
};
const categorieB = {
  id: "d3a9b9a5-2e3f-4c6b-8d4e-8f7a6b5c4d3e",
  nom: "Filiale B",
  candidacyCount: 0,
};

// Stateful handlers, so that the page reflects the mutations when it is revalidated.
// They must be created in a fixture function to get a fresh state for each test.
const statefulCategoriesHandlers = (initialCategories: Categorie[]) => {
  let categories = initialCategories;
  return [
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
    ),
    fvae.mutation("createCategorieCohorteVaeCollective", ({ variables }) => {
      const categorie = {
        id: `new-categorie-${categories.length}`,
        nom: variables.nomCategorie,
        candidacyCount: 0,
      };
      categories = [...categories, categorie];
      return HttpResponse.json({
        data: {
          vaeCollective_createCategorieCohorteVaeCollective: {
            id: categorie.id,
          },
        },
      });
    }),
    fvae.mutation("deleteCategorieCohorteVaeCollective", ({ variables }) => {
      categories = categories.filter(
        (c) => c.id !== variables.categorieCohorteVaeCollectiveId,
      );
      return HttpResponse.json({
        data: { vaeCollective_deleteCategorieCohorteVaeCollective: null },
      });
    }),
  ];
};

const mockGetCohorteByIdForCategoriesPage = (categories: Categorie[] = []) =>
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
        [mockGetCohorteByIdForCategoriesPage([categorieA, categorieB])],
        { scope: "test" },
      ],
    });

    test("it should list the categories and not display the no categories message", async ({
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
        page.getByTestId("categories-list").getByRole("listitem"),
      ).toHaveText(["Filiale A", "Filiale B"]);
      await expect(page.getByTestId("no-categories-message")).toHaveCount(0);
    });
  });

  test.describe("when adding a category", () => {
    test.use({
      mswHandlers: [
        async ({}, use) => use(statefulCategoriesHandlers([])),
        { scope: "test" },
      ],
    });

    test("it should add the category to the list and empty the input", async ({
      page,
    }) => {
      await login({ page, role: "gestionnaireVaeCollective" });
      await page.goto(pageUrl);

      const input = page.getByRole("textbox", { name: "Catégorie" });
      await input.fill("Filiale C");
      await page.getByRole("button", { name: "Ajouter" }).click();

      await expect(
        page.getByTestId("categories-list").getByRole("listitem"),
      ).toHaveText(["Filiale C"]);
      await expect(input).toHaveValue("");
      await expect(page.getByTestId("no-categories-message")).toHaveCount(0);
    });

    test("it should display an error when the name is blank", async ({
      page,
    }) => {
      await login({ page, role: "gestionnaireVaeCollective" });
      await page.goto(pageUrl);

      await page.getByRole("textbox", { name: "Catégorie" }).fill("   ");
      await page.getByRole("button", { name: "Ajouter" }).click();

      await expect(page.getByTestId("categorie-name-input")).toContainText(
        "Merci de remplir ce champ",
      );
      await expect(page.getByTestId("no-categories-message")).toBeVisible();
    });
  });

  test.describe("when deleting a category", () => {
    test.use({
      mswHandlers: [
        async ({}, use) =>
          use(statefulCategoriesHandlers([categorieA, categorieB])),
        { scope: "test" },
      ],
    });

    test("it should delete a category without candidacies without displaying the modal", async ({
      page,
    }) => {
      await login({ page, role: "gestionnaireVaeCollective" });
      await page.goto(pageUrl);

      await page.getByRole("button", { name: "Supprimer Filiale B" }).click();

      await expect(
        page.getByTestId("categories-list").getByRole("listitem"),
      ).toHaveText(["Filiale A"]);
      await expect(
        page.getByRole("heading", { name: "Supprimer “Filiale B”" }),
      ).toBeHidden();
    });

    test("it should delete a category with candidacies once confirmed in the modal", async ({
      page,
    }) => {
      await login({ page, role: "gestionnaireVaeCollective" });
      await page.goto(pageUrl);

      await page.getByRole("button", { name: "Supprimer Filiale A" }).click();
      await expect(
        page.getByRole("heading", { name: "Supprimer “Filiale A”" }),
      ).toBeVisible();
      await page
        .getByRole("button", { name: "Supprimer", exact: true })
        .click();

      await expect(
        page.getByTestId("categories-list").getByRole("listitem"),
      ).toHaveText(["Filiale B"]);
    });

    test("it should keep the category when cancelling", async ({ page }) => {
      await login({ page, role: "gestionnaireVaeCollective" });
      await page.goto(pageUrl);

      await page.getByRole("button", { name: "Supprimer Filiale A" }).click();
      await page.getByRole("button", { name: "Annuler" }).click();

      await expect(
        page.getByRole("heading", { name: "Supprimer “Filiale A”" }),
      ).toBeHidden();
      await expect(
        page.getByTestId("categories-list").getByRole("listitem"),
      ).toHaveText(["Filiale A", "Filiale B"]);
    });
  });

  test.describe("when deleting the last category", () => {
    test.use({
      mswHandlers: [
        async ({}, use) => use(statefulCategoriesHandlers([categorieA])),
        { scope: "test" },
      ],
    });

    test("it should display the no categories message and let me add a category again", async ({
      page,
    }) => {
      await login({ page, role: "gestionnaireVaeCollective" });
      await page.goto(pageUrl);

      await page.getByRole("button", { name: "Supprimer Filiale A" }).click();
      await page
        .getByRole("button", { name: "Supprimer", exact: true })
        .click();
      await expect(page.getByTestId("no-categories-message")).toBeVisible();

      await page.getByRole("textbox", { name: "Catégorie" }).fill("Filiale C");
      await page.getByRole("button", { name: "Ajouter" }).click();
      await expect(
        page.getByTestId("categories-list").getByRole("listitem"),
      ).toHaveText(["Filiale C"]);
    });
  });
});
