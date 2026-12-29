import { faker } from "@faker-js/faker";

import { prismaClient } from "@/prisma/client";
import { authorizationHeaderForUser } from "@/test/helpers/authorization-helper";
import { createCCNHelper } from "@/test/helpers/entities/create-convention-collective-helper";
import { createFormaCodeHelper } from "@/test/helpers/entities/create-formacode-helper";
import { createOrganismHelper } from "@/test/helpers/entities/create-organism-helper";
import { getGraphQLClient } from "@/test/test-graphql-client";

import { graphql } from "../graphql/generated";

const updateFormacodesAndDegreesForOrganismMutation = graphql(`
  mutation updateFormacodesAndDegreesForOrganism(
    $organismId: ID!
    $formacodesAndDegrees: [FormacodeAndDegreeInput!]!
  ) {
    organism_updateFormacodesAndDegreesForOrganism(
      data: {
        organismId: $organismId
        formacodesAndDegrees: $formacodesAndDegrees
      }
    ) {
      id
      formacodesAndDegrees(limit: 1) {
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

type FormacodeAndDegree = { formacodeId: string; degreeId: string };

const updateFormacodesAndDegreesForOrganism = (
  organism: OrganismWithGestionnaire,
  formacodesAndDegrees: FormacodeAndDegree[],
) =>
  getGraphQLClient({
    headers: {
      authorization: authorizationHeaderForUser({
        role: "gestion_maison_mere_aap",
        keycloakId: organism.maisonMereAAP!.gestionnaire.keycloakId,
      }),
    },
  })
    .request(updateFormacodesAndDegreesForOrganismMutation, {
      organismId: organism.id,
      formacodesAndDegrees,
    })
    .then((result) => result.organism_updateFormacodesAndDegreesForOrganism);

const findOrganismFormacodeAndDegreeKeys = async (organismId: string) =>
  (
    await prismaClient.organismOnFormacodeAndDegree.findMany({
      where: { organismId },
    })
  )
    .map(({ formacodeId, degreeId }) => `${formacodeId}-${degreeId}`)
    .sort();

const toKeys = (formacodesAndDegrees: FormacodeAndDegree[]) =>
  formacodesAndDegrees
    .map(({ formacodeId, degreeId }) => `${formacodeId}-${degreeId}`)
    .sort();

const attachFormacodesAndDegrees = (
  organismId: string,
  formacodesAndDegrees: FormacodeAndDegree[],
) =>
  prismaClient.organismOnFormacodeAndDegree.createMany({
    data: formacodesAndDegrees.map((pair) => ({ organismId, ...pair })),
  });

describe("organism_updateFormacodesAndDegreesForOrganism", () => {
  it("should replace the organism's previous formacodes and degrees with the given ones", async () => {
    const organism = await createOrganismHelper();
    const [previousFormacode, newFormacode] = await Promise.all([
      createFormaCodeHelper(),
      createFormaCodeHelper(),
    ]);
    const [firstDegree, secondDegree] = await prismaClient.degree.findMany({
      take: 2,
    });
    await attachFormacodesAndDegrees(organism.id, [
      { formacodeId: previousFormacode.id, degreeId: firstDegree.id },
    ]);
    const newFormacodesAndDegrees = [
      { formacodeId: newFormacode.id, degreeId: firstDegree.id },
      { formacodeId: newFormacode.id, degreeId: secondDegree.id },
    ];

    const result = await updateFormacodesAndDegreesForOrganism(
      organism,
      newFormacodesAndDegrees,
    );

    expect(await findOrganismFormacodeAndDegreeKeys(organism.id)).toEqual(
      toKeys(newFormacodesAndDegrees),
    );
    expect(result.formacodesAndDegrees.info.totalRows).toBe(2);
  });

  it("should remove every formacode and degree of the organism when given an empty list", async () => {
    const organism = await createOrganismHelper();
    const formacode = await createFormaCodeHelper();
    const degree = await prismaClient.degree.findFirstOrThrow();
    await attachFormacodesAndDegrees(organism.id, [
      { formacodeId: formacode.id, degreeId: degree.id },
    ]);

    const result = await updateFormacodesAndDegreesForOrganism(organism, []);

    expect(await findOrganismFormacodeAndDegreeKeys(organism.id)).toEqual([]);
    expect(result.formacodesAndDegrees.info.totalRows).toBe(0);
  });

  it("should leave other organisms and the organism's convention collectives untouched", async () => {
    const organism = await createOrganismHelper();
    const otherOrganism = await createOrganismHelper();
    const formacode = await createFormaCodeHelper();
    const degree = await prismaClient.degree.findFirstOrThrow();
    const ccn = await createCCNHelper();
    const otherOrganismFormacodesAndDegrees = [
      { formacodeId: formacode.id, degreeId: degree.id },
    ];
    await attachFormacodesAndDegrees(
      otherOrganism.id,
      otherOrganismFormacodesAndDegrees,
    );
    await prismaClient.organismOnConventionCollective.create({
      data: { organismId: organism.id, ccnId: ccn.id },
    });

    await updateFormacodesAndDegreesForOrganism(organism, []);

    expect(await findOrganismFormacodeAndDegreeKeys(otherOrganism.id)).toEqual(
      toKeys(otherOrganismFormacodesAndDegrees),
    );
    expect(
      await prismaClient.organismOnConventionCollective.count({
        where: { organismId: organism.id },
      }),
    ).toBe(1);
  });

  it.each([
    { type: "DOMAIN", version: "v14" },
    { type: "SUB_DOMAIN", version: "v13" },
  ])(
    "should reject a $type $version formacode and keep the previous selection",
    async ({
      type,
      version,
    }: {
      type: "DOMAIN" | "SUB_DOMAIN";
      version: string;
    }) => {
      const organism = await createOrganismHelper();
      const validFormacode = await createFormaCodeHelper();
      const invalidFormacode = await prismaClient.formacode.create({
        data: { code: faker.string.alpha(30), label: "invalid", type, version },
      });
      const degree = await prismaClient.degree.findFirstOrThrow();
      const previousFormacodesAndDegrees = [
        { formacodeId: validFormacode.id, degreeId: degree.id },
      ];
      await attachFormacodesAndDegrees(
        organism.id,
        previousFormacodesAndDegrees,
      );

      await expect(
        updateFormacodesAndDegreesForOrganism(organism, [
          { formacodeId: invalidFormacode.id, degreeId: degree.id },
        ]),
      ).rejects.toThrow(
        "Les formacodes sélectionnés doivent correspondre à des sous domaines",
      );

      expect(await findOrganismFormacodeAndDegreeKeys(organism.id)).toEqual(
        toKeys(previousFormacodesAndDegrees),
      );
    },
  );

  it("should log an audit event for the organism's maison mere", async () => {
    const organism = await createOrganismHelper();

    await updateFormacodesAndDegreesForOrganism(organism, []);

    const logs = await prismaClient.aAPLog.findMany({
      where: { maisonMereAAPId: organism.maisonMereAAPId! },
    });
    expect(logs).toHaveLength(1);
    expect(logs[0].eventType).toBe("ORGANISM_DEGREES_AND_FORMACODES_UPDATED");
    expect(logs[0].details).toMatchObject({ organismId: organism.id });
  });
});
