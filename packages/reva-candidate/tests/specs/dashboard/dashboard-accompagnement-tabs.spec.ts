import { expect, test } from "next/experimental/testmode/playwright/msw";

import { login } from "@tests/helpers/auth/auth";
import {
  createCandidacyEntity,
  type CandidacyEntity,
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

const expectAccompagnementContent = async (page: Page) => {
  const panel = page.getByRole("tabpanel", { name: "Accompagnement" });

  await expect(
    panel.getByText("Comment obtenir un accompagnement ?"),
  ).toBeVisible();
  await expect(
    panel.getByText("Choisissez un accompagnateur directement sur France VAE."),
  ).toBeVisible();
  await expect(
    panel.getByText(
      "Définissez avec lui votre parcours, qui peut inclure un accompagnement et des formations.",
    ),
  ).toBeVisible();
  await expect(
    panel.getByText(
      "Le financement se fait en dehors de France VAE. Vous pouvez par exemple mobiliser votre Compte Personnel de Formation.",
    ),
  ).toBeVisible();

  const learnMoreLink = panel.getByRole("link", { name: "En savoir plus" });
  await expect(learnMoreLink).toHaveAttribute(
    "href",
    "https://vae.gouv.fr/savoir-plus/articles/qui-accompagne-a-la-vae/",
  );
  await expect(learnMoreLink).toHaveAttribute("target", "_blank");

  const organismTile = panel.getByTestId("select-organism-tile");
  await expect(organismTile).toBeVisible();
  await expect(
    organismTile.getByRole("button", { name: "Choisir un accompagnateur" }),
  ).toBeVisible();
  await expect(organismTile.getByText("Consulter et modifier")).toBeVisible();
  await expect(organismTile.getByRole("button")).toBeEnabled();

  const submitTile = panel.getByTestId("submit-candidacy-tile-v2");
  await expect(submitTile).toBeVisible();
  await expect(
    submitTile.getByRole("button", {
      name: "Vérification et envoi de la candidature",
    }),
  ).toBeVisible();
  await expect(
    submitTile.getByText(
      'Pour envoyer une candidature à un accompagnateur, il faut avoir compléter les premières sections de la candidature. Vous pouvez les retrouver dans "Mes prochaines actions".',
    ),
  ).toBeVisible();

  const contentBox = await panel
    .getByText("Comment obtenir un accompagnement ?")
    .boundingBox();
  const organismTileBox = await organismTile.boundingBox();
  const submitTileBox = await submitTile.boundingBox();
  expect(contentBox).not.toBeNull();
  expect(organismTileBox).not.toBeNull();
  expect(submitTileBox).not.toBeNull();
  expect(organismTileBox!.y).toBeGreaterThan(contentBox!.y);
  expect(submitTileBox!.y).toBeGreaterThan(organismTileBox!.y);

  const trainingTile = panel.getByTestId("training-tile-v2");
  await expect(trainingTile).toBeVisible();
  await expect(
    trainingTile.getByRole("button", { name: "Parcours et financement" }),
  ).toBeVisible();

  const trainingTileBox = await trainingTile.boundingBox();
  expect(trainingTileBox).not.toBeNull();
  expect(trainingTileBox!.y).toBeGreaterThan(submitTileBox!.y);
};

const candidacyTilesSection = (page: Page) =>
  page
    .getByRole("paragraph")
    .filter({ hasText: "Compléter ma candidature" })
    .locator("..")
    .locator("..");

const setupDashboard = async (
  page: Page,
  msw: MswFixture,
  candidacy: CandidacyEntity,
  activeFeaturesForConnectedUser: string[] = [],
) => {
  const { handlers, dashboardWait } = dashboardHandlers({
    candidacy,
    activeFeaturesForConnectedUser,
  });
  msw.use(...handlers);

  await login(page);
  await dashboardWait(page);
};

test.describe("Dashboard accompagnement tabs", () => {
  test("does not show tabs when ACCOMPAGNEMENT_V2 is inactive", async ({
    page,
    msw,
  }) => {
    const candidacy = createCandidacyEntity({
      candidate,
      certification,
      typeAccompagnement: "AUTONOME",
    });

    await setupDashboard(page, msw, candidacy);

    const dashboard = page.getByTestId("candidate-dashboard");
    await expect(
      dashboard.getByRole("tab", { name: "Candidature" }),
    ).toHaveCount(0);
    await expect(
      dashboard.getByRole("tab", { name: "Accompagnement" }),
    ).toHaveCount(0);
    await expect(
      dashboard.getByRole("tab", { name: "VAE collective" }),
    ).toHaveCount(0);
    await expect(page.getByTestId("certification-tile")).toBeVisible();
    await expect(page.getByTestId("certification-tile-v2")).toHaveCount(0);
    await expect(page.getByTestId("project-home-fullname")).toHaveText(
      "Doe John",
    );
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "RNCP 12345 : Test Certification",
      }),
    ).toHaveCount(0);
    await expect(
      page
        .getByRole("paragraph")
        .filter({ hasText: "RNCP 12345 : Test Certification" }),
    ).toBeVisible();
    await expect(page.getByTestId("type-accompagnement-tile")).toBeVisible();
    await expect(page.getByTestId("dashboard-sidebar")).toBeVisible();
    await expect(page.getByTestId("submit-candidacy-tile-v2")).toHaveCount(0);
    await expect(page.getByTestId("training-tile-v2")).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Faire une demande" }),
    ).toHaveCount(0);
    await expect(
      page.getByText("Besoin d’aide dans vos démarches ?"),
    ).toHaveCount(0);
    await expect(candidacyTilesSection(page)).toHaveClass(
      /shadow-\[0px_6px_18px_0px_rgba\(0,0,18,0\.16\)\]/,
    );
  });

  test("shows candidature and accompagnement tabs when ACCOMPAGNEMENT_V2 is active", async ({
    page,
    msw,
  }) => {
    const candidacy = createCandidacyEntity({
      candidate,
      certification,
      typeAccompagnement: "AUTONOME",
    });

    await setupDashboard(page, msw, candidacy, [ACCOMPAGNEMENT_V2]);

    const dashboard = page.getByTestId("candidate-dashboard");
    await expect(
      dashboard.getByRole("tab", { name: "Candidature" }),
    ).toBeVisible();
    await expect(
      dashboard.getByRole("tab", { name: "VAE collective" }),
    ).toHaveCount(0);
    await expect(page.getByTestId("certification-tile")).toHaveCount(0);
    await expect(page.getByTestId("certification-tile-v2")).toBeVisible();
    await expect(page.getByTestId("project-home-fullname")).toHaveCount(0);
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "RNCP 12345 : Test Certification",
      }),
    ).toBeVisible();
    await expect(
      page
        .getByRole("paragraph")
        .filter({ hasText: "RNCP 12345 : Test Certification" }),
    ).toHaveCount(0);
    await expect(page.getByTestId("type-accompagnement-tile")).toHaveCount(0);
    await expect(page.getByTestId("submit-candidacy-tile")).toHaveCount(0);
    await expect(page.getByTestId("organism-tile")).toHaveCount(0);
    await expect(
      page
        .getByTestId("certification-tile-v2")
        .getByText("Consulter ou modifier la certification sélectionnée"),
    ).toBeVisible();
    await expect(page.getByTestId("dashboard-sidebar")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Faire une demande" }),
    ).toBeVisible();
    await expect(candidacyTilesSection(page)).toHaveClass(
      /shadow-\[0_2px_6px_0_rgba\(0,0,18,0\.16\)\]/,
    );

    await dashboard.getByRole("tab", { name: "Accompagnement" }).click();

    await expectAccompagnementContent(page);
    await expect(page).toHaveURL(/tab=accompagnement/);
    await expect(page.getByTestId("dashboard-sidebar")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Faire une demande" }),
    ).toHaveCount(0);
  });

  test("opens the accompagnement tab from the sidebar request button", async ({
    page,
    msw,
  }) => {
    const candidacy = createCandidacyEntity({
      candidate,
      certification,
      typeAccompagnement: "AUTONOME",
    });

    await setupDashboard(page, msw, candidacy, [ACCOMPAGNEMENT_V2]);

    const learnMoreLink = page.getByRole("link", { name: "En savoir plus" });
    await expect(learnMoreLink).toBeVisible();
    await expect(learnMoreLink).toHaveAttribute(
      "href",
      "https://vae.gouv.fr/savoir-plus/articles/qui-accompagne-a-la-vae/",
    );
    await expect(learnMoreLink).toHaveAttribute("target", "_blank");

    await page.getByRole("button", { name: "Faire une demande" }).click();

    await expect(page).toHaveURL(/tab=accompagnement/);
    await expect(
      page.getByRole("tab", { name: "Accompagnement" }),
    ).toHaveAttribute("aria-selected", "true");
    await expectAccompagnementContent(page);
    await expect(
      page.getByRole("button", { name: "Faire une demande" }),
    ).toHaveCount(0);
  });

  test("opens the accompagnement tab from the tab query param", async ({
    page,
    msw,
  }) => {
    const candidacy = createCandidacyEntity({
      candidate,
      certification,
      typeAccompagnement: "AUTONOME",
    });

    await setupDashboard(page, msw, candidacy, [ACCOMPAGNEMENT_V2]);

    const url = new URL(page.url());
    url.searchParams.set("tab", "accompagnement");
    await page.goto(url.toString());

    await expect(
      page.getByRole("tab", { name: "Accompagnement" }),
    ).toHaveAttribute("aria-selected", "true");
    await expectAccompagnementContent(page);
    await expect(
      page.getByRole("button", { name: "Faire une demande" }),
    ).toHaveCount(0);

    await page.getByRole("tab", { name: "Candidature" }).click();

    await expect(page).toHaveURL(/tab=defaut/);
    await expect(
      page.getByRole("tab", { name: "Candidature" }),
    ).toHaveAttribute("aria-selected", "true");
    await expect(page.getByTestId("certification-tile")).toHaveCount(0);
    await expect(page.getByTestId("certification-tile-v2")).toBeVisible();
    await expect(page.getByTestId("type-accompagnement-tile")).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Faire une demande" }),
    ).toBeVisible();
  });

  test("shows the vae collective dashboard in the candidature tab", async ({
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
    } as CandidacyEntity["cohorteVaeCollective"];

    await setupDashboard(page, msw, candidacy, [ACCOMPAGNEMENT_V2]);

    const dashboard = page.getByTestId("candidate-dashboard");
    await expect(
      dashboard.getByRole("tab", { name: "Candidature" }),
    ).toBeVisible();
    await expect(
      dashboard.getByRole("tab", { name: "VAE collective" }),
    ).toBeVisible();
    await expect(
      dashboard.getByRole("tab", { name: "VAE collective" }),
    ).toHaveClass(/fr-icon-suitcase-2-fill/);
    await expect(page.getByText("Cohorte test")).toHaveCount(0);
    await expect(page.getByText("Commanditaire test")).toHaveCount(0);
    await expect(page.getByTestId("certification-tile-v2")).toBeVisible();
  });

  test("hides the vae collective tab when the candidacy is not associated with a vae collective", async ({
    page,
    msw,
  }) => {
    const candidacy = createCandidacyEntity({
      candidate,
      certification,
      typeAccompagnement: "ACCOMPAGNE",
    });

    await setupDashboard(page, msw, candidacy, [ACCOMPAGNEMENT_V2]);

    await expect(page.getByRole("tab", { name: "VAE collective" })).toHaveCount(
      0,
    );
  });

  test("shows the vae collective dashboard without tabs when ACCOMPAGNEMENT_V2 is inactive", async ({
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
    } as CandidacyEntity["cohorteVaeCollective"];

    await setupDashboard(page, msw, candidacy);

    await expect(page.getByRole("tab", { name: "VAE collective" })).toHaveCount(
      0,
    );
    await expect(page.getByText("Cohorte test")).toBeVisible();
    await expect(page.getByText("Commanditaire test")).toBeVisible();
  });

  test("opens the vae collective tab and shows the cohorte information", async ({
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
    } as CandidacyEntity["cohorteVaeCollective"];

    await setupDashboard(page, msw, candidacy, [ACCOMPAGNEMENT_V2]);

    await page.getByRole("tab", { name: "VAE collective" }).click();

    await expect(page).toHaveURL(/tab=vae-collective/);
    await expect(
      page.getByRole("tab", { name: "VAE collective" }),
    ).toHaveAttribute("aria-selected", "true");
    await expect(page.getByText("Cohorte test")).toBeVisible();
    await expect(page.getByText("Commanditaire test")).toBeVisible();
    await expect(page.getByTestId("categorie-select")).toHaveCount(0);
    await expect(page.getByTestId("certification-tile-v2")).toHaveCount(0);
  });

  test("shows the categorie select on the vae collective tab when the cohorte has categories", async ({
    page,
    msw,
  }) => {
    const candidacy = createCandidacyEntity({
      candidate,
      certification,
      typeAccompagnement: "ACCOMPAGNE",
    });
    const categorieNord = { id: "categorie-nord", nom: "Filiale Nord" };
    const categorieSud = { id: "categorie-sud", nom: "Filiale Sud" };
    candidacy.cohorteVaeCollective = {
      id: "cohorte-1",
      nom: "Cohorte test",
      commanditaireVaeCollective: {
        raisonSociale: "Commanditaire test",
      },
      categories: [categorieNord, categorieSud],
    } as CandidacyEntity["cohorteVaeCollective"];
    candidacy.categorieCohorteVaeCollective = {
      id: categorieSud.id,
      nom: categorieSud.nom,
    } as CandidacyEntity["categorieCohorteVaeCollective"];

    await setupDashboard(page, msw, candidacy, [ACCOMPAGNEMENT_V2]);

    await page.getByRole("tab", { name: "VAE collective" }).click();

    const categorieSelect = page.getByRole("combobox", {
      name: "Choisissez l'option qui vous correspond :",
    });
    await expect(categorieSelect).toBeVisible();
    await expect(
      page.getByText(
        "Vous avez un doute ? Vous pourrez modifier cette sélection à tout moment.",
      ),
    ).toBeVisible();
    await expect(
      categorieSelect.getByRole("option", { name: categorieNord.nom }),
    ).toBeAttached();
    await expect(
      categorieSelect.getByRole("option", { name: categorieSud.nom }),
    ).toBeAttached();
    await expect(categorieSelect).toHaveValue(categorieSud.id);

    await categorieSelect.selectOption(categorieNord.id);
    await expect(categorieSelect).toHaveValue(categorieNord.id);
  });

  test("opens the vae collective tab from the tab query param", async ({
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
    } as CandidacyEntity["cohorteVaeCollective"];

    await setupDashboard(page, msw, candidacy, [ACCOMPAGNEMENT_V2]);

    const url = new URL(page.url());
    url.searchParams.set("tab", "vae-collective");
    await page.goto(url.toString());

    await expect(
      page.getByRole("tab", { name: "VAE collective" }),
    ).toHaveAttribute("aria-selected", "true");
    await expect(page.getByText("Cohorte test")).toBeVisible();
    await expect(page.getByText("Commanditaire test")).toBeVisible();
  });

  test("falls back to the candidature tab when the vae collective query param is used without a cohorte", async ({
    page,
    msw,
  }) => {
    const candidacy = createCandidacyEntity({
      candidate,
      certification,
      typeAccompagnement: "ACCOMPAGNE",
    });

    await setupDashboard(page, msw, candidacy, [ACCOMPAGNEMENT_V2]);

    const url = new URL(page.url());
    url.searchParams.set("tab", "vae-collective");
    await page.goto(url.toString());

    await expect(
      page.getByRole("tab", { name: "Candidature" }),
    ).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("tab", { name: "VAE collective" })).toHaveCount(
      0,
    );
    await expect(page.getByTestId("certification-tile-v2")).toBeVisible();
  });
});
