import { faker } from "@faker-js/faker";

import { prismaClient } from "@/prisma/client";
import { authorizationHeaderForUser } from "@/test/helpers/authorization-helper";
import { createCertificationHelper } from "@/test/helpers/entities/create-certification-helper";
import { createFormaCodeHelper } from "@/test/helpers/entities/create-formacode-helper";
import { createOrganismHelper } from "@/test/helpers/entities/create-organism-helper";
import { getGraphQLClient } from "@/test/test-graphql-client";

import { graphql } from "../graphql/generated";

const selectAllFormacodesAndDegreesForOrganismMutation = graphql(`
  mutation selectAllFormacodesAndDegreesForOrganism($organismId: ID!) {
    organism_selectAllFormacodesAndDegreesForOrganism(
      data: { organismId: $organismId }
    ) {
      id
      paginatedCertifications(limit: 1) {
        info {
          totalRows
        }
      }
    }
  }
`);

type OrganismWithGestionnaire = Awaited<
  ReturnType<typeof createOrganismHelper>
>;

const selectAllFormacodesAndDegreesForOrganism = (
  organism: OrganismWithGestionnaire,
) =>
  getGraphQLClient({
    headers: {
      authorization: authorizationHeaderForUser({
        role: "gestion_maison_mere_aap",
        keycloakId: organism.maisonMereAAP!.gestionnaire.keycloakId,
      }),
    },
  })
    .request(selectAllFormacodesAndDegreesForOrganismMutation, {
      organismId: organism.id,
    })
    .then((result) => result.organism_selectAllFormacodesAndDegreesForOrganism);

const findOrganismFormacodeAndDegreeKeys = async (organismId: string) =>
  (
    await prismaClient.organismOnFormacodeAndDegree.findMany({
      where: { organismId },
    })
  )
    .map(({ formacodeId, degreeId }) => `${formacodeId}-${degreeId}`)
    .sort();

const buildExpectedFormacodeAndDegreeKeys = async () => {
  const [formacodes, degrees] = await Promise.all([
    prismaClient.formacode.findMany({
      where: { version: "v14", type: "SUB_DOMAIN" },
    }),
    prismaClient.degree.findMany({ where: { level: { notIn: [1, 2] } } }),
  ]);
  return formacodes
    .flatMap((formacode) =>
      degrees.map((degree) => `${formacode.id}-${degree.id}`),
    )
    .sort();
};

describe("organism_selectAllFormacodesAndDegreesForOrganism", () => {
  it("should attach every v14 sub domain formacode with every degree to the organism", async () => {
    const organism = await createOrganismHelper();
    const subDomainFormacode = await createFormaCodeHelper();
    const domainFormacode = await prismaClient.formacode.create({
      data: {
        code: faker.string.alpha(30),
        label: "domain",
        type: "DOMAIN",
        version: "v14",
      },
    });
    const oldVersionFormacode = await prismaClient.formacode.create({
      data: {
        code: faker.string.alpha(30),
        label: "old version",
        type: "SUB_DOMAIN",
        version: "v13",
      },
    });

    await selectAllFormacodesAndDegreesForOrganism(organism);

    const keys = await findOrganismFormacodeAndDegreeKeys(organism.id);
    expect(keys).toEqual(await buildExpectedFormacodeAndDegreeKeys());

    const attachedFormacodeIds = new Set(keys.map((key) => key.slice(0, 36)));
    expect(attachedFormacodeIds.has(subDomainFormacode.id)).toBe(true);
    expect(attachedFormacodeIds.has(domainFormacode.id)).toBe(false);
    expect(attachedFormacodeIds.has(oldVersionFormacode.id)).toBe(false);
  });

  it("should not attach degrees of level 1 and 2", async () => {
    const organism = await createOrganismHelper();
    await createFormaCodeHelper();

    await selectAllFormacodesAndDegreesForOrganism(organism);

    const attachedDegreeLevels = new Set(
      (
        await prismaClient.organismOnFormacodeAndDegree.findMany({
          where: { organismId: organism.id },
          select: { degree: { select: { level: true } } },
        })
      ).map(({ degree }) => degree.level),
    );
    expect(attachedDegreeLevels.size).toBeGreaterThan(0);
    expect(attachedDegreeLevels.has(1)).toBe(false);
    expect(attachedDegreeLevels.has(2)).toBe(false);
  });

  it("should replace the organism's previous selection, give the same result when called twice and leave other organisms untouched", async () => {
    const organism = await createOrganismHelper();
    const otherOrganism = await createOrganismHelper();
    const formacode = await createFormaCodeHelper();
    const degree = await prismaClient.degree.findFirstOrThrow();
    await prismaClient.organismOnFormacodeAndDegree.create({
      data: {
        organismId: otherOrganism.id,
        formacodeId: formacode.id,
        degreeId: degree.id,
      },
    });

    await selectAllFormacodesAndDegreesForOrganism(organism);
    await selectAllFormacodesAndDegreesForOrganism(organism);

    expect(await findOrganismFormacodeAndDegreeKeys(organism.id)).toEqual(
      await buildExpectedFormacodeAndDegreeKeys(),
    );
    expect(await findOrganismFormacodeAndDegreeKeys(otherOrganism.id)).toEqual([
      `${formacode.id}-${degree.id}`,
    ]);
  });

  it("should make the organism cover every visible certification linked to a sub domain formacode", async () => {
    const organism = await createOrganismHelper();
    const formacode = await createFormaCodeHelper();
    const certification = await createCertificationHelper({
      level: 3,
      visible: true,
    });
    await prismaClient.certificationOnFormacode.create({
      data: { certificationId: certification.id, formacodeId: formacode.id },
    });

    const result = await selectAllFormacodesAndDegreesForOrganism(organism);

    const degreeLevels = (
      await prismaClient.degree.findMany({
        where: { level: { notIn: [1, 2] } },
      })
    ).map(({ level }) => level);
    const expectedCertificationsCount = await prismaClient.certification.count({
      where: {
        visible: true,
        certificationOnConventionCollective: { none: {} },
        level: { in: degreeLevels },
        certificationOnFormacode: {
          some: { formacode: { version: "v14", type: "SUB_DOMAIN" } },
        },
      },
    });
    expect(expectedCertificationsCount).toBeGreaterThan(0);
    expect(result.paginatedCertifications.info.totalRows).toBe(
      expectedCertificationsCount,
    );
  });

  it("should log an audit event for the organism's maison mere", async () => {
    const organism = await createOrganismHelper();

    await selectAllFormacodesAndDegreesForOrganism(organism);

    const logs = await prismaClient.aAPLog.findMany({
      where: { maisonMereAAPId: organism.maisonMereAAPId! },
    });
    expect(logs).toHaveLength(1);
    expect(logs[0].eventType).toBe("ORGANISM_DEGREES_AND_FORMACODES_UPDATED");
    expect(logs[0].details).toMatchObject({ organismId: organism.id });
  });
});
