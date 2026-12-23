import { expect, test } from "next/experimental/testmode/playwright/msw";

import { login } from "@tests/helpers/auth/auth";
import { createCandidacyEntity } from "@tests/helpers/entities/create-candidacy.entity";
import { createCandidateEntity } from "@tests/helpers/entities/create-candidate.entity";
import { createCertificationEntity } from "@tests/helpers/entities/create-certification.entity";
import { createOrganismEntity } from "@tests/helpers/entities/create-organism.entity";
import { loginAndWaitForCandidaciesInitialLoad } from "@tests/helpers/handlers/candidacies/candidacies-guards.handler";
import { dashboardHandlers } from "@tests/helpers/handlers/dashboard.handler";
import { selectedOrganismHandlers } from "@tests/helpers/handlers/selected-organism/selected-organism.handler";
import { setOrganismHandlers } from "@tests/helpers/handlers/set-organism/set-organism.handler";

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
  emailContact: "contact@example.test",
  telephone: "0102030405",
  adresseNumeroEtNomDeRue: "1 rue Test",
  adresseCodePostal: "75000",
  adresseVille: "Paris",
});

const candidacyWithoutOrganism = createCandidacyEntity({
  candidate,
  certification,
  typeAccompagnement: "ACCOMPAGNE",
  status: "PROJET",
  organism: null,
});

const candidacyWithOrganism = createCandidacyEntity({
  candidate,
  certification,
  typeAccompagnement: "ACCOMPAGNE",
  status: "PROJET",
  organism,
});

const openAccompagnementTab = async (page: Page) => {
  await page.getByRole("tab", { name: "Accompagnement" }).click();
  await expect(
    page.getByRole("tab", { name: "Accompagnement" }),
  ).toHaveAttribute("aria-selected", "true");
};

