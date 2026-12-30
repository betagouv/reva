import { FormacodeType } from "@prisma/client";

import { prismaClient } from "@/prisma/client";
import { createCertificationHelper } from "@/test/helpers/entities/create-certification-helper";
import { createCCNHelper } from "@/test/helpers/entities/create-convention-collective-helper";
import { createFormaCodeHelper } from "@/test/helpers/entities/create-formacode-helper";
import { getGraphQLClient } from "@/test/test-graphql-client";

import { graphql } from "../graphql/generated";

const getFormacodesOfVisibleNonCcnCertificationsQuery = graphql(`
  query getFormacodesOfVisibleNonCcnCertifications {
    getFormacodesOfVisibleNonCcnCertifications {
      id
    }
  }
`);

const getFormacodesQuery = graphql(`
  query getFormacodes($types: [FormacodeType!]) {
    getFormacodes(types: $types) {
      id
    }
  }
`);

const queryFormacodeIds = async () => {
  const { getFormacodesOfVisibleNonCcnCertifications } = await getGraphQLClient(
    { headers: {} },
  ).request(getFormacodesOfVisibleNonCcnCertificationsQuery);
  return getFormacodesOfVisibleNonCcnCertifications.map(({ id }) => id);
};

const createFormacodeWithParent = async ({
  type,
  parentCode,
}: {
  type: FormacodeType;
  parentCode?: string;
}) => {
  const { id } = await createFormaCodeHelper();
  return prismaClient.formacode.update({
    where: { id },
    data: { type, parentCode },
  });
};

const createCertificationWithFormacode = async ({
  formacodeId,
  visible = true,
}: {
  formacodeId: string;
  visible?: boolean;
}) => {
  const certification = await createCertificationHelper({ visible });
  await prismaClient.certificationOnFormacode.create({
    data: { certificationId: certification.id, formacodeId },
  });
  return certification;
};

describe("getFormacodesOfVisibleNonCcnCertifications", () => {
  it("should return the formacode of a visible certification without convention collective, with its parents", async () => {
    const mainDomain = await createFormacodeWithParent({ type: "MAIN_DOMAIN" });
    const domain = await createFormacodeWithParent({
      type: "DOMAIN",
      parentCode: mainDomain.code,
    });
    const subDomain = await createFormacodeWithParent({
      type: "SUB_DOMAIN",
      parentCode: domain.code,
    });
    await createCertificationWithFormacode({ formacodeId: subDomain.id });

    expect(await queryFormacodeIds()).toEqual(
      expect.arrayContaining([subDomain.id, domain.id, mainDomain.id]),
    );
  });

  it("should not return a formacode without certification", async () => {
    const formacode = await createFormaCodeHelper();

    expect(await queryFormacodeIds()).not.toContain(formacode.id);
  });

  it("should not return a formacode only linked to a hidden certification", async () => {
    const formacode = await createFormaCodeHelper();
    await createCertificationWithFormacode({
      formacodeId: formacode.id,
      visible: false,
    });

    expect(await queryFormacodeIds()).not.toContain(formacode.id);
  });

  it("should not return a formacode only linked to a certification with a convention collective", async () => {
    const formacode = await createFormaCodeHelper();
    const certification = await createCertificationWithFormacode({
      formacodeId: formacode.id,
    });
    const ccn = await createCCNHelper();
    await prismaClient.certificationOnConventionCollective.create({
      data: { certificationId: certification.id, ccnId: ccn.id },
    });

    expect(await queryFormacodeIds()).not.toContain(formacode.id);
  });
});

describe("getFormacodes", () => {
  it("should return all v14 formacodes, even without certification, to an unauthenticated user", async () => {
    const formacode = await createFormaCodeHelper();
    const v13Formacode = await prismaClient.formacode.update({
      where: { id: (await createFormaCodeHelper()).id },
      data: { version: "v13" },
    });

    const { getFormacodes } = await getGraphQLClient({ headers: {} }).request(
      getFormacodesQuery,
      {},
    );

    const formacodeIds = getFormacodes.map(({ id }) => id);
    expect(formacodeIds).toContain(formacode.id);
    expect(formacodeIds).not.toContain(v13Formacode.id);
  });

  it("should only return the formacodes of the requested types", async () => {
    const domain = await createFormacodeWithParent({ type: "DOMAIN" });
    const subDomain = await createFormacodeWithParent({ type: "SUB_DOMAIN" });
    const keyword = await createFormacodeWithParent({ type: "KEYWORD" });

    const { getFormacodes } = await getGraphQLClient({ headers: {} }).request(
      getFormacodesQuery,
      { types: ["DOMAIN", "SUB_DOMAIN"] },
    );

    const formacodeIds = getFormacodes.map(({ id }) => id);
    expect(formacodeIds).toEqual(
      expect.arrayContaining([domain.id, subDomain.id]),
    );
    expect(formacodeIds).not.toContain(keyword.id);
  });
});
