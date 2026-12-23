import { CandidacyStatusStep } from "@prisma/client";

import { prismaClient } from "@/prisma/client";
import { TRAINING_INPUT } from "@/test/fixtures/trainings.fixture";
import { authorizationHeaderForUser } from "@/test/helpers/authorization-helper";
import { createCandidacyHelper } from "@/test/helpers/entities/create-candidacy-helper";
import { injectGraphql } from "@/test/helpers/graphql-helper";

const unselectOrganism = async ({
  keycloakId,
  candidacyId,
}: {
  keycloakId: string;
  candidacyId: string;
}) =>
  await injectGraphql({
    fastify: global.testApp,
    authorization: authorizationHeaderForUser({
      role: "candidate",
      keycloakId,
    }),
    payload: {
      requestType: "mutation",
      endpoint: "candidacy_unselectOrganism",
      arguments: {
        candidacyId,
      },
      returnFields: "{id,organismId}",
    },
  });

const submitTraining = async ({
  keycloakId,
  candidacyId,
}: {
  keycloakId: string;
  candidacyId: string;
}) =>
  await injectGraphql({
    fastify: global.testApp,
    authorization: authorizationHeaderForUser({
      role: "manage_candidacy",
      keycloakId,
    }),
    payload: {
      requestType: "mutation",
      endpoint: "training_submitTrainingForm",
      arguments: {
        candidacyId,
        training: TRAINING_INPUT,
      },
      returnFields: "{id,status}",
    },
  });

const confirmTraining = async ({
  keycloakId,
  candidacyId,
}: {
  keycloakId: string;
  candidacyId: string;
}) =>
  await injectGraphql({
    fastify: global.testApp,
    authorization: authorizationHeaderForUser({
      role: "candidate",
      keycloakId,
    }),
    payload: {
      requestType: "mutation",
      endpoint: "training_confirmTrainingForm",
      arguments: {
        candidacyId,
      },
      returnFields: "{id, status}",
    },
  });

test("a candidate should be able to unselect the organism", async () => {
  const candidacy = await createCandidacyHelper({
    candidacyActiveStatus: CandidacyStatusStep.PROJET,
  });
  const candidacyId = candidacy.id;
  const candidateKeycloakId = candidacy.candidate?.keycloakId ?? "";

  const resp = await unselectOrganism({
    keycloakId: candidateKeycloakId,
    candidacyId,
  });

  expect(resp.statusCode).toEqual(200);
  expect(resp.json().data.candidacy_unselectOrganism).toMatchObject({
    id: candidacyId,
    organismId: null,
  });
});

test("a candidate should not be able to unselect the organism after the training is confirmed", async () => {
  const candidacy = await createCandidacyHelper();
  const candidacyId = candidacy.id;
  const candidateKeycloakId = candidacy.candidate?.keycloakId ?? "";
  const organismKeycloakId =
    candidacy.organism?.organismOnAccounts[0].account.keycloakId ?? "";

  await submitTraining({
    keycloakId: organismKeycloakId,
    candidacyId,
  });
  await confirmTraining({
    keycloakId: candidateKeycloakId,
    candidacyId,
  });
  const resp = await unselectOrganism({
    keycloakId: candidateKeycloakId,
    candidacyId,
  });

  expect(resp.statusCode).toEqual(200);
  expect(resp.json().errors?.[0].message).toEqual(
    "Impossible de changer d'organisme d'accompagnement après avoir confirmé le parcours",
  );
});

test("should reset the status to validation when unselecting the organism and status is prise_en_charge", async () => {
  const candidacy = await createCandidacyHelper({
    candidacyActiveStatus: CandidacyStatusStep.PRISE_EN_CHARGE,
  });
  const candidacyId = candidacy.id;
  const candidateKeycloakId = candidacy.candidate?.keycloakId ?? "";

  await unselectOrganism({
    keycloakId: candidateKeycloakId,
    candidacyId,
  });

  const candidacyUpdated = await prismaClient.candidacy.findUnique({
    where: { id: candidacyId },
  });

  expect(candidacyUpdated).toMatchObject({
    organismId: null,
    status: CandidacyStatusStep.VALIDATION,
  });

  const accompagnement = await prismaClient.accompagnement.findFirst({
    where: {
      candidacyId,
      status: { in: ["BROUILLON", "ACTIF"] },
    },
  });
  expect(accompagnement).toBeNull();
});