test.describe("Selected organism page", () => {
  test("opens set-organism from the select organism tile when no organism is selected", async ({
    page,
    msw,
  }) => {
    msw.use(
      ...setOrganismHandlers({
        candidacy: candidacyWithoutOrganism,
        activeFeaturesForConnectedUser: [ACCOMPAGNEMENT_V2],
      }),
    );

    const { dashboardWait } = dashboardHandlers({
      candidacy: candidacyWithoutOrganism,
      activeFeaturesForConnectedUser: [ACCOMPAGNEMENT_V2],
    });

    await login(page);
    await dashboardWait(page);
    await openAccompagnementTab(page);

    await Promise.all([
      page.waitForURL(/\/set-organism\/?$/),
      page.getByTestId("select-organism-tile").getByRole("button").click(),
    ]);

    await expect(
      page.getByRole("heading", { name: "Choix de l'accompagnateur" }),
    ).toBeVisible();
  });

  test("opens the selected organism page from the select organism tile when an organism is selected", async ({
    page,
    msw,
  }) => {
    msw.use(
      ...selectedOrganismHandlers({
        candidacy: candidacyWithOrganism,
        activeFeaturesForConnectedUser: [ACCOMPAGNEMENT_V2],
      }),
    );

    const { dashboardWait } = dashboardHandlers({
      candidacy: candidacyWithOrganism,
      activeFeaturesForConnectedUser: [ACCOMPAGNEMENT_V2],
    });

    await login(page);
    await dashboardWait(page);
    await openAccompagnementTab(page);

    await Promise.all([
      page.waitForURL(/\/selected-organism\/?$/),
      page.getByTestId("select-organism-tile").getByRole("button").click(),
    ]);

    await expect(
      page.getByRole("heading", { name: "Accompagnateur sélectionné" }),
    ).toBeVisible();
  });

  test("shows the selected organism card and returns to the dashboard", async ({
    page,
    msw,
  }) => {
    msw.use(
      ...selectedOrganismHandlers({
        candidacy: candidacyWithOrganism,
      }),
    );

    await loginAndWaitForCandidaciesInitialLoad(page);
    await page.goto(
      `/candidat/candidates/${candidate.id}/candidacies/${candidacyWithOrganism.id}/selected-organism/`,
    );

    await expect(
      page.getByRole("heading", { name: "Accompagnateur sélectionné" }),
    ).toBeVisible();

    const card = page.getByTestId("project-organisms-organism-org-id");
    await expect(card).toBeVisible();
    await expect(
      card.getByRole("heading", { name: "Org Public" }),
    ).toBeVisible();
    await expect(
      card.getByTestId("project-organisms-onsite-tag"),
    ).toBeVisible();
    await expect(
      card.getByTestId("project-organisms-organism-address"),
    ).toContainText("1 rue Test");
    await expect(
      card.getByTestId("project-organisms-organism-address"),
    ).toContainText("75000 Paris");
    await expect(
      card.getByTestId("project-organisms-organism-email"),
    ).toHaveText("contact@example.test");
    await expect(
      card.getByTestId("project-organisms-organism-phone"),
    ).toHaveText("0102030405");
    await expect(
      card.getByTestId("project-organisms-submit-organism-org-id"),
    ).toHaveCount(0);
    await expect(card.getByText("Choisi")).toHaveCount(0);
    await expect(card.getByText("Choisir")).toHaveCount(0);
    await expect(card.getByText("Indisponible actuellement")).toHaveCount(0);
    await expect(
      card.getByRole("link", { name: "Changer d'accompagnateur" }),
    ).toBeVisible();
    await expect(
      card.getByRole("button", {
        name: "Supprimer le choix de l’accompagnateur",
      }),
    ).toBeVisible();

    await Promise.all([
      page.waitForURL(
        new RegExp(
          `/candidat/candidates/${candidate.id}/candidacies/${candidacyWithOrganism.id}/?$`,
        ),
      ),
      page.getByRole("link", { name: "Retour" }).click(),
    ]);

    await expect(page.getByTestId("candidate-dashboard")).toBeVisible();
  });

  test("opens set-organism from the change organism button", async ({
    page,
    msw,
  }) => {
    msw.use(
      ...selectedOrganismHandlers({
        candidacy: candidacyWithOrganism,
      }),
      ...setOrganismHandlers({
        candidacy: candidacyWithOrganism,
      }),
    );

    await loginAndWaitForCandidaciesInitialLoad(page);
    await page.goto(
      `/candidat/candidates/${candidate.id}/candidacies/${candidacyWithOrganism.id}/selected-organism/`,
    );

    await expect(
      page.getByRole("heading", { name: "Accompagnateur sélectionné" }),
    ).toBeVisible();

    await Promise.all([
      page.waitForURL(/\/set-organism\/?$/),
      page.getByRole("link", { name: "Changer d'accompagnateur" }).click(),
    ]);

    await expect(
      page.getByRole("heading", { name: "Choix de l'accompagnateur" }),
    ).toBeVisible();
  });

  test("unselects the organism and returns to the accompagnement tab", async ({
    page,
    msw,
  }) => {
    msw.use(
      ...selectedOrganismHandlers({
        candidacy: candidacyWithOrganism,
        activeFeaturesForConnectedUser: [ACCOMPAGNEMENT_V2],
      }),
      ...dashboardHandlers({
        candidacy: candidacyWithoutOrganism,
        activeFeaturesForConnectedUser: [ACCOMPAGNEMENT_V2],
      }).handlers,
    );

    await loginAndWaitForCandidaciesInitialLoad(page);
    await page.goto(
      `/candidat/candidates/${candidate.id}/candidacies/${candidacyWithOrganism.id}/selected-organism/`,
    );

    await expect(
      page.getByRole("heading", { name: "Accompagnateur sélectionné" }),
    ).toBeVisible();

    await Promise.all([
      page.waitForURL(
        new RegExp(
          `/candidat/candidates/${candidate.id}/candidacies/${candidacyWithOrganism.id}/\\?tab=accompagnement$`,
        ),
      ),
      page
        .getByRole("button", {
          name: "Supprimer le choix de l’accompagnateur",
        })
        .click(),
    ]);

    await expect(page.getByTestId("candidate-dashboard")).toBeVisible();
    await expect(
      page.getByRole("tab", { name: "Accompagnement" }),
    ).toHaveAttribute("aria-selected", "true");
  });
});
