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

test.describe("Submit candidacy tile v2", () => {
  test("is hidden when ACCOMPAGNEMENT_V2 is inactive", async ({
    page,
    msw,
  }) => {
    await setupDashboard(page, msw, { organism });

    await expect(page.getByTestId("submit-candidacy-tile-v2")).toHaveCount(0);
    await expect(page.getByTestId("submit-candidacy-tile")).toBeVisible();
  });

  test("is shown after the organism tile on the accompagnement tab", async ({
    page,
    msw,
  }) => {
    await setupDashboard(page, msw, { organism }, [ACCOMPAGNEMENT_V2]);

    await openAccompagnementTab(page);

    const organismTile = page.getByTestId("select-organism-tile");
    const submitTile = page.getByTestId("submit-candidacy-tile-v2");

    await expect(submitTile).toBeVisible();
    await expect(page.getByTestId("submit-candidacy-tile")).toHaveCount(0);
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
    await expect(submitTile.locator("use").first()).toHaveAttribute(
      "xlink:href",
      /pictograms\/mail-send\.svg/,
    );

    const organismBox = await organismTile.boundingBox();
    const submitBox = await submitTile.boundingBox();
    expect(organismBox).not.toBeNull();
    expect(submitBox).not.toBeNull();
    expect(submitBox!.y).toBeGreaterThan(organismBox!.y);
    expect(submitBox!.width).toBeGreaterThanOrEqual(organismBox!.width);
  });

  test("is disabled when the candidacy sections are incomplete", async ({
    page,
    msw,
  }) => {
    await setupDashboard(page, msw, { organism, goalsCount: 1 }, [
      ACCOMPAGNEMENT_V2,
    ]);

    await openAccompagnementTab(page);

    await expect(
      page.getByTestId("submit-candidacy-tile-v2").getByRole("button"),
    ).toBeDisabled();
  });

  test("is enabled when all candidacy sections are complete", async ({
    page,
    msw,
  }) => {
    await setupDashboard(
      page,
      msw,
      { organism, goalsCount: 1, experiencesCount: 1 },
      [ACCOMPAGNEMENT_V2],
    );

    await openAccompagnementTab(page);

    const tile = page.getByTestId("submit-candidacy-tile-v2");
    await expect(tile.getByRole("button")).toBeEnabled();

    await Promise.all([
      page.waitForURL(/\/submit-candidacy\/?$/),
      tile
        .getByRole("button", {
          name: "Vérification et envoi de la candidature",
        })
        .click(),
    ]);
  });

  test("is enabled when the candidacy has already been submitted", async ({
    page,
    msw,
  }) => {
    await setupDashboard(
      page,
      msw,
      {
        organism,
        status: "VALIDATION",
        candidacyAlreadySubmitted: true,
      },
      [ACCOMPAGNEMENT_V2],
    );

    await openAccompagnementTab(page);

    await expect(
      page.getByTestId("submit-candidacy-tile-v2").getByRole("button"),
    ).toBeEnabled();
  });
});
