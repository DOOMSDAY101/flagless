import type { Change } from '../models/change.model';
import type { ArmResults, Results, Verdict } from '../types';
import * as flagsmith from './flagsmith.service';

// Results come only from Flagsmith's experiment. There is no local count: while
// Flagsmith has no numbers, the dashboard waits instead of showing different data.
function armResults(visitors: number, conversions: number): ArmResults {
  return { visitors, conversions, rate: visitors ? conversions / visitors : 0 };
}

function verdictFor(A: ArmResults, B: ArmResults, probability: number): Verdict {
  const total = A.visitors + B.visitors;
  if (total >= 100 && A.visitors >= 30 && B.visitors >= 30) {
    if (probability >= 0.95) return 'b_wins';
    if (probability <= 0.05) return 'a_wins';
    return 'unclear';
  }
  return 'collecting';
}

export async function compute(change: Change): Promise<Results | null> {
  const remote = await flagsmith.getExperimentResults(change);
  if (!remote.ok) return null;

  const A = armResults(remote.numbers.A.visitors, remote.numbers.A.conversions);
  const B = armResults(remote.numbers.B.visitors, remote.numbers.B.conversions);
  const probability = remote.numbers.chanceBBetter;
  return {
    source: 'flagsmith',
    A,
    B,
    totalVisitors: A.visitors + B.visitors,
    probabilityBBetter: Number(probability.toFixed(4)),
    verdict: verdictFor(A, B, probability),
  };
}
