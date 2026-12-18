import { expect, test } from "next/experimental/testmode/playwright/msw";

import { login } from "@tests/helpers/auth/auth";
import {
  createCandidacyEntity,
  type CandidacyEntity,
  type CreateCandidacyEntityOptions,
} from "@tests/helpers/entities/create-candidacy.entity";
import { createCandidateEntity } from "@tests/helpers/entities/create-candidate.entity";
import { createCertificationEntity } from "@tests/helpers/entities/create-certification.entity";
import { createJuryEntity } from "@tests/helpers/entities/create-jury.entity";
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

const setupDashboard = async (
  page: Page,
  msw: MswFixture,
  candidacyOptions: CreateCandidacyEntityOptions = {},
  activeFeaturesForConnectedUser: string[] = [],
  customizeCandidacy?: (candidacy: CandidacyEntity) => void,
) => {
  const candidacy = createCandidacyEntity({
    candidate,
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

const parcoursSection = (page: Page) =>
  page
    .getByRole("paragraph")
    .filter({ hasText: "Suivre mon parcours" })
    .locator("..")
    .locator("..");

const expectTileAtBottomAndFullWidth = async (page: Page) => {
  const section = parcoursSection(page);
  const juryTile = section.getByTestId("jury-result-tile");
  const dossierTile = section.getByTestId("dossier-validation-tile");

  await expect(juryTile).toBeVisible();
  await expect(juryTile.locator("use").first()).toHaveAttribute(
    "xlink:href",
    /pictograms\/student\.svg/,
  );

  const juryBox = await juryTile.boundingBox();
  const dossierBox = await dossierTile.boundingBox();

  expect(juryBox).not.toBeNull();
  expect(dossierBox).not.toBeNull();
  expect(juryBox!.y).toBeGreaterThan(dossierBox!.y);
  expect(juryBox!.width).toBeGreaterThan(dossierBox!.width);
};

test.describe("Jury result tile", () => {
  test("is hidden when ACCOMPAGNEMENT_V2 is inactive", async ({
    page,
    msw,
  }) => {
    await setupDashboard(page, msw, {
      typeAccompagnement: "AUTONOME",
      jury: createJuryEntity({ result: "FULL_SUCCESS_OF_FULL_CERTIFICATION" }),
    });

    await expect(page.getByTestId("jury-result-tile")).toHaveCount(0);
  });

  test("is disabled when no jury result is set", async ({ page, msw }) => {
    await setupDashboard(page, msw, { typeAccompagnement: "AUTONOME" }, [
      ACCOMPAGNEMENT_V2,
    ]);

    const tile = parcoursSection(page).getByTestId("jury-result-tile");
    await expect(tile).toBeVisible();
    await expect(tile.getByRole("button")).toBeDisabled();
  });

  test("stays disabled when a jury exists without a result", async ({
    page,
    msw,
  }) => {
    await setupDashboard(
      page,
      msw,
      {
        typeAccompagnement: "AUTONOME",
        jury: createJuryEntity(),
      },
      [ACCOMPAGNEMENT_V2],
      (candidacy) => {
        if (candidacy.jury) {
          candidacy.jury.result = null;
        }
      },
    );

    await expect(
      parcoursSection(page).getByTestId("jury-result-tile").getByRole("button"),
    ).toBeDisabled();
  });

  test("is enabled at the bottom of the autonome parcours section when a result is set", async ({
    page,
    msw,
  }) => {
    await setupDashboard(
      page,
      msw,
      {
        typeAccompagnement: "AUTONOME",
        jury: createJuryEntity({
          result: "FULL_SUCCESS_OF_FULL_CERTIFICATION",
        }),
      },
      [ACCOMPAGNEMENT_V2],
    );

    await expectTileAtBottomAndFullWidth(page);
    await expect(
      parcoursSection(page).getByTestId("jury-result-tile").getByRole("button"),
    ).toBeEnabled();
  });

  test("is shown at the bottom of the accompagne parcours section", async ({
    page,
    msw,
  }) => {
    await setupDashboard(
      page,
      msw,
      {
        typeAccompagnement: "ACCOMPAGNE",
        jury: createJuryEntity({ result: "FAILURE" }),
      },
      [ACCOMPAGNEMENT_V2],
    );

    await expectTileAtBottomAndFullWidth(page);
    await expect(
      parcoursSection(page).getByTestId("jury-result-tile").getByRole("button"),
    ).toBeEnabled();
  });

  test("is shown at the bottom of the vae collective parcours section", async ({
    page,
    msw,
  }) => {
    await setupDashboard(
      page,
      msw,
      {
        typeAccompagnement: "ACCOMPAGNE",
        jury: createJuryEntity({
          result: "PARTIAL_SUCCESS_OF_FULL_CERTIFICATION",
        }),
      },
      [ACCOMPAGNEMENT_V2],
      (candidacy) => {
        candidacy.cohorteVaeCollective = {
          id: "cohorte-1",
          nom: "Cohorte test",
          commanditaireVaeCollective: {
            raisonSociale: "Commanditaire test",
          },
        } as CandidacyEntity["cohorteVaeCollective"];
      },
    );

    await expectTileAtBottomAndFullWidth(page);
  });
});
