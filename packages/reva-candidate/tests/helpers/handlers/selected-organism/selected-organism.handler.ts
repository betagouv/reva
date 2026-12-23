import { graphql } from "next/experimental/testmode/playwright/msw";

import { graphQLResolver } from "../../network/msw";
import {
  createCandidaciesGuardsHandlers,
  createCandidacyGuardsAndDashboardHandlers,
} from "../candidacies/candidacies-guards.handler";

import type { CandidacyEntity } from "@tests/helpers/entities/create-candidacy.entity";

const fvae = graphql.link("https://reva-api/api/graphql");

export const selectedOrganismHandlers = ({
  candidacy,
  activeFeaturesForConnectedUser = [],
}: {
  candidacy: CandidacyEntity;
  activeFeaturesForConnectedUser?: string[];
}) => [
  ...createCandidaciesGuardsHandlers({
    candidate: candidacy.candidate,
    candidacies: [candidacy],
    activeFeaturesForConnectedUser,
  }),
  ...createCandidacyGuardsAndDashboardHandlers(candidacy),
  fvae.query(
    "getCandidacyByIdForSelectedOrganismPage",
    graphQLResolver({ getCandidacyById: candidacy }),
  ),
  fvae.mutation(
    "candidacy_unselectOrganism",
    graphQLResolver({
      candidacy_unselectOrganism: {
        id: candidacy.id,
      },
    }),
  ),
];
