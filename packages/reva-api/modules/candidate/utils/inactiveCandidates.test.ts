import { getCandidateLastActivityDate } from "./inactiveCandidates";

const CREATED_AT = new Date("2020-01-01T00:00:00Z");
const LATER = new Date("2022-06-01T00:00:00Z");

const LOGIN_FIELDS = [
  "lastLoginViaPasswordAt",
  "lastLoginViaMagicLinkAt",
  "lastLoginViaFranceConnectAt",
] as const;
type LoginField = (typeof LOGIN_FIELDS)[number];

describe("getCandidateLastActivityDate", () => {
  test("returns the creation date when the candidate never logged in", () => {
    expect(
      getCandidateLastActivityDate({
        createdAt: CREATED_AT,
        lastLoginViaPasswordAt: null,
        lastLoginViaMagicLinkAt: null,
        lastLoginViaFranceConnectAt: null,
      }),
    ).toEqual(CREATED_AT);
  });

  test.each(LOGIN_FIELDS)(
    "returns %s when it is the most recent date",
    (field: LoginField) => {
      expect(
        getCandidateLastActivityDate({
          createdAt: CREATED_AT,
          lastLoginViaPasswordAt: null,
          lastLoginViaMagicLinkAt: null,
          lastLoginViaFranceConnectAt: null,
          [field]: LATER,
        }),
      ).toEqual(LATER);
    },
  );
});
