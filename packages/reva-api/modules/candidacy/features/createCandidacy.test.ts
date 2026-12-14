import { CandidateTypology, FeasibilityFormat } from "@prisma/client";

import { prismaClient } from "@/prisma/client";
import { authorizationHeaderForUser } from "@/test/helpers/authorization-helper";
import { createCandidacyCCNHelper } from "@/test/helpers/entities/create-candidacy-ccn-helper";
import { createCandidateHelper } from "@/test/helpers/entities/create-candidate-helper";
import { createCertificationHelper } from "@/test/helpers/entities/create-certification-helper";
import { createFeatureHelper } from "@/test/helpers/entities/create-feature-helper";
import { createOrganismHelper } from "@/test/helpers/entities/create-organism-helper";
import { createCohorteVaeCollectiveHelper } from "@/test/helpers/entities/create-vae-collective-helper";
import { getGraphQLClient } from "@/test/test-graphql-client";

import { graphql } from "../../graphql/generated";

const createCandidacyMutation = graphql(`
  mutation createCandidacy_test(
    $candidateId: UUID!
    $certificationId: UUID
    $typeAccompagnement: TypeAccompagnement
    $cohorteVaeCollectiveId: UUID
    $categorieCohorteVaeCollectiveId: UUID
  ) {
    candidacy_createCandidacy(
      candidateId: $candidateId
      data: {
        certificationId: $certificationId
        typeAccompagnement: $typeAccompagnement
        cohorteVaeCollectiveId: $cohorteVaeCollectiveId
        categorieCohorteVaeCollectiveId: $categorieCohorteVaeCollectiveId
      }
    ) {
      id
      feasibilityFormat
      typeAccompagnement
      organism {
        id
      }
      cohorteVaeCollective {
        id
      }
      certification {
        id
      }
      categorieCohorteVaeCollective {
        id
      }
      ccnId
      typology
    }
  }
`);

