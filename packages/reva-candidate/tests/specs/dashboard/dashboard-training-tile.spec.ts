import { addDays, format, subDays } from "date-fns";
import { expect, test } from "next/experimental/testmode/playwright/msw";

import { login } from "@tests/helpers/auth/auth";
import {
  createCandidacyEntity,
  type CandidacyEntity,
  type CreateCandidacyEntityOptions,
} from "@tests/helpers/entities/create-candidacy.entity";
import { createCandidateEntity } from "@tests/helpers/entities/create-candidate.entity";
import { dashboardHandlers } from "@tests/helpers/handlers/dashboard.handler";

import type { MswFixture } from "next/experimental/testmode/playwright/msw";
import type { Page } from "playwright";

const candidate = createCandidateEntity();

const setupDashboard = async (
  page: Page,
  msw: MswFixture,
  candidacyOptions: CreateCandidacyEntityOptions = {},
  activeFeaturesForConnectedUser: string[] = [],
  customizeCandidacy?: (candidacy: CandidacyEntity) => void,
) => {
  const candidacy = createCandidacyEntity({
    candidate,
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

test("should be disabled when candidacy status is PROJET", async ({
  page,
  msw,
}) => {
  await setupDashboard(page, msw, {
    status: "PROJET",
    typeAccompagnement: "ACCOMPAGNE",
  });

  await expect(
    page.getByTestId("training-tile").getByRole("button"),
  ).toBeDisabled();
});

test("should be disabled when candidacy status is VALIDATION", async ({
  page,
  msw,
}) => {
  await setupDashboard(page, msw, {
    status: "VALIDATION",
    typeAccompagnement: "ACCOMPAGNE",
  });

  await expect(
    page.getByTestId("training-tile").getByRole("button"),
  ).toBeDisabled();
});

test("should be disabled when candidacy status is PRISE_EN_CHARGE and first appointment is in the future", async ({
  page,
  msw,
}) => {
  await setupDashboard(page, msw, {
    status: "PRISE_EN_CHARGE",
    typeAccompagnement: "ACCOMPAGNE",
    firstAppointmentOccuredAt: format(addDays(new Date(), 5), "yyyy-MM-dd"),
  });

  await expect(
    page.getByTestId("training-tile").getByRole("button"),
  ).toBeDisabled();
});

test("should show 'en cours' badge when candidacy status is PRISE_EN_CHARGE and first appointment is passed", async ({
  page,
  msw,
}) => {
  await setupDashboard(page, msw, {
    status: "PRISE_EN_CHARGE",
    typeAccompagnement: "ACCOMPAGNE",
    firstAppointmentOccuredAt: format(subDays(new Date(), 5), "yyyy-MM-dd"),
  });

  await expect(
    page.getByTestId("training-status-badge-in-progress"),
  ).toBeVisible();
});

test("should show 'en cours' badge when candidacy status is VALIDATION and first appointment is passed", async ({
  page,
  msw,
}) => {
  await setupDashboard(page, msw, {
    status: "VALIDATION",
    typeAccompagnement: "ACCOMPAGNE",
    firstAppointmentOccuredAt: format(subDays(new Date(), 5), "yyyy-MM-dd"),
  });

  await expect(
    page.getByTestId("training-status-badge-in-progress"),
  ).toBeVisible();
});

test("should show 'to validate' badge when status is PARCOURS_ENVOYE", async ({
  page,
  msw,
}) => {
  await setupDashboard(page, msw, {
    status: "PARCOURS_ENVOYE",
    typeAccompagnement: "ACCOMPAGNE",
    firstAppointmentOccuredAt: format(subDays(new Date(), 5), "yyyy-MM-dd"),
  });

  await expect(
    page.getByTestId("training-status-badge-to-validate"),
  ).toBeVisible();
});

test("should show 'validated' badge when status is PARCOURS_CONFIRME", async ({
  page,
  msw,
}) => {
  await setupDashboard(page, msw, {
    status: "PARCOURS_CONFIRME",
    typeAccompagnement: "ACCOMPAGNE",
  });

  await expect(
    page.getByTestId("training-status-badge-validated"),
  ).toBeVisible();
});

test("is hidden on the accompagne dashboard when ACCOMPAGNEMENT_V2 is active", async ({
  page,
  msw,
}) => {
  await setupDashboard(page, msw, { typeAccompagnement: "ACCOMPAGNE" }, [
    "ACCOMPAGNEMENT_V2",
  ]);

  await expect(page.getByTestId("training-tile")).toHaveCount(0);
  await expect(
    page
      .getByRole("paragraph")
      .filter({ hasText: "Suivre mon parcours" })
      .locator("..")
      .locator("..")
      .locator(".grid")
      .first(),
  ).toHaveClass(/md:grid-cols-2/);
});

test("is hidden on the vae collective dashboard when ACCOMPAGNEMENT_V2 is active", async ({
  page,
  msw,
}) => {
  await setupDashboard(
    page,
    msw,
    { typeAccompagnement: "ACCOMPAGNE" },
    ["ACCOMPAGNEMENT_V2"],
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

  await expect(page.getByTestId("training-tile")).toHaveCount(0);
  await expect(
    page
      .getByRole("paragraph")
      .filter({ hasText: "Suivre mon parcours" })
      .locator("..")
      .locator("..")
      .locator(".grid")
      .first(),
  ).toHaveClass(/md:grid-cols-2/);
});

test("keeps three columns on the accompagne parcours section when ACCOMPAGNEMENT_V2 is inactive", async ({
  page,
  msw,
}) => {
  await setupDashboard(page, msw, { typeAccompagnement: "ACCOMPAGNE" });

  await expect(
    page
      .getByRole("paragraph")
      .filter({ hasText: "Suivre mon parcours" })
      .locator("..")
      .locator("..")
      .locator(".grid")
      .first(),
  ).toHaveClass(/md:grid-cols-3/);
});
