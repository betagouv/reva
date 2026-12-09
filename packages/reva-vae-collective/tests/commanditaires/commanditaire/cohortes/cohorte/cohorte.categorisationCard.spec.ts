import {
  expect,
  graphql,
  HttpResponse,
  test,
} from "next/experimental/testmode/playwright/msw";

import { login } from "../../../../shared/utils/auth/login";
import { mockQueryActiveFeatures } from "../../../../shared/utils/mockActiveFeatures";
import { mockQueryGetUserPermissions } from "../../../../shared/utils/mockGetUserPermissions";
const fvae = graphql.link("https://reva-api/api/graphql");

const COHORTE_PAGE_URL =
  "/vae-collective/commanditaires/115c2693-b625-491b-8b91-c7b3875d86a0/cohortes/0eda2cbf-78ae-47af-9f28-34d05f972712";

const mockGetCohorteByIdForCohortePage = (
  status: "BROUILLON" | "PUBLIE" = "BROUILLON",
) =>
  fvae.query("getCohorteByIdForCohortePage", () => {
    return HttpResponse.json({
      data: {
        vaeCollective_getCohorteVaeCollectiveById: {
          id: "0eda2cbf-78ae-47af-9f28-34d05f972712",
          nom: "macohorte",
          status,
          certificationCohorteVaeCollectives: [],
        },
      },
    });
  });

test.describe("categorisation card", () => {
  test.describe("when the VAE_COLLECTIVE_CATEGORISATION feature is active", () => {
    test.describe("when the user has the MODIFIER_CATEGORIES_COHORTE permission and the cohorte is a draft", () => {
      test.use({
        mswHandlers: [
          [
            mockGetCohorteByIdForCohortePage("BROUILLON"),
            mockQueryActiveFeatures(["VAE_COLLECTIVE_CATEGORISATION"]),
            mockQueryGetUserPermissions(["MODIFIER_CATEGORIES_COHORTE"]),
          ],
          { scope: "test" },
        ],
      });

      test("the card should be displayed with its description and a Créer link to the categorisation page", async ({
        page,
      }) => {
        await login({ page, role: "gestionnaireVaeCollective" });
        await page.goto(COHORTE_PAGE_URL);

        const card = page.getByTestId("categorisation-card");
        await expect(card).toBeVisible();
        await expect(card).toContainText(
          "Système de catégorisation (optionnel)",
        );
        await expect(card).toContainText(
          "Votre cohorte comprend plusieurs sous-groupes",
        );
        await expect(card.getByRole("link", { name: "Créer" })).toHaveAttribute(
          "href",
          `${COHORTE_PAGE_URL}/systeme-categorisation`,
        );
        await expect(card.getByRole("link", { name: "Modifier" })).toHaveCount(
          0,
        );
      });
    });

    test.describe("when the user has the MODIFIER_CATEGORIES_COHORTE permission and the cohorte is published", () => {
      test.use({
        mswHandlers: [
          [
            mockGetCohorteByIdForCohortePage("PUBLIE"),
            mockQueryActiveFeatures(["VAE_COLLECTIVE_CATEGORISATION"]),
            mockQueryGetUserPermissions(["MODIFIER_CATEGORIES_COHORTE"]),
          ],
          { scope: "test" },
        ],
      });

      test("the card should still be displayed", async ({ page }) => {
        await login({ page, role: "gestionnaireVaeCollective" });
        await page.goto(COHORTE_PAGE_URL);

        await expect(page.getByTestId("categorisation-card")).toBeVisible();
      });
    });

    test.describe("when the user is an admin", () => {
      test.use({
        mswHandlers: [
          [
            mockGetCohorteByIdForCohortePage(),
            mockQueryActiveFeatures(["VAE_COLLECTIVE_CATEGORISATION"]),
            mockQueryGetUserPermissions(),
          ],
          { scope: "test" },
        ],
      });

      test("the card should be displayed", async ({ page }) => {
        await login({ page, role: "admin" });
        await page.goto(COHORTE_PAGE_URL);

        await expect(page.getByTestId("categorisation-card")).toBeVisible();
      });
    });

    test.describe("when the user lacks the MODIFIER_CATEGORIES_COHORTE permission", () => {
      test.use({
        mswHandlers: [
          [
            mockGetCohorteByIdForCohortePage(),
            mockQueryActiveFeatures(["VAE_COLLECTIVE_CATEGORISATION"]),
            mockQueryGetUserPermissions(["MODIFIER_COHORTE"]),
          ],
          { scope: "test" },
        ],
      });

      test("the card should not be displayed", async ({ page }) => {
        await login({ page, role: "gestionnaireVaeCollective" });
        await page.goto(COHORTE_PAGE_URL);

        await expect(page.getByTestId("certifications-card")).toBeVisible();
        await expect(page.getByTestId("categorisation-card")).toHaveCount(0);
      });
    });
  });

  test.describe("when the VAE_COLLECTIVE_CATEGORISATION feature is inactive", () => {
    test.use({
      mswHandlers: [
        [
          mockGetCohorteByIdForCohortePage(),
          mockQueryActiveFeatures(),
          mockQueryGetUserPermissions(["MODIFIER_CATEGORIES_COHORTE"]),
        ],
        { scope: "test" },
      ],
    });

    test("the card should not be displayed", async ({ page }) => {
      await login({ page, role: "gestionnaireVaeCollective" });
      await page.goto(COHORTE_PAGE_URL);

      await expect(page.getByTestId("certifications-card")).toBeVisible();
      await expect(page.getByTestId("categorisation-card")).toHaveCount(0);
    });
  });
});
