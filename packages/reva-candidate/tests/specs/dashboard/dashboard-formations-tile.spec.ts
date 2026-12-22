import { expect, test } from "next/experimental/testmode/playwright/msw";

import { login } from "@tests/helpers/auth/auth";
import {
  createCandidacyEntity,
  type CandidacyEntity,
  type CreateCandidacyEntityOptions,
} from "@tests/helpers/entities/create-candidacy.entity";
import { createCandidateEntity } from "@tests/helpers/entities/create-candidate.entity";
import { createCertificationEntity } from "@tests/helpers/entities/create-certification.entity";
import { dashboardHandlers } from "@tests/helpers/handlers/dashboard.handler";

import type { MswFixture } from "next/experimental/testmode/playwright/msw";
import type { Page } from "playwright";

const ACCOMPAGNEMENT_V2 = "ACCOMPAGNEMENT_V2";

const certification = createCertificationEntity({
  id: "cert-id",
  label: "Test Certification",
  codeRncp: "12345",
});

const candidateWithoutFormations = createCandidateEntity();
const candidateWithFormations = createCandidateEntity({
  highestDegree: {
    id: "degree-6",
    code: "degree-6",
    label: "Degree 6",
    level: 6,
    longLabel: "Degree 6",
  },
  niveauDeFormationLePlusEleve: {
    id: "degree-6",
    code: "degree-6",
    label: "Degree 6",
    level: 6,
    longLabel: "Degree 6",
  },
  highestDegreeLabel: "Licence",
});

const setupDashboard = async (
  page: Page,
  msw: MswFixture,
  candidacyOptions: CreateCandidacyEntityOptions = {},
  activeFeaturesForConnectedUser: string[] = [],
  customizeCandidacy?: (candidacy: CandidacyEntity) => void,
) => {
  const candidacy = createCandidacyEntity({
    candidate: candidateWithoutFormations,
    certification,
    ...candidacyOptions,
  });
  customizeCandidacy?.(candidacy);
  const { handlers, dashboardWait } = dashboardHandlers({
    candidacy,
    activeFeaturesForConnectedUser,
  });
  msw.use(...handlers);

  await login(page);
  await dashboardWait(page);
};

const setVaeCollective = (candidacy: CandidacyEntity) => {
  candidacy.cohorteVaeCollective = {
    id: "cohorte-1",
    nom: "Cohorte test",
    commanditaireVaeCollective: {
      raisonSociale: "Commanditaire test",
    },
  } as CandidacyEntity["cohorteVaeCollective"];
};

const candidacyTilesGrid = (page: Page) =>
  page
    .getByRole("paragraph")
    .filter({ hasText: "Compléter ma candidature" })
    .locator("..")
    .locator("..")
    .locator(".grid")
    .first();

test.describe("Formations tile", () => {
  test("stays hidden on the accompagne dashboard when ACCOMPAGNEMENT_V2 is inactive", async ({
    page,
    msw,
  }) => {
    await setupDashboard(page, msw, { typeAccompagnement: "ACCOMPAGNE" });

    await expect(page.getByTestId("formations-tile")).toHaveCount(0);
    await expect(candidacyTilesGrid(page)).toHaveClass(/grid-rows-2/);
  });

  test("stays hidden on the vae collective dashboard when ACCOMPAGNEMENT_V2 is inactive", async ({
    page,
    msw,
  }) => {
    await setupDashboard(
      page,
      msw,
      { typeAccompagnement: "ACCOMPAGNE" },
      [],
      setVaeCollective,
    );

    await expect(page.getByTestId("formations-tile")).toHaveCount(0);
    await expect(candidacyTilesGrid(page)).toHaveClass(/grid-rows-2/);
  });

  test("is shown as incomplete on the accompagne dashboard when ACCOMPAGNEMENT_V2 is active", async ({
    page,
    msw,
  }) => {
    await setupDashboard(page, msw, { typeAccompagnement: "ACCOMPAGNE" }, [
      ACCOMPAGNEMENT_V2,
    ]);

    const tile = page.getByTestId("formations-tile");
    await expect(tile).toBeVisible();
    await expect(tile.getByTestId("incomplete-badge")).toBeVisible();
    await expect(tile.getByRole("link")).toHaveAttribute(
      "href",
      /\/set-formations\/?$/,
    );
    await expect(candidacyTilesGrid(page)).toHaveClass(/grid-rows-1/);
  });

  test("is shown as incomplete on the vae collective dashboard when ACCOMPAGNEMENT_V2 is active", async ({
    page,
    msw,
  }) => {
    await setupDashboard(
      page,
      msw,
      { typeAccompagnement: "ACCOMPAGNE" },
      [ACCOMPAGNEMENT_V2],
      setVaeCollective,
    );

    const tile = page.getByTestId("formations-tile");
    await expect(tile).toBeVisible();
    await expect(tile.getByTestId("incomplete-badge")).toBeVisible();
    await expect(tile.getByRole("link")).toHaveAttribute(
      "href",
      /\/set-formations\/?$/,
    );
    await expect(candidacyTilesGrid(page)).toHaveClass(/grid-rows-1/);
  });

  test("shows Modifier on the accompagne dashboard when formations are filled", async ({
    page,
    msw,
  }) => {
    await setupDashboard(
      page,
      msw,
      {
        typeAccompagnement: "ACCOMPAGNE",
        candidate: candidateWithFormations,
      },
      [ACCOMPAGNEMENT_V2],
    );

    const tile = page.getByTestId("formations-tile");
    await expect(tile).toContainText("Modifier");
    await expect(tile.getByTestId("incomplete-badge")).toHaveCount(0);
  });

  test("shows Consulter on the accompagne dashboard after the candidacy is submitted", async ({
    page,
    msw,
  }) => {
    await setupDashboard(
      page,
      msw,
      {
        typeAccompagnement: "ACCOMPAGNE",
        status: "PARCOURS_ENVOYE",
        candidate: candidateWithFormations,
      },
      [ACCOMPAGNEMENT_V2],
    );

    await expect(page.getByTestId("formations-tile")).toContainText(
      "Consulter",
    );
  });

  test("remains visible on the autonome dematerialized dashboard", async ({
    page,
    msw,
  }) => {
    await setupDashboard(page, msw, {
      typeAccompagnement: "AUTONOME",
      feasibilityFormat: "DEMATERIALIZED",
    });

    await expect(page.getByTestId("formations-tile")).toBeVisible();
  });
});