describe("createCandidacy", () => {
  test.each([
    {
      typeAccompagnement: "ACCOMPAGNE" as const,
      expectedFormat: "DEMATERIALIZED",
    },
    { typeAccompagnement: "AUTONOME" as const, expectedFormat: "UPLOADED_PDF" },
  ])(
    "should set feasibilityFormat to $expectedFormat when typeAccompagnement is $typeAccompagnement",
    async ({
      typeAccompagnement,
      expectedFormat,
    }: {
      typeAccompagnement: "ACCOMPAGNE" | "AUTONOME";
      expectedFormat: string;
    }) => {
      const candidate = await createCandidateHelper();
      const certification = await createCertificationHelper({
        feasibilityFormat: FeasibilityFormat.DEMATERIALIZED,
      });

      const graphqlClient = getGraphQLClient({
        headers: {
          authorization: authorizationHeaderForUser({
            role: "candidate",
            keycloakId: candidate.keycloakId,
          }),
        },
      });

      const result = await graphqlClient.request(createCandidacyMutation, {
        candidateId: candidate.id,
        certificationId: certification.id,
        typeAccompagnement,
      });

      expect(result.candidacy_createCandidacy?.feasibilityFormat).toBe(
        expectedFormat,
      );
      expect(result.candidacy_createCandidacy?.typeAccompagnement).toBe(
        typeAccompagnement,
      );
      expect(result.candidacy_createCandidacy?.organism).toBeNull();
    },
  );

  test("should set feasibilityFormat to DEMATERIALIZED for VAE Collective", async () => {
    const candidate = await createCandidateHelper();
    const cohorte = await createCohorteVaeCollectiveHelper();

    const graphqlClient = getGraphQLClient({
      headers: {
        authorization: authorizationHeaderForUser({
          role: "candidate",
          keycloakId: candidate.keycloakId,
        }),
      },
    });

    const result = await graphqlClient.request(createCandidacyMutation, {
      candidateId: candidate.id,
      cohorteVaeCollectiveId: cohorte.id,
    });

    expect(result.candidacy_createCandidacy?.feasibilityFormat).toBe(
      "DEMATERIALIZED",
    );
    expect(result.candidacy_createCandidacy?.typeAccompagnement).toBe(
      "ACCOMPAGNE",
    );
    expect(result.candidacy_createCandidacy?.cohorteVaeCollective?.id).toBe(
      cohorte.id,
    );
    expect(result.candidacy_createCandidacy?.organism).toBeNull();
  });

  test("should assign the cohorte organism to the candidacy for VAE Collective", async () => {
    const candidate = await createCandidateHelper();
    const organism = await createOrganismHelper();
    const cohorte = await createCohorteVaeCollectiveHelper({
      organism: { connect: { id: organism.id } },
    });

    const graphqlClient = getGraphQLClient({
      headers: {
        authorization: authorizationHeaderForUser({
          role: "candidate",
          keycloakId: candidate.keycloakId,
        }),
      },
    });

    const result = await graphqlClient.request(createCandidacyMutation, {
      candidateId: candidate.id,
      cohorteVaeCollectiveId: cohorte.id,
    });

    expect(result.candidacy_createCandidacy?.organism?.id).toBe(organism.id);
    expect(result.candidacy_createCandidacy?.cohorteVaeCollective?.id).toBe(
      cohorte.id,
    );
  });

  test("should assign the ccn and typology to the candidacy ACCOMPAGNE", async () => {
    const conventionCollective = await createCandidacyCCNHelper();
    const candidate = await createCandidateHelper({
      ccnId: conventionCollective.id,
      typology: CandidateTypology.SALARIE_PRIVE,
    });
    const certification = await createCertificationHelper({
      feasibilityFormat: FeasibilityFormat.DEMATERIALIZED,
    });

    const graphqlClient = getGraphQLClient({
      headers: {
        authorization: authorizationHeaderForUser({
          role: "candidate",
          keycloakId: candidate.keycloakId,
        }),
      },
    });

    const result = await graphqlClient.request(createCandidacyMutation, {
      candidateId: candidate.id,
      certificationId: certification.id,
      typeAccompagnement: "ACCOMPAGNE",
    });

    expect(result.candidacy_createCandidacy?.ccnId).toBe(candidate.ccnId);
    expect(result.candidacy_createCandidacy?.typology).toBe(candidate.typology);
  });

  test("should not assign the ccn and typology to the candidacy AUTONOME", async () => {
    const conventionCollective = await createCandidacyCCNHelper();
    const candidate = await createCandidateHelper({
      ccnId: conventionCollective.id,
      typology: CandidateTypology.SALARIE_PRIVE,
    });
    const certification = await createCertificationHelper({
      feasibilityFormat: FeasibilityFormat.DEMATERIALIZED,
    });

    const graphqlClient = getGraphQLClient({
      headers: {
        authorization: authorizationHeaderForUser({
          role: "candidate",
          keycloakId: candidate.keycloakId,
        }),
      },
    });

    const result = await graphqlClient.request(createCandidacyMutation, {
      candidateId: candidate.id,
      certificationId: certification.id,
      typeAccompagnement: "AUTONOME",
    });

    expect(result.candidacy_createCandidacy?.ccnId).toBeNull();
    expect(result.candidacy_createCandidacy?.typology).toBe(
      CandidateTypology.NON_SPECIFIE,
    );
  });

  test("should assign the ccn and typology to the candidacy AUTONOME if DF Demat Autonome feature is active", async () => {
    await createFeatureHelper({
      args: {
        key: "DF_DEMAT_AUTONOME",
        isActive: true,
      },
    });

    const conventionCollective = await createCandidacyCCNHelper();
    const candidate = await createCandidateHelper({
      ccnId: conventionCollective.id,
      typology: CandidateTypology.SALARIE_PRIVE,
    });
    const certification = await createCertificationHelper({
      feasibilityFormat: FeasibilityFormat.DEMATERIALIZED,
    });

    const graphqlClient = getGraphQLClient({
      headers: {
        authorization: authorizationHeaderForUser({
          role: "candidate",
          keycloakId: candidate.keycloakId,
        }),
      },
    });

    const result = await graphqlClient.request(createCandidacyMutation, {
      candidateId: candidate.id,
      certificationId: certification.id,
      typeAccompagnement: "AUTONOME",
    });

    expect(result.candidacy_createCandidacy?.ccnId).toBe(candidate.ccnId);
    expect(result.candidacy_createCandidacy?.typology).toBe(candidate.typology);
  });

  test("should throw when the certification does not exist", async () => {
    const candidate = await createCandidateHelper();

    const graphqlClient = getGraphQLClient({
      headers: {
        authorization: authorizationHeaderForUser({
          role: "candidate",
          keycloakId: candidate.keycloakId,
        }),
      },
    });

    await expect(
      graphqlClient.request(createCandidacyMutation, {
        candidateId: candidate.id,
        certificationId: "00000000-0000-4000-8000-000000000000",
        typeAccompagnement: "ACCOMPAGNE",
      }),
    ).rejects.toThrow("Certification non trouvée");

    const candidacies = await prismaClient.candidacy.findMany({
      where: { candidateId: candidate.id },
    });
    expect(candidacies).toHaveLength(0);
  });

  test("should throw when the cohorte VAE collective does not exist", async () => {
    const candidate = await createCandidateHelper();
    const certification = await createCertificationHelper();

    const graphqlClient = getGraphQLClient({
      headers: {
        authorization: authorizationHeaderForUser({
          role: "candidate",
          keycloakId: candidate.keycloakId,
        }),
      },
    });

    await expect(
      graphqlClient.request(createCandidacyMutation, {
        candidateId: candidate.id,
        certificationId: certification.id,
        cohorteVaeCollectiveId: "00000000-0000-4000-8000-000000000001",
      }),
    ).rejects.toThrow("Cohorte VAE collective non trouvée");

    const candidacies = await prismaClient.candidacy.findMany({
      where: { candidateId: candidate.id },
    });
    expect(candidacies).toHaveLength(0);
  });

  test("should throw when the certification does not belong to the cohorte VAE collective", async () => {
    const candidate = await createCandidateHelper();
    const certification = await createCertificationHelper();
    const cohorte = await createCohorteVaeCollectiveHelper();

    const graphqlClient = getGraphQLClient({
      headers: {
        authorization: authorizationHeaderForUser({
          role: "candidate",
          keycloakId: candidate.keycloakId,
        }),
      },
    });

    await expect(
      graphqlClient.request(createCandidacyMutation, {
        candidateId: candidate.id,
        certificationId: certification.id,
        cohorteVaeCollectiveId: cohorte.id,
      }),
    ).rejects.toThrow("Certification de la cohorte VAE collective non trouvée");

    const candidacies = await prismaClient.candidacy.findMany({
      where: { candidateId: candidate.id },
    });
    expect(candidacies).toHaveLength(0);
  });

  test("should create the candidacy when the certification belongs to the cohorte VAE collective", async () => {
    const candidate = await createCandidateHelper();
    const certification = await createCertificationHelper();
    const cohorte = await createCohorteVaeCollectiveHelper({
      certificationCohorteVaeCollectives: {
        create: {
          certification: { connect: { id: certification.id } },
        },
      },
    });

    const graphqlClient = getGraphQLClient({
      headers: {
        authorization: authorizationHeaderForUser({
          role: "candidate",
          keycloakId: candidate.keycloakId,
        }),
      },
    });

    const result = await graphqlClient.request(createCandidacyMutation, {
      candidateId: candidate.id,
      certificationId: certification.id,
      cohorteVaeCollectiveId: cohorte.id,
    });

    expect(result.candidacy_createCandidacy?.certification?.id).toBe(
      certification.id,
    );
    expect(result.candidacy_createCandidacy?.cohorteVaeCollective?.id).toBe(
      cohorte.id,
    );
  });

  describe("categorie of the cohorte VAE collective", () => {
    const getCandidateClient = (keycloakId: string) =>
      getGraphQLClient({
        headers: {
          authorization: authorizationHeaderForUser({
            role: "candidate",
            keycloakId,
          }),
        },
      });

    const createCategorie = (cohorteVaeCollectiveId: string, nom: string) =>
      prismaClient.categorieCohorteVaeCollective.create({
        data: { nom, cohorteVaeCollectiveId },
      });

    const expectNoCandidacy = async (candidateId: string) =>
      expect(
        await prismaClient.candidacy.findMany({ where: { candidateId } }),
      ).toHaveLength(0);

    test("should create the candidacy with the chosen categorie", async () => {
      const candidate = await createCandidateHelper();
      const cohorte = await createCohorteVaeCollectiveHelper();
      await createCategorie(cohorte.id, "Catégorie A");
      const categorie = await createCategorie(cohorte.id, "Catégorie B");

      const result = await getCandidateClient(candidate.keycloakId).request(
        createCandidacyMutation,
        {
          candidateId: candidate.id,
          cohorteVaeCollectiveId: cohorte.id,
          categorieCohorteVaeCollectiveId: categorie.id,
        },
      );

      expect(
        result.candidacy_createCandidacy?.categorieCohorteVaeCollective?.id,
      ).toBe(categorie.id);
    });

    test("should create the candidacy without categorie when the cohorte has none", async () => {
      const candidate = await createCandidateHelper();
      const cohorte = await createCohorteVaeCollectiveHelper();

      const result = await getCandidateClient(candidate.keycloakId).request(
        createCandidacyMutation,
        {
          candidateId: candidate.id,
          cohorteVaeCollectiveId: cohorte.id,
        },
      );

      expect(
        result.candidacy_createCandidacy?.categorieCohorteVaeCollective,
      ).toBeNull();
    });

    test("should throw when the cohorte has categories and none is chosen", async () => {
      const candidate = await createCandidateHelper();
      const cohorte = await createCohorteVaeCollectiveHelper();
      await createCategorie(cohorte.id, "Catégorie A");

      await expect(
        getCandidateClient(candidate.keycloakId).request(
          createCandidacyMutation,
          {
            candidateId: candidate.id,
            cohorteVaeCollectiveId: cohorte.id,
          },
        ),
      ).rejects.toThrow(
        "Le choix d'une catégorie est obligatoire pour cette cohorte VAE collective",
      );
      await expectNoCandidacy(candidate.id);
    });

    test("should throw when the categorie belongs to another cohorte", async () => {
      const candidate = await createCandidateHelper();
      const cohorte = await createCohorteVaeCollectiveHelper();
      await createCategorie(cohorte.id, "Catégorie A");
      const otherCohorte = await createCohorteVaeCollectiveHelper();
      const otherCategorie = await createCategorie(
        otherCohorte.id,
        "Catégorie B",
      );

      await expect(
        getCandidateClient(candidate.keycloakId).request(
          createCandidacyMutation,
          {
            candidateId: candidate.id,
            cohorteVaeCollectiveId: cohorte.id,
            categorieCohorteVaeCollectiveId: otherCategorie.id,
          },
        ),
      ).rejects.toThrow("Catégorie de la cohorte VAE collective non trouvée");
      await expectNoCandidacy(candidate.id);
    });

    test("should throw when a categorie is chosen without cohorte", async () => {
      const candidate = await createCandidateHelper();
      const certification = await createCertificationHelper();
      const cohorte = await createCohorteVaeCollectiveHelper();
      const categorie = await createCategorie(cohorte.id, "Catégorie A");

      await expect(
        getCandidateClient(candidate.keycloakId).request(
          createCandidacyMutation,
          {
            candidateId: candidate.id,
            certificationId: certification.id,
            categorieCohorteVaeCollectiveId: categorie.id,
          },
        ),
      ).rejects.toThrow(
        "Une catégorie ne peut être choisie que pour une candidature en VAE collective",
      );
      await expectNoCandidacy(candidate.id);
    });
  });
});
