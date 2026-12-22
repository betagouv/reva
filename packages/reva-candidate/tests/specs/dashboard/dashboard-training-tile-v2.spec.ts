import { addDays, format, subDays } from "date-fns";
import { expect, test } from "next/experimental/testmode/playwright/msw";

import { login } from "@tests/helpers/auth/auth";
import {
  createCandidacyEntity,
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
    typeAccompagnement: "ACCOMPAGNE",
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

test.describe("Training tile v2", () => {
  test("is hidden when ACCOMPAGNEMENT_V2 is inactive", async ({
    page,
    msw,
  }) => {
    await setupDashboard(page, msw);

    await expect(page.getByTestId("training-tile-v2")).toHaveCount(0);
    await expect(page.getByTestId("training-tile")).toBeVisible();
  });

  test("is shown after the submit candidacy tile on the accompagnement tab", async ({
    page,
    msw,
  }) => {
    await setupDashboard(page, msw, {}, [ACCOMPAGNEMENT_V2]);

    await expect(page.getByTestId("training-tile")).toHaveCount(0);

    await openAccompagnementTab(page);

    const submitTile = page.getByTestId("submit-candidacy-tile-v2");
    const trainingTile = page.getByTestId("training-tile-v2");

    await expect(trainingTile).toBeVisible();
    await expect(
      trainingTile.getByRole("button", { name: "Parcours et financement" }),
    ).toBeVisible();
    await expect(trainingTile.locator("use").first()).toHaveAttribute(
      "xlink:href",
      /pictograms\/in-progress\.svg/,
    );

    const submitBox = await submitTile.boundingBox();
    const trainingBox = await trainingTile.boundingBox();
    expect(submitBox).not.toBeNull();
    expect(trainingBox).not.toBeNull();
    expect(trainingBox!.y).toBeGreaterThan(submitBox!.y);
    expect(trainingBox!.width).toBeGreaterThanOrEqual(submitBox!.width);
  });

  test("is disabled when candidacy status is PROJET", async ({ page, msw }) => {
    await setupDashboard(page, msw, { status: "PROJET" }, [ACCOMPAGNEMENT_V2]);

    await openAccompagnementTab(page);

    await expect(
      page.getByTestId("training-tile-v2").getByRole("button"),
    ).toBeDisabled();
  });

  test("is disabled when candidacy status is VALIDATION", async ({
    page,
    msw,
  }) => {
    await setupDashboard(page, msw, { status: "VALIDATION" }, [
      ACCOMPAGNEMENT_V2,
    ]);

    await openAccompagnementTab(page);

    await expect(
      page.getByTestId("training-tile-v2").getByRole("button"),
    ).toBeDisabled();
  });

  test("is disabled when candidacy status is PRISE_EN_CHARGE and first appointment is in the future", async ({
    page,
    msw,
  }) => {
    await setupDashboard(
      page,
      msw,
      {
        status: "PRISE_EN_CHARGE",
        firstAppointmentOccuredAt: format(addDays(new Date(), 5), "yyyy-MM-dd"),
      },
      [ACCOMPAGNEMENT_V2],
    );

    await openAccompagnementTab(page);

    await expect(
      page.getByTestId("training-tile-v2").getByRole("button"),
    ).toBeDisabled();
  });

  test("is disabled when candidacy status is PRISE_EN_CHARGE and first appointment is passed", async ({
    page,
    msw,
  }) => {
    await setupDashboard(
      page,
      msw,
      {
        status: "PRISE_EN_CHARGE",
        firstAppointmentOccuredAt: format(subDays(new Date(), 5), "yyyy-MM-dd"),
      },
      [ACCOMPAGNEMENT_V2],
    );

    await openAccompagnementTab(page);

    await expect(
      page.getByTestId("training-tile-v2").getByRole("button"),
    ).toBeDisabled();
  });

  test("is enabled and opens validate training when status is PARCOURS_ENVOYE", async ({
    page,
    msw,
  }) => {
    await setupDashboard(page, msw, { status: "PARCOURS_ENVOYE" }, [
      ACCOMPAGNEMENT_V2,
    ]);

    await openAccompagnementTab(page);

    const tile = page.getByTestId("training-tile-v2");
    await expect(tile.getByRole("button")).toBeEnabled();

    await Promise.all([
      page.waitForURL(/\/validate-training\/?$/),
      tile.getByRole("button", { name: "Parcours et financement" }).click(),
    ]);
  });

  test("is enabled when status is PARCOURS_CONFIRME", async ({ page, msw }) => {
    await setupDashboard(page, msw, { status: "PARCOURS_CONFIRME" }, [
      ACCOMPAGNEMENT_V2,
    ]);

    await openAccompagnementTab(page);

    await expect(
      page.getByTestId("training-tile-v2").getByRole("button"),
    ).toBeEnabled();
  });
});
