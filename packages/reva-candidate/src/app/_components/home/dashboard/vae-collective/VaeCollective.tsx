import { CandidacyUseCandidateForDashboard } from "../dashboard.hooks";

import { VaeCollectiveCohorteCard } from "./VaeCollectiveCohorteCard";

export const VaeCollective = ({
  candidacy,
}: {
  candidacy: CandidacyUseCandidateForDashboard;
}) => <VaeCollectiveCohorteCard candidacy={candidacy} />;
