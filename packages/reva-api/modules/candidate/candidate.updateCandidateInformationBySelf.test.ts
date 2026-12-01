import { prismaClient } from "@/prisma/client";
import { authorizationHeaderForUser } from "@/test/helpers/authorization-helper";
import { createCandidacyHelper } from "@/test/helpers/entities/create-candidacy-helper";
import { getGraphQLClient } from "@/test/test-graphql-client";

import { graphql } from "../graphql/generated";

const updateCandidateInformationBySelfMutation = graphql(`
  mutation candidate_updateCandidateInformationBySelf(
    $candidateId: String!
    $candidateInformation: CandidateUpdateInformationBySelfInput!
  ) {
    candidate_updateCandidateInformationBySelf(
      candidateId: $candidateId
      candidateInformation: $candidateInformation
    ) {
      email
      lastname
      firstname
      phone
      zip
      department {
        label
      }
      residenceCountry {
        id
      }
    }
  }
`);

describe("candidate information update by self", () => {
  test("a candidate should be able to update his information", async () => {
    const candidacy = await createCandidacyHelper();

    if (!candidacy || !candidacy.candidate) {
      throw Error("Error while creating test candidacy");
    }

    const client = getGraphQLClient({
      headers: {
        authorization: authorizationHeaderForUser({
          role: "candidate",
          keycloakId: candidacy.candidate.keycloakId,
        }),
      },
    });

    const updatedFields = {
      email: "self-updated@example.com",
      lastname: "NewLastname",
      firstname: "NewFirstname",
      phone: "0600000001",
    };

    const result = await client.request(
      updateCandidateInformationBySelfMutation,
      {
        candidateId: candidacy.candidate.id,
        candidateInformation: updatedFields,
      },
    );

    expect(result.candidate_updateCandidateInformationBySelf).toMatchObject(
      updatedFields,
    );
  });

  test("enregistre un pays de résidence étranger et un code postal libre, sans département français", async () => {
    const candidacy = await createCandidacyHelper();

    if (!candidacy || !candidacy.candidate) {
      throw Error("Error while creating test candidacy");
    }

    const foreignCountry = await prismaClient.country.findFirstOrThrow({
      where: { label: { not: "France" } },
    });

    const client = getGraphQLClient({
      headers: {
        authorization: authorizationHeaderForUser({
          role: "candidate",
          keycloakId: candidacy.candidate.keycloakId,
        }),
      },
    });

    const result = await client.request(
      updateCandidateInformationBySelfMutation,
      {
        candidateId: candidacy.candidate.id,
        candidateInformation: {
          email: candidacy.candidate.email,
          lastname: candidacy.candidate.lastname,
          firstname: candidacy.candidate.firstname,
          phone: candidacy.candidate.phone,
          street: "10 Downing Street",
          city: "London",
          zip: "SW1A 2AA",
          residenceCountryId: foreignCountry.id,
        },
      },
    );

    expect(result.candidate_updateCandidateInformationBySelf).toMatchObject({
      zip: "SW1A 2AA",
      department: null,
      residenceCountry: { id: foreignCountry.id },
    });

    const snapshot = await prismaClient.candidacyCandidateInfo.findUnique({
      where: { candidacyId: candidacy.id },
    });
    expect(snapshot).toMatchObject({
      zip: "SW1A 2AA",
      residenceCountryId: foreignCountry.id,
    });
  });

  test("refuse un code postal français invalide quand le pays de résidence est la France", async () => {
    const candidacy = await createCandidacyHelper();

    if (!candidacy || !candidacy.candidate) {
      throw Error("Error while creating test candidacy");
    }

    const france = await prismaClient.country.findFirstOrThrow({
      where: { label: "France" },
    });

    const client = getGraphQLClient({
      headers: {
        authorization: authorizationHeaderForUser({
          role: "candidate",
          keycloakId: candidacy.candidate.keycloakId,
        }),
      },
    });

    await expect(
      client.request(updateCandidateInformationBySelfMutation, {
        candidateId: candidacy.candidate.id,
        candidateInformation: {
          email: candidacy.candidate.email,
          lastname: candidacy.candidate.lastname,
          firstname: candidacy.candidate.firstname,
          phone: candidacy.candidate.phone,
          zip: "SW1A 2AA",
          residenceCountryId: france.id,
        },
      }),
    ).rejects.toThrowError(/5 chiffres/);
  });

  test("a candidate should not be able to update another candidate information", async () => {
    const candidacy = await createCandidacyHelper();
    const otherCandidacy = await createCandidacyHelper();

    if (
      !candidacy ||
      !candidacy.candidate ||
      !otherCandidacy ||
      !otherCandidacy.candidate
    ) {
      throw Error("Error while creating test candidacies");
    }

    const client = getGraphQLClient({
      headers: {
        authorization: authorizationHeaderForUser({
          role: "candidate",
          keycloakId: candidacy.candidate.keycloakId,
        }),
      },
    });

    await expect(
      client.request(updateCandidateInformationBySelfMutation, {
        candidateId: otherCandidacy.candidate.id,
        candidateInformation: {
          email: "hacker@example.com",
          lastname: "Hacker",
          firstname: "Bad",
          phone: "0600000002",
        },
      }),
    ).rejects.toThrowError();
  });
});
