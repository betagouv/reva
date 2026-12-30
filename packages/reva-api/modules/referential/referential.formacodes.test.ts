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
