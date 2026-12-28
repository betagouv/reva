import { Degree } from "@prisma/client";

import { prismaClient } from "@/prisma/client";
import { authorizationHeaderForUser } from "@/test/helpers/authorization-helper";
import { createCertificationHelper } from "@/test/helpers/entities/create-certification-helper";
import { createCCNHelper } from "@/test/helpers/entities/create-convention-collective-helper";
import { createFormaCodeHelper } from "@/test/helpers/entities/create-formacode-helper";
import { createOrganismHelper } from "@/test/helpers/entities/create-organism-helper";
import { getGraphQLClient } from "@/test/test-graphql-client";

import { graphql } from "../graphql/generated";

const getOrganismPaginatedCertificationsQuery = graphql(`
  query getOrganismPaginatedCertifications(
    $id: ID!
    $limit: Int
    $offset: Int
  ) {
    organism_getOrganism(id: $id) {
      id
      paginatedCertifications(limit: $limit, offset: $offset) {
        rows {
          id
        }
        info {
          totalRows
          currentPage
          totalPages
          pageLength
        }
      }
    }
  }
`);

type OrganismWithGestionnaire = Awaited<
  ReturnType<typeof createOrganismHelper>
>;

const queryPaginatedCertifications = (
  organism: OrganismWithGestionnaire,
  pagination?: { limit?: number; offset?: number },
) =>
  getGraphQLClient({
    headers: {
      authorization: authorizationHeaderForUser({
        role: "gestion_maison_mere_aap",
        keycloakId: organism.maisonMereAAP!.gestionnaire.keycloakId,
      }),
    },
  })
    .request(getOrganismPaginatedCertificationsQuery, {
      id: organism.id,
      ...pagination,
    })
    .then((result) => result.organism_getOrganism?.paginatedCertifications);

const attachFormacodeAndDegreeToOrganism = ({
  organismId,
  formacodeId,
  degreeId,
}: {
  organismId: string;
  formacodeId: string;
  degreeId: string;
}) =>
  prismaClient.organismOnFormacodeAndDegree.create({
    data: { organismId, formacodeId, degreeId },
  });

const createCertificationWithFormacode = async ({
  formacodeId,
  level,
  visible = true,
  label,
}: {
  formacodeId: string;
  level: number;
  visible?: boolean;
  label?: string;
}) => {
  const certification = await createCertificationHelper({
    level,
    visible,
    ...(label ? { label } : {}),
  });
  await prismaClient.certificationOnFormacode.create({
    data: { certificationId: certification.id, formacodeId },
  });
  return certification;
};

describe("Organism paginatedCertifications", () => {
  let lowerDegree: Degree;
  let higherDegree: Degree;

  beforeAll(async () => {
    [lowerDegree, higherDegree] = await prismaClient.degree.findMany({
      orderBy: { level: "asc" },
      take: 2,
    });
  });

  it("should return no certification when the organism has no formacode and degree", async () => {
    const organism = await createOrganismHelper();

    const result = await queryPaginatedCertifications(organism);

    expect(result?.rows).toEqual([]);
    expect(result?.info.totalRows).toBe(0);
  });

  it("should only return visible certifications matching both a formacode and the degree level paired with it", async () => {
    const organism = await createOrganismHelper();
    const otherOrganism = await createOrganismHelper();
    const formacode = await createFormaCodeHelper();
    const otherFormacode = await createFormaCodeHelper();
    const otherOrganismFormacode = await createFormaCodeHelper();

    await attachFormacodeAndDegreeToOrganism({
      organismId: organism.id,
      formacodeId: formacode.id,
      degreeId: lowerDegree.id,
    });
    await attachFormacodeAndDegreeToOrganism({
      organismId: organism.id,
      formacodeId: otherFormacode.id,
      degreeId: higherDegree.id,
    });
    await attachFormacodeAndDegreeToOrganism({
      organismId: otherOrganism.id,
      formacodeId: otherOrganismFormacode.id,
      degreeId: lowerDegree.id,
    });

    const matchingCertification = await createCertificationWithFormacode({
      formacodeId: formacode.id,
      level: lowerDegree.level,
    });
    const otherMatchingCertification = await createCertificationWithFormacode({
      formacodeId: otherFormacode.id,
      level: higherDegree.level,
    });
    // The formacode is in the perimeter but only for another degree level.
    await createCertificationWithFormacode({
      formacodeId: formacode.id,
      level: higherDegree.level,
    });
    await createCertificationWithFormacode({
      formacodeId: formacode.id,
      level: lowerDegree.level,
      visible: false,
    });
    await createCertificationWithFormacode({
      formacodeId: otherOrganismFormacode.id,
      level: lowerDegree.level,
    });
    const certificationWithCcn = await createCertificationWithFormacode({
      formacodeId: formacode.id,
      level: lowerDegree.level,
    });
    const ccn = await createCCNHelper();
    await prismaClient.certificationOnConventionCollective.create({
      data: { certificationId: certificationWithCcn.id, ccnId: ccn.id },
    });

    const result = await queryPaginatedCertifications(organism);

    expect(result?.rows.map(({ id }) => id).sort()).toEqual(
      [matchingCertification.id, otherMatchingCertification.id].sort(),
    );
    expect(result?.info.totalRows).toBe(2);
  });

  it("should return a certification once when several formacodes of the organism match it", async () => {
    const organism = await createOrganismHelper();
    const formacode = await createFormaCodeHelper();
    const otherFormacode = await createFormaCodeHelper();
    for (const formacodeId of [formacode.id, otherFormacode.id]) {
      await attachFormacodeAndDegreeToOrganism({
        organismId: organism.id,
        formacodeId,
        degreeId: lowerDegree.id,
      });
    }
    const certification = await createCertificationWithFormacode({
      formacodeId: formacode.id,
      level: lowerDegree.level,
    });
    await prismaClient.certificationOnFormacode.create({
      data: {
        certificationId: certification.id,
        formacodeId: otherFormacode.id,
      },
    });

    const result = await queryPaginatedCertifications(organism);

    expect(result?.rows).toEqual([{ id: certification.id }]);
    expect(result?.info.totalRows).toBe(1);
  });

  it("should paginate certifications ordered by label", async () => {
    const organism = await createOrganismHelper();
    const formacode = await createFormaCodeHelper();
    await attachFormacodeAndDegreeToOrganism({
      organismId: organism.id,
      formacodeId: formacode.id,
      degreeId: lowerDegree.id,
    });
    const certifications = [];
    for (const label of ["A", "B", "C"]) {
      certifications.push(
        await createCertificationWithFormacode({
          formacodeId: formacode.id,
          level: lowerDegree.level,
          label,
        }),
      );
    }

    const result = await queryPaginatedCertifications(organism, {
      limit: 2,
      offset: 2,
    });

    expect(result?.rows).toEqual([{ id: certifications[2].id }]);
    expect(result?.info).toEqual({
      totalRows: 3,
      currentPage: 2,
      totalPages: 2,
      pageLength: 2,
    });
  });
});
