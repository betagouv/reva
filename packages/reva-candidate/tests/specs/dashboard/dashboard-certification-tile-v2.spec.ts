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

const candidate = createCandidateEntity();
const certification = createCertificationEntity({
  id: "cert-id",
  label: "Test Certification",
  codeRncp: "12345",
  certificationAuthorityStructure: {
    id: "structure-id",
    label: "Ministère du Travail",
  },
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

const candidacyTilesSection = (page: Page) =>
  page
    .getByRole("paragraph")
    .filter({ hasText: "Compléter ma candidature" })
    .locator("..")
    .locator("..");

const CERTIFICATION_END_DETAIL =
  "Consulter ou modifier la certification sélectionnée";

const expectCertificationTileV2AboveCandidacySection = async (page: Page) => {
  const tile = page.getByTestId("certification-tile-v2");
  const section = candidacyTilesSection(page);

  await expect(tile).toBeVisible();
  await expect(tile.getByText("Test Certification")).toBeVisible();
  await expect(tile.getByText("RNCP 12345")).toBeVisible();
  await expect(tile.getByText("Ministère du Travail")).toBeVisible();
  await expect(tile.getByText(CERTIFICATION_END_DETAIL)).toBeVisible();
  await expect(tile.getByRole("link")).toHaveAttribute(
    "href",
    /\/certification\/cert-id\/?$/,
  );
  await expect(page.getByTestId("certification-tile")).toHaveCount(0);
  await expect(
    page
      .getByRole("paragraph")
      .filter({ hasText: "RNCP 12345 : Test Certification" }),
  ).toHaveCount(0);
  await expect(page.getByTestId("project-home-fullname")).toHaveCount(0);
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "RNCP 12345 : Test Certification",
    }),
  ).toBeVisible();

  const tileBox = await tile.boundingBox();
  const sectionBox = await section.boundingBox();

  expect(tileBox).not.toBeNull();
  expect(sectionBox).not.toBeNull();
  expect(tileBox!.y).toBeLessThan(sectionBox!.y);
};

test.describe("Certification tile v2", () => {
  test("is hidden and keeps the existing certification tile when ACCOMPAGNEMENT_V2 is inactive", async ({
    page,
    msw,
  }) => {
    await setupDashboard(page, msw, { typeAccompagnement: "AUTONOME" });

    await expect(page.getByTestId("certification-tile-v2")).toHaveCount(0);
    await expect(page.getByTestId("certification-tile")).toBeVisible();
    await expect(
      page
        .getByRole("paragraph")
        .filter({ hasText: "RNCP 12345 : Test Certification" }),
    ).toBeVisible();
    await expect(page.getByTestId("project-home-fullname")).toBeVisible();
  });

  test("is shown above the autonome candidacy section when ACCOMPAGNEMENT_V2 is active", async ({
    page,
    msw,
  }) => {
    await setupDashboard(page, msw, { typeAccompagnement: "AUTONOME" }, [
      ACCOMPAGNEMENT_V2,
    ]);

    await expectCertificationTileV2AboveCandidacySection(page);
  });

  test("is shown above the accompagne candidacy section when ACCOMPAGNEMENT_V2 is active", async ({
    page,
    msw,
  }) => {
    await setupDashboard(page, msw, { typeAccompagnement: "ACCOMPAGNE" }, [
      ACCOMPAGNEMENT_V2,
    ]);

    await expectCertificationTileV2AboveCandidacySection(page);
  });

  test("is shown above the vae collective candidacy section when ACCOMPAGNEMENT_V2 is active", async ({
    page,
    msw,
  }) => {
    await setupDashboard(
      page,
      msw,
      { typeAccompagnement: "ACCOMPAGNE" },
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

    await expectCertificationTileV2AboveCandidacySection(page);
  });

  test("links to the certification search when no certification is selected", async ({
    page,
    msw,
  }) => {
    await setupDashboard(
      page,
      msw,
      { typeAccompagnement: "AUTONOME", certification: null },
      [ACCOMPAGNEMENT_V2],
    );

    const tile = page.getByTestId("certification-tile-v2");
    await expect(tile).toBeVisible();
    await expect(tile.getByText("Diplôme visé")).toBeVisible();
    await expect(
      tile.getByText("Choisissez le diplôme que vous souhaitez obtenir"),
    ).toBeVisible();
    await expect(tile.getByText(CERTIFICATION_END_DETAIL)).toBeVisible();
    await expect(tile.getByRole("link")).toHaveAttribute(
      "href",
      /\/search-certification\/?$/,
    );
    await expect(page.getByTestId("certification-tile")).toHaveCount(0);
  });

  test("still shows the card when the certification authority structure is missing", async ({
    page,
    msw,
  }) => {
    await setupDashboard(
      page,
      msw,
      {
        typeAccompagnement: "AUTONOME",
        certification: createCertificationEntity({
          id: "cert-id",
          label: "Test Certification",
          codeRncp: "12345",
        }),
      },
      [ACCOMPAGNEMENT_V2],
    );

    const tile = page.getByTestId("certification-tile-v2");
    await expect(tile).toBeVisible();
    await expect(tile.getByText("Test Certification")).toBeVisible();
    await expect(tile.getByText("RNCP 12345")).toBeVisible();
    await expect(tile.getByText("Ministère du Travail")).toHaveCount(0);
    await expect(tile.getByText(CERTIFICATION_END_DETAIL)).toBeVisible();
  });
});
