import { expect, test } from "next/experimental/testmode/playwright/msw";

import { login } from "@tests/helpers/auth/auth";
import {
  createCandidacyEntity,
  type CreateCandidacyEntityOptions,
} from "@tests/helpers/entities/create-candidacy.entity";
import { createCandidateEntity } from "@tests/helpers/entities/create-candidate.entity";
import { createCertificationEntity } from "@tests/helpers/entities/create-certification.entity";
import { createOrganismEntity } from "@tests/helpers/entities/create-organism.entity";
import { dashboardHandlers } from "@tests/helpers/handlers/dashboard.handler";

import type { MswFixture } from "next/experimental/testmode/playwright/msw";
import type { Page } from "playwright";

const ACCOMPAGNEMENT_V2 = "ACCOMPAGNEMENT_V2";

const candidate = createCandidateEntity();
const certification = createCertificationEntity({
  id: "cert-id",
  label: "Test Certification",
  codeRncp: "12345",
});
const organism = createOrganismEntity({
  id: "org-id",
  label: "Org Label",
  nomPublic: "Org Public",
  adresseNumeroEtNomDeRue: "1 rue Test",
  adresseCodePostal: "75000",
  adresseVille: "Paris",
});

const setupDashboard = async (
  page: Page,
  msw: MswFixture,
  candidacyOptions: CreateCandidacyEntityOptions = {},
  activeFeaturesForConnectedUser: string[] = [],
) => {
  const candidacy = createCandidacyEntity({
    candidate,
    certification,
    ...candidacyOptions,
  });
  const { handlers, dashboardWait } = dashboardHandlers({
    candidacy,
    activeFeaturesForConnectedUser,
  });
  msw.use(...handlers);

  await login(page);
  await dashboardWait(page);
};

const openAccompagnementTab = async (page: Page) => {
  await page.getByRole("tab", { name: "Accompagnement" }).click();
  await expect(
    page.getByRole("tab", { name: "Accompagnement" }),
  ).toHaveAttribute("aria-selected", "true");
};

test.describe("Select organism tile", () => {
  test("is hidden when ACCOMPAGNEMENT_V2 is inactive", async ({
    page,
    msw,
  }) => {
    await setupDashboard(page, msw, { typeAccompagnement: "ACCOMPAGNE" });

    await expect(page.getByTestId("select-organism-tile")).toHaveCount(0);
    await expect(page.getByTestId("organism-tile")).toBeVisible();
  });

  test("hides the original organism tile on the accompagne dashboard when ACCOMPAGNEMENT_V2 is active", async ({
    page,
    msw,
  }) => {
    await setupDashboard(page, msw, { typeAccompagnement: "ACCOMPAGNE" }, [
      ACCOMPAGNEMENT_V2,
    ]);

    await expect(page.getByTestId("organism-tile")).toHaveCount(0);
  });

  test("hides the original organism tile on the vae collective dashboard when ACCOMPAGNEMENT_V2 is active", async ({
    page,
    msw,
  }) => {
    const candidacy = createCandidacyEntity({
      candidate,
      certification,
      typeAccompagnement: "ACCOMPAGNE",
    });
    candidacy.cohorteVaeCollective = {
      id: "cohorte-1",
      nom: "Cohorte test",
      commanditaireVaeCollective: {
        raisonSociale: "Commanditaire test",
      },
    } as typeof candidacy.cohorteVaeCollective;

    const { handlers, dashboardWait } = dashboardHandlers({
      candidacy,
      activeFeaturesForConnectedUser: [ACCOMPAGNEMENT_V2],
    });
    msw.use(...handlers);

    await login(page);
    await dashboardWait(page);

    await expect(page.getByTestId("organism-tile")).toHaveCount(0);
  });

  test("invites to choose an organism when none is selected", async ({
    page,
    msw,
  }) => {
    await setupDashboard(page, msw, { typeAccompagnement: "AUTONOME" }, [
      ACCOMPAGNEMENT_V2,
    ]);

    await openAccompagnementTab(page);

    const tile = page.getByTestId("select-organism-tile");
    await expect(tile).toBeVisible();
    await expect(
      tile.getByRole("button", { name: "Choisir un accompagnateur" }),
    ).toBeVisible();
    await expect(tile.getByText("Consulter et modifier")).toBeVisible();
    await expect(tile.locator("use").first()).toHaveAttribute(
      "xlink:href",
      /pictograms\/human-cooperation\.svg/,
    );
    await expect(tile.getByRole("button")).toBeEnabled();

    await tile.getByRole("button").click();
    await expect(page).toHaveURL(/\/set-organism\/?$/);
  });

  test("shows the selected organism on the accompagnement tab", async ({
    page,
    msw,
  }) => {
    await setupDashboard(
      page,
      msw,
      { typeAccompagnement: "ACCOMPAGNE", organism },
      [ACCOMPAGNEMENT_V2],
    );

    await openAccompagnementTab(page);

    const tile = page.getByTestId("select-organism-tile");
    await expect(tile).toBeVisible();
    await expect(tile.getByText("Org Public")).toBeVisible();
    await expect(tile.getByText("1 rue Test, 75000, Paris")).toBeVisible();
    await expect(tile.getByText("contact@example.test")).toBeVisible();
    await expect(tile.getByText("0102030405")).toBeVisible();
    await expect(tile.getByText("Consulter et modifier")).toBeVisible();
    await expect(tile.locator("use").first()).toHaveAttribute(
      "xlink:href",
      /pictograms\/human-cooperation\.svg/,
    );
    await expect(tile.getByRole("button")).toBeEnabled();

    await tile.getByRole("button").click();
    await expect(page).toHaveURL(/\/selected-organism\/?$/);
  });
});
